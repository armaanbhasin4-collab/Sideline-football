// Read-only summaries for the dashboard screens: unit talent, league leaders, recent ranked results.
import type { GameRef, Pos, SeasonStats, WorldState } from '../sim/types';
import { ovr } from '../sim/players';
import { STARTERS } from '../sim/engine/context';

const OFF: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'], DEF: Pos[] = ['DL', 'LB', 'CB', 'S'];
/** Average rating of a unit's starters on the depth chart. */
export function unitTalent(w: WorldState, id: string, unit: 'offense' | 'defense') {
  const pr = w.programs[id];
  let sum = 0, n = 0;
  for (const pos of unit === 'offense' ? OFF : DEF) {
    const ids = (pr.depth[pos] ?? []).filter((x) => w.players[x]).slice(0, STARTERS[pos]);
    for (const x of ids) { sum += ovr(w.players[x]); n++; }
  }
  return n ? Math.round(sum / n) : 0;
}

/** Letter grade for a 0-100 rating, as scouts write it. */
export function grade(v: number) {
  const t: [number, string][] = [[90, 'A+'], [85, 'A'], [80, 'A-'], [76, 'B+'], [72, 'B'], [68, 'B-'], [64, 'C+'], [60, 'C'], [56, 'C-'], [50, 'D'], [0, 'F']];
  return t.find(([k]) => v >= k)![1];
}
export const gradeClass = (g: string) => (g[0] === 'A' ? 'ga' : g[0] === 'B' ? 'gb' : g[0] === 'C' ? 'gc' : 'gd');

export interface LeaderCat { key: string; label: string; stat: keyof SeasonStats; fmt?: (s: SeasonStats) => string }
export const LEADER_CATS: LeaderCat[] = [
  { key: 'pass', label: 'Passing yards', stat: 'passYds', fmt: (s) => `${s.passTd} TD · ${s.passInt} INT` },
  { key: 'rush', label: 'Rushing yards', stat: 'rushYds', fmt: (s) => `${s.rushTd} TD · ${s.rushAtt ? (s.rushYds / s.rushAtt).toFixed(1) : '0.0'} avg` },
  { key: 'rec', label: 'Receiving yards', stat: 'recYds', fmt: (s) => `${s.rec} rec · ${s.recTd} TD` },
  { key: 'tkl', label: 'Tackles', stat: 'tkl', fmt: (s) => `${s.sacks} sacks · ${s.ints} INT` },
  { key: 'sacks', label: 'Sacks', stat: 'sacks', fmt: (s) => `${s.tkl} tackles` },
];
/** Top players in a stat for one subdivision (or nationally with 'all'). */
export function leaders(w: WorldState, stat: keyof SeasonStats, sub: 'FBS' | 'FCS' | 'all' = 'FBS', n = 5) {
  const out: { id: string; v: number }[] = [];
  for (const p of Object.values(w.players)) {
    if (!p.schoolId || !p.stats.gp) continue;
    if (sub !== 'all' && w.schools[p.schoolId]?.subdivision !== sub) continue;
    const v = p.stats[stat];
    if (v > 0 && (out.length < n || v > out[out.length - 1].v)) { out.push({ id: p.id, v }); out.sort((a, b) => b.v - a.v); if (out.length > n) out.pop(); }
  }
  return out;
}

/** Final scores from the most recent week that involved a ranked team. */
export function recentRanked(w: WorldState, sub: 'fbs' | 'fcs' = 'fbs', n = 12) {
  const top = w.rankings[sub].slice(0, 25);
  const set = new Set(top);
  const done = Object.values(w.games).filter((g) => g.season === w.season && g.status === 'final' && (set.has(g.homeId) || set.has(g.awayId)));
  if (!done.length) return { week: 0, games: [] as GameRef[] };
  const lastDay = Math.max(...done.map((g) => g.day));
  const week = done.find((g) => g.day === lastDay)!.week;
  const games = done.filter((g) => g.week === week && lastDay - g.day < 7)
    .sort((a, b) => Math.min(rk(top, a.homeId), rk(top, a.awayId)) - Math.min(rk(top, b.homeId), rk(top, b.awayId))).slice(0, n);
  return { week, games };
}
const rk = (top: string[], id: string) => { const i = top.indexOf(id); return i < 0 ? 99 : i; };

/** Development trait, as staff would describe it: driven by ceiling and work ethic. */
export function devTrait(p: { pot: number; work: number }) {
  if (p.pot >= 88 && p.work >= 70) return { label: 'Elite', cls: 'dt-elite' };
  if (p.pot >= 80 || (p.pot >= 75 && p.work >= 80)) return { label: 'Star', cls: 'dt-star' };
  if (p.pot >= 70 || p.work >= 80) return { label: 'Impact', cls: 'dt-impact' };
  return { label: 'Normal', cls: 'dt-normal' };
}
/** Your own staff's read of a player's ceiling: close to the truth, with a little noise. */
export function potRead(p: { id: string; pot: number }, blur = 4) { return grade(potCeiling(p, blur)); }
/** The staff's estimate of the OVR a player reaches if every rating is developed to the max. */
export function potCeiling(p: { id: string; pot: number }, blur = 4) {
  let h = 0; for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.round(p.pot + ((((h >>> 0) % 1000) / 1000) * 2 - 1) * blur);
}
