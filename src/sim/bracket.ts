// Single-elimination brackets of any size (4, 8, 12, 16, 24 ...), seeded straight with byes to the top seeds.
// Used for the CFP and the FCS playoffs, by the sim (to create the next games) and by the UI (to draw them).
// Games are found by the two teams in them, so brackets created before this module still resolve.
import type { GameRef, WorldState } from './types';
import type { Ruleset } from '../data/ruleset2026';
import { NY6, TITLE_GAME_SITES, semiPair, venueLabel } from '../data/venues';

export type Round = 'R1' | 'R2' | 'QF' | 'SF' | 'F';
export const FBS_SIZES = [4, 8, 12, 16, 24] as const;
export const FCS_SIZES = [8, 12, 16, 24, 32] as const;
export const DEFAULT_FBS = 12, DEFAULT_FCS = 24;

declare module './types' {
  interface WorldState { settings?: { fbsPlayoff?: number; fcsPlayoff?: number } }
}

export function fbsPlayoffSize(w: WorldState) { return w.settings?.fbsPlayoff ?? DEFAULT_FBS; }
export function fcsPlayoffSize(w: WorldState) { return w.settings?.fcsPlayoff ?? DEFAULT_FCS; }
/** Auto bids for conference champions by field size (12: the five highest-ranked, as in 2026). */
export function autoBidsFor(size: number) { return size <= 4 ? 0 : size >= 24 ? 10 : 5; }
/** A 24-team field replaces conference title games. */
export function confTitleGames(w: WorldState) { return fbsPlayoffSize(w) < 24; }

export function setPlayoffSize(w: WorldState, sub: 'FBS' | 'FCS', n: number) {
  const ok = (sub === 'FBS' ? FBS_SIZES : FCS_SIZES) as readonly number[];
  if (!ok.includes(n)) return { ok: false, msg: 'That size is not offered.' };
  w.settings = { ...(w.settings ?? {}), [sub === 'FBS' ? 'fbsPlayoff' : 'fcsPlayoff']: n };
  const set = sub === 'FBS' ? !!w.postseason.cfp : !!w.postseason.fcs;
  return { ok: true, msg: `${sub} playoff set to ${n} teams${set ? '; this season\'s field is already set, so it starts next season' : ''}.` };
}

export function bracketSize(n: number) { let p = 2; while (p < n) p *= 2; return p; }
/** Standard seed order top to bottom: every block holds its best seed first, 1 and 2 meet only in the final. */
export function bracketOrder(p: number) { let o = [1]; while (o.length < p) { const n = o.length * 2; o = o.flatMap((s) => [s, n + 1 - s]); } return o; }
export function roundOf(group: number, p: number): Round {
  if (group === p) return 'F';
  if (group * 2 === p) return 'SF';
  if (group * 4 === p) return 'QF';
  if (group * 8 === p && p >= 32) return 'R2';
  return 'R1';
}
export const ROUND_TITLE: Record<Round, string> = { R1: 'First round', R2: 'Second round', QF: 'Quarterfinals', SF: 'Semifinals', F: 'Championship' };

export interface Side { id?: string; label: string; from?: BMatch }
export interface BMatch { round: Round; a: Side; b: Side; minSeed: number; game?: GameRef; seeds: number[] }
export interface BracketTree { rounds: { round: Round; matches: BMatch[] }[]; champion?: string }

const win = (g: GameRef) => (g.result!.home > g.result!.away ? g.homeId : g.awayId);

export function bracketTree(w: WorldState, seeds: string[], gameIds: string[] = []): BracketTree {
  const n = seeds.length, p = bracketSize(n), order = bracketOrder(p);
  const games = gameIds.map((id) => w.games[id]).filter(Boolean);
  const find = (a: string, b: string) => games.find((g) => (g.homeId === a && g.awayId === b) || (g.homeId === b && g.awayId === a));
  const levels = new Map<number, BMatch[]>();
  type Res = { empty?: boolean; id?: string; label: string; seeds: number[]; from?: BMatch };
  const resolve = (lo: number, size: number): Res => {
    if (size === 1) { const s = order[lo]; return s <= n ? { id: seeds[s - 1], label: `#${s}`, seeds: [s] } : { empty: true, label: '', seeds: [] }; }
    const L = resolve(lo, size / 2), R = resolve(lo + size / 2, size / 2);
    if (L.empty) return R;
    if (R.empty) return L;
    const all = [...L.seeds, ...R.seeds].sort((x, y) => x - y);
    const m: BMatch = { round: roundOf(size, p), a: { id: L.id, label: L.label, from: L.from }, b: { id: R.id, label: R.label, from: R.from }, minSeed: all[0], seeds: all };
    if (L.id && R.id) m.game = find(L.id, R.id);
    (levels.get(size) ?? levels.set(size, []).get(size)!).push(m);
    const done = m.game?.status === 'final' && m.game.result;
    return { id: done ? win(m.game!) : undefined, label: all.length <= 2 ? `W ${all.join('/')}` : 'Winner', seeds: all, from: m };
  };
  const top = resolve(0, p);
  const rounds = [...levels.keys()].sort((a, b) => a - b).map((k) => ({ round: levels.get(k)![0].round, matches: levels.get(k)! }));
  return { rounds, champion: top.id };
}

export interface SiteInfo { name: string; day: number; neutral: boolean; site?: string; label: string }

/** Where and when each CFP game is played, by round and position (best remaining seed first). */
export function cfpSite(r: Ruleset, season: number, size: number, round: Round, i: number): SiteInfo {
  const p = bracketSize(size);
  const r1Days = r.cfpSites?.r1Days ?? [r.cfp.firstRoundDay];
  const qf = r.cfpSites?.qf ?? ['Sugar Bowl', 'Rose Bowl', 'Orange Bowl', 'Cotton Bowl'].map((name) => ({ name, day: r.cfp.qfDay }));
  const sf = r.cfpSites?.sf ?? [{ name: 'Fiesta Bowl', day: r.cfp.sfDay }, { name: 'Peach Bowl', day: r.cfp.sfDay }];
  const bowl = (name: string, day: number, what: string): SiteInfo => ({ name: `${name} (CFP ${what})`, day, neutral: true, site: venueLabel(NY6[name]), label: name });
  if (round === 'F') return { name: 'CFP National Championship', day: r.cfp.finalDay, neutral: true, site: venueLabel(TITLE_GAME_SITES[season]), label: 'National Championship' };
  if (round === 'SF') {
    if (p === 4) { const pair = semiPair(season); return bowl(pair[i % 2], r.cfp.qfDay, 'Semifinal'); }
    return bowl(sf[i % sf.length].name, sf[i % sf.length].day, 'Semifinal');
  }
  if (round === 'QF') return bowl(qf[i % qf.length].name, qf[i % qf.length].day, 'Quarterfinal');
  const days = round === 'R1' && p >= 32 ? r1Days.map((d) => d - 7) : r1Days;
  return { name: round === 'R2' ? 'CFP Second Round' : 'CFP First Round', day: days[i % days.length], neutral: false, label: round === 'R2' ? 'Second round' : 'First round' };
}

export function fcsSite(r: Ruleset, round: Round): SiteInfo {
  const f = r.fcsPlayoffs;
  const t: Record<Round, [string, number]> = { R1: ['FCS Playoffs First Round', f.r1Day], R2: ['FCS Playoffs Second Round', f.r2Day], QF: ['FCS Quarterfinal', f.qfDay], SF: ['FCS Semifinal', f.sfDay], F: ['FCS National Championship', f.finalDay] };
  return { name: t[round][0], day: t[round][1], neutral: round === 'F', label: ROUND_TITLE[round] };
}

/** Create every game whose two teams are now known. Returns the champion once the final is played. */
export function advanceBracket(w: WorldState, seeds: string[], gameIds: string[], site: (round: Round, i: number) => SiteInfo,
  add: (g: Omit<GameRef, 'id' | 'season' | 'status' | 'week'>) => GameRef, kind: 'cfp' | 'fcs-playoff'): string | undefined {
  const t = bracketTree(w, seeds, gameIds);
  const seedOf = (id: string) => seeds.indexOf(id);
  for (const rd of t.rounds) {
    const ordered = [...rd.matches].sort((a, b) => a.minSeed - b.minSeed);
    ordered.forEach((m, i) => {
      if (m.game || !m.a.id || !m.b.id) return;
      const s = site(rd.round, i);
      const [h, a] = seedOf(m.a.id) <= seedOf(m.b.id) ? [m.a.id, m.b.id] : [m.b.id, m.a.id];
      const g = add({ day: s.day, homeId: h, awayId: a, neutral: s.neutral, kind, confGame: false, name: s.name, round: rd.round, site: s.site });
      gameIds.push(g.id);
    });
  }
  return t.champion;
}
