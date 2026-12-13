// Core data model for SIDELINE. Everything here is plain JSON-serializable data so a save is a
// structured clone of WorldState. Simulation logic lives in other modules; the UI only reads this.
import type { RngState } from './rng';

export type Subdivision = 'FBS' | 'FCS';
export type AidModel = 'scholarship' | 'need-based' | 'non-scholarship';
export type Pos = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'CB' | 'S' | 'K' | 'P';
export const OFF_POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'];
export const DEF_POS: Pos[] = ['DL', 'LB', 'CB', 'S'];
export const ST_POS: Pos[] = ['K', 'P'];
export type Unit = 'offense' | 'defense' | 'special';
export const unitOfPos = (p: Pos): Unit => (OFF_POS.includes(p) ? 'offense' : DEF_POS.includes(p) ? 'defense' : 'special');

export interface SourceRef { url: string; accessed: string; covers: string }

export interface Conference {
  id: string; name: string; short: string; subdivision: Subdivision;
  confGames: number; championshipGame: boolean;
  autoBid?: boolean; fcsPlayoffs?: boolean; aid?: AidModel; notes?: string;
}

/** Static, sourced school identity (from the season dataset). */
export interface SchoolInfo {
  id: string; name: string; fullName: string; nickname: string; abbr: string;
  city: string; state: string; lat: number; lon: number;
  subdivision: Subdivision; conference: string; colors: [string, string];
  stadium: string; capacity: number; rivals: string[]; aid: AidModel;
  prestige: number; academic: number; // simulation estimates
  confidence: 'high' | 'medium' | 'low'; notes?: string;
}

export interface Ratings {
  spd: number; str: number; agi: number; iq: number;
  thp: number; tha: number; car: number; cth: number; rte: number;
  pbk: number; rbk: number; prs: number; rsd: number; tak: number; cov: number;
  kpw: number; kac: number;
}
export type RatingKey = keyof Ratings;

export interface SeasonStats {
  gp: number; snapsOff: number; snapsDef: number;
  passAtt: number; passCmp: number; passYds: number; passTd: number; passInt: number; sacked: number;
  rushAtt: number; rushYds: number; rushTd: number; fumLost: number;
  rec: number; recYds: number; recTd: number; tgt: number;
  tkl: number; sacks: number; ints: number; pbu: number; ff: number;
  fgm: number; fga: number; xpm: number; xpa: number; punts: number; puntYds: number;
}

export interface Player {
  id: string; first: string; last: string; pos: Pos; schoolId: string | null;
  hometown: string; state: string; generated: true;
  year: number;            // seasons enrolled at college (1 = freshman)
  eligUsed: number;        // seasons of competition used (max ruleset.eligibility.seasons)
  redshirtUsed: boolean;
  gamesThisSeason: number; // for redshirt rule (<= 4 games keeps redshirt)
  r: Ratings; pot: number;  // hidden potential 40-99
  durability: number; fatigue: number; morale: number; leadership: number; academics: number;
  injury: { weeks: number; desc: string } | null;
  familiarity: number;     // 0-100, familiarity with current team scheme
  work: number;            // work ethic 30-99
  stars: number;           // recruiting stars at signing
  dissatisfaction: number; // 0-100 drives portal entry
  portal: 'none' | 'considering' | 'entered' | 'committed';
  portalDest?: string;
  portalList?: string[]; portalScore?: Record<string, number>; portalDecide?: number; // live portal recruitment: his top schools and decision day
  promises: string[];      // promise ids
  stats: SeasonStats; career: { season: number; schoolId: string; stats: SeasonStats }[];
  history: string[];       // human-readable notes ("Transferred from X")
  nilAnnual: number;       // institutional compensation per year currently committed (USD)
  ovrStart?: number;       // overall at the start of this season (development tracking)
  ovrHist?: { s: number; o: number }[]; // overall at the start of each season
}

export type Role = 'HC' | 'OC' | 'DC' | 'ST' | 'POS';
export interface CoachAttrs {
  tactics: number; teaching: number; scouting: number; recruiting: number;
  leadership: number; adaptability: number; staffMgmt: number;
}
export interface Contract { schoolId: string; role: Role; salary: number; years: number; startSeason: number; buyout: number; authority: Authority }
export interface Authority {
  callOffense: boolean; callDefense: boolean; offenseRecruit: boolean; defenseRecruit: boolean;
  specialTeams: boolean; gameManagement: boolean; budget: boolean; staffHiring: boolean;
  unitAllocation: number; // fraction of football athlete-comp allocation this coach may direct
}
export interface CareerEntry {
  season: number; schoolId: string; role: Role; w: number; l: number;
  unitRank?: number; unitScore?: number; note?: string; postseason?: string;
}
export interface Coach {
  id: string; first: string; last: string; age: number; generated: boolean; isUser?: boolean;
  homeState: string; offScheme: string; defScheme: string;
  attrs: CoachAttrs; reputation: number; ambition: number; loyalty: number;
  job: Contract | null; history: CareerEntry[]; awards: string[];
  security: number; securityNotes: string[]; lastEval?: Evaluation;
  relationships: Record<string, number>; // coachId -> -100..100
  retired?: boolean;
  parentId?: string; // legacy careers: the coach's parent
}

export interface Evaluation {
  season: number; role: Role; score: number; // 0-100 personal
  unitRankPct?: number; teamComponent: number; notes: string[];
}

export interface DepthChart { [slot: string]: string[] } // slot (e.g., QB, WR, OL) -> ordered player ids

export interface PracticePlan {
  intensity: number; // 1-5
  alloc: { install: number; position: number; conditioning: number; film: number; situational: number; recovery: number }; // sums to 100
  emphasis: string[]; // up to 3
}
export interface UnitPrep { prep: number; familiarity: number; installed: number; lastPracticeKey?: string; reports: string[] }

export interface Finances {
  athleteCompPool: number;   // institution-wide total athlete compensation commitments allowed (estimate)
  footballShare: number;     // fraction of pool allocated to football by institution
  operating: number; recruitingBudget: number; staffPool: number;
  donorEnthusiasm: number;   // 0-100
  nilMarket: number;         // third-party NIL market interest index (uncertain, NOT spendable)
  commitments: Commitment[];
  participatesRevShare: boolean;
}
export interface Commitment {
  id: string; playerId: string; schoolId: string; annual: number; startSeason: number; endSeason: number;
  unit: Unit; approvedBy: string; kind: 'retention' | 'recruit' | 'transfer'; note: string; active: boolean;
}

export interface Program {
  id: string; // = school id
  roster: string[]; depth: DepthChart;
  staff: { HC: string | null; OC: string | null; DC: string | null; ST: string | null; assistants: string[] };
  offScheme: string; defScheme: string;
  prestige: number; momentum: number; facilities: number; fanSupport: number; academics: number;
  expectations: number; patience: number; // wins expectation 0-100, patience 0-100
  practice: { offense: PracticePlan; defense: PracticePlan };
  prep: { offense: UnitPrep; defense: UnitPrep };
  finances: Finances;
  elo: number;
  needs: Partial<Record<Pos, number>>;
  history: SeasonRecord[];
  vacancy: { role: Role; since: number; candidates: string[]; interim?: string } [];
  tendencies: Record<string, number>; // offense category usage this season (for scouting)
  rotation: Partial<Record<Pos, number>>;
  board: string[]; // AI/staff recruiting board (prospect ids)
  classCommits: number;
  gameplan?: GamePlan; // head coach's weekly direction to the coordinators
}
/** -1..1 each: run vs pass, aggressiveness (deep shots, fourth downs), blitz frequency. */
export interface GamePlan { run: number; aggr: number; blitz: number; setBy?: string; week?: number }

export interface SeasonRecord {
  season: number; w: number; l: number; cw: number; cl: number; pf: number; pa: number;
  rank?: number; confFinish?: number; postseason?: string; hc?: string; oc?: string; dc?: string;
  offYpp?: number; defYpp?: number; offPpg?: number; defPpg?: number;
}

export interface Prospect {
  id: string; first: string; last: string; pos: Pos; state: string; hometown: string; hs: string;
  stars: number; r: Ratings; pot: number; academics: number; classYear: number; kind: 'HS' | 'JUCO';
  scout: Record<string, { acc: number; est: number }>; // schoolId -> scouting accuracy 0-100 and estimated overall
  interest: Record<string, number>; // schoolId -> interest 0-100+
  offers: string[]; visits: { schoolId: string; day: number; done: boolean }[];
  list?: string[]; listSize?: number; // his public Top 10 / 5 / 3 as his recruitment narrows
  status: 'open' | 'committed' | 'signed' | 'enrolled';
  committedTo?: string; signedWith?: string; decisionDay: number;
  prefs: { proximity: number; prestige: number; playingTime: number; academics: number; money: number; scheme: number; development: number };
  promises: { schoolId: string; promiseId: string }[];
  nilAsk: number; generated: true; flips: number;
}

export interface Promise_ {
  id: string; schoolId: string; coachId: string; playerId: string; kind: 'starter' | 'playing-time' | 'position' | 'redshirt' | 'comp';
  season: number; made: number; status: 'open' | 'kept' | 'broken'; text: string;
}

export interface GameRef {
  id: string; season: number; week: number; day: number; homeId: string; awayId: string; neutral: boolean;
  kind: 'regular' | 'conf-champ' | 'bowl' | 'cfp' | 'fcs-playoff' | 'celebration';
  confGame: boolean; name?: string; round?: string;
  site?: string; selection?: string[]; // bowls: host city and how each team was selected (home, away)
  result?: { home: number; away: number; ot: number; boxId: string };
  status: 'scheduled' | 'live' | 'final';
}

export interface NewsItem { id: string; day: number; season: number; kind: string; text: string; schools: string[]; people: string[] }
export interface InboxMsg {
  id: string; day: number; from: string; subject: string; body: string; kind: string;
  read: boolean; action?: { type: string; ref: string; deadline?: number; resolved?: boolean };
}

export interface JobOffer {
  id: string; schoolId: string; role: Role; salary: number; years: number; buyout: number; authority: Authority;
  hcId: string | null; made: number; deadline: number; effectiveDay: number; status: 'open' | 'accepted' | 'declined' | 'expired' | 'withdrawn';
  notes: string[]; counter?: number;
}

export interface UserCareer {
  coachId: string; mode: 'open' | 'earned'; difficulty: 'relaxed' | 'normal' | 'hot-seat';
  callOffense: boolean; callDefense: boolean; // head-coach playcalling choices
  stPlan?: STPlan; // standing special-teams plan (special-teams authority only)
  autoPractice: boolean; detail: 'basic' | 'advanced';
  board: string[]; // prospect ids on user's board
  recruitHours: number; // per week hours available
  offers: JobOffer[]; pendingMove?: { offerId: string; effectiveDay: number };
  supportRequests: number;
  weeklyHoursUsed: number; lastHoursReset: number;
  recommendations: { day: number; text: string }[];
  staffDeclined?: Record<string, number>; // coachId -> season they turned down the user's staff offer
  staffDeadMoney?: { season: number; amount: number }; // buyouts of fired assistants this season
  devReport?: { season: number; rows: { id: string; from: number; to: number }[] }; // last offseason's progression for the user's roster
  autoRecruit?: boolean; // the staff recruit the user's positions (board, visits, offers) like an AI program
  pitch?: Record<string, { known: string[]; pitched: Record<string, number>; lastCall: number; home?: boolean; visit?: string[] }>; // what the user's staff learned and pitched, per prospect
  portalInterest?: Record<string, Record<string, number>>; // portal player id -> school -> interest built by the user's pitches
  pitchLog?: Record<string, { day: number; kind: string; total: number; lines: string[] }[]>; // recruiting conversations, per prospect
  watch?: string[]; // game ids the user wants to watch: advancing stops on their day
}

export interface CalendarEvent { id: string; day: number; kind: string; label: string; done: boolean; data?: any }

export interface WorldState {
  version: number; rulesetId: string; dataVersion: string; seed: string; rng: RngState;
  season: number; day: number; // day index since 2026-01-01 of the career start year
  phase: Phase;
  schools: Record<string, SchoolInfo>; conferences: Record<string, Conference>;
  programs: Record<string, Program>; players: Record<string, Player>; coaches: Record<string, Coach>;
  prospects: Record<string, Prospect>; promises: Record<string, Promise_>;
  games: Record<string, GameRef>; boxes: Record<string, BoxScore>;
  calendar: CalendarEvent[]; news: NewsItem[]; inbox: InboxMsg[];
  user: UserCareer; rankings: { fbs: string[]; fcs: string[]; week: number };
  archive: { seasons: ArchivedSeason[]; departedPlayers: Record<string, ArchivedPlayer> };
  live: LiveGameState | null;
  counters: Record<string, number>; processed: Record<string, boolean>; // idempotency keys
  postseason: PostseasonState;
  honors?: SeasonHonors; // absent in saves from before rankings reveals
  realignment?: { pending: RealignMove[]; history: RealignMove[] };
  fastSim?: boolean; // fast-forwarding history: quick results, no user
  /** the user's non-conference bookings and marquee invitations for an upcoming season */
  sched?: import('./booking').SchedPlan;
  /** head-to-head records since the save began */
  h2h?: import('./h2h').H2HBook;
}
export interface RealignMove { schoolId: string; from: string; to: string; fromSub: Subdivision; toSub: Subdivision; announced: number; effective: number; kind: 'reclassify' | 'power' | 'custom' }

export interface CfpReveal { n: number; day: number; final: boolean; top25: string[]; prev?: string[]; seeds: string[]; autoIn: string[]; lastIn: string[]; firstOut: string[]; recs?: Record<string, string> }
export interface HeismanVote { id: string; schoolId: string; line: string; first: number; second: number; third: number; pts: number }
export interface HonorPick { award: string; sub: 'FBS' | 'FCS'; desc: string; kind: 'player' | 'coach'; id: string; schoolId: string; line: string; finalists: { id: string; schoolId: string; line: string }[] }
export interface Ceremony { id: string; kind: 'cfp' | 'heisman-finalists' | 'awards' | 'heisman' | 'title'; title: string; day: number; seen: boolean; ref?: number }
export interface SeasonHonors { season: number; reveals: CfpReveal[]; awards: HonorPick[]; heisman?: { votes: HeismanVote[]; finalists: string[]; winner?: string }; ceremonies: Ceremony[] }

export interface PostseasonState {
  cfp?: { seeds: string[]; games: string[]; champion?: string };
  fcs?: { seeds: string[]; field: string[]; games: string[]; champion?: string };
  bowls: string[]; confChamps: Record<string, string>;
}

export interface ArchivedSeason {
  season: number; champions: { cfp?: string; fcs?: string; conf: Record<string, string> };
  finalTop25: string[]; fcsTop25: string[]; standings: Record<string, { id: string; w: number; l: number; cw: number; cl: number }[]>;
  coachingChanges: string[]; awards: string[];
}
export interface ArchivedPlayer { id: string; name: string; pos: Pos; lastSchool: string; seasons: number; reason: string; career: Player['career'] }

export type Phase = 'preseason' | 'regular' | 'postseason' | 'offseason';

// ---------- Football engine ----------
export type OffCategory = 'inside_run' | 'outside_run' | 'option' | 'quick_pass' | 'mid_pass' | 'deep_pass' | 'screen' | 'play_action';
export interface OffCall { concept: string; formation: string; tempo: 'normal' | 'hurry' | 'milk'; special?: 'kneel' | 'spike' }
export interface DefCall { front: string; coverage: string; pressure: 'none' | 'lb' | 'db' | 'zero'; emphasis: 'run' | 'balanced' | 'pass'; contain: boolean }

export interface PlayEvent {
  n: number; quarter: number; clockBefore: number; clockAfter: number;
  offense: string; defense: string; down: number; distance: number; ballOn: number; // ballOn yards from offense's own goal
  kind: 'run' | 'pass' | 'sack' | 'kneel' | 'spike' | 'punt' | 'fg' | 'xp' | 'two' | 'kickoff' | 'penalty' | 'scramble' | 'timeout' | 'end';
  offCall?: OffCall; defCall?: DefCall; offCaller?: string; defCaller?: string;
  yards: number; airYards?: number; result: string; // human summary
  passer?: string; rusher?: string; target?: string; tackler?: string; defender?: string; kicker?: string; returner?: string;
  turnover?: 'int' | 'fumble' | 'downs' | null; returnYards?: number;
  score?: { team: string; pts: number; type: string };
  firstDown?: boolean; penalty?: { on: string; yards: number; name: string; declined?: boolean; live?: boolean };
  /** a close call the replay booth could look at (benefits = team that would gain from an overturn) */
  review?: { force: ForceKind; benefits: string; label: string; hint: string; wrong: boolean; outcome?: 'overturned' | 'upheld' | 'declined' };
  factors: string[];
  noiseBust?: boolean; // the call was lost in crowd noise (wrong route or missed assignment)
  newBallOn: number; newDown: number; newDistance: number; newPossession: string;
  scoreAfter: { home: number; away: number };
  dirOffense: 1 | -1; // +1 = offense attacks toward x=100 on the display
  anim: AnimSpec;
}
export type ForceKind = 'catch' | 'drop' | 'no-flag' | 'no-fumble' | 'first' | 'short';
export interface AnimSpec {
  type: 'run' | 'pass' | 'sack' | 'kick' | 'punt' | 'kickoff' | 'none' | 'kneel' | 'int' | 'fumble';
  startX: number; endX: number; // absolute field coords (0 = left goal line, 100 = right goal line)
  catchX?: number; turnoverX?: number; lateral?: number; // y offset hint
  formation?: string; coverage?: string; routes?: string[];
}

export interface TeamGameStats { plays: number; yds: number; passYds: number; rushYds: number; firstDowns: number; turnovers: number; thirdAtt: number; thirdConv: number; penalties: number; penYds: number; top: number; sacks: number; drives: number; pts: number }
export interface BoxScore {
  id: string; gameId: string; homeId: string; awayId: string; home: number; away: number; ot: number;
  quarters: { home: number[]; away: number[] };
  team: { home: TeamGameStats; away: TeamGameStats };
  players: Record<string, Partial<SeasonStats>>;
  events?: PlayEvent[]; // kept for user games (and recent ones) to allow review/replay
  summary: string[];
}

export type KickType = 'deep' | 'squib' | 'onside';
export type PuntType = 'normal' | 'directional' | 'rugby';
export interface STPlan { kick: 'deep' | 'squib'; punt: PuntType; kr: 'return' | 'safe'; pr: 'return' | 'fair' | 'block' }
export const DEFAULT_ST_PLAN: STPlan = { kick: 'deep', punt: 'normal', kr: 'return', pr: 'return' };

export interface LiveGameState {
  gameId: string; homeId: string; awayId: string; seed: string; rng: RngState;
  press?: string[]; // post-game press conference answers given (user games)
  quarter: number; clock: number; possession: string; ballOn: number; down: number; distance: number;
  score: { home: number; away: number }; quarterScores: { home: number[]; away: number[] };
  timeouts: { home: number; away: number }; firstHalfReceiver: string; firstHalfKicker: string;
  phase: 'kickoff' | 'scrimmage' | 'pat' | 'final' | 'ot-start';
  ot: { period: number; firstPoss: string | null; possCount: number; twoPtShootout: boolean };
  events: PlayEvent[]; fatigue: Record<string, number>; // teamId:unit -> 0..100
  stats: BoxScore['players']; team: { home: TeamGameStats; away: TeamGameStats };
  tendencies: Record<string, Record<string, number>>; // teamId -> situation:category counts (what defense has observed)
  injuries: string[]; drives: number; lastDriveStart: number;
  pendingKickoffAfterScore: boolean; safetyKick: boolean;
  userControls: { offense: boolean; defense: boolean; gameMgmt: boolean; special?: boolean } | null; userTeam: string | null;
  stPlan?: Record<string, STPlan>; // standing special-teams plan per team (absent = AI defaults)
  halftimeDone: boolean; pendingTwoPtTry?: boolean;
  watchMode?: boolean; // the user is watching the sim of their own game (staff call everything)
  ctx: { home: any; away: any }; // GameTeamCtx snapshots (engine/context.ts)
  clockRunning: boolean; weather: { temp: number; wind: number; rain: boolean };
  memory: Record<string, Record<string, { n: number; y: number }>>; // per team: category -> results (AI learning within game)
  kickSpot: number; possStartClock: number;
  pending?: { n: number; off?: OffCall; def?: DefCall }; // AI call pre-chosen before the user's selection (never revealed)
  challenges?: { home: number; away: number }; // coach's challenges left
  userQuarters?: number[]; // quarters the user calls (5 = overtime); absent = every quarter
  force?: ForceKind; // transient: a replay overturn / declined penalty being re-resolved
}
