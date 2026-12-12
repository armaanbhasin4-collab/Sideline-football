// NIL: what each player is worth on the market, what they already earn (school revenue share plus
// third-party brand deals), and what happens when the two don't match. Brand deals come from
// outside the program (collectives, local businesses): coaches can't spend them, only grow them.
import type { Player, WorldState } from './types';
import { ovr } from './players';
import { canCommit, commit, endCommitmentsFor } from './finance';
import { userCoach, userSchool } from './world';
import { seedRng, Rng, clamp } from './rng';
import { addNews } from './news';

const POS_MULT: Record<string, number> = { QB: 2.4, RB: 1.15, WR: 1.25, TE: 0.9, OL: 0.9, DL: 1.1, LB: 0.85, CB: 1.0, S: 0.8, K: 0.35, P: 0.3 };
const BRANDS = ['a regional car dealership', 'a sports drink', 'a local steakhouse', 'a shoe brand', 'a video game studio', 'a mattress store', 'a bank', 'a phone carrier', 'a trading-card company', 'a fast-food chain', 'a protein bar', 'a law firm', 'a pickup truck dealer', 'a streaming app'];

/** Annual market value in dollars: talent, position, production, recruiting hype and the school's market. */
export function nilValue(w: WorldState, p: Player) {
  if (!p.schoolId) return 0;
  const f = w.programs[p.schoolId].finances;
  const o = ovr(p);
  const talent = Math.pow(Math.max(0, o - 52), 2) * 380 * (POS_MULT[p.pos] ?? 1);
  const s = p.stats;
  const prod = (s.passYds * 0.45 + s.rushYds + s.recYds) * 22 + (s.passTd + s.rushTd + s.recTd) * 2500 + s.sacks * 6000 + s.ints * 7000 + s.tkl * 300;
  const hype = p.stars >= 5 ? 120_000 : p.stars === 4 ? 40_000 : 0;
  const award = p.history.some((h) => /Heisman|All-America|Award|Trophy/.test(h)) ? 1.5 : 1;
  const sub = w.schools[p.schoolId].subdivision === 'FCS' ? 0.25 : 1;
  return Math.round(((talent + prod + hype) * (0.35 + f.nilMarket / 80) * award * sub) / 1000) * 1000;
}

/** Third-party brand deals: a share of market value that depends on the collective's strength (deterministic). */
export function brandDeals(w: WorldState, p: Player) {
  if (!p.schoolId) return { total: 0, deals: [] as { brand: string; annual: number }[] };
  const f = w.programs[p.schoolId].finances;
  const v = nilValue(w, p);
  if (v < 15_000) return { total: 0, deals: [] };
  const rng = new Rng(seedRng(`${p.id}:${w.season}:nil`));
  const share = clamp(0.3 + f.nilMarket / 200 + f.donorEnthusiasm / 500, 0.2, 0.85);
  const n = v > 500_000 ? 3 : v > 120_000 ? 2 : 1;
  const deals = Array.from({ length: n }, (_, i) => ({ brand: BRANDS[(rng.int(0, BRANDS.length - 1) + i * 5) % BRANDS.length], annual: 0 }));
  const total = Math.round((v * share * rng.float(0.8, 1.2)) / 1000) * 1000;
  let left = total;
  deals.forEach((d, i) => { d.annual = i === n - 1 ? left : Math.round((total * (i === 0 ? 0.55 : 0.3)) / 1000) * 1000; left -= d.annual; });
  return { total, deals };
}

export type NilMood = 'underpaid' | 'fair' | 'happy' | 'none';
/** How a player feels about pay: total earnings (revenue share plus brand deals) against market value. */
export function nilStatus(w: WorldState, p: Player) {
  const value = nilValue(w, p), brands = brandDeals(w, p).total, school = p.nilAnnual ?? 0;
  const total = school + brands, gap = value - total;
  const mood: NilMood = value < 25_000 ? 'none' : total >= value * 1.05 ? 'happy' : total >= value * 0.5 ? 'fair' : 'underpaid';
  return { value, brands, school, total, gap, mood };
}

/** Offer a revenue-share deal to one of your players. Accepted when it brings them near market value. */
export function offerNil(w: WorldState, playerId: string, annual: number, years: number): { ok: boolean; msg: string } {
  const p = w.players[playerId], sid = userSchool(w), c = userCoach(w);
  if (!p || !sid || p.schoolId !== sid) return { ok: false, msg: 'Not on your roster.' };
  const st = nilStatus(w, p);
  const key = `niloffer:${p.id}:${w.season}:${Math.floor(w.day / 7)}`;
  if (w.processed[key]) return { ok: false, msg: `${p.first} ${p.last} already heard an offer this week.` };
  const newTotal = st.brands + annual;
  const want = st.value * (p.morale < 40 ? 0.95 : 0.8);
  const err = canCommit(w, sid, { playerId: p.id, annual, years, kind: 'retention', note: 'NIL revenue share', byCoachId: c.id });
  if (err) return { ok: false, msg: err };
  w.processed[key] = true;
  const counter = () => {
    const ask = Math.max(annual + 5000, Math.round((want - st.brands) * (1 + (p.morale < 40 ? 0.08 : 0)) / 5000) * 5000);
    (w.user.nilCounters ??= {})[p.id] = { annual: ask, years, day: w.day };
    return ask;
  };
  if (newTotal < want && annual < st.school * 1.1 + 5000) return { ok: false, msg: `${p.first} ${p.last}'s agent says it's not enough (total pay ${fmt(newTotal)} vs market value ~${fmt(st.value)}). Counter: ${fmt(counter())} a year.` };
  if (newTotal < want && new Rng(seedRng(key)).next() > newTotal / want) return { ok: false, msg: `${p.first} ${p.last} turned it down. The agent's counter: ${fmt(counter())} a year for ${years} season${years > 1 ? 's' : ''}.` };
  if (w.user.nilCounters) delete w.user.nilCounters[p.id];
  endCommitmentsFor(w, p.id, sid, 'replaced by new NIL deal');
  commit(w, sid, { playerId: p.id, annual, years, kind: 'retention', note: 'NIL revenue share', byCoachId: c.id });
  p.morale = clamp(p.morale + (newTotal >= st.value ? 15 : 8), 0, 100);
  p.dissatisfaction = Math.max(0, p.dissatisfaction - 25);
  return { ok: true, msg: `${p.first} ${p.last} signed: ${fmt(annual)} a year for ${years} season${years > 1 ? 's' : ''}.` };
}

declare module './types' { interface UserCareer { nilCounters?: Record<string, { annual: number; years: number; day: number }> } }
/** Accept the agent's counter-offer (good for a week). */
export function acceptCounter(w: WorldState, playerId: string): { ok: boolean; msg: string } {
  const ct = w.user.nilCounters?.[playerId]; const p = w.players[playerId]; const sid = userSchool(w), c = userCoach(w);
  if (!ct || !p || !sid || p.schoolId !== sid) return { ok: false, msg: 'There is no counter-offer on the table.' };
  if (w.day - ct.day > 7) { delete w.user.nilCounters![playerId]; return { ok: false, msg: 'The counter-offer expired.' }; }
  const err = canCommit(w, sid, { playerId: p.id, annual: ct.annual, years: ct.years, kind: 'retention', note: 'NIL revenue share', byCoachId: c.id });
  if (err) return { ok: false, msg: err };
  delete w.user.nilCounters![playerId];
  endCommitmentsFor(w, p.id, sid, 'replaced by new NIL deal');
  commit(w, sid, { playerId: p.id, annual: ct.annual, years: ct.years, kind: 'retention', note: 'NIL revenue share', byCoachId: c.id });
  p.morale = clamp(p.morale + 12, 0, 100); p.dissatisfaction = Math.max(0, p.dissatisfaction - 25);
  return { ok: true, msg: `Deal done: ${p.first} ${p.last} signs for ${fmt(ct.annual)} a year.` };
}

/** Head coach hosts a collective fundraiser (once a month): grows the NIL market from donor enthusiasm and winning. */
export function collectiveEvent(w: WorldState): { ok: boolean; msg: string } {
  const sid = userSchool(w), c = userCoach(w);
  if (!sid || c.job?.role !== 'HC') return { ok: false, msg: 'Only the head coach can headline a collective event.' };
  const key = `collective:${w.season}:${Math.floor(w.day / 30)}`;
  if (w.processed[key]) return { ok: false, msg: 'You already worked the donor circuit this month.' };
  w.processed[key] = true;
  const f = w.programs[sid].finances;
  const rng = new Rng(seedRng(key + sid));
  const gain = Math.round(clamp((f.donorEnthusiasm - 30) / 15 + (c.attrs.recruiting - 50) / 15 + rng.float(-1, 2), 0, 6));
  f.nilMarket = clamp(f.nilMarket + gain, 5, 99);
  f.donorEnthusiasm = clamp(f.donorEnthusiasm + 1, 5, 98);
  if (gain >= 4) addNews(w, 'nil', `${w.schools[sid].name}'s collective has a big night: donors rally behind Coach ${c.last}.`, [sid], [c.id]);
  return { ok: true, msg: gain ? `The fundraiser raised the collective's strength by ${gain} (now ${Math.round(f.nilMarket)}). Brand deals for your players grow with it.` : 'A quiet night: donors want to see more wins first.' };
}

/** Weekly: underpaid starters lose morale; well-paid ones gain a little. */
export function nilWeekly(w: WorldState) {
  const sid = userSchool(w);
  for (const p of Object.values(w.players)) {
    if (!p.schoolId || p.schoolId !== sid) continue; // the user's roster is where it's visible and actionable
    const st = nilStatus(w, p);
    if (st.mood === 'underpaid' && st.value > 60_000) p.morale = clamp(p.morale - 2, 0, 100);
    else if (st.mood === 'happy') p.morale = clamp(p.morale + 1, 0, 100);
  }
}

const fmt = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
