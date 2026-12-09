// Head-coach staff management: the user, as a head coach with staff-hiring authority, keeps or
// replaces coordinators and position coaches. AI searches skip roles the user is filling.
import type { Coach, Role, WorldState } from './types';
import { clamp } from './rng';
import { makeCoach, releaseCoach, salaryFor, tierOf, userCoach, userSchool } from './world';
import { attractiveness, completeHire, qualifies, vacate } from './career';
import { addNews, sendInbox } from './news';
import { withRng } from './season';

export type StaffRole = 'OC' | 'DC' | 'ST' | 'POS';
export const MAX_ASSISTANTS = 5;

/** True when the program's head coach is the user and the user holds staff-hiring authority. */
export function userRunsStaff(w: WorldState, schoolId: string): boolean {
  const hc = w.programs[schoolId]?.staff.HC;
  const c = hc ? w.coaches[hc] : null;
  return !!(c?.isUser && c.job?.schoolId === schoolId && c.job.authority.staffHiring);
}

export interface StaffCandidate {
  id: string; free: boolean; market: number; acceptAtMarket: number; currentJob: string; fit: string; score: number;
}

/** Market salary for a staff role at a program. */
export const marketSalary = (w: WorldState, schoolId: string, role: StaffRole, rep: number) =>
  salaryFor(role, w.schools[schoolId], w.programs[schoolId].prestige, rep);

/** Annual staff pool: what the athletic department budgets for the assistant staff (estimate). */
export function staffBudget(w: WorldState, schoolId: string) {
  const base = (['OC', 'DC', 'ST'] as const).reduce((a, r) => a + marketSalary(w, schoolId, r, 60), 0) + 4 * marketSalary(w, schoolId, 'POS', 55);
  return Math.round((base * 1.25) / 5000) * 5000;
}
export function staffSpend(w: WorldState, schoolId: string) {
  const pr = w.programs[schoolId];
  const ids = [pr.staff.OC, pr.staff.DC, pr.staff.ST, ...pr.staff.assistants].filter((x): x is string => !!x && !w.coaches[x]?.isUser);
  const dead = w.user.staffDeadMoney?.season === w.season && userSchool(w) === schoolId ? w.user.staffDeadMoney.amount : 0;
  return ids.reduce((a, id) => a + (w.coaches[id]?.job?.salary ?? 0), 0) + dead;
}

function acceptChance(w: WorldState, c: Coach, schoolId: string, role: StaffRole, salary: number) {
  const market = marketSalary(w, schoolId, role, c.reputation);
  const ratio = salary / market;
  if (!c.job) return clamp(0.72 + (ratio - 1) * 1.4, 0.15, 0.98);
  const gain = attractiveness(w, schoolId, role) - attractiveness(w, c.job.schoolId, c.job.role) + (ratio - 1) * 30;
  return clamp(0.3 + gain / 40 - c.loyalty / 300, 0.03, 0.95);
}

/** Candidates for a staff role at the user's school, best first (deterministic: no hidden rolls). */
export function staffPool(w: WorldState, schoolId: string, role: StaffRole, limit = 14): StaffCandidate[] {
  const pr = w.programs[schoolId], s = w.schools[schoolId];
  const myAttr = attractiveness(w, schoolId, role);
  const declined = w.user.staffDeclined ?? {};
  const bar = role === 'POS' ? 0 : role === 'ST' ? (tierOf(s) === 'power' ? 40 : tierOf(s) === 'g5' ? 30 : 15) : -1;
  const out: StaffCandidate[] = [];
  for (const c of Object.values(w.coaches)) {
    if (c.isUser || c.retired || c.age > 68) continue;
    if (c.job?.schoolId === schoolId) continue;
    if (declined[c.id] === w.season) continue;
    if (bar < 0 ? !qualifies(w, c, schoolId, role) : c.reputation < bar) continue;
    if (c.job) {
      if (c.job.role === 'HC') continue;
      if (attractiveness(w, c.job.schoolId, c.job.role) >= myAttr + 5) continue;
      if ((role === 'ST' || role === 'POS') && (c.job.role === 'OC' || c.job.role === 'DC')) continue;
    }
    const tactics = role === 'OC' || role === 'DC' ? c.attrs.tactics : 0;
    const score = c.reputation + (c.lastEval?.score ?? 50) * 0.3 + tactics * 0.25 + c.attrs.teaching * 0.2 + c.attrs.recruiting * 0.15;
    const fit = role === 'OC' ? `${c.offScheme} offense${c.offScheme === pr.offScheme ? ' (no install change)' : ' (scheme change)'}`
      : role === 'DC' ? `${c.defScheme} defense${c.defScheme === pr.defScheme ? ' (no install change)' : ' (scheme change)'}`
      : role === 'ST' ? `teaching ${c.attrs.teaching}` : `teaching ${c.attrs.teaching}, recruiting ${c.attrs.recruiting}`;
    const market = marketSalary(w, schoolId, role, c.reputation);
    out.push({ id: c.id, free: !c.job, market, acceptAtMarket: acceptChance(w, c, schoolId, role, market), currentJob: c.job ? `${c.job.role}, ${w.schools[c.job.schoolId].name}` : 'Free agent', fit, score });
  }
  out.sort((a, b) => b.score * (0.35 + b.acceptAtMarket) - a.score * (0.35 + a.acceptAtMarket)); // good and gettable first
  // always show a few free agents (they can start today), even if they rank below employed coaches
  const top = out.slice(0, limit);
  const freeExtra = out.slice(limit).filter((x) => x.free).slice(0, Math.max(0, 3 - top.filter((x) => x.free).length));
  return [...top, ...freeExtra];
}

const no = (msg: string) => ({ ok: false as const, msg });

function guard(w: WorldState): { ok: false; msg: string } | { ok: true; sid: string } {
  const c = userCoach(w), sid = userSchool(w);
  if (!sid || !c.job) return no('You are not employed.');
  if (!c.job.authority.staffHiring) return no('Unauthorized: hiring and firing staff belongs to the head coach.');
  if (w.live) return no('Finish the game first.');
  return { ok: true, sid };
}

/** Fire a coordinator or position coach. The remaining contract is owed as a buyout from the staff pool. */
export function fireStaff(w: WorldState, coachId: string) {
  const g = guard(w); if (!g.ok) return g;
  const c = w.coaches[coachId];
  if (!c?.job || c.job.schoolId !== g.sid || c.isUser || c.job.role === 'HC') return no('That coach is not on your staff.');
  const role = c.job.role;
  const buyout = Math.round(c.job.salary * 0.5 / 5000) * 5000; // settlement: half a year's salary
  c.history.push({ season: w.season, schoolId: g.sid, role, w: 0, l: 0, note: `Dismissed by head coach ${userCoach(w).last}` });
  releaseCoach(w, coachId, `Dismissed by ${w.schools[g.sid].name} head coach`);
  if (role !== 'POS') vacate(w, g.sid, role);
  const dm = w.user.staffDeadMoney?.season === w.season ? w.user.staffDeadMoney.amount : 0;
  w.user.staffDeadMoney = { season: w.season, amount: dm + buyout };
  const pr = w.programs[g.sid];
  const unit = role === 'OC' ? ['QB', 'RB', 'WR', 'TE', 'OL'] : role === 'DC' ? ['DL', 'LB', 'CB', 'S'] : [];
  for (const id of pr.roster) { const p = w.players[id]; if (p && unit.includes(p.pos)) p.dissatisfaction = clamp(p.dissatisfaction + 4, 0, 100); }
  addNews(w, 'carousel', `${w.schools[g.sid].name} dismisses ${role === 'POS' ? 'assistant' : role} ${c.first} ${c.last}.`, [g.sid], [coachId]);
  seedSearch(w, g.sid, role);
  return { ok: true, msg: `${c.first} ${c.last} dismissed. Buyout $${buyout.toLocaleString()} counts against this season's staff pool.${role === 'OC' || role === 'DC' ? ' You call or delegate that side until you hire.' : ''}` };
}

/** Make sure a user-run search has a few free-agent options (real staffs always have someone available). */
export function seedSearch(w: WorldState, schoolId: string, role: Role) {
  if (role === 'HC') return;
  const free = staffPool(w, schoolId, role as StaffRole, 400).filter((x) => x.free).length;
  if (free >= 3) return;
  const s = w.schools[schoolId];
  const lvl = (tierOf(s) === 'power' ? 58 : tierOf(s) === 'g5' ? 50 : 42) - (role === 'POS' ? 6 : 0);
  withRng(w, (rng) => { for (let i = free; i < 3; i++) makeCoach(w, rng, { level: lvl + rng.int(-4, 6), homeState: rng.chance(0.5) ? s.state : 'TX' }); });
}

/** Offer a staff job. The coach decides now; a refusal rules him out for the rest of the season. */
export function hireStaff(w: WorldState, role: StaffRole, coachId: string, salary: number) {
  const g = guard(w); if (!g.ok) return g;
  const pr = w.programs[g.sid];
  if (role === 'POS') { if (pr.staff.assistants.length >= MAX_ASSISTANTS) return no(`You already have ${MAX_ASSISTANTS} position coaches. Dismiss one first.`); }
  else if (pr.staff[role]) return no(`You already have a ${role}. Dismiss him first.`);
  const cand = staffPool(w, g.sid, role, 400).find((x) => x.id === coachId);
  if (!cand) return no('That coach is not a candidate for this job.');
  if (!(salary > 0) || salary < cand.market * 0.7 || salary > cand.market * 2) return no('Salary must be between 70% and 200% of market.');
  const budget = staffBudget(w, g.sid), spend = staffSpend(w, g.sid);
  if (spend + salary > budget) return no(`Over the staff pool: $${(budget - spend).toLocaleString()} left of $${budget.toLocaleString()}.`);
  const c = w.coaches[coachId];
  const p = acceptChance(w, c, g.sid, role, salary);
  const yes = withRng(w, (rng) => rng.chance(p));
  if (!yes) {
    (w.user.staffDeclined ??= {})[coachId] = w.season;
    addNews(w, 'carousel', `${c.first} ${c.last} turns down ${w.schools[g.sid].name}.`, [g.sid], [coachId]);
    return no(`${c.first} ${c.last} turned down the job (${Math.round(p * 100)}% chance at that salary).`);
  }
  withRng(w, (rng) => completeHire(w, coachId, g.sid, role, rng));
  c.job!.salary = Math.round(salary / 5000) * 5000;
  sendInbox(w, 'Staff', `${c.first} ${c.last} joins as ${role === 'POS' ? 'position coach' : role}`, `${c.first} ${c.last} accepted $${c.job!.salary.toLocaleString()}/yr. ${role === 'OC' || role === 'DC' ? `The ${role === 'OC' ? 'offense' : 'defense'} now runs his scheme (${role === 'OC' ? c.offScheme : c.defScheme}); familiarity resets partially, so practice installation matters.` : ''}`, 'career');
  return { ok: true, msg: `${c.first} ${c.last} hired as ${role === 'POS' ? 'position coach' : role}.` };
}

export { acceptChance };
