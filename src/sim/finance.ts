// Institutional athlete compensation (revenue sharing) vs. third-party NIL. Only institutional
// commitments are spendable; third-party NIL is a market signal that coaches cannot command.
import type { Commitment, Unit, WorldState } from './types';
import { Rng, clamp } from './rng';
import { nextId, userCoach } from './world';
import { unitOfPos } from './types';

export const footballAllocation = (w: WorldState, sid: string) => {
  const f = w.programs[sid].finances;
  return f.participatesRevShare ? Math.round(f.athleteCompPool * f.footballShare) + (f.boosterPool ?? 0) : 0; // booster reserve (optional, user-raised) sits on top
};
export function committed(w: WorldState, sid: string, unit: Unit | 'all', season = w.season) {
  return w.programs[sid].finances.commitments.filter((c) => c.active && c.startSeason <= season && c.endSeason >= season && (unit === 'all' || c.unit === unit)).reduce((a, c) => a + c.annual, 0);
}
/** Allocation a coach may direct for their unit (coordinators) or the whole program (HC). */
export function unitAllocation(w: WorldState, sid: string, unit: Unit) {
  const total = footballAllocation(w, sid);
  const share = w.programs[sid].finances as any;
  const extra = (share.extraAlloc?.[unit] ?? 0) as number;
  const base = unit === 'offense' ? 0.42 : unit === 'defense' ? 0.4 : 0.03;
  return Math.round(total * (base + extra));
}
/** Peak obligations over the current and next four seasons: multi-year and next-year (recruit) deals all count. */
export function committedPeak(w: WorldState, sid: string, unit: Unit | 'all') {
  let m = 0; for (let s = w.season; s <= w.season + 4; s++) m = Math.max(m, committed(w, sid, unit, s)); return m;
}
export function available(w: WorldState, sid: string, unit: Unit) { return unitAllocation(w, sid, unit) - committedPeak(w, sid, unit); }

export interface CommitReq { playerId: string; annual: number; years: number; kind: Commitment['kind']; note: string; byCoachId: string }
export function canCommit(w: WorldState, sid: string, req: CommitReq): string | null {
  const pr = w.programs[sid];
  if (!pr.finances.participatesRevShare) return `${w.schools[sid].name} does not make institutional athlete payments${w.schools[sid].aid === 'need-based' ? ' (Ivy League: need-based aid only)' : ''}.`;
  const p = w.players[req.playerId] ?? w.prospects[req.playerId];
  if (!p) return 'Unknown player.';
  const unit = unitOfPos(p.pos);
  const coach = w.coaches[req.byCoachId];
  if (!coach?.job || coach.job.schoolId !== sid) return 'Not employed by this school.';
  const a = coach.job.authority;
  const allowed = a.budget || (unit === 'offense' && a.offenseRecruit) || (unit === 'defense' && a.defenseRecruit);
  if (!allowed) return `Your role cannot commit funds for ${unit} players.`;
  if (req.annual <= 0 || req.years < 1 || req.years > 4) return 'Invalid amount or term.';
  const avail = a.budget ? footballAllocation(w, sid) - committedPeak(w, sid, 'all') : available(w, sid, unit);
  if (req.annual > avail) return `Exceeds available ${a.budget ? 'football' : unit} allocation ($${Math.max(0, avail).toLocaleString()} left).`;
  return null;
}
export function commit(w: WorldState, sid: string, req: CommitReq): Commitment {
  const p = w.players[req.playerId] ?? w.prospects[req.playerId]!;
  const c: Commitment = {
    id: nextId(w, 'k'), playerId: req.playerId, schoolId: sid, annual: Math.round(req.annual), startSeason: w.season + (req.kind === 'recruit' ? 1 : 0), endSeason: w.season + req.years - (req.kind === 'recruit' ? 0 : 1),
    unit: unitOfPos(p.pos), approvedBy: req.byCoachId, kind: req.kind, note: req.note, active: true,
  };
  w.programs[sid].finances.commitments.push(c);
  if (w.players[req.playerId]) w.players[req.playerId].nilAnnual = c.annual;
  return c;
}
export function endCommitmentsFor(w: WorldState, playerId: string, sid: string, reason: string) {
  for (const c of w.programs[sid].finances.commitments) if (c.playerId === playerId && c.active) { c.active = false; c.note += ` — ended: ${reason}`; }
}
export function expireCommitments(w: WorldState) {
  for (const pr of Object.values(w.programs)) {
    for (const c of pr.finances.commitments) {
      if (c.active && c.endSeason <= w.season) c.active = false;
      if (c.active && !w.players[c.playerId] && !w.prospects[c.playerId]) c.active = false;
    }
    pr.finances.commitments = pr.finances.commitments.filter((c) => c.active || c.endSeason >= w.season - 1);
  }
}
export function offseasonFinances(w: WorldState, rng: Rng) {
  for (const pr of Object.values(w.programs)) {
    const last = pr.history[pr.history.length - 1];
    if (!last) continue;
    const wp = last.w / Math.max(1, last.w + last.l);
    const f = pr.finances;
    f.donorEnthusiasm = Math.round(clamp(f.donorEnthusiasm * 0.8 + wp * 100 * 0.2 + rng.normal(0, 3), 5, 98));
    f.nilMarket = Math.round(clamp(f.nilMarket * 0.85 + (pr.prestige * 0.6 + wp * 40) * 0.15, 5, 99));
    // bounded budget growth with donor enthusiasm
    f.recruitingBudget = Math.round(f.recruitingBudget * clamp(1 + (f.donorEnthusiasm - 50) / 1000, 0.97, 1.04));
    f.operating = Math.round(f.operating * clamp(1 + (f.donorEnthusiasm - 50) / 1500, 0.98, 1.03));
    if (f.participatesRevShare) f.athleteCompPool = Math.round(f.athleteCompPool * 1.04); // cap built-in growth (estimate)
  }
}
/** Third-party NIL interest for a player: an uncertain range, never spendable by the school. */
export function nilEstimate(w: WorldState, playerId: string): [number, number] {
  const p = w.players[playerId]; if (!p?.schoolId) return [0, 0];
  const m = w.programs[p.schoolId].finances.nilMarket;
  const base = (p.stats.passYds + p.stats.rushYds + p.stats.recYds) * 8 + p.stats.sacks * 4000 + p.stats.ints * 5000 + (p.stars >= 4 ? 30_000 : 0);
  const v = base * (m / 60);
  return [Math.round(v * 0.4 / 1000) * 1000, Math.round(v * 1.3 / 1000) * 1000];
}
/** Coordinator asks the head coach for extra unit allocation. */
export function requestSupport(w: WorldState, rng: Rng): string {
  const u = userCoach(w);
  if (!u.job || (u.job.role !== 'OC' && u.job.role !== 'DC')) return 'Only coordinators request support from the head coach.';
  const key = `support:${w.season}:${Math.floor(w.day / 30)}`;
  if (w.processed[key]) return 'You already asked this month.';
  w.processed[key] = true;
  const sid = u.job.schoolId, unit: Unit = u.job.role === 'OC' ? 'offense' : 'defense';
  const hc = w.programs[sid].staff.HC;
  const rel = hc ? (u.relationships[hc] ?? 0) : 0;
  const p = clamp(0.35 + (u.lastEval?.score ?? 50) / 200 + rel / 200, 0.05, 0.9);
  if (rng.chance(p)) {
    const f = w.programs[sid].finances as any;
    f.extraAlloc = f.extraAlloc ?? {}; f.extraAlloc[unit] = (f.extraAlloc[unit] ?? 0) + 0.04;
    w.user.recruitHours += 2;
    return `Head coach approved: +4% of the football allocation and +2 recruiting hours/week for the ${unit}.`;
  }
  if (hc) u.relationships[hc] = rel - 3;
  return 'Head coach declined — resources are committed elsewhere right now.';
}
