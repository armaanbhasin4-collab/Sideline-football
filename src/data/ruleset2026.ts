import { BOWLS_2026, type BowlDef } from './bowls2026';
// Versioned season ruleset. Every save pins a ruleset id; later rulesets never silently change a career.
// confidence: 'verified' = checked against a cited source on the verification date;
// 'reported' = widely reported but not checked against a primary document; 'estimate' = simulation value.
export interface Ruleset {
  id: string; season: number; verifiedOn: string;
  sources: { url: string; covers: string; confidence: 'verified' | 'reported' | 'estimate' }[];
  calendar: { week1Day: number; regularWeeksFBS: number; regularWeeksFCS: number; confChampWeek: number; ivyFirstWeek: number };
  games: { fbsGames: number; fcsGames: number; ivyGames: number };
  overtime: { startYardLine: number; mustGoForTwoFromPeriod: number; twoPointShootoutFromPeriod: number };
  clock: { quarterSeconds: number; timeoutsPerHalf: number; firstDownClockStopsOnlyLast2Min: boolean; twoMinuteTimeout: boolean };
  kickoff: { spot: number; touchbackTo: number; fairCatchInside25To25: boolean };
  eligibility: { seasons: number; redshirtGameLimit: number };
  roster: { fbsLimitOptIn: number; fcsTypical: number; fcsScholarshipEquivalencies: number; confidence: string };
  cfp: { teams: number; autoConfChamps: number; byes: number; straightSeeding: boolean; firstRoundDay: number; qfDay: number; sfDay: number; finalDay: number; note: string };
  fcsPlayoffs: { teams: number; seeds: number; r1Day: number; r2Day: number; qfDay: number; sfDay: number; finalDay: number; celebrationBowlDay: number };
  recruiting: { earlySigningDay: number; nationalSigningDay: number; officialVisitsPerProspect: number; contactPeriods: [number, number][] };
  portal: { windows: [number, number][]; note: string };
  finance: { revShareCapPerInstitution: number; capConfidence: string; footballShareTypical: number; thirdPartyClearinghouse: string };
  bowlMinWins: number;
  /** Non-CFP bowls with tie-ins (2026.2+). Older rulesets pair bowl teams by ranking. */
  bowls?: BowlDef[];
  /** CFP host bowls and their days (2026.2+). */
  cfpSites?: { r1Days: number[]; qf: { name: string; day: number }[]; sf: { name: string; day: number }[] };
}

// Day numbering: day 0 = Jan 1 of the ruleset's season year. 2026-08-29 (Week 1 Saturday) = day 240.
export const dayOf = (year: number, month: number, day: number, base = 2026) => {
  const d = Date.UTC(year, month - 1, day), b = Date.UTC(base, 0, 1);
  return Math.round((d - b) / 86400000);
};
export const dateLabel = (dayIdx: number, base = 2026) => {
  const d = new Date(Date.UTC(base, 0, 1) + dayIdx * 86400000);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

const RULESET_2026_BASE: Ruleset = {
  id: 'ncaa-d1-football-2026.1', season: 2026, verifiedOn: '2026-12-08',
  sources: [
    { url: 'https://collegefootballplayoff.com/news/2026/1/23/2627-format', covers: 'CFP keeps 12-team format for 2026-27; title game Jan 25, 2027 (Las Vegas)', confidence: 'verified' },
    { url: 'https://www.ncaa.com/news/football/article/2026-11-10/college-football-playoff-expand-24-teams-2027-28-season', covers: 'CFP expands to 24 teams beginning 2027-28 (NOT applied to this ruleset)', confidence: 'reported' },
    { url: 'https://frontofficesports.com/article/most-power-conference-sports-wont-see-revenue-sharing-dollars/', covers: 'Revenue-sharing cap ~ $21.3M for 2026-27 (all sports, opt-in institutions)', confidence: 'reported' },
    { url: 'https://www.collegesportscommission.org/resources/rules-policies/', covers: 'CSC oversight of institutional compensation, third-party NIL clearinghouse, roster limits', confidence: 'reported' },
    { url: 'https://ivyleague.com/sports/2017/7/28/information-psa-index.aspx', covers: 'Ivy: no athletic scholarships, need-based aid, standard admissions', confidence: 'verified' },
    { url: 'https://ivyleague.com/news/2025/11/23/football-two-bid-ivy-harvard-and-yale-headed-to-fcs-postseason.aspx', covers: 'Ivy League participates in FCS playoffs beginning 2025', confidence: 'verified' },
    { url: 'n/a', covers: 'Overtime: possessions from the 25; 2-pt try required from 2nd OT; alternating 2-pt attempts from 3rd OT (NCAA rule since 2021)', confidence: 'reported' },
    { url: 'n/a', covers: 'Calendar days, bowl lineup, portal window (single January window), recruiting days', confidence: 'estimate' },
  ],
  calendar: { week1Day: dayOf(2026, 8, 29), regularWeeksFBS: 14, regularWeeksFCS: 13, confChampWeek: 15, ivyFirstWeek: 3 },
  games: { fbsGames: 12, fcsGames: 11, ivyGames: 10 },
  overtime: { startYardLine: 75, mustGoForTwoFromPeriod: 2, twoPointShootoutFromPeriod: 3 },
  clock: { quarterSeconds: 900, timeoutsPerHalf: 3, firstDownClockStopsOnlyLast2Min: true, twoMinuteTimeout: false },
  kickoff: { spot: 35, touchbackTo: 25, fairCatchInside25To25: true },
  eligibility: { seasons: 4, redshirtGameLimit: 4 },
  roster: { fbsLimitOptIn: 105, fcsTypical: 100, fcsScholarshipEquivalencies: 63, confidence: 'reported (House settlement roster limit 105 for opt-in schools); FCS equivalency 63 traditional' },
  cfp: { teams: 12, autoConfChamps: 5, byes: 4, straightSeeding: true, firstRoundDay: dayOf(2026, 12, 19), qfDay: dayOf(2027, 1, 1), sfDay: dayOf(2027, 1, 9), finalDay: dayOf(2027, 1, 25), note: 'Five highest-ranked conference champions + seven at-large; seeded by ranking; top four seeds receive byes.' },
  fcsPlayoffs: { teams: 24, seeds: 8, r1Day: dayOf(2026, 11, 28), r2Day: dayOf(2026, 12, 5), qfDay: dayOf(2026, 12, 12), sfDay: dayOf(2026, 12, 19), finalDay: dayOf(2027, 1, 4), celebrationBowlDay: dayOf(2026, 12, 12) },
  recruiting: { earlySigningDay: dayOf(2026, 12, 2), nationalSigningDay: dayOf(2027, 2, 3), officialVisitsPerProspect: 5, contactPeriods: [[dayOf(2026, 1, 1), dayOf(2027, 2, 3)]] },
  portal: { windows: [[dayOf(2027, 1, 2), dayOf(2027, 1, 16)]], note: 'Single January window (estimate of current NCAA calendar).' },
  finance: { revShareCapPerInstitution: 21_300_000, capConfidence: 'reported', footballShareTypical: 0.75, thirdPartyClearinghouse: 'NIL Go (CSC) — third-party deals over threshold require review' },
  bowlMinWins: 6,
};

/** 2026.2: real 2026-27 bowl tie-ins and CFP host bowls/dates. New careers use this; 2026.1 saves keep their rules. */
export const RULESET_2026_1 = RULESET_2026_BASE;
export const RULESET_2026: Ruleset = {
  ...RULESET_2026_BASE,
  id: 'ncaa-d1-football-2026.2',
  sources: [
    ...RULESET_2026_BASE.sources.filter((x) => !x.covers.startsWith('Calendar days')),
    { url: 'https://collegefootballplayoff.com/news/2026/2/3/2627-2728-bowls.aspx', covers: 'CFP 2026-27: Fiesta quarterfinal Dec 30; Cotton, Rose, Peach quarterfinals Jan 1; Orange semifinal Jan 14; Sugar semifinal Jan 15; first round Dec 18-19 at campus sites', confidence: 'reported' },
    { url: 'https://fansided.com/ncaaf/college-football-bowl-tie-ins-for-2026-27-after-cfp-uncertainty-delays-new-conference-connections', covers: 'Non-CFP bowls keep their 2025 conference tie-ins for 2026-27; LA Bowl folded', confidence: 'reported' },
    { url: 'https://collegefootballnews.com/college-football/college-football-bowl-ties-affiliations-conference-2026-2027', covers: '2026-27 conference bowl affiliations (used to flag conflicts)', confidence: 'reported' },
    { url: 'https://espnpressroom.com/press-release/espn-events-announces-17-game-college-football-bowl-schedule-for-2026-27-season/', covers: 'Bowl season opens Dec 12 (Celebration Bowl); Salute to Veterans Bowl Dec 15', confidence: 'reported' },
    { url: 'n/a', covers: 'Most individual bowl dates, bowl pecking order, some Group of Five opponent slots, CFP quarterfinal seed-to-bowl assignment, portal window, recruiting days', confidence: 'estimate' },
  ],
  cfp: { ...RULESET_2026_BASE.cfp, firstRoundDay: dayOf(2026, 12, 18), qfDay: dayOf(2027, 1, 1), sfDay: dayOf(2027, 1, 14) },
  cfpSites: {
    r1Days: [dayOf(2026, 12, 18), dayOf(2026, 12, 18), dayOf(2026, 12, 19), dayOf(2026, 12, 19)],
    qf: [{ name: 'Rose Bowl', day: dayOf(2027, 1, 1) }, { name: 'Peach Bowl', day: dayOf(2027, 1, 1) }, { name: 'Cotton Bowl', day: dayOf(2027, 1, 1) }, { name: 'Fiesta Bowl', day: dayOf(2026, 12, 30) }],
    sf: [{ name: 'Orange Bowl', day: dayOf(2027, 1, 14) }, { name: 'Sugar Bowl', day: dayOf(2027, 1, 15) }],
  },
  bowls: BOWLS_2026,
};

export const RULESETS: Record<string, Ruleset> = { [RULESET_2026_1.id]: RULESET_2026_1, [RULESET_2026.id]: RULESET_2026 };

/** Shift a ruleset to a later season (alternate-history future seasons reuse the pinned rules, days offset by year). */
export function rulesetForSeason(base: Ruleset, season: number): Ruleset {
  const yearOffset = season - base.season;
  if (yearOffset === 0) return base;
  const shift = (d: number) => d + Math.round(yearOffset * 364); // keep Saturdays aligned (52 weeks)
  const c = structuredClone(base);
  c.season = season;
  c.calendar.week1Day = shift(base.calendar.week1Day);
  for (const k of ['firstRoundDay', 'qfDay', 'sfDay', 'finalDay'] as const) c.cfp[k] = shift(base.cfp[k]);
  for (const k of ['r1Day', 'r2Day', 'qfDay', 'sfDay', 'finalDay', 'celebrationBowlDay'] as const) c.fcsPlayoffs[k] = shift(base.fcsPlayoffs[k]);
  c.recruiting.earlySigningDay = shift(base.recruiting.earlySigningDay);
  c.recruiting.nationalSigningDay = shift(base.recruiting.nationalSigningDay);
  c.portal.windows = base.portal.windows.map(([a, b]) => [shift(a), shift(b)] as [number, number]);
  if (base.bowls) c.bowls = base.bowls.map((b) => ({ ...b, day: shift(b.day) }));
  if (base.cfpSites) c.cfpSites = { r1Days: base.cfpSites.r1Days.map(shift), qf: base.cfpSites.qf.map((x) => ({ ...x, day: shift(x.day) })), sf: base.cfpSites.sf.map((x) => ({ ...x, day: shift(x.day) })) };
  return c;
}
