import type { Player, Pos, Ratings, RatingKey, SeasonStats, Prospect } from './types';
import { Rng, clamp } from './rng';
import { firstName, lastName, hometownFor } from './names';

export const POS_WEIGHTS: Record<Pos, Partial<Record<RatingKey, number>>> = {
  QB: { tha: 0.32, thp: 0.18, iq: 0.25, spd: 0.1, agi: 0.05, car: 0.1 },
  RB: { car: 0.25, spd: 0.25, agi: 0.2, str: 0.12, cth: 0.1, iq: 0.08 },
  WR: { rte: 0.27, cth: 0.27, spd: 0.26, agi: 0.12, iq: 0.08 },
  TE: { cth: 0.25, rbk: 0.25, rte: 0.15, str: 0.15, spd: 0.1, iq: 0.1 },
  OL: { rbk: 0.35, pbk: 0.35, str: 0.2, iq: 0.1 },
  DL: { prs: 0.32, rsd: 0.32, str: 0.2, agi: 0.08, spd: 0.08 },
  LB: { rsd: 0.22, tak: 0.25, cov: 0.15, spd: 0.15, iq: 0.15, prs: 0.08 },
  CB: { cov: 0.42, spd: 0.3, agi: 0.13, iq: 0.1, tak: 0.05 },
  S: { cov: 0.32, tak: 0.25, spd: 0.2, iq: 0.15, agi: 0.08 },
  K: { kpw: 0.5, kac: 0.5 },
  P: { kpw: 0.55, kac: 0.45 },
};
export const ALL_KEYS: RatingKey[] = ['spd', 'str', 'agi', 'iq', 'thp', 'tha', 'car', 'cth', 'rte', 'pbk', 'rbk', 'prs', 'rsd', 'tak', 'cov', 'kpw', 'kac'];

export function overall(r: Ratings, pos: Pos): number {
  const w = POS_WEIGHTS[pos];
  let s = 0, t = 0;
  for (const k in w) { const wt = w[k as RatingKey]!; s += r[k as RatingKey] * wt; t += wt; }
  return Math.round(s / t);
}
export const ovr = (p: { r: Ratings; pos: Pos }) => overall(p.r, p.pos);

export const emptyStats = (): SeasonStats => ({
  gp: 0, snapsOff: 0, snapsDef: 0, passAtt: 0, passCmp: 0, passYds: 0, passTd: 0, passInt: 0, sacked: 0,
  rushAtt: 0, rushYds: 0, rushTd: 0, fumLost: 0, rec: 0, recYds: 0, recTd: 0, tgt: 0,
  tkl: 0, sacks: 0, ints: 0, pbu: 0, ff: 0, fgm: 0, fga: 0, xpm: 0, xpa: 0, punts: 0, puntYds: 0,
});

/** Generate ratings around a target overall for a position. Off-position skills stay low. */
export function genRatings(rng: Rng, pos: Pos, target: number): Ratings {
  const r = {} as Ratings;
  const w = POS_WEIGHTS[pos];
  for (const k of ALL_KEYS) {
    const relevant = w[k] !== undefined;
    const base = relevant ? target : athleticBase(k, pos, target);
    r[k] = Math.round(clamp(rng.normal(base, relevant ? 6 : 7), 15, 99));
  }
  // nudge to target overall
  const diff = target - overall(r, pos);
  for (const k in w) r[k as RatingKey] = Math.round(clamp(r[k as RatingKey] + diff, 15, 99));
  return r;
}
function athleticBase(k: RatingKey, pos: Pos, target: number): number {
  const physical: RatingKey[] = ['spd', 'str', 'agi', 'iq'];
  if (physical.includes(k)) {
    if (k === 'str') return ['OL', 'DL', 'TE'].includes(pos) ? target : ['K', 'P', 'CB', 'WR'].includes(pos) ? 40 : 55;
    if (k === 'spd') return ['OL', 'DL'].includes(pos) ? 45 : ['K', 'P'].includes(pos) ? 35 : target - 5;
    return target - 10;
  }
  if (k === 'tak' && ['DL', 'LB', 'S', 'CB'].includes(pos)) return target - 8;
  if (k === 'cth' && ['RB', 'TE'].includes(pos)) return target - 15;
  if (k === 'car' && ['WR', 'QB'].includes(pos)) return target - 20;
  return 25;
}

let nextPid = 0;
export function setPidCounter(n: number) { nextPid = n; }
export function getPidCounter() { return nextPid; }

export function makePlayer(rng: Rng, pos: Pos, target: number, year: number, schoolId: string | null, state: string): Player {
  const id = `p${(nextPid++).toString(36)}`;
  const pot = Math.round(clamp(target + rng.normal(8 - year * 2, 7), 35, 99));
  const redshirted = year > 1 && rng.chance(0.35);
  return {
    id, first: firstName(rng), last: lastName(rng), pos, schoolId, state, hometown: hometownFor(rng, state), generated: true,
    year, eligUsed: Math.max(0, year - 1 - (redshirted ? 1 : 0)), redshirtUsed: redshirted, gamesThisSeason: 0,
    r: genRatings(rng, pos, target), pot,
    durability: Math.round(clamp(rng.normal(75, 10), 40, 99)), fatigue: 0, morale: Math.round(clamp(rng.normal(70, 10), 30, 99)),
    leadership: Math.round(clamp(rng.normal(50 + year * 5, 15), 10, 99)), academics: Math.round(clamp(rng.normal(70, 12), 30, 99)),
    injury: null, familiarity: Math.round(clamp(30 + year * 15 + rng.normal(0, 8), 10, 95)), work: Math.round(clamp(rng.normal(68, 12), 30, 99)),
    stars: target >= 75 ? 4 : target >= 62 ? 3 : 2, dissatisfaction: 0, portal: 'none', promises: [],
    stats: emptyStats(), career: [], history: [], nilAnnual: 0,
  };
}

export function prospectToPlayer(pr: Prospect, schoolId: string): Player {
  return {
    id: pr.id, first: pr.first, last: pr.last, pos: pr.pos, schoolId, state: pr.state, hometown: pr.hometown, generated: true,
    year: 1, eligUsed: pr.kind === 'JUCO' ? 2 : 0, redshirtUsed: false, gamesThisSeason: 0, r: { ...pr.r }, pot: pr.pot,
    durability: 75, fatigue: 0, morale: 75, leadership: 40, academics: pr.academics, injury: null, familiarity: 20, work: 65,
    stars: pr.stars, dissatisfaction: 0, portal: 'none', promises: pr.promises.filter((p) => p.schoolId === schoolId).map((p) => p.promiseId),
    stats: emptyStats(), career: [], history: [`Signed with ${schoolId} out of ${pr.hs} (${pr.stars}★)`], nilAnnual: 0,
  };
}

export const fullName = (p: { first: string; last: string }) => `${p.first} ${p.last}`;
export const classLabel = (p: Player) => (p.redshirtUsed ? 'RS ' : '') + (['FR', 'SO', 'JR', 'SR', 'GR'][Math.min(4, p.eligUsed)] ?? 'GR');
