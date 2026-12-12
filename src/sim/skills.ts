// Coach skill trees. Every coach (the user and every AI coach) has five trees, levels 0-5, and earns
// experience from seasons, wins and evaluations. AI coaches spend their points by role; the user spends
// theirs on Staff & Career. Effects are hooked into the game context, practice and the weekly locker room.
// Also here: coordinators leaving the user's staff, and in-season development from game reps.
import type { Coach, Player, RatingKey, WorldState } from './types';
import { Rng, clamp } from './rng';
import { POS_WEIGHTS, ovr, fullName } from './players';
import { userCoach, userSchool } from './world';
import { sendInbox, addNews } from './news';
import { vacate } from './career';

export type SkillKey = 'scheme' | 'players' | 'offense' | 'defense' | 'physical';
export const SKILL_TREES: { key: SkillKey; name: string; icon: string; desc: string; each: string }[] = [
  { key: 'scheme', name: 'Scheme', icon: '📐', desc: 'Installing and teaching the playbook.', each: '+7% scheme familiarity gained in practice (for the unit this coach runs)' },
  { key: 'players', name: "Players' coach", icon: '🤝', desc: 'Morale, buy-in and retention.', each: '+0.5 weekly morale and less dissatisfaction across the roster (head coach)' },
  { key: 'offense', name: 'Offense', icon: '🏈', desc: 'Offensive play-calling and development.', each: '+2 offensive play-calling tactics, +6% practice development and more growth from game reps (offensive coordinator)' },
  { key: 'defense', name: 'Defense', icon: '🛡️', desc: 'Defensive play-calling and development.', each: '+2 defensive play-calling tactics, +6% practice development and more growth from game reps (defensive coordinator)' },
  { key: 'physical', name: 'Physical', icon: '💪', desc: 'Strength, conditioning and health.', each: '+4% team conditioning late in games and 7% fewer practice injuries (head coach)' },
];
export const LEVEL_NAMES = ['Untrained', 'Developing', 'Solid', 'Strong', 'Elite', 'Master'];
export const MAX_LEVEL = 5;
export const XP_PER_POINT = 100;

declare module './types' { interface Coach { skills?: Record<SkillKey, number>; xp?: number; skillPts?: number } }

const lv = (a: number, base: number, step: number) => clamp(Math.round((a - base) / step), 0, 3);
/** Lazily give a coach starting levels that follow their attributes and role. */
export function skillsOf(c: Coach): Record<SkillKey, number> {
  if (c.skills) return c.skills;
  const role = c.job?.role;
  c.skills = {
    scheme: lv(c.attrs.adaptability * 0.5 + c.attrs.teaching * 0.5, 42, 14),
    players: lv(c.attrs.leadership, 42, 14),
    offense: role === 'OC' ? lv(c.attrs.tactics, 38, 12) : role === 'DC' ? 0 : lv(c.attrs.tactics, 50, 16),
    defense: role === 'DC' ? lv(c.attrs.tactics, 38, 12) : role === 'OC' ? 0 : lv(c.attrs.tactics, 50, 16),
    physical: lv(c.attrs.staffMgmt, 45, 16),
  };
  c.xp ??= 0; c.skillPts ??= 0;
  return c.skills;
}
export const skill = (c: Coach | null | undefined, k: SkillKey) => (c ? skillsOf(c)[k] : 0);

export function addXp(c: Coach, amt: number) {
  skillsOf(c);
  c.xp = (c.xp ?? 0) + Math.max(0, Math.round(amt));
  while ((c.xp ?? 0) >= XP_PER_POINT) { c.xp! -= XP_PER_POINT; c.skillPts = (c.skillPts ?? 0) + 1; }
}

/** User spends a point. */
export function spendSkill(w: WorldState, k: SkillKey): { ok: boolean; msg: string } {
  const c = userCoach(w); const s = skillsOf(c);
  if ((c.skillPts ?? 0) <= 0) return { ok: false, msg: 'No skill points to spend. You earn them from wins, seasons and good evaluations.' };
  if (s[k] >= MAX_LEVEL) return { ok: false, msg: 'That tree is maxed out.' };
  s[k]++; c.skillPts!--;
  const t = SKILL_TREES.find((x) => x.key === k)!;
  return { ok: true, msg: `${t.name} is now level ${s[k]} (${LEVEL_NAMES[s[k]]}).` };
}

const PRIORITY: Record<string, SkillKey[]> = {
  OC: ['offense', 'scheme', 'offense', 'players', 'physical'],
  DC: ['defense', 'scheme', 'defense', 'physical', 'players'],
  HC: ['players', 'scheme', 'physical', 'offense', 'defense'],
  ST: ['physical', 'scheme', 'players', 'defense', 'offense'],
  POS: ['physical', 'players', 'scheme', 'offense', 'defense'],
};
function aiSpend(c: Coach) {
  const s = skillsOf(c);
  const pr = PRIORITY[c.job?.role ?? 'POS'] ?? PRIORITY.POS;
  let guard = 0;
  while ((c.skillPts ?? 0) > 0 && guard++ < 20) {
    const k = pr.find((x, i) => s[x] < MAX_LEVEL && (i === 0 || s[x] <= s[pr[0]] - (i > 1 ? 1 : 0))) ?? pr.find((x) => s[x] < MAX_LEVEL);
    if (!k) break;
    s[k]++; c.skillPts!--;
  }
}

/** Season end: everyone with a job earns experience; AI coaches spend it. */
export function skillsSeasonEnd(w: WorldState) {
  const key = `skills:${w.season}`; if (w.processed[key]) return; w.processed[key] = true;
  for (const c of Object.values(w.coaches)) {
    if (!c.job || c.retired) continue;
    const rec = w.programs[c.job.schoolId]?.history.find((h) => h.season === w.season);
    const wins = rec?.w ?? 0;
    const evalSc = c.lastEval?.season === w.season ? c.lastEval.score : 50;
    addXp(c, 45 + wins * 4 + (evalSc - 50) * 0.8 + (c.job.role === 'HC' ? 10 : 0));
    if (!c.isUser) aiSpend(c);
  }
  const u = userCoach(w);
  if ((u.skillPts ?? 0) > 0 && !w.fastSim) sendInbox(w, 'Career', 'Skill points available', `You have ${u.skillPts} skill point${u.skillPts === 1 ? '' : 's'} to spend. Staff & Career → Skills.`, 'career');
}
/** A win is worth a little experience right away for the whole staff. */
export function skillsAfterWin(w: WorldState, schoolId: string) {
  const st = w.programs[schoolId]?.staff; if (!st) return;
  for (const id of [st.HC, st.OC, st.DC, st.ST]) if (id && w.coaches[id]) { addXp(w.coaches[id], 6); if (!w.coaches[id].isUser) aiSpend(w.coaches[id]); }
}

// ---------- effects ----------
export function staffSkill(w: WorldState, schoolId: string, role: 'HC' | 'OC' | 'DC', k: SkillKey) {
  const pr = w.programs[schoolId]; const id = pr.staff[role] ?? pr.staff.HC;
  return skill(id ? w.coaches[id] : null, k);
}
/** Weekly: players' coaches lift morale (strongest from the head coach). */
export function skillsWeekly(w: WorldState) {
  for (const pr of Object.values(w.programs)) {
    const lift = staffSkill(w, pr.id, 'HC', 'players') * 0.5;
    if (lift <= 0) continue;
    for (const id of pr.roster) { const p = w.players[id]; if (p) { p.morale = clamp(p.morale + lift, 0, 100); p.dissatisfaction = Math.max(0, p.dissatisfaction - lift * 0.6); } }
  }
}

// ---------- coordinators leaving ----------
declare module './types' { interface UserCareer { departing?: { coachId: string; role: 'OC' | 'DC' | 'ST'; reason: string; day: number; ask: number; tried?: boolean }[] } }
/** Season end: the user's coordinators may leave for other jobs. The user gets a week to counter. */
export function coordinatorDepartures(w: WorldState, rng: Rng) {
  const sid = userSchool(w); const u = userCoach(w);
  if (!sid || u.job?.role !== 'HC') return;
  const pr = w.programs[sid];
  for (const role of ['OC', 'DC', 'ST'] as const) {
    const id = pr.staff[role]; const c = id ? w.coaches[id] : null;
    if (!c || c.isUser || (w.user.departing ?? []).some((d) => d.coachId === c.id)) continue;
    const good = (c.lastEval?.score ?? 50) >= 68;
    const p = clamp(0.06 + c.ambition / 500 + (good ? 0.12 : 0) + (c.age > 62 ? 0.08 : 0) - (c.relationships[u.id] ?? 0) / 500, 0.02, 0.45);
    if (!rng.chance(p)) continue;
    const reason = c.age > 62 && rng.chance(0.5) ? 'is retiring' : good && role !== 'ST' && rng.chance(0.5) ? 'has an offer to coach in the NFL' : `has been offered a bigger ${role} job`;
    const ask = Math.round((c.job?.salary ?? 500000) * (reason === 'is retiring' ? 0 : 1.25) / 5000) * 5000;
    (w.user.departing ??= []).push({ coachId: c.id, role, reason, day: w.day, ask });
    sendInbox(w, `${role} ${c.first} ${c.last}`, `Coach, I need to talk to you`, `I ${reason === 'is retiring' ? 'am going to retire' : reason.replace('has', 'have')}. ${reason === 'is retiring' ? 'It has been an honor.' : `If you can get me to $${(ask / 1e6).toFixed(2)}M, I would rather stay. You have a week.`} (Staff & Career → Staff)`, 'staff');
  }
}
export function retainCoordinator(w: WorldState, coachId: string): { ok: boolean; msg: string } {
  const d = (w.user.departing ?? []).find((x) => x.coachId === coachId);
  if (!d) return { ok: false, msg: 'Nobody is leaving.' };
  const c = w.coaches[coachId];
  if (!d.ask) return { ok: false, msg: `${c.last} is retiring; there is nothing to counter.` };
  if (d.tried) return { ok: false, msg: 'You already made your best offer.' };
  d.tried = true;
  const u = userCoach(w);
  const stay = (c.relationships[u.id] ?? 0) > -20 && hashChance(`${w.seed}:${coachId}:${w.season}`) < clamp(0.55 + (c.loyalty - 50) / 150 + (c.relationships[u.id] ?? 0) / 200, 0.15, 0.9);
  if (stay) {
    if (c.job) c.job.salary = d.ask;
    w.user.departing = (w.user.departing ?? []).filter((x) => x.coachId !== coachId);
    c.relationships[u.id] = clamp((c.relationships[u.id] ?? 0) + 10, -100, 100);
    return { ok: true, msg: `${c.first} ${c.last} is staying at $${(d.ask / 1e6).toFixed(2)}M.` };
  }
  return { ok: false, msg: `${c.last} appreciated it, but has made up their mind.` };
}
function hashChance(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
/** Daily: departures not countered within a week happen. */
export function departuresDaily(w: WorldState) {
  const list = w.user.departing; if (!list?.length) return;
  const sid = userSchool(w);
  for (const d of [...list]) {
    if (w.day - d.day < 7) continue;
    w.user.departing = (w.user.departing ?? []).filter((x) => x !== d);
    const c = w.coaches[d.coachId]; if (!c || !sid || w.programs[sid].staff[d.role] !== c.id) continue;
    c.history.push({ season: w.season, schoolId: sid, role: d.role, w: 0, l: 0, note: d.reason.includes('retir') ? 'Retired' : d.reason.includes('NFL') ? 'Left for the NFL' : 'Left for another job' });
    w.programs[sid].staff[d.role] = null;
    c.job = null;
    if (d.reason.includes('retir')) c.retired = true;
    vacate(w, sid, d.role);
    addNews(w, 'carousel', `${w.schools[sid].name} ${d.role} ${c.first} ${c.last} ${d.reason.includes('retir') ? 'retires' : 'departs'}.`, [sid], [c.id]);
    sendInbox(w, 'Athletic Director', `${d.role} job is open`, `${c.first} ${c.last} is gone. Hire a replacement in Staff & Career → Staff.`, 'career');
  }
}

// ---------- development from game reps ----------
declare module './types' { interface Player { reps?: number; devFocus?: RatingKey } }
/** After every game: players who played get reps; good games and wins grow them a little now. */
export function gameRepsDev(w: WorldState, playerIds: string[], stats: Record<string, any>, winner: string | null, rng: Rng) {
  for (const id of playerIds) {
    const p = w.players[id]; if (!p || !p.schoolId) continue;
    p.reps = (p.reps ?? 0) + 1;
    const st = stats[id] ?? {};
    const perf = (st.passYds ?? 0) / 90 + (st.rushYds ?? 0) / 35 + (st.recYds ?? 0) / 35 + (st.tkl ?? 0) / 3 + (st.sacks ?? 0) + (st.ints ?? 0) * 1.5 + ((st.passTd ?? 0) + (st.rushTd ?? 0) + (st.recTd ?? 0)) * 0.8 - (st.passInt ?? 0) - (st.fumLost ?? 0);
    const gap = Math.max(0, p.pot - ovr(p));
    const pr = w.programs[p.schoolId];
    const unit = ['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos) ? 'offense' : 'defense';
    const coachLvl = staffSkill(w, p.schoolId, unit === 'offense' ? 'OC' : 'DC', unit);
    const chance = clamp(0.05 + gap / 200 + clamp(perf, -1, 4) * 0.025 + (winner === p.schoolId ? 0.03 : 0) + coachLvl * 0.012 + (pr.facilities - 50) / 2000, 0, 0.35);
    if (gap > 0 && rng.chance(chance)) {
      const w8 = POS_WEIGHTS[p.pos]; const keys = Object.keys(w8) as RatingKey[];
      const k = p.devFocus && w8[p.devFocus] !== undefined && rng.chance(0.6) ? p.devFocus : rng.weighted(keys, keys.map((x) => w8[x]!));
      p.r[k] = Math.min(99, p.r[k] + 1);
    }
    if (winner === p.schoolId) p.morale = clamp(p.morale + 1.5, 0, 100);
  }
}
/** Summer growth multiplier from the season's playing time. */
export const repsFactor = (p: Player) => 0.85 + Math.min(1, (p.reps ?? 0) / 10) * 0.35;

export function setDevFocus(w: WorldState, playerId: string, k: RatingKey | null): { ok: boolean; msg: string } {
  const p = w.players[playerId]; const sid = userSchool(w);
  if (!p || p.schoolId !== sid) return { ok: false, msg: 'Not your player.' };
  if (k && POS_WEIGHTS[p.pos][k] === undefined) return { ok: false, msg: 'That skill does not matter at this position.' };
  if (k) p.devFocus = k; else delete p.devFocus;
  return { ok: true, msg: k ? `${fullName(p)} will focus on ${k.toUpperCase()} in individual drills.` : 'Development focus cleared.' };
}
