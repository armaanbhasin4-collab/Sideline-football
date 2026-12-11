// Deeper scouting: what film and evaluation reveal beyond stars and rankings. Each level unlocks at a
// scouting-confidence threshold (Scout film raises it): senior-season stats, then measurables and
// other positions he could play, then the staff's verdict on whether he's a gem or a bust.
import type { Pos, Prospect, RatingKey, WorldState } from './types';
import { overall } from './players';
import { clamp } from './rng';

export const SCOUT_LEVELS = [{ acc: 35, label: 'Senior film' }, { acc: 55, label: 'Evaluation' }, { acc: 75, label: 'Full report' }];
export const scoutLevel = (acc: number) => SCOUT_LEVELS.filter((l) => acc >= l.acc).length;

function h(s: string) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967296; }

/** Senior-season high school (or JUCO) stats, driven by his real ratings plus a little luck. */
export function hsStats(p: Prospect): { label: string; v: string }[] {
  const o = overall(p.r, p.pos), r = p.r, games = 10 + Math.floor(h(p.id + 'g') * 5), luck = 0.8 + h(p.id + 'l') * 0.4;
  const n = (base: number) => Math.round(base * luck);
  const line = (label: string, v: number | string) => ({ label, v: String(v) });
  switch (p.pos) {
    case 'QB': { const att = n(22 * games), pct = clamp(48 + (r.tha - 40) * 0.45, 45, 74); return [line('Comp %', `${pct.toFixed(1)}%`), line('Pass yds', n(att * (5 + r.thp / 25))), line('Pass TD', n(games * (1 + o / 30))), line('INT', Math.max(1, Math.round(games * (1.3 - r.iq / 90)))), line('Rush yds', n(games * (r.spd - 30) * 0.9))]; }
    case 'RB': return [line('Carries', n(games * 19)), line('Rush yds', n(games * (60 + (r.spd + r.car) / 2.2))), line('YPC', (4 + (r.spd + r.agi) / 60).toFixed(1)), line('Rush TD', n(games * (0.8 + o / 60))), line('Rec', n(games * r.cth / 35))];
    case 'WR': case 'TE': return [line('Rec', n(games * (2 + (r.cth + r.rte) / 40))), line('Rec yds', n(games * (25 + (r.spd + r.cth) / 2.5) * (p.pos === 'TE' ? 0.6 : 1))), line('Rec TD', n(games * (0.4 + o / 90))), line('Long', `${45 + Math.floor(h(p.id + 'lg') * 40)} yd`)];
    case 'OL': return [line('Pancakes', n(games * (2 + r.rbk / 25))), line('Sacks allowed', Math.max(0, Math.round(games * (1.2 - r.pbk / 60)))), line('All-district', o >= 52 ? 'Yes' : 'No')];
    case 'DL': return [line('Tackles', n(games * (3 + r.tak / 25))), line('TFL', n(games * (0.8 + r.prs / 45))), line('Sacks', (games * (0.3 + r.prs / 80) * luck).toFixed(1)), line('Forced fumbles', n(1 + r.str / 35))];
    case 'LB': return [line('Tackles', n(games * (6 + r.tak / 15))), line('TFL', n(games * (0.6 + r.rsd / 70))), line('Sacks', (games * (0.15 + r.prs / 150) * luck).toFixed(1)), line('INT', n(r.cov / 30))];
    case 'CB': case 'S': return [line('Tackles', n(games * (2.5 + r.tak / 30))), line('INT', n(1 + r.cov / 18)), line('PBU', n(games * (0.5 + r.cov / 50))), line('Return TD', Math.floor(h(p.id + 'rt') * (r.spd / 30)))];
    case 'K': return [line('FG', `${n(8 + r.kac / 10)}/${n(12 + r.kac / 10)}`), line('Long', `${30 + Math.round(r.kpw / 2.5)} yd`), line('Touchbacks', `${Math.round(clamp(r.kpw - 15, 10, 80))}%`)];
    case 'P': return [line('Avg', `${(32 + r.kpw / 6).toFixed(1)} yd`), line('Inside 20', n(games * (0.6 + r.kac / 80)))];
  }
}

const ALT: Partial<Record<Pos, Pos[]>> = { QB: ['WR', 'S'], RB: ['WR', 'CB', 'LB'], WR: ['CB', 'RB', 'S'], TE: ['OL', 'DL', 'LB'], OL: ['DL'], DL: ['OL', 'LB'], LB: ['DL', 'S', 'TE', 'RB'], CB: ['S', 'WR'], S: ['CB', 'LB', 'WR'], K: ['P'], P: ['K'] };
/** Positions where he grades within a couple of points of (or above) his listed spot. */
export function otherPositions(p: Prospect): { pos: Pos; ovr: number }[] {
  const base = overall(p.r, p.pos);
  return (ALT[p.pos] ?? []).map((pos) => ({ pos, ovr: overall(p.r, pos) })).filter((x) => x.ovr >= base - 3).sort((a, b) => b.ovr - a.ovr);
}

const KEYS: Record<Pos, RatingKey[]> = {
  QB: ['thp', 'tha', 'iq', 'spd'], RB: ['spd', 'agi', 'car', 'str'], WR: ['spd', 'cth', 'rte', 'agi'], TE: ['cth', 'rbk', 'str', 'spd'], OL: ['pbk', 'rbk', 'str', 'agi'],
  DL: ['prs', 'rsd', 'str', 'tak'], LB: ['tak', 'rsd', 'cov', 'spd'], CB: ['cov', 'spd', 'agi', 'iq'], S: ['cov', 'tak', 'spd', 'iq'], K: ['kpw', 'kac'], P: ['kpw', 'kac'],
};
export const RATING_NAME: Record<RatingKey, string> = { spd: 'Speed', str: 'Strength', agi: 'Agility', iq: 'Football IQ', thp: 'Arm strength', tha: 'Accuracy', car: 'Ball security', cth: 'Hands', rte: 'Route running', pbk: 'Pass block', rbk: 'Run block', prs: 'Pass rush', rsd: 'Run defense', tak: 'Tackling', cov: 'Coverage', kpw: 'Leg power', kac: 'Leg accuracy' };
/** Key traits, blurred by how well the staff knows him. */
export function keyTraits(p: Prospect, acc: number) {
  return KEYS[p.pos].map((k) => { const e = Math.round((h(p.id + k) * 2 - 1) * (100 - acc) / 6); return { k, name: RATING_NAME[k], v: clamp(p.r[k] + e, 1, 99), pm: Math.round((100 - acc) / 6) }; });
}

const benchCache = new Map<string, { m: number[]; sd: number[] }>();
const val = (p: Prospect) => overall(p.r, p.pos) * 0.55 + p.pot * 0.45;
/** Gem or bust: is he better or worse than the stars say, against his star tier in the whole class? */
export function verdict(w: WorldState, p: Prospect): { tag: 'gem' | 'bust' | 'as-rated'; text: string } {
  const key = `${p.classYear}:${Object.keys(w.prospects).length}`;
  let b = benchCache.get(key);
  if (!b) {
    const vs: number[][] = [[], [], [], [], [], []];
    for (const q of Object.values(w.prospects)) if (q.classYear === p.classYear) vs[q.stars].push(val(q));
    const m = vs.map((a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0));
    b = { m, sd: vs.map((a, i) => (a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m[i]) ** 2, 0) / a.length) : 1)) };
    benchCache.set(key, b);
  }
  const z = (val(p) - b.m[p.stars]) / Math.max(0.5, b.sd[p.stars]);
  if (p.stars < 5 && z >= 1.55) return { tag: 'gem', text: `Hidden gem: the tape is well ahead of his ${p.stars}★ rating. He grades among the best ${p.stars}★ players in the class.` };
  if (p.stars > 2 && z <= -1.55) return { tag: 'bust', text: `Bust risk: the hype is ahead of the tape. He grades near the bottom of the ${p.stars}★ players in the class.` };
  return { tag: 'as-rated', text: `About what his ${p.stars}★ rating says.` };
}
