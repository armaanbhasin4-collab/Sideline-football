// Player and recruit generation for the basketball and baseball careers.
import { Rng, clamp } from '../sim/rng';
import { firstName, lastName } from '../sim/names';
import type { SPlayer, SportId, Ratings, Recruit } from './types';
import { HOOPS_KEYS, hoopsOvr } from './hoops/engine';
import { BAT_KEYS, PIT_KEYS, PITCHES, baseOvr, type PitchType } from './base/engine';

const STATES = ['TX', 'CA', 'FL', 'GA', 'NC', 'IL', 'NY', 'OH', 'PA', 'IN', 'TN', 'VA', 'LA', 'AL', 'MD', 'NJ', 'MI', 'AZ', 'WA', 'MO', 'SC', 'KY', 'MS', 'OK', 'MN', 'WI', 'CO', 'MA', 'OR', 'AR'];

/** Hoops roster template: 13 scholarships. Baseball: 14 pitchers + 16 position players. */
export const HOOPS_TEMPLATE = ['PG', 'PG', 'PG', 'SG', 'SG', 'SG', 'SF', 'SF', 'SF', 'PF', 'PF', 'C', 'C'];
export const BASE_TEMPLATE = ['SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP', 'C', 'C', '1B', '1B', '2B', '2B', '3B', 'SS', 'SS', 'LF', 'CF', 'CF', 'RF', 'RF', 'DH', '3B'];

const HOOPS_EMPH: Record<string, Partial<Record<string, number>>> = {
  PG: { hnd: 12, pas: 12, sht3: 4, stl: 4, pdef: 3, iq: 4, reb: -14, blk: -18, ins: -8, idef: -10 },
  SG: { sht3: 9, mid: 6, hnd: 4, pdef: 3, reb: -10, blk: -15, idef: -8, ins: -4 },
  SF: { ath: 5, mid: 2, pdef: 3, blk: -6 },
  PF: { ins: 5, reb: 6, idef: 4, blk: 3, hnd: -9, pas: -6, sht3: -6, pdef: -3 },
  C: { ins: 7, reb: 9, idef: 8, blk: 8, hnd: -16, pas: -9, sht3: -16, mid: -6, pdef: -7, stl: -6, ft: -6 },
};
const HT: Record<string, [number, number]> = { PG: [72, 76], SG: [75, 78], SF: [77, 80], PF: [79, 82], C: [81, 85] };
const BASE_EMPH: Record<string, Partial<Record<string, number>>> = {
  C: { fld: 4, arm: 5, spd: -12, pow: 1 }, '1B': { pow: 8, con: 2, spd: -8, fld: -4, arm: -6 }, '2B': { fld: 6, spd: 4, pow: -6 },
  '3B': { arm: 7, pow: 4, spd: -3 }, SS: { fld: 9, arm: 6, spd: 5, pow: -5 }, LF: { pow: 4, con: 2, arm: -4 }, CF: { spd: 12, fld: 7, pow: -2 },
  RF: { arm: 8, pow: 5 }, DH: { pow: 10, con: 4, fld: -16, arm: -10, spd: -8 },
};

/** Average rating for a program of this prestige (5..99). */
export const qualityFor = (prestige: number) => 49 + prestige * 0.22;
const YEAR_BUMP = [0, -6, -2, 2, 5, 6];

export function ovrOf(sport: SportId, p: { pos: string; r: Ratings }) { return sport === 'hoops' ? hoopsOvr(p.pos, p.r) : baseOvr(p.pos, p.r); }

export function genRatings(sport: SportId, pos: string, q: number, rng: Rng): Ratings {
  const r: Ratings = {};
  if (sport === 'hoops') {
    const e = HOOPS_EMPH[pos] ?? {};
    for (const k of HOOPS_KEYS) r[k] = Math.round(clamp(q + (e[k] ?? 0) + rng.normal(0, 7), 20, 99));
    return r;
  }
  if (pos === 'SP' || pos === 'RP') {
    for (const k of PIT_KEYS) r[k] = Math.round(clamp(q + rng.normal(0, 7) + (k === 'sta' ? (pos === 'SP' ? 8 : -12) : k === 'velo' && pos === 'RP' ? 3 : 0), 20, 99));
    const n = pos === 'SP' ? rng.int(3, 4) : rng.int(2, 3);
    const extras = rng.shuffle(['SL', 'CB', 'CH', 'CT'] as PitchType[]).slice(0, n - 1);
    for (const t of PITCHES) r[t] = 0;
    r.FB = Math.round(clamp(q + rng.normal(2, 7), 25, 99));
    for (const t of extras) r[t] = Math.round(clamp(q + rng.normal(-1, 9), 25, 99));
    // pitchers hit too (rarely matters with the DH)
    for (const k of BAT_KEYS) r[k] = Math.round(clamp(q - 25 + rng.normal(0, 6), 15, 60));
    return r;
  }
  const e = BASE_EMPH[pos] ?? {};
  for (const k of BAT_KEYS) r[k] = Math.round(clamp(q + (e[k] ?? 0) + rng.normal(0, 7), 20, 99));
  return r;
}

let seq = 0;
export function newId(prefix: string, rng: Rng) { seq++; return `${prefix}${rng.int(0, 1e9).toString(36)}${seq.toString(36)}`; }

function bio(sport: SportId, pos: string, rng: Rng) {
  const o: Partial<SPlayer> = {};
  if (sport === 'hoops') { const [a, b] = HT[pos] ?? [76, 80]; const h = rng.int(a, b); o.height = `${Math.floor(h / 12)}'${h % 12}"`; }
  else {
    o.throws = pos === 'SP' || pos === 'RP' ? (rng.chance(0.3) ? 'L' : 'R') : ['C', '2B', '3B', 'SS'].includes(pos) ? 'R' : rng.chance(0.2) ? 'L' : 'R';
    o.bats = rng.chance(0.08) ? 'S' : o.throws === 'L' || rng.chance(0.3) ? 'L' : 'R';
  }
  return o;
}

export function genPlayer(sport: SportId, pos: string, prestige: number, year: number, schoolId: string | null, rng: Rng): SPlayer {
  const q = qualityFor(prestige) + YEAR_BUMP[year] + rng.normal(0, 4);
  const r = genRatings(sport, pos, q, rng);
  const o = ovrOf(sport, { pos, r });
  const growth = Math.max(0, Math.round(rng.normal(4 - year, 3) * (5 - Math.min(4, year)) * 0.9));
  const stars = clamp(Math.round((q - 40) / 9), 1, 5);
  return { id: newId('p', rng), first: firstName(rng), last: lastName(rng), pos, year, r, pot: clamp(o + growth, o, 99), schoolId, stars, state: rng.pick(STATES), stats: {}, career: [], history: [], ...bio(sport, pos, rng) };
}

export function genRecruit(sport: SportId, rng: Rng): Recruit {
  const stars = rng.weighted([5, 4, 3, 2], [1, 7, 30, 62]);
  const pos = rng.pick(sport === 'hoops' ? HOOPS_TEMPLATE : BASE_TEMPLATE);
  const q = 34 + stars * 7 + rng.normal(0, 4);
  const r = genRatings(sport, pos, q, rng);
  const o = ovrOf(sport, { pos, r });
  return { id: newId('r', rng), first: firstName(rng), last: lastName(rng), pos, stars, state: rng.pick(STATES), r, pot: clamp(Math.round(o + 4 + stars * 2 + rng.normal(0, 4)), o + 2, 97), interest: {}, committed: null, ...bio(sport, pos, rng) } as Recruit;
}

export function genRoster(sport: SportId, prestige: number, schoolId: string, rng: Rng): SPlayer[] {
  const tpl = sport === 'hoops' ? HOOPS_TEMPLATE : BASE_TEMPLATE;
  return tpl.map((pos) => genPlayer(sport, pos, prestige, rng.weighted([1, 2, 3, 4], [27, 26, 24, 23]), schoolId, rng));
}
