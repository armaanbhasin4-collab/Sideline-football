// Marquee neutral-site games and neutral-site rivalries for all three sports.
// Matchups listed by season are the announced ones; in other seasons the organizers invite
// programs at or above minPrestige (the user's program gets an invitation it can accept).

export interface FbEvent {
  id: string; name: string; venue: string; city: string;
  /** game week in the sim calendar (week 1 = the last Saturday of August) */
  week: number;
  /** games each year (most are one game; some events hold two) */
  games: number;
  minPrestige: number;
  matchups: Record<number, [string, string][]>;
  /** FCS-only events */
  sub?: 'FCS';
  /** a program that always plays in it (its neutral "home" game) */
  host?: string;
}
export interface NeutralRivalry {
  a: string; b: string; name: string; venue: string; city: string;
  /** 'all' every season; 'even'/'odd' only in those seasons; football only */
  years?: 'all' | 'even' | 'odd';
  /** baseball: games of the series played at the neutral site (1 for a single midweek game) */
  games?: number;
  /** basketball/baseball: month and day it is played (season year of the game) */
  date?: [number, number];
  /** football: week it is played (sim calendar) */
  week?: number;
  /** site by season where it moves around */
  venues?: Record<number, [string, string]>;
  /** only these seasons (a series with an end date) */
  seasons?: number[];
  est?: boolean;
}
export interface HoopsEvent {
  id: string; name: string; venue: string; city: string;
  /** month/day of the first day (fall year) */
  date: [number, number];
  /** 'pair': fixed games on one day (doubleheader or one-off); 'mte': bracket over consecutive days */
  kind: 'pair' | 'mte';
  /** teams per year for mte (4 or 8) or games per year for pair */
  size: number;
  minPrestige: number;
  teams: Record<number, string[]>;
  /** standing participants who return every year in rotating pairings (doubleheaders) */
  pool?: string[];
  est?: boolean;
}
export interface BaseEvent {
  id: string; name: string; venue: string; city: string;
  /** which non-conference weekend (0-3) of the season */
  weekend: number;
  /** 3, 4 or 6 teams: each team plays three games against the others over the weekend */
  size: number;
  minPrestige: number;
  teams: Record<number, string[]>;
  est?: boolean;
}

// Football. Seasons are the fall year. Week 1 is the last Saturday of August (Aug 29, 2026; Aug 28, 2027).
export const FB_EVENTS: FbEvent[] = [
  { id: 'aer-lingus', name: 'Aer Lingus College Football Classic', venue: 'Aviva Stadium', city: 'Dublin, Ireland', week: 1, games: 1, minPrestige: 55,
    matchups: { 2026: [['tcu', 'north-carolina']], 2027: [['pittsburgh', 'wisconsin']] } },
  { id: 'meac-swac', name: 'Cricket MEAC/SWAC Challenge', venue: 'Center Parc Stadium', city: 'Atlanta', week: 1, games: 1, minPrestige: 0, sub: 'FCS',
    matchups: { 2026: [['howard', 'alabama-am']], 2027: [['morgan-state', 'alabama-state']] } },
  { id: 'aflac', name: 'Aflac Kickoff Game', venue: 'Mercedes-Benz Stadium', city: 'Atlanta', week: 2, games: 1, minPrestige: 68,
    matchups: { 2026: [['auburn', 'baylor']] } },
  { id: 'vegas', name: 'Vegas Kickoff Classic', venue: 'Allegiant Stadium', city: 'Las Vegas', week: 2, games: 1, minPrestige: 60,
    matchups: { 2026: [], 2027: [['miami', 'utah'], ['north-dakota-state', 'montana-state']], 2028: [['byu', 'oregon-state']], 2030: [['arkansas', 'texas-tech']] } },
  { id: 'texas-kickoff', name: 'Texas Kickoff', venue: 'Reliant Stadium', city: 'Houston', week: 2, games: 1, minPrestige: 60,
    matchups: { 2026: [], 2027: [['lsu', 'houston']] } },
  { id: 'arlington', name: 'AT&T Stadium season opener', venue: 'AT&T Stadium', city: 'Arlington, Texas', week: 2, games: 1, minPrestige: 60,
    matchups: { 2026: [], 2027: [['oklahoma', 'smu']] } },
  { id: 'shamrock', name: 'Shamrock Series', venue: 'Lambeau Field', city: 'Green Bay, Wis.', week: 2, games: 1, minPrestige: 60, host: 'notre-dame',
    matchups: { 2026: [['notre-dame', 'wisconsin']] } },
  { id: 'dukes-mayo', name: "Duke's Mayo Classic", venue: 'Bank of America Stadium', city: 'Charlotte', week: 4, games: 1, minPrestige: 52,
    matchups: { 2026: [['west-virginia', 'virginia']], 2027: [['notre-dame', 'wake-forest']] } },
];
/** Football rivalries at neutral sites: the game moves there whatever week it lands on; conference pairs are kept on the schedule every year. */
export const FB_NEUTRAL: NeutralRivalry[] = [
  { a: 'georgia', b: 'florida', name: 'Florida–Georgia game', venue: 'EverBank Stadium', city: 'Jacksonville', week: 10,
    venues: { 2026: ['Mercedes-Benz Stadium', 'Atlanta'], 2027: ['Raymond James Stadium', 'Tampa'] } },
  { a: 'texas', b: 'oklahoma', name: 'Red River Rivalry', venue: 'Cotton Bowl', city: 'Dallas', week: 7 },
  { a: 'army', b: 'navy', name: 'Army–Navy Game', venue: 'Lincoln Financial Field', city: 'Philadelphia',
    venues: { 2026: ['MetLife Stadium', 'East Rutherford, N.J.'], 2027: ['Lincoln Financial Field', 'Philadelphia'] } },
  { a: 'navy', b: 'notre-dame', name: 'Navy–Notre Dame', venue: 'Gillette Stadium', city: 'Foxborough, Mass.', years: 'even', est: true },
  { a: 'grambling-state', b: 'southern', name: 'Bayou Classic', venue: 'Caesars Superdome', city: 'New Orleans', week: 14 },
  { a: 'grambling-state', b: 'prairie-view-am', name: 'State Fair Classic', venue: 'Cotton Bowl', city: 'Dallas', week: 5 },
  { a: 'alabama-am', b: 'alabama-state', name: 'Magic City Classic', venue: 'Legion Field', city: 'Birmingham', week: 10 },
  { a: 'florida-am', b: 'bethune-cookman', name: 'Florida Classic', venue: 'Camping World Stadium', city: 'Orlando', week: 13 },
  { a: 'arkansas-pine-bluff', b: 'alcorn-state', name: 'Southern Heritage Classic', venue: 'Simmons Bank Liberty Stadium', city: 'Memphis', week: 3 },
];

// Basketball. Seasons are the spring year (2027 = 2026-27); dates are in the fall/winter before.
export const HOOPS_EVENTS: HoopsEvent[] = [
  { id: 'hof-vegas', name: 'Hall of Fame Series', venue: 'T-Mobile Arena', city: 'Las Vegas', date: [11, 2], kind: 'pair', size: 1, minPrestige: 75,
    teams: { 2027: ['purdue', 'gonzaga'] } },
  { id: 'champions', name: 'Champions Classic', venue: 'United Center', city: 'Chicago', date: [11, 10], kind: 'pair', size: 2, minPrestige: 99,
    pool: ['michigan-state', 'duke', 'kansas', 'kentucky'], teams: { 2027: ['michigan-state', 'duke', 'kansas', 'kentucky'] } },
  { id: 'players-era', name: 'Players Era Festival', venue: 'Michelob ULTRA Arena', city: 'Las Vegas', date: [11, 17], kind: 'mte', size: 8, minPrestige: 72,
    teams: { 2027: ['auburn', 'florida', 'houston', 'kansas', 'notre-dame', 'rutgers', 'unlv', 'west-virginia'] }, est: true },
  { id: 'baha-mar', name: 'Baha Mar Championship', venue: 'Baha Mar Convention Center', city: 'Nassau, Bahamas', date: [11, 19], kind: 'mte', size: 4, minPrestige: 60,
    teams: { 2027: ['wisconsin', 'nc-state', 'seton-hall', 'murray-state'] } },
  { id: 'maui', name: 'Maui Invitational', venue: 'Lahaina Civic Center', city: 'Lahaina, Hawaii', date: [11, 23], kind: 'mte', size: 8, minPrestige: 68,
    teams: { 2027: ['arizona', 'byu', 'clemson', 'colorado-state', 'ole-miss', 'providence', 'vcu', 'washington'] } },
  { id: 'atlantis', name: 'Battle 4 Atlantis', venue: 'Imperial Arena', city: 'Paradise Island, Bahamas', date: [11, 25], kind: 'mte', size: 4, minPrestige: 66,
    teams: { 2027: ['wake-forest', 'mississippi-state', 'penn-state', 'memphis'] } },
  { id: 'jimmy-v', name: 'Jimmy V Classic', venue: 'Madison Square Garden', city: 'New York', date: [12, 8], kind: 'pair', size: 2, minPrestige: 80,
    teams: { 2027: ['duke', 'georgia', 'alabama', 'houston'] } },
  { id: 'cbs-classic', name: 'CBS Sports Classic', venue: 'Madison Square Garden', city: 'New York', date: [12, 19], kind: 'pair', size: 2, minPrestige: 99,
    pool: ['kansas', 'ohio-state', 'north-carolina', 'kentucky'], teams: { 2027: ['kansas', 'ohio-state', 'north-carolina', 'kentucky'], 2028: ['kansas', 'north-carolina', 'kentucky', 'ohio-state'] } },
  { id: 'vegas-stadium', name: 'Las Vegas stadium doubleheader', venue: 'Allegiant Stadium', city: 'Las Vegas', date: [12, 12], kind: 'pair', size: 2, minPrestige: 99,
    teams: { 2028: ['duke', 'arizona', 'indiana', 'kansas'] }, est: true },
];
export const HOOPS_NEUTRAL: NeutralRivalry[] = [
  { a: 'kansas', b: 'missouri', name: 'Border Showdown', venue: 'T-Mobile Center', city: 'Kansas City', date: [12, 6], seasons: [2027] },
  { a: 'indiana', b: 'kentucky', name: 'Indiana–Kentucky', venue: 'Lucas Oil Stadium', city: 'Indianapolis', date: [11, 20], seasons: [2027], est: true },
  { a: 'gonzaga', b: 'michigan-state', name: 'Gonzaga vs. Michigan State', venue: 'Acrisure Arena', city: 'Palm Desert, Calif.', date: [12, 19], seasons: [2027] },
];

// Baseball. Weekend 0 is opening weekend (Feb 19-21, 2027).
export const BASE_EVENTS: BaseEvent[] = [
  { id: 'shriners', name: "Shriners Children's College Showdown", venue: 'Globe Life Field', city: 'Arlington, Texas', weekend: 0, size: 6, minPrestige: 78,
    teams: { 2027: ['arizona', 'clemson', 'oklahoma', 'tcu', 'texas', 'virginia'] } },
  { id: 'cbs-1', name: 'Amegy Bank College Baseball Series', venue: 'Globe Life Field', city: 'Arlington, Texas', weekend: 1, size: 6, minPrestige: 72,
    teams: { 2027: ['baylor', 'arkansas', 'iowa', 'oklahoma-state', 'oregon', 'oregon-state'] } },
  { id: 'round-rock', name: 'Round Rock Classic', venue: 'Dell Diamond', city: 'Round Rock, Texas', weekend: 1, size: 4, minPrestige: 62,
    teams: { 2027: ['alabama', 'texas-tech', 'texas-state', 'louisiana-tech'] } },
  { id: 'jax', name: 'Jax College Baseball Classic', venue: 'VyStar Ballpark', city: 'Jacksonville', weekend: 1, size: 4, minPrestige: 62,
    teams: { 2027: ['georgia-tech', 'tennessee', 'illinois', 'cincinnati'] } },
  { id: 'orlando', name: 'Orlando Baseball Classic', venue: 'ESPN Wide World of Sports', city: 'Orlando', weekend: 1, size: 6, minPrestige: 55,
    teams: { 2027: ['ucf', 'michigan', 'st-johns', 'indiana-state', 'west-virginia', 'pittsburgh'] } },
  { id: 'cbs-2', name: 'Amegy Bank College Baseball Series', venue: 'Globe Life Field', city: 'Arlington, Texas', weekend: 2, size: 6, minPrestige: 72,
    teams: { 2027: ['wake-forest', 'dallas-baptist', 'mississippi-state', 'ole-miss', 'penn-state', 'ucla'] } },
  { id: 'frisco', name: 'Frisco College Baseball Classic', venue: 'Riders Field', city: 'Frisco, Texas', weekend: 2, size: 4, minPrestige: 60,
    teams: { 2027: ['oklahoma', 'kansas', 'southern-miss', 'uc-irvine'] } },
  { id: 'bruce-bolt', name: 'BRUCE BOLT College Classic', venue: 'Daikin Park', city: 'Houston', weekend: 2, size: 6, minPrestige: 65,
    teams: { 2027: ['houston', 'texas-am', 'louisiana', 'louisville', 'uconn', 'utah'] } },
  { id: 'vegas', name: 'Las Vegas College Baseball Classic', venue: 'Las Vegas Ballpark', city: 'Las Vegas', weekend: 2, size: 4, minPrestige: 65,
    teams: { 2027: ['lsu', 'oregon-state', 'arizona-state', 'iowa'] } },
];
/** games: 1 = one midweek game at the neutral park; 3 = a non-conference series with the middle game there */
export const BASE_NEUTRAL: NeutralRivalry[] = [
  { a: 'florida', b: 'florida-state', name: 'Florida vs. Florida State', venue: 'VyStar Ballpark', city: 'Jacksonville', games: 1, date: [3, 23] },
  { a: 'georgia', b: 'georgia-tech', name: 'Spring Classic', venue: 'Truist Park', city: 'Atlanta', games: 1, date: [4, 20] },
  { a: 'ole-miss', b: 'mississippi-state', name: "Governor's Cup", venue: 'Trustmark Park', city: 'Pearl, Miss.', games: 1, date: [4, 27] },
  { a: 'clemson', b: 'south-carolina', name: 'Palmetto Series', venue: 'Fluor Field', city: 'Greenville, S.C.', games: 3, date: [3, 5],
    venues: { 2026: ['Segra Park', 'Columbia, S.C.'] } },
];
