// Betting lines and expert picks for any game, in all three sports.
// Pure helpers: callers pass the home team's win chance and a points/runs total.

export type LineSport = 'fb' | 'hoops' | 'base';
export interface GameLine {
  /** favorite's id (null for a pick'em) */
  fav: string | null;
  /** points the favorite gives (baseball: the 1.5 run line) */
  spread: number;
  total: number;
  ml: Record<string, number>;
  /** home team's win chance used to set the line */
  pHome: number;
}
export interface Pick { who: string; role: string; team: string; guest?: boolean; note?: string }

export const hash01 = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };

/** Inverse of the standard normal CDF (Abramowitz & Stegun 26.2.23, error < 0.0005). */
function probit(p: number) {
  const x = Math.min(0.995, Math.max(0.005, p)), lo = x < 0.5 ? x : 1 - x;
  const t = Math.sqrt(-2 * Math.log(lo));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  return x < 0.5 ? -z : z;
}
/** American odds with a small book margin. */
export function moneyline(p: number) {
  const q = Math.min(0.985, Math.max(0.015, p * 1.024));
  const raw = q >= 0.5 ? (-100 * q) / (1 - q) : (100 * (1 - q)) / q;
  const r = Math.abs(raw) >= 1000 ? 50 : Math.abs(raw) >= 300 ? 10 : 5;
  const v = Math.round(raw / r) * r;
  return Math.abs(v) < 110 ? -110 : v; // near a pick'em both sides are -110
}
const SD: Record<LineSport, number> = { fb: 14, hoops: 11, base: 3.6 };
export function makeLine(sport: LineSport, home: string, away: string, pHome: number, total: number): GameLine {
  const margin = SD[sport] * probit(pHome);
  const half = Math.round(Math.abs(margin) * 2) / 2;
  const fav = sport === 'base' ? (pHome >= 0.5 ? home : away) : half < 0.5 ? null : margin > 0 ? home : away;
  const t = Math.round(total * 2) / 2;
  return { fav, spread: sport === 'base' ? 1.5 : half, total: sport === 'fb' || sport === 'hoops' ? Math.floor(t) + 0.5 : t, ml: { [home]: moneyline(pHome), [away]: moneyline(1 - pHome) }, pHome };
}
export const mlText = (v: number) => (v > 0 ? `+${v}` : `${v}`);
export function spreadText(l: GameLine, abbr: (id: string) => string, sport: LineSport) {
  if (!l.fav) return "Pick'em";
  return `${abbr(l.fav)} -${l.spread}${sport === 'base' ? ' (run line)' : ''}`;
}

/** Expert panel. Each expert leans on the numbers plus their own read; a home crowd's guest picker almost always takes the home team. */
export function expertPicks(key: string, home: string, away: string, pHome: number, panel: { who: string; role: string }[], guest?: { who: string; role: string }): Pick[] {
  const out: Pick[] = panel.map((x, i) => {
    const lean = x.role === 'Stats model' ? 0 : (hash01(`${key}:${x.who}`) - 0.5) * 0.42 + (i % 3 === 2 ? -0.06 * Math.sign(pHome - 0.5) : 0); // one in three likes an upset
    const team = pHome + lean >= 0.5 ? home : away;
    return { ...x, team };
  });
  if (guest) out.push({ ...guest, team: hash01(`${key}:guest`) < 0.9 ? home : away, guest: true, note: 'The crowd behind the set erupts.' });
  return out;
}
/** Share of the panel that picked against `team` (0..1). */
export const pickedAgainst = (picks: Pick[], team: string) => (picks.length ? picks.filter((p) => p.team !== team).length / picks.length : 0);

const FIRST = ['Reggie', 'Colleen', 'Darnell', 'Marisol', 'Buck', 'Anika', 'Trey', 'Lorraine', 'Mack', 'Yvette', 'Desmond', 'Kit', 'Wade', 'Talia', 'Booker', 'Greta'];
const LAST = ['Pettibone', 'Navarro', 'Kincaid', 'Oyelaran', 'Stroud', 'Haverford', 'McCready', 'Jessup', 'Albright', 'Okonkwo', 'Fairbanks', 'Ruiz', 'Lockhart', 'Pembrook', 'Sato', 'Whitcomb'];
export const nameAt = (seed: string, k: string) => `${FIRST[Math.floor(hash01(`${seed}:${k}:f`) * FIRST.length)]} ${LAST[Math.floor(hash01(`${seed}:${k}:l`) * LAST.length)]}`;
/** Distinct names for a panel (no shared first or last names). */
export function panelNames(seed: string, keys: string[]) {
  const usedF = new Set<string>(), usedL = new Set<string>();
  return keys.map((k) => {
    let f = Math.floor(hash01(`${seed}:${k}:f`) * FIRST.length), l = Math.floor(hash01(`${seed}:${k}:l`) * LAST.length);
    while (usedF.has(FIRST[f])) f = (f + 1) % FIRST.length;
    while (usedL.has(LAST[l])) l = (l + 1) % LAST.length;
    usedF.add(FIRST[f]); usedL.add(LAST[l]);
    return `${FIRST[f]} ${LAST[l]}`;
  });
}

/** Basketball and baseball: line from the Elo ratings, and a studio panel. */
export function sportLine(sport: 'hoops' | 'base', seed: string, gameId: string, home: string, away: string, eloH: number, eloA: number, neutral: boolean) {
  const hfa = neutral ? 0 : sport === 'hoops' ? 90 : 35;
  const p = 1 / (1 + 10 ** ((eloA - eloH - hfa) / 400));
  const j = hash01(`${seed}:${gameId}:total`) - 0.5;
  const total = sport === 'hoops' ? 142 + j * 18 + ((eloH + eloA) / 2 - 1500) / 25 : 11.5 + j * 4;
  const n = panelNames(`${seed}:${sport}`, ['1', '2', '3']);
  const panel = sport === 'hoops'
    ? [{ who: n[0], role: 'Studio host' }, { who: n[1], role: 'Former point guard' }, { who: n[2], role: 'Bracket analyst' }, { who: 'Hardwood Index', role: 'Stats model' }]
    : [{ who: n[0], role: 'National writer' }, { who: n[1], role: 'Former pitcher' }, { who: n[2], role: 'Former head coach' }, { who: 'Diamond Index', role: 'Stats model' }];
  return { line: makeLine(sport, home, away, p, total), picks: expertPicks(`${seed}:${gameId}`, home, away, p, panel), panel: sport === 'hoops' ? 'Hoops Desk' : 'Diamond Report' };
}
