// Conference tournament formats and sites. Values marked est are carried over from the most recent
// announced year or are typical for the league; the rest come from conference announcements (see README).
import type { SportId } from './types';

export type CTFormat =
  /** standard bracket: the top seeds get byes until the field is a power of two */
  | 'se'
  /** top four seeds double byes, seeds 5-8 single byes (9-18 teams; past 16 the lowest seeds add an opening round) */
  | 'ladder'
  /** stepladder: seeds 1-2 straight to the semifinals, 3-4 to the quarterfinals (8 to 10 teams) */
  | 'step'
  /** one four-team double-elimination bracket */
  | 'de4'
  /** same bracket, every game hosted by the higher seed */
  | 'campus'
  /** four-team double-elimination pools, pool winners meet in a single-elimination finish */
  | 'pools';

export interface CTSpec {
  /** teams in the field; 'all' takes every member */
  n: number | 'all';
  fmt: CTFormat;
  venue?: string;
  city?: string;
  /** day of the final relative to the default final (hoops: Selection Sunday; baseball: the Sunday before selection) */
  fin?: number;
  /** days between rounds counted back from the final, if not one round a day (index 0 = first round) */
  offsets?: number[];
  est?: boolean;
}

/** Fallbacks by tier. */
export function defaultSpec(sport: SportId, tier: string, members: number): CTSpec {
  if (sport === 'hoops') {
    if (tier === 'power' || tier === 'high') return { n: Math.min(members, 12), fmt: 'se', fin: -1, est: true };
    if (tier === 'mid') return { n: Math.min(members, 10), fmt: 'se', fin: -5, est: true };
    return { n: Math.min(members, 8), fmt: 'campus', fin: -7, est: true };
  }
  if (members >= 8 && (tier === 'power' || tier === 'high' || tier === 'mid')) return { n: 8, fmt: 'pools', est: true };
  return { n: Math.min(members, members >= 6 ? 6 : 4), fmt: members >= 6 ? 'se' : 'campus', est: true };
}

// Basketball: final day relative to Selection Sunday (Mar 14, 2027).
// Baseball: final day relative to the Sunday before selection (May 30, 2027).
export const CT_SPECS: Record<SportId, Record<string, CTSpec>> = {
  hoops: {
    sec: { n: 16, fmt: 'ladder', venue: 'Bridgestone Arena', city: 'Nashville', fin: 0 },
    acc: { n: 15, fmt: 'ladder', venue: 'First Horizon Coliseum', city: 'Greensboro', fin: -1 },
    b1g: { n: 18, fmt: 'ladder', venue: 'Gainbridge Fieldhouse', city: 'Indianapolis', fin: 0, est: true },
    big12: { n: 16, fmt: 'ladder', venue: 'T-Mobile Center', city: 'Kansas City', fin: -1 },
    bigeast: { n: 11, fmt: 'se', venue: 'Madison Square Garden', city: 'New York', fin: -1, est: true },
    pac12: { n: 9, fmt: 'step', venue: 'MGM Grand Garden Arena', city: 'Las Vegas', fin: -1 },
    mw: { n: 10, fmt: 'se', venue: 'Thomas & Mack Center', city: 'Las Vegas', fin: -1 },
    wcc: { n: 10, fmt: 'step', venue: 'Orleans Arena', city: 'Las Vegas', fin: -5, est: true },
    a10: { n: 14, fmt: 'ladder', venue: 'Barclays Center', city: 'Brooklyn', fin: 0, est: true },
    aac: { n: 10, fmt: 'step', venue: 'Yuengling Center', city: 'Tampa', fin: 0, est: true },
    mvc: { n: 11, fmt: 'se', venue: 'Enterprise Center', city: 'St. Louis', fin: -7, est: true },
    sbc: { n: 14, fmt: 'ladder', venue: 'Pensacola Bay Center', city: 'Pensacola', fin: -6, offsets: [6, 4, 2, 1, 0], est: true },
    cusa: { n: 10, fmt: 'se', venue: 'Propst Arena', city: 'Huntsville', fin: -1, est: true },
    mac: { n: 8, fmt: 'step', venue: 'Rocket Arena', city: 'Cleveland', fin: -1 },
    bigwest: { n: 8, fmt: 'step', venue: "Lee's Family Forum", city: 'Henderson, Nev.', fin: -1, est: true },
  },
  base: {
    sec: { n: 16, fmt: 'ladder', venue: 'Hoover Metropolitan Stadium', city: 'Hoover, Ala.', offsets: [5, 4, 3, 1, 0] },
    acc: { n: 16, fmt: 'ladder', venue: 'Durham Bulls Athletic Park', city: 'Durham, N.C.', offsets: [5, 4, 3, 1, 0] },
    big12: { n: 12, fmt: 'se', venue: 'Surprise Stadium', city: 'Surprise, Ariz.', fin: -1, offsets: [4, 2, 1, 0], est: true },
    b1g: { n: 12, fmt: 'se', venue: 'Charles Schwab Field', city: 'Omaha', offsets: [4, 2, 1, 0], est: true },
    pac12: { n: 7, fmt: 'se', venue: 'Goss Stadium', city: 'Corvallis, Ore.', offsets: [3, 2, 0], est: true },
    sbc: { n: 8, fmt: 'pools', venue: 'Riverwalk Stadium', city: 'Montgomery, Ala.', fin: -1, est: true },
    aac: { n: 8, fmt: 'pools', venue: 'BayCare Ballpark', city: 'Clearwater, Fla.', est: true },
    cusa: { n: 8, fmt: 'pools', est: true },
    bigeast: { n: 4, fmt: 'de4', venue: 'Prasco Park', city: 'Mason, Ohio', fin: -3, est: true },
    bigwest: { n: 4, fmt: 'de4', venue: 'ONT Field', city: 'Ontario, Calif.', est: true },
    mvc: { n: 6, fmt: 'se', venue: 'Curtis Granderson Stadium', city: 'Chicago', fin: -1, est: true },
    wcc: { n: 6, fmt: 'se', est: true },
    mw: { n: 6, fmt: 'se', fin: 0, est: true },
    southland: { n: 6, fmt: 'campus', est: true },
    asun: { n: 8, fmt: 'pools', venue: 'JetBlue Park', city: 'Fort Myers, Fla.', fin: -1 },
    a10: { n: 6, fmt: 'se', est: true },
  },
};

export function ctSpec(sport: SportId, confId: string, tier: string, members: number): CTSpec {
  return CT_SPECS[sport][confId] ?? defaultSpec(sport, tier, members);
}
