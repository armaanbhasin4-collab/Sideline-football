// Snapshot of a team for one game. Stored inside the live game so a midgame save resumes exactly.
import type { Pos, Ratings, WorldState, RatingKey } from '../types';
import { OFF_SCHEMES, DEF_SCHEMES } from './playbook';
import { skill } from '../skills';

export const STARTERS: Record<Pos, number> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 };
export const ROTATE: Partial<Record<Pos, number>> = { DL: 3, RB: 1, WR: 2, LB: 1, CB: 1 };

export interface CtxPlayer { id: string; pos: Pos; r: Ratings; name: string; dur: number }
export interface GameTeamCtx {
  id: string; name: string; abbr: string; color: string; color2: string;
  offScheme: string; defScheme: string;
  depth: Record<Pos, string[]>; // ordered available players (injured removed)
  pl: Record<string, CtxPlayer>;
  prepO: number; prepD: number; famO: number; famD: number; installO: number; installD: number;
  emphO: string[]; emphD: string[];
  rotation: Partial<Record<Pos, number>>; // 0..1 how much backups rotate in
  conditioning: number; // 0..1
  tacticsO: number; tacticsD: number; tacticsHC: number; aggressiveness: number;
  stCoach?: number; // special teams coordinator teaching (kick/punt coverage and returns)
  plan?: { run: number; aggr: number; blitz: number };
  homeBoost: number; form?: number; crowd?: number; comms?: import('./noise').Comms; tendencies: Record<string, number>; // season offensive tendencies (scouting)
}

export function buildCtx(w: WorldState, schoolId: string, home: boolean): GameTeamCtx {
  const s = w.schools[schoolId], pr = w.programs[schoolId];
  const depth = {} as Record<Pos, string[]>;
  const pl: Record<string, CtxPlayer> = {};
  for (const pos of Object.keys(STARTERS) as Pos[]) {
    const ids = (pr.depth[pos] ?? []).filter((id) => { const p = w.players[id]; return p && p.schoolId === schoolId && !p.injury; });
    depth[pos] = ids;
    for (const id of ids) { const p = w.players[id]; pl[id] = { id, pos: p.pos, r: fatigueAdj(p.r, p.fatigue), name: `${p.first[0]}. ${p.last}`, dur: p.durability }; }
  }
  const coach = (id: string | null) => (id ? w.coaches[id] : null);
  const hc = coach(pr.staff.HC), oc = coach(pr.staff.OC) ?? hc, dc = coach(pr.staff.DC) ?? hc;
  const po = pr.practice.offense, pd = pr.practice.defense;
  const conditioning = Math.min(1, ((po.alloc.conditioning + pd.alloc.conditioning) / 2) / 25);
  return {
    id: schoolId, name: s.name, abbr: s.abbr, color: s.colors[0], color2: s.colors[1],
    offScheme: pr.offScheme, defScheme: pr.defScheme, depth, pl,
    prepO: pr.prep.offense.prep, prepD: pr.prep.defense.prep, famO: pr.prep.offense.familiarity, famD: pr.prep.defense.familiarity,
    installO: pr.prep.offense.installed, installD: pr.prep.defense.installed,
    emphO: [...po.emphasis], emphD: [...pd.emphasis],
    rotation: { DL: 0.4, RB: 0.3, WR: 0.25, LB: 0.15, CB: 0.1, ...(pr.rotation ?? {}) },
    conditioning: Math.min(1, conditioning + 0.04 * skill(hc, 'physical')),
    tacticsO: (oc?.attrs.tactics ?? 50) + 2 * skill(oc, 'offense'), tacticsD: (dc?.attrs.tactics ?? 50) + 2 * skill(dc, 'defense'), tacticsHC: hc?.attrs.tactics ?? 50,
    stCoach: coach(pr.staff.ST)?.attrs.teaching ?? 40,
    aggressiveness: (hc ? 0.35 + (hc.attrs.adaptability - 50) / 200 : 0.35) + (pr.gameplan?.aggr ?? 0) * 0.1,
    plan: pr.gameplan ? { run: pr.gameplan.run, aggr: pr.gameplan.aggr, blitz: pr.gameplan.blitz } : undefined,
    homeBoost: home ? 1 : 0, tendencies: { ...pr.tendencies },
  };
}
function fatigueAdj(r: Ratings, fatigue: number): Ratings {
  if (fatigue < 20) return { ...r };
  const f = 1 - (fatigue - 20) / 400;
  const o = { ...r };
  for (const k of ['spd', 'agi', 'str'] as RatingKey[]) o[k] = Math.round(o[k] * f);
  return o;
}

export interface UnitAgg {
  qb: Ratings; rb: Ratings; wr: Ratings; te: Ratings; ol: Ratings; dl: Ratings; lb: Ratings; cb: Ratings; s: Ratings; k: Ratings; p: Ratings;
}
const ZERO = (): Ratings => ({ spd: 30, str: 30, agi: 30, iq: 30, thp: 30, tha: 30, car: 30, cth: 30, rte: 30, pbk: 30, rbk: 30, prs: 30, rsd: 30, tak: 30, cov: 30, kpw: 30, kac: 30 });

/** Average ratings of the players on the field for a position group, blending in rotation backups. */
export function groupRatings(ctx: GameTeamCtx, pos: Pos): Ratings {
  const ids = ctx.depth[pos];
  const n = STARTERS[pos];
  if (!ids.length) return ZERO();
  const starters = ids.slice(0, n), backups = ids.slice(n, n + (ROTATE[pos] ?? 0));
  const rot = backups.length ? (ctx.rotation[pos] ?? 0) * 0.35 : 0;
  const avg = (list: string[]) => {
    const o = ZERO();
    if (!list.length) return o;
    for (const k of Object.keys(o) as RatingKey[]) o[k] = list.reduce((a, id) => a + ctx.pl[id].r[k], 0) / list.length;
    return o;
  };
  const a = avg(starters);
  // missing starters (thin depth) drag the group down
  if (starters.length < n) for (const k of Object.keys(a) as RatingKey[]) a[k] = (a[k] * starters.length + 30 * (n - starters.length)) / n;
  if (!rot) return a;
  const b = avg(backups);
  for (const k of Object.keys(a) as RatingKey[]) a[k] = a[k] * (1 - rot) + b[k] * rot;
  return a;
}
const AGG = new WeakMap<GameTeamCtx, UnitAgg>();
const FIT = new WeakMap<GameTeamCtx, { offense: number; defense: number }>();
/** Clears cached unit ratings (call after substitutions/injuries in a live game). */
export function invalidateCtx(ctx: GameTeamCtx) { AGG.delete(ctx); FIT.delete(ctx); }
export function aggregate(ctx: GameTeamCtx): UnitAgg {
  let a = AGG.get(ctx);
  if (!a) { a = computeAggregate(ctx); AGG.set(ctx, a); }
  return a;
}
function computeAggregate(ctx: GameTeamCtx): UnitAgg {
  return {
    qb: groupRatings(ctx, 'QB'), rb: groupRatings(ctx, 'RB'), wr: groupRatings(ctx, 'WR'), te: groupRatings(ctx, 'TE'), ol: groupRatings(ctx, 'OL'),
    dl: groupRatings(ctx, 'DL'), lb: groupRatings(ctx, 'LB'), cb: groupRatings(ctx, 'CB'), s: groupRatings(ctx, 'S'), k: groupRatings(ctx, 'K'), p: groupRatings(ctx, 'P'),
  };
}
/** Scheme fit 0..1: how well the personnel matches what the scheme demands. */
export function schemeFit(ctx: GameTeamCtx, unit: 'offense' | 'defense'): number {
  let f = FIT.get(ctx);
  if (!f) { f = { offense: computeFit(ctx, 'offense'), defense: computeFit(ctx, 'defense') }; FIT.set(ctx, f); }
  return f[unit];
}
function computeFit(ctx: GameTeamCtx, unit: 'offense' | 'defense'): number {
  const sch = unit === 'offense' ? OFF_SCHEMES[ctx.offScheme] : DEF_SCHEMES[ctx.defScheme];
  if (!sch) return 0.5;
  let s = 0, n = 0;
  for (const [pos, keys] of Object.entries(sch.personnel)) {
    const g = groupRatings(ctx, pos as Pos);
    for (const k of keys as RatingKey[]) { s += g[k]; n++; }
  }
  return n ? Math.max(0, Math.min(1, (s / n - 40) / 50)) : 0.5;
}
