// Head-to-head records kept from the start of the save: school vs school, coach vs school, coach vs coach.
// Shared by football and the basketball/baseball careers.

/** [season, day, score of side A, score of side B, site (0 = A home, 1 = B home, 2 = neutral), game name] */
export type H2HRow = [number, number, number, number, 0 | 1 | 2, string?];
export interface H2HEntry { a: number; b: number; ties?: number; rows: H2HRow[] }
export interface H2HBook {
  /** school pair "x|y" (sorted): side A is x */
  t: Record<string, H2HEntry>;
  /** "coachId|schoolId": side A is the coach's team */
  cs: Record<string, H2HEntry>;
  /** coach pair "c1|c2" (sorted): side A is c1 */
  cc: Record<string, H2HEntry>;
}
const KEEP = 12;
export const emptyBook = (): H2HBook => ({ t: {}, cs: {}, cc: {} });
const push = (map: Record<string, H2HEntry>, key: string, sa: number, sb: number, row: H2HRow) => {
  const e = (map[key] ??= { a: 0, b: 0, rows: [] });
  if (sa > sb) e.a++; else if (sb > sa) e.b++; else e.ties = (e.ties ?? 0) + 1;
  e.rows.push(row); if (e.rows.length > KEEP) e.rows.shift();
};

export interface H2HGame {
  season: number; day: number; home: string; away: string; hs: number; as: number; neutral: boolean; name?: string;
  /** head coaches (and the user's coach if they are an assistant) by side */
  homeCoaches: string[]; awayCoaches: string[];
  /** record coach indexes (games involving the user's school or coach) */
  coachBook: boolean;
}
export function recordH2H(book: H2HBook, g: H2HGame) {
  const [x, y] = g.home < g.away ? [g.home, g.away] : [g.away, g.home];
  const sx = x === g.home ? g.hs : g.as, sy = x === g.home ? g.as : g.hs;
  const site = (homeIsA: boolean): 0 | 1 | 2 => (g.neutral ? 2 : homeIsA ? 0 : 1);
  push(book.t, `${x}|${y}`, sx, sy, [g.season, g.day, sx, sy, site(x === g.home), g.name]);
  if (!g.coachBook) return;
  for (const [mine, theirs, myS, thS, home] of [[g.homeCoaches, g.away, g.hs, g.as, true], [g.awayCoaches, g.home, g.as, g.hs, false]] as [string[], string, number, number, boolean][])
    for (const c of mine) push(book.cs, `${c}|${theirs}`, myS, thS, [g.season, g.day, myS, thS, site(home), g.name]);
  for (const c1 of g.homeCoaches) for (const c2 of g.awayCoaches) {
    const [p, q] = c1 < c2 ? [c1, c2] : [c2, c1];
    const sp = p === c1 ? g.hs : g.as, sq = p === c1 ? g.as : g.hs;
    push(book.cc, `${p}|${q}`, sp, sq, [g.season, g.day, sp, sq, site(p === c1), g.name]);
  }
}

export interface H2HView { w: number; l: number; t: number; rows: { season: number; day: number; mine: number; theirs: number; site: 'home' | 'away' | 'neutral'; name?: string }[]; streak: string }
function view(e: H2HEntry | undefined, flip: boolean): H2HView | null {
  if (!e) return null;
  const rows = e.rows.map(([season, day, a, b, s, name]) => ({ season, day, mine: flip ? b : a, theirs: flip ? a : b, site: (s === 2 ? 'neutral' : (s === 0) !== flip ? 'home' : 'away') as 'home' | 'away' | 'neutral', name })).reverse();
  let n = 0; const first = rows[0] ? Math.sign(rows[0].mine - rows[0].theirs) : 0;
  for (const r of rows) { if (Math.sign(r.mine - r.theirs) === first && first !== 0) n++; else break; }
  return { w: flip ? e.b : e.a, l: flip ? e.a : e.b, t: e.ties ?? 0, rows, streak: first === 0 || !n ? '' : `${first > 0 ? 'W' : 'L'}${n}` };
}
/** School `me` against school `opp`. */
export const teamVsTeam = (book: H2HBook | undefined, me: string, opp: string) => view(book?.t[me < opp ? `${me}|${opp}` : `${opp}|${me}`], me > opp);
/** A coach's record against a school (every job they held during the save). */
export const coachVsSchool = (book: H2HBook | undefined, coach: string, school: string) => view(book?.cs[`${coach}|${school}`], false);
/** Coach `me` against coach `opp`. */
export const coachVsCoach = (book: H2HBook | undefined, me: string, opp: string) => view(book?.cc[me < opp ? `${me}|${opp}` : `${opp}|${me}`], me > opp);
export const recordText = (v: H2HView | null) => (v ? `${v.w}-${v.l}${v.t ? `-${v.t}` : ''}` : '0-0');
