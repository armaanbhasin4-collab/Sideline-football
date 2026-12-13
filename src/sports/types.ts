// Shared model for the basketball and baseball careers. Football keeps its own, richer model in src/sim.
// A sport career is its own save: one sport per career, coached as head coach.
import type { RngState } from '../sim/rng';

export type SportId = 'hoops' | 'base';
export const SPORT_LABEL: Record<SportId, string> = { hoops: "Men's basketball", base: 'Baseball' };

export interface SSchool {
  id: string; name: string; fullName: string; nickname: string; abbr: string; city: string; state: string; lat: number; lon: number;
  colors: [string, string]; conf: string; venue: string; capacity: number; prestige: number; rivals: string[];
}
export interface SConf { id: string; name: string; short: string; tier: 'power' | 'high' | 'mid' | 'low' }

export type Ratings = Record<string, number>;
export interface SPlayer {
  id: string; first: string; last: string; pos: string; year: number; // 1 = freshman .. 4 = senior (5 = graduate)
  r: Ratings; pot: number; schoolId: string | null; stars: number; state: string;
  bats?: 'L' | 'R' | 'S'; throws?: 'L' | 'R'; height?: string;
  stats: Record<string, number>; career: { season: number; schoolId: string; stats: Record<string, number> }[];
  injury?: number; // days out
  history: string[];
}

export interface HoopsLineup { starters: string[]; rotation: string[] } // rotation = bench order
export interface BaseLineup { order: string[]; field: Record<string, string>; rotation: string[]; bullpen: string[]; closer: string | null; nextSP: number }

export interface SProgram {
  id: string; roster: string[]; elo: number; prestige: number; coachId: string;
  hoops?: HoopsLineup; base?: BaseLineup;
  history: { season: number; w: number; l: number; cw: number; cl: number; post?: string; rank?: number }[];
  commits: string[]; // signed recruits joining next season
}

export interface SCoach { id: string; first: string; last: string; age: number; schoolId: string | null; isUser: boolean; tactics: number; recruiting: number; development: number; w: number; l: number; history: string[] }

export type SGameKind = 'regular' | 'ctourn' | 'ncaa' | 'regional' | 'super' | 'cws';
export interface SGame {
  id: string; season: number; day: number; homeId: string; awayId: string; neutral: boolean; kind: SGameKind; conf: boolean;
  round?: string; name?: string; site?: string; slot?: string; // bracket slot key
  status: 'scheduled' | 'final'; result?: { home: number; away: number; extra?: number; boxId: string };
}

export interface SBox { id: string; gameId: string; home: string; away: string; lines: Record<string, Record<string, number>>; names?: Record<string, string>; teams: Record<string, Record<string, number>>; byPeriod: Record<string, number[]>; notes: string[] }

export interface Recruit { id: string; rival?: string; visited?: boolean; offered?: boolean; first: string; last: string; pos: string; stars: number; state: string; r: Ratings; pot: number; interest: Record<string, number>; committed: string | null; bats?: 'L' | 'R' | 'S'; throws?: 'L' | 'R'; height?: string }

export interface SportWorld {
  kind: 'sport'; sport: SportId; version: number; seed: string; rng: RngState;
  season: number; day: number; phase: 'preseason' | 'regular' | 'ctourn' | 'postseason' | 'offseason';
  schools: Record<string, SSchool>; confs: Record<string, SConf>; programs: Record<string, SProgram>;
  players: Record<string, SPlayer>; coaches: Record<string, SCoach>; games: Record<string, SGame>; boxes: Record<string, SBox>;
  recruits: Record<string, Recruit>; // the visible recruiting pool for next season's class
  user: { coachId: string; schoolId: string; board: string[]; points: number; autoPitch: boolean; sendPrompts: boolean; security: number; offers: { schoolId: string; until: number; salary: number }[] };
  news: { day: number; text: string; ids: string[] }[];
  inbox: { id: string; day: number; from: string; subject: string; body: string; read: boolean }[];
  rankings: { top25: string[]; prev: string[]; day: number };
  post: SPost;
  archive: { season: number; champion: string | null; runnerUp: string | null; final4: string[]; user: { w: number; l: number; post?: string }; top25: string[] }[];
  live: any | null; // HoopsLive | BaseLive while a user game is being coached
  counters: Record<string, number>; processed: Record<string, boolean>;
  table: Record<string, TeamRec>;
  /** the user's non-conference bookings and invitations for an upcoming season */
  sched?: import('../sim/booking').SchedPlan;
  /** head-to-head records since the save began */
  h2h?: import('../sim/h2h').H2HBook;
  /** multi-team events in progress this season (brackets filled in as games finish) */
  events?: Record<string, { name: string; site: string; slots: Record<string, Slot> }>;
}
export interface TeamRec { w: number; l: number; cw: number; cl: number; streak: number; last: string[] }

/** One single-elimination bracket slot (conference tournaments and March Madness). */
export interface Slot {
  key: string; a?: string; b?: string; seedA?: number; seedB?: number; gameId?: string; winner?: string;
  day: number; round: number; label: string; region?: string; next?: string; side?: 'a' | 'b'; site?: string;
  /** consolation brackets: where the loser goes */
  loserNext?: string; loserSide?: 'a' | 'b';
}
export interface Series { a: string; b: string; host: string; wins: Record<string, number>; games: string[]; winner?: string; days: number[]; label: string }
/** Postseason state for both sports (fields used by one sport stay empty in the other). */
export interface SPost {
  confChamps: Record<string, string>;
  ctourn: Record<string, CTourn>;
  field?: { seeds: { id: string; seed: number; region: string; auto: boolean; opening?: boolean }[]; lastFour: string[]; firstOut: string[]; nationalSeeds?: string[] };
  bracket?: Record<string, Slot>;
  regionals?: { host: string; teams: string[]; de: DoubleElim; site: string; days: number[]; nseed: number }[];
  supers?: Series[];
  cws?: { brackets: { de: DoubleElim; days: number[] }[]; final?: Series };
  champion?: string; runnerUp?: string; final4?: string[];
}
/** A conference tournament: single elimination (with byes), or double-elimination pools feeding a final. */
export interface CTourn {
  teams: string[]; slots: Record<string, Slot>; site: string; champion?: string;
  /** format summary shown in the UI, e.g. "16 teams · top 4 double byes" */
  format?: string; city?: string; est?: boolean; campus?: boolean;
  pools?: { de: DoubleElim; days: number[] }[];
}
/** Four-team double elimination (regionals and each Omaha bracket). */
export interface DoubleElim { teams: string[]; games: { a: string; b: string; gameId?: string; winner?: string; loser?: string; label: string }[]; champion?: string; label: string }
