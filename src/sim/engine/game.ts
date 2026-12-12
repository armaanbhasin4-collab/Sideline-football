// The single authoritative football engine. Live games, skipped possessions and background games all
// run through step(); presentation (animation, commentary, box score) is derived from PlayEvents.
import { liveNoise, noiseRisk } from './noise';
import type { DefCall, LiveGameState, OffCall, PlayEvent, AnimSpec, TeamGameStats, SeasonStats, OffCategory, KickType, PuntType, STPlan, ForceKind } from '../types';
import { DEFAULT_ST_PLAN } from '../types';
import { Rng, clamp, seedRng } from '../rng';
import type { Ruleset } from '../../data/ruleset2026';
import { type GameTeamCtx, aggregate, schemeFit, STARTERS } from './context';
import { CONCEPTS, COVERAGES, FORMATIONS, FRONTS, OFF_SCHEMES, resolveFront } from './playbook';
import { aiOffCall, aiDefCall, aiFourth, aiPat, aiTimeout, situationBucket } from './ai';

export const emptyTeamStats = (): TeamGameStats => ({ plays: 0, yds: 0, passYds: 0, rushYds: 0, firstDowns: 0, turnovers: 0, thirdAtt: 0, thirdConv: 0, penalties: 0, penYds: 0, top: 0, sacks: 0, drives: 0, pts: 0 });

export interface WeatherIn { temp: number; wind: number; rain: boolean }
export function newLiveGame(gameId: string, home: GameTeamCtx, away: GameTeamCtx, seed: string, weather: WeatherIn): LiveGameState {
  const rng = new Rng(seedRng(seed));
  const homeReceives = rng.chance(0.5);
  const receiver = homeReceives ? home.id : away.id, kicker = homeReceives ? away.id : home.id;
  // game-day form: bounded random performance swing per unit (keeps upsets possible, never guaranteed)
  const formRoll = () => clamp(rng.normal(0, 0.7), -1.4, 1.4);
  home = { ...home, form: formRoll() }; away = { ...away, form: formRoll() };
  return {
    gameId, homeId: home.id, awayId: away.id, seed, rng: rng.state,
    quarter: 1, clock: 900, possession: receiver, ballOn: 25, down: 1, distance: 10,
    score: { home: 0, away: 0 }, quarterScores: { home: [0, 0, 0, 0], away: [0, 0, 0, 0] },
    timeouts: { home: 3, away: 3 }, firstHalfReceiver: receiver, firstHalfKicker: kicker,
    phase: 'kickoff', ot: { period: 0, firstPoss: null, possCount: 0, twoPtShootout: false },
    events: [], fatigue: {}, stats: {}, team: { home: emptyTeamStats(), away: emptyTeamStats() },
    tendencies: { [home.id]: {}, [away.id]: {} }, injuries: [], drives: 0, lastDriveStart: 25,
    pendingKickoffAfterScore: false, safetyKick: false, userControls: null, userTeam: null, halftimeDone: false,
    ctx: { home, away }, clockRunning: false, weather, memory: { [home.id]: {}, [away.id]: {} }, kickSpot: 35, possStartClock: 900,
  };
}

export type Need =
  | { kind: 'kickoff'; kicking: string; receiving: string }
  | { kind: 'scrimmage'; offense: string; defense: string; fourthDown: boolean; ot: boolean }
  | { kind: 'pat'; team: string; mustGoForTwo: boolean }
  | { kind: 'final' };

export const other = (g: LiveGameState, t: string) => (t === g.homeId ? g.awayId : g.homeId);
const side = (g: LiveGameState, t: string): 'home' | 'away' => (t === g.homeId ? 'home' : 'away');
const BENCH = new WeakMap<GameTeamCtx, GameTeamCtx>();
/** Garbage time: once the game is decided (24+ in the fourth, 35+ in the third), both sidelines empty the bench. */
export const garbageTime = (g: LiveGameState) => { if (g.ot.period > 0) return false; const m = Math.abs(g.score.home - g.score.away); return (g.quarter === 4 && m >= 24) || (g.quarter === 3 && m >= 35); };
function benchOf(c: GameTeamCtx): GameTeamCtx {
  let b = BENCH.get(c);
  if (!b) {
    const depth = { ...c.depth };
    for (const pos of Object.keys(STARTERS) as (keyof typeof STARTERS)[]) {
      if (pos === 'K' || pos === 'P') continue;
      const ids = c.depth[pos] ?? [], n = Math.min(STARTERS[pos], Math.max(0, ids.length - STARTERS[pos]));
      depth[pos] = [...ids.slice(n), ...ids.slice(0, n)];
    }
    b = { ...c, depth }; BENCH.set(c, b);
  }
  return b;
}
export const ctxOf = (g: LiveGameState, t: string): GameTeamCtx => { const c = t === g.homeId ? g.ctx.home : g.ctx.away; return garbageTime(g) ? benchOf(c) : c; };

export function currentNeed(g: LiveGameState, rules: Ruleset): Need {
  if (g.phase === 'final') return { kind: 'final' };
  if (g.phase === 'kickoff') return { kind: 'kickoff', kicking: other(g, g.possession), receiving: g.possession };
  if (g.phase === 'pat') return { kind: 'pat', team: g.possession, mustGoForTwo: g.ot.period >= rules.overtime.mustGoForTwoFromPeriod };
  return { kind: 'scrimmage', offense: g.possession, defense: other(g, g.possession), fourthDown: g.down === 4 && !g.ot.twoPtShootout, ot: g.ot.period > 0 };
}

export interface MgmtInput {
  fourth?: 'go' | 'punt' | 'fg'; pat?: 'kick' | 'two'; timeout?: 'offense' | 'defense' | 'none';
  /** legacy: true = onside */ onside?: boolean;
  kick?: KickType; punt?: PuntType; /** run a fake out of the punt or field-goal formation */ fake?: boolean;
}
const planOf = (g: LiveGameState, team: string): STPlan => g.stPlan?.[team] ?? DEFAULT_ST_PLAN;
export interface StepInput { off?: OffCall; def?: DefCall; mgmt?: MgmtInput; offCaller?: string; defCaller?: string; force?: ForceKind }

/** Home team attacks toward x=100 in odd quarters (and OT). */
export function dirFor(g: LiveGameState, team: string): 1 | -1 {
  const homeDir: 1 | -1 = g.quarter > 4 ? 1 : g.quarter % 2 === 1 ? 1 : -1;
  return team === g.homeId ? homeDir : (-homeDir as 1 | -1);
}
export const absX = (ballOn: number, dir: 1 | -1) => (dir === 1 ? ballOn : 100 - ballOn);

function addStat(g: LiveGameState, pid: string | undefined, k: keyof SeasonStats, v = 1) {
  if (!pid) return;
  const s = (g.stats[pid] ??= {});
  s[k] = (s[k] ?? 0) + v;
}

const tempoRunoff = (t: OffCall['tempo'] | undefined, rng: Rng) => (t === 'hurry' ? rng.int(16, 22) : t === 'milk' ? rng.int(37, 40) : rng.int(31, 37));

/**
 * Advance the game by exactly one event. Idempotent: if `expectN` does not equal the number of
 * resolved events, nothing happens (protects against double-clicks and replays).
 */
export function step(g: LiveGameState, input: StepInput, expectN: number, rules: Ruleset): PlayEvent | null {
  if (g.events.length !== expectN || g.phase === 'final') return null;
  const rng = new Rng(g.rng);
  if (input.force) g.force = input.force; else delete g.force;
  try { return stepInner(g, rng, input, rules); } finally { delete g.force; }
}
function stepInner(g: LiveGameState, rng: Rng, input: StepInput, rules: Ruleset): PlayEvent | null {
  if (g.ot.period === 0 && g.clock <= 0 && (g.phase === 'kickoff' || g.phase === 'scrimmage')) {
    const e = endOfPeriod(g, rng, rules); finish(g, e, rng); return e;
  }
  const need = currentNeed(g, rules);
  let ev: PlayEvent | null = null;
  if (need.kind === 'kickoff') ev = doKickoff(g, rng, input.mgmt?.kick ?? (input.mgmt?.onside === true ? 'onside' : input.mgmt?.onside === false ? 'deep' : undefined));
  else if (need.kind === 'pat') ev = doPat(g, rng, input, need.mustGoForTwo, rules);
  else if (need.kind === 'scrimmage') {
    // pre-snap clock: timeouts and runoff from the previous play
    if (g.clockRunning && g.ot.period === 0) {
      const off = need.offense, def = need.defense;
      const want = input.mgmt?.timeout ?? (aiTimeout(g, off, 'offense') ? 'offense' : aiTimeout(g, def, 'defense') ? 'defense' : 'none');
      const caller = want === 'offense' ? off : want === 'defense' ? def : null;
      if (caller && g.timeouts[side(g, caller)] > 0) {
        g.timeouts[side(g, caller)]--;
        g.clockRunning = false;
        ev = baseEvent(g, 'timeout', `Timeout, ${ctxOf(g, caller).abbr} (${g.timeouts[side(g, caller)]} left)`);
        finish(g, ev, rng); return ev;
      }
      const offCall = input.off ?? aiOffCall(g, off, rng, rules);
      const runoff = Math.min(g.clock, tempoRunoff(offCall.tempo, rng));
      g.team[side(g, off)].top += runoff;
      g.clock -= runoff;
      g.clockRunning = false;
      if (g.clock <= 0) { ev = endOfPeriod(g, rng, rules); finish(g, ev, rng); return ev; }
      input = { ...input, off: offCall };
    }
    ev = doScrimmage(g, rng, input, need, rules);
    if (!g.force) tagReview(g, ev);
  }
  if (!ev) return null;
  finish(g, ev, rng);
  // end of quarter after a timed play (PAT after a 0:00 touchdown is still allowed)
  if (g.ot.period === 0 && g.clock <= 0 && g.phase !== 'pat' && (g.phase as string) !== 'final') {
    const endEv = endOfPeriod(g, rng, rules);
    finish(g, endEv, rng);
  }
  return ev;
}

function finish(g: LiveGameState, ev: PlayEvent, rng: Rng) {
  ev.n = g.events.length;
  ev.scoreAfter = { ...g.score };
  ev.newBallOn = g.ballOn; ev.newDown = g.down; ev.newDistance = g.distance; ev.newPossession = g.possession;
  ev.clockAfter = g.clock;
  g.events.push(ev);
  g.rng = rng.state;
}

function baseEvent(g: LiveGameState, kind: PlayEvent['kind'], result: string): PlayEvent {
  const def = other(g, g.possession);
  const dir = dirFor(g, g.possession);
  return {
    n: 0, quarter: g.quarter, clockBefore: g.clock, clockAfter: g.clock, offense: g.possession, defense: def,
    down: g.down, distance: g.distance, ballOn: g.ballOn, kind, yards: 0, result, factors: [],
    newBallOn: g.ballOn, newDown: g.down, newDistance: g.distance, newPossession: g.possession, scoreAfter: { ...g.score },
    dirOffense: dir, anim: { type: 'none', startX: absX(g.ballOn, dir), endX: absX(g.ballOn, dir) },
  };
}

function score(g: LiveGameState, team: string, pts: number) {
  const s = side(g, team);
  g.score[s] += pts;
  g.team[s].pts += pts;
  if (g.quarter <= 4) g.quarterScores[s][g.quarter - 1] += pts;
  else { while (g.quarterScores[s].length < 5) g.quarterScores[s].push(0); g.quarterScores[s][4] += pts; }
}

// ---------------- kickoff ----------------
function doKickoff(g: LiveGameState, rng: Rng, kickReq?: KickType): PlayEvent {
  const kicking = other(g, g.possession), receiving = g.possession;
  const kc = ctxOf(g, kicking), rc = ctxOf(g, receiving);
  const ka = aggregate(kc);
  const spot = g.safetyKick ? 20 : 35; // from kicking team's own goal
  const kDir = dirFor(g, kicking), rDir = -kDir as 1 | -1;
  const ev = baseEvent(g, 'kickoff', '');
  ev.offense = kicking; ev.defense = receiving; ev.ballOn = spot; ev.down = 0; ev.distance = 0; ev.dirOffense = kDir;
  const kicker = kc.depth.K[0];
  ev.kicker = kicker;
  const kSide = side(g, kicking);
  const trailing = g.score[kSide] < g.score[side(g, receiving)];
  const margin = g.score[side(g, receiving)] - g.score[kSide];
  const obvious = g.quarter >= 4 && g.clock < 300 && trailing && margin <= 16;
  const kick: KickType = kickReq ?? (obvious && g.quarter === 4 && g.clock < 240 && !g.safetyKick ? 'onside' : planOf(g, kicking).kick);
  const kr = planOf(g, receiving).kr;
  g.safetyKick = false;
  const settle = (elapsed: number) => {
    g.clock = Math.max(0, g.clock - elapsed);
    newSeries(g); g.phase = 'scrimmage'; g.clockRunning = false; g.drives++;
    g.team[side(g, g.possession)].drives++; g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  };
  if (kick === 'onside') {
    // surprise onsides (not an obvious situation) recover far more often than expected ones
    let p = obvious ? 0.13 : 0.42;
    if (kr === 'safe') p *= 0.75; // hands team up
    const rec = rng.chance(p);
    const landing = spot + rng.int(10, 13); // in kicking team's coordinates
    ev.factors.push(obvious ? 'expected onside' : 'surprise onside', `recovery chance ${Math.round(p * 100)}%`);
    if (rec) {
      g.possession = kicking; g.ballOn = landing;
      ev.result = `${obvious ? 'Onside' : 'SURPRISE onside'} kick RECOVERED by ${kc.abbr}!`;
    } else {
      g.possession = receiving; g.ballOn = 100 - landing;
      ev.result = `${obvious ? 'Onside' : 'Surprise onside'} kick recovered by ${rc.abbr} at the ${ydLine(g.ballOn)}`;
    }
    ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(landing, kDir) };
    return settle(3);
  }
  const ret = rc.depth.RB[1] ?? rc.depth.WR[2] ?? rc.depth.RB[0];
  const safe = kr === 'safe';
  const stEdge = ((rc.stCoach ?? 40) - (kc.stCoach ?? 40)) / 15; // ST coordinators: return blocking vs coverage
  // returns a kickoff caught at catchAt (receiving coords); handles TD and fumbles
  const runBack = (catchAt: number, mean: number, sd: number, bigP: number, fumbleP: number): PlayEvent | null => {
    let r = Math.round(rng.normal(mean + stEdge, sd));
    if (rng.chance(bigP)) r += Math.round(20 + rng.next() * 50);
    const end = clamp(catchAt + Math.max(0, r), 1, 100);
    ev.returner = ret;
    if (end < 100 && rng.chance(fumbleP)) {
      g.possession = kicking; g.ballOn = clamp(100 - end, 1, 99);
      ev.result = `${rc.abbr} FUMBLES the return at the ${ydLine(end)} — recovered by ${kc.abbr}!`; ev.turnover = 'fumble';
      g.team[side(g, receiving)].turnovers++;
      ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(end, rDir), catchX: absX(catchAt, rDir) };
      return settle(6);
    }
    if (end >= 100) {
      g.possession = receiving; g.ballOn = 100;
      ev.result = `${rc.abbr} returns the kickoff ${100 - catchAt} yards for a TOUCHDOWN!`;
      ev.score = { team: receiving, pts: 6, type: 'KR TD' }; score(g, receiving, 6);
      ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(100, rDir), catchX: absX(catchAt, rDir) };
      g.phase = 'pat'; g.clock = Math.max(0, g.clock - 12);
      return ev;
    }
    g.possession = receiving; g.ballOn = end; ev.yards = end - catchAt;
    ev.result = `${kick === 'squib' ? 'Squib kick' : 'Kickoff'} returned ${end - catchAt} yards to the ${ydLine(end)}.`;
    ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(end, rDir), catchX: absX(catchAt, rDir) };
    return null;
  };
  if (kick === 'squib') {
    // low line drive: no touchback, short field, but the dangerous returner rarely gets a clean catch
    const landing = clamp(Math.round(spot + rng.normal(42, 6)), spot + 25, 85);
    ev.factors.push('squib kick');
    const done = runBack(100 - landing, safe ? 6 : 8, 4, 0.004, safe ? 0.008 : 0.016);
    return done ?? settle(5);
  }
  const power = ka.k.kpw;
  const tbChance = clamp(0.25 + (power - 60) / 70 - (spot === 20 ? 0.6 : 0) - g.weather.wind / 80, 0.02, 0.85);
  if (rng.chance(tbChance)) {
    g.possession = receiving; g.ballOn = 25;
    ev.result = `${kc.abbr} kickoff — touchback. ${rc.abbr} ball at the 25.`;
    ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(100, kDir) };
    return settle(0);
  }
  const landing = clamp(Math.round(spot + rng.normal(power * 0.85 - 2, 5)), spot + 30, 99); // kicking coords
  const catchAt = 100 - landing; // receiving coords
  if (catchAt < 25 && (safe || rng.chance(0.45))) {
    g.possession = receiving; g.ballOn = 25;
    ev.result = `Fair catch at the ${catchAt}; ball placed at the 25.`; ev.returner = ret;
    ev.anim = { type: 'kickoff', startX: absX(spot, kDir), endX: absX(25, rDir), catchX: absX(catchAt, rDir) };
    return settle(0);
  }
  if (safe) ev.factors.push('safe return');
  const done = safe ? runBack(catchAt, 18, 5, 0.01, 0.004) : runBack(catchAt, 21, 7, 0.03, 0.01);
  return done ?? settle(6);
}

function newSeries(g: LiveGameState) { g.down = 1; g.distance = Math.min(10, 100 - g.ballOn); }
const ydLine = (b: number) => (b === 50 ? '50' : b < 50 ? `own ${b}` : `opp ${100 - b}`);

// ---------------- PAT ----------------
function doPat(g: LiveGameState, rng: Rng, input: StepInput, mustTwo: boolean, rules: Ruleset): PlayEvent {
  const team = g.possession, opp = other(g, team);
  const c = ctxOf(g, team);
  const choice = mustTwo ? 'two' : input.mgmt?.pat ?? aiPat(g, team);
  let ev: PlayEvent;
  if (choice === 'two') {
    g.ballOn = 97; g.down = 1; g.distance = 3;
    const off = input.off ?? aiOffCall(g, team, rng, rules), def = input.def ?? aiDefCall(g, opp, rng, rules);
    const r = resolvePlay(g, rng, off, def, true);
    ev = r.ev; ev.kind = 'two';
    const good = r.gain >= 3 && !r.turnover;
    ev.result = `Two-point try: ${good ? 'GOOD' : 'no good'} — ${ev.result}`;
    if (good) { score(g, team, 2); ev.score = { team, pts: 2, type: '2PT' }; }
    ev.anim.endX = absX(Math.min(100, 97 + Math.max(r.gain, -5)), ev.dirOffense);
  } else {
    ev = baseEvent(g, 'xp', '');
    const k = c.depth.K[0]; ev.kicker = k;
    const a = aggregate(c).k;
    const p = clamp(0.93 + (a.kac - 70) / 300 - g.weather.wind / 300, 0.75, 0.995);
    addStat(g, k, 'xpa');
    if (rng.chance(p)) { score(g, team, 1); addStat(g, k, 'xpm'); ev.score = { team, pts: 1, type: 'XP' }; ev.result = 'Extra point is GOOD.'; }
    else ev.result = 'Extra point is NO GOOD.';
    ev.anim = { type: 'kick', startX: absX(85, ev.dirOffense), endX: absX(100, ev.dirOffense) };
  }
  postScore(g, team, rules);
  return ev;
}

/** After any score attempt completes: regulation -> kickoff by scorer; OT -> next possession. */
function postScore(g: LiveGameState, scorer: string, rules: Ruleset) {
  if (g.ot.period > 0) { endOtPossession(g, rules); return; }
  g.phase = 'kickoff'; g.possession = other(g, scorer); g.ballOn = 25; g.down = 1; g.distance = 10; g.clockRunning = false;
}

// ---------------- scrimmage ----------------
interface Resolved { ev: PlayEvent; gain: number; turnover: null | 'int' | 'fumble'; clockStops: boolean; elapsed: number; returnTd: boolean; turnoverSpot?: number; retYds?: number }

function doScrimmage(g: LiveGameState, rng: Rng, input: StepInput, need: Extract<Need, { kind: 'scrimmage' }>, rules: Ruleset): PlayEvent {
  const off = need.offense, def = need.defense;
  const oc = ctxOf(g, off), dc = ctxOf(g, def);
  const S = side(g, off), D = side(g, def);
  // two-point shootout (3rd OT on)
  if (g.ot.twoPtShootout) {
    g.ballOn = 97; g.down = 1; g.distance = 3;
    const r = resolvePlay(g, rng, input.off ?? aiOffCall(g, off, rng, rules), input.def ?? aiDefCall(g, def, rng, rules), true);
    const good = r.gain >= 3 && !r.turnover;
    r.ev.kind = 'two';
    r.ev.result = `OT two-point attempt: ${good ? 'GOOD' : 'no good'} — ${r.ev.result}`;
    if (good) { score(g, off, 2); r.ev.score = { team: off, pts: 2, type: '2PT' }; }
    endOtPossession(g, rules);
    return r.ev;
  }
  // fourth down management decision
  if (need.fourthDown) {
    const choice = input.mgmt?.fourth ?? aiFourth(g, off);
    if (choice === 'punt' && g.ot.period === 0) return input.mgmt?.fake ? doFake(g, rng, 'punt', rules) : doPunt(g, rng, input.mgmt?.punt);
    if (choice === 'fg') return input.mgmt?.fake ? doFake(g, rng, 'fg', rules) : doFieldGoal(g, rng, rules);
  }
  // spike / kneel
  const offCall = input.off ?? aiOffCall(g, off, rng, rules);
  if (offCall.special === 'kneel') {
    const ev = baseEvent(g, 'kneel', `${oc.abbr} QB takes a knee.`);
    ev.offCall = offCall; ev.yards = -1; ev.passer = oc.depth.QB[0];
    addStat(g, oc.depth.QB[0], 'rushAtt'); addStat(g, oc.depth.QB[0], 'rushYds', -1);
    g.team[S].plays++; g.team[S].yds -= 1; g.team[S].rushYds -= 1;
    g.ballOn = Math.max(1, g.ballOn - 1); g.clock = Math.max(0, g.clock - 3); g.team[S].top += 3;
    ev.anim = { type: 'kneel', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(g.ballOn, ev.dirOffense) };
    advanceDown(g, ev, -1, rules); g.clockRunning = true;
    return ev;
  }
  if (offCall.special === 'spike') {
    const ev = baseEvent(g, 'spike', `${oc.abbr} spikes the ball to stop the clock.`);
    ev.offCall = offCall; ev.passer = oc.depth.QB[0];
    addStat(g, oc.depth.QB[0], 'passAtt'); g.team[S].plays++;
    g.clock = Math.max(0, g.clock - 2); g.clockRunning = false;
    ev.anim = { type: 'none', startX: absX(g.ballOn, ev.dirOffense), endX: absX(g.ballOn, ev.dirOffense) };
    advanceDown(g, ev, 0, rules);
    return ev;
  }
  const defCall = input.def ?? aiDefCall(g, def, rng, rules);
  // pre-snap penalty
  // crowd noise: only the visiting offense hears it (loudness tracks the score and the quarter)
  const noise = dc.homeBoost && dc.crowd ? liveNoise(dc.crowd, g.score[D] - g.score[S], g.quarter) : 0;
  const risk = noise ? noiseRisk(noise, oc.comms, oc.pl[oc.depth.QB[0]]?.r.iq ?? 65, oc.emphO.includes('crowd_noise')) : null;
  const crowd = risk ? risk.falseStart : dc.homeBoost && dc.crowd === undefined && !oc.emphO.includes('crowd_noise') ? 0.012 : 0;
  if (rng.chance(0.022 + crowd) && g.force !== 'no-flag') {
    const offense = rng.chance(0.6);
    const ev = baseEvent(g, 'penalty', '');
    ev.offCall = offCall; ev.defCall = defCall;
    if (offense) {
      const yds = Math.min(5, Math.floor((g.ballOn - 1) / 2) || 1);
      ev.penalty = { on: off, yards: -yds, name: 'False start' };
      g.ballOn -= yds; g.distance += yds; ev.result = `False start, ${oc.abbr}. ${yds}-yard penalty.`;
      if (crowd) ev.factors.push('crowd noise disrupted the snap count');
    } else {
      const yds = Math.min(5, Math.floor((100 - g.ballOn) / 2) || 1);
      ev.penalty = { on: def, yards: yds, name: 'Offside' };
      g.ballOn += yds; g.distance -= yds; ev.result = `Offside, ${dc.abbr}. ${yds}-yard penalty.`;
      if (g.distance <= 0) { newSeries(g); ev.firstDown = true; ev.result += ' Automatic first down.'; }
    }
    const pen = ev.penalty!.on === off ? S : D; g.team[pen].penalties++; g.team[pen].penYds += Math.abs(ev.penalty!.yards);
    ev.anim = { type: 'none', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(g.ballOn, ev.dirOffense) };
    g.clockRunning = false;
    return ev;
  }
  const bust = !!risk && risk.bust > 0 && rng.chance(risk.bust);
  const r = resolvePlay(g, rng, offCall, defCall, false, { bust, noise });
  const ev = r.ev;
  if (bust) ev.noiseBust = true;
  if (oc.comms === 'wristband') r.elapsed += 3;
  if (g.force === 'first' && !r.turnover && r.gain < g.distance) adjustGain(g, r, g.distance - r.gain);
  if (g.force === 'short' && !r.turnover && g.ballOn + r.gain >= 100) adjustGain(g, r, 99 - g.ballOn - r.gain);
  ev.offCaller = input.offCaller; ev.defCaller = input.defCaller;
  g.team[S].plays++;
  if (g.down === 3) g.team[S].thirdAtt++;
  // fatigue
  const fo = `${off}:off`, fd = `${def}:def`;
  const tempoTax = offCall.tempo === 'hurry' ? 0.8 : 0;
  g.fatigue[fo] = clamp((g.fatigue[fo] ?? 0) + 1.0 * (1 - oc.conditioning * 0.35), 0, 100);
  g.fatigue[fd] = clamp((g.fatigue[fd] ?? 0) + (1.15 + tempoTax) * (1 - dc.conditioning * 0.35) * (1 - (dc.rotation.DL ?? 0) * 0.3), 0, 100);
  g.fatigue[`${off}:def`] = Math.max(0, (g.fatigue[`${off}:def`] ?? 0) - 1.6);
  g.fatigue[`${def}:off`] = Math.max(0, (g.fatigue[`${def}:off`] ?? 0) - 1.6);
  // tendencies observed by the defense (after the fact — never the pending call)
  const cat = CONCEPTS[offCall.concept]?.cat ?? 'inside_run';
  const bucket = situationBucket(g);
  const t = (g.tendencies[off] ??= {});
  const isRun = ['inside_run', 'outside_run', 'option'].includes(cat);
  t[`${bucket}:${isRun ? 'run' : 'pass'}`] = (t[`${bucket}:${isRun ? 'run' : 'pass'}`] ?? 0) + 1;
  t[`cat:${cat}`] = (t[`cat:${cat}`] ?? 0) + 1;
  t[`def:${defCall.emphasis}`] = (t[`def:${defCall.emphasis}`] ?? 0);
  const memo = (g.memory[off] ??= {});
  const m = (memo[cat] ??= { n: 0, y: 0 }); m.n++; m.y += r.turnover ? -15 : r.gain;
  const dt = (g.tendencies[def] ??= {}); dt[`def:${defCall.emphasis}`] = (dt[`def:${defCall.emphasis}`] ?? 0) + 1;
  // scouting counts (no random draws): coverages, fronts and pressure for the defense; formations for the offense
  for (const k of [`cov:${defCall.coverage}`, `front:${defCall.front}`, `press:${defCall.pressure}`, `dsit:${bucket}:${defCall.coverage}`]) dt[k] = (dt[k] ?? 0) + 1;
  t[`form:${offCall.formation}`] = (t[`form:${offCall.formation}`] ?? 0) + 1;
  // clock
  const elapsed = Math.min(g.clock, r.elapsed);
  if (g.ot.period === 0) { g.clock -= elapsed; g.team[S].top += elapsed; }
  // turnovers
  if (r.turnover) {
    g.team[S].turnovers++;
    const spot = r.turnoverSpot ?? g.ballOn + r.gain; // in offense coords
    let newBall = 100 - spot + (r.retYds ?? 0);
    if (r.returnTd || newBall >= 100) {
      g.possession = def; g.ballOn = 100;
      ev.score = { team: def, pts: 6, type: r.turnover === 'int' ? 'INT TD' : 'Fumble TD' };
      score(g, def, 6);
      ev.result += ` Returned for a TOUCHDOWN!`;
      if (g.ot.period > 0) { endOtPossession(g, rules); return ev; } // OT: defensive score ends the game? keep simple: counts & ends possession
      g.phase = 'pat'; g.clockRunning = false;
      return ev;
    }
    if (newBall <= 0) newBall = 20; // touchback on return into own end zone
    if (g.ot.period > 0) { endOtPossession(g, rules); return ev; }
    g.possession = def; g.ballOn = clamp(newBall, 1, 99); newSeries(g);
    g.clockRunning = false; g.drives++; g.team[D].drives++; g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  }
  const newBall = g.ballOn + r.gain;
  if (newBall >= 100) {
    ev.score = { team: off, pts: 6, type: 'TD' }; score(g, off, 6);
    g.ballOn = 100; ev.result += ' TOUCHDOWN!'; ev.firstDown = true;
    if (g.down === 3) g.team[S].thirdConv++;
    g.phase = 'pat'; g.clockRunning = false;
    return ev;
  }
  if (newBall <= 0) {
    ev.score = { team: def, pts: 2, type: 'Safety' }; score(g, def, 2);
    ev.result += ' SAFETY!';
    if (g.ot.period > 0) { endOtPossession(g, rules); return ev; }
    g.phase = 'kickoff'; g.safetyKick = true; g.possession = def; g.ballOn = 25; g.clockRunning = false;
    return ev;
  }
  g.ballOn = newBall;
  const wasThird = g.down === 3;
  const gotFirst = advanceDown(g, ev, r.gain, rules);
  if (gotFirst && wasThird) g.team[S].thirdConv++;
  // clock status for next snap (college: first downs only stop the clock in the final 2:00 of a half)
  const lastTwo = (g.quarter === 2 || g.quarter >= 4) && g.clock <= 120;
  g.clockRunning = !r.clockStops && !(gotFirst && lastTwo && rules.clock.firstDownClockStopsOnlyLast2Min);
  return ev;
}

/** Updates down/distance after a gain; returns true on first down. Handles turnover on downs. */
function advanceDown(g: LiveGameState, ev: PlayEvent, gain: number, rules: Ruleset): boolean {
  const S = side(g, g.possession);
  if (gain >= g.distance) {
    newSeries(g); ev.firstDown = true; g.team[S].firstDowns++;
    return true;
  }
  g.down++; g.distance -= gain;
  if (g.down > 4) {
    ev.turnover = 'downs'; ev.result += ' Turnover on downs.';
    if (g.ot.period > 0) { endOtPossession(g, rules); return false; }
    const def = other(g, g.possession);
    g.possession = def; g.ballOn = 100 - g.ballOn; newSeries(g); g.clockRunning = false;
    g.drives++; g.team[side(g, def)].drives++; g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
  }
  return false;
}

function doPunt(g: LiveGameState, rng: Rng, styleReq?: PuntType): PlayEvent {
  const off = g.possession, def = other(g, off);
  const oc = ctxOf(g, off), dc = ctxOf(g, def);
  const ev = baseEvent(g, 'punt', '');
  const p = aggregate(oc).p;
  const punter = oc.depth.P[0] ?? oc.depth.K[0];
  const style: PuntType = styleReq ?? planOf(g, off).punt;
  const pr = planOf(g, def).pr;
  ev.kicker = punter;
  g.team[side(g, off)].plays++;
  if (style !== 'normal') ev.factors.push(style === 'directional' ? 'directional punt' : 'rugby punt');
  if (pr === 'block') {
    ev.factors.push(`${dc.abbr} rushing for the block`);
    if (rng.chance(0.025)) {
      // roughing the kicker: offense keeps the ball
      const yds = Math.min(15, Math.floor((100 - g.ballOn) / 2));
      ev.kind = 'penalty'; ev.penalty = { on: def, yards: yds, name: 'Roughing the kicker' };
      g.ballOn += yds; newSeries(g); ev.firstDown = true;
      ev.result = `Roughing the kicker, ${dc.abbr}! ${yds} yards and an automatic first down for ${oc.abbr}.`;
      g.team[side(g, def)].penalties++; g.team[side(g, def)].penYds += yds;
      ev.anim = { type: 'none', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(g.ballOn, ev.dirOffense) };
      g.clock = Math.max(0, g.clock - 5); g.clockRunning = false;
      return ev;
    }
  }
  const blockP = (pr === 'block' ? 0.035 : 0.006) * (style === 'rugby' ? 0.5 : 1);
  if (rng.chance(blockP)) {
    const spot = g.ballOn - 7;
    ev.result = `Punt BLOCKED! ${dc.abbr} recovers.`; ev.factors.push('punt block');
    g.possession = def; g.ballOn = clamp(100 - spot, 1, 99); newSeries(g);
    ev.anim = { type: 'punt', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(spot, ev.dirOffense) };
    g.clock = Math.max(0, g.clock - 4); g.clockRunning = false; g.drives++; g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  }
  let endOpp: number; // receiving team coords
  const fieldLeft = 100 - g.ballOn;
  if (style === 'directional' && fieldLeft < 58) {
    // short field: aim for the corner and kick it out of bounds or have the gunners down it
    const target = Math.round(rng.normal(7 + g.weather.wind / 10, 4));
    addStat(g, punter, 'punts');
    endOpp = target <= 0 ? 20 : target;
    const grossA = target <= 0 ? fieldLeft : fieldLeft - target;
    addStat(g, punter, 'puntYds', target <= 0 ? fieldLeft - 20 : grossA);
    ev.result = target <= 0 ? `${oc.abbr} coffin-corner punt carries into the end zone — touchback.` : `${oc.abbr} coffin-corner punt goes out of bounds at the ${dc.abbr} ${target}.`;
    if (target > 0 && target < 10) ev.factors.push('pinned inside the 10');
    ev.anim = { type: 'punt', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(endOpp, -ev.dirOffense as 1 | -1), catchX: absX(Math.min(100, g.ballOn + grossA), ev.dirOffense) };
    ev.yards = grossA;
    g.possession = def; g.ballOn = endOpp; newSeries(g);
    g.clock = Math.max(0, g.clock - 6); g.team[side(g, off)].top += 6; g.clockRunning = false; g.drives++; g.team[side(g, def)].drives++;
    g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  }
  const styleYds = style === 'directional' ? -4 : style === 'rugby' ? -3 : 0;
  const gross = Math.round(rng.normal(41 + (p.kpw - 50) * 0.22 - g.weather.wind / 6 + styleYds, 5.5));
  const landing = g.ballOn + gross; // offense coords
  addStat(g, punter, 'punts');
  let net = gross;
  const settle = () => {
    ev.anim = { type: 'punt', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(endOpp, -ev.dirOffense as 1 | -1), catchX: absX(Math.min(100, landing), ev.dirOffense) };
    ev.yards = gross;
    g.possession = def; g.ballOn = endOpp; newSeries(g);
    g.clock = Math.max(0, g.clock - 8); g.team[side(g, off)].top += 8; g.clockRunning = false; g.drives++; g.team[side(g, def)].drives++;
    g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  };
  if (landing >= 100) {
    // aimed punts are more often downed short of the goal line
    const downP = style === 'directional' ? 0.55 : style === 'rugby' ? 0.15 : 0.25;
    if (rng.chance(downP)) {
      endOpp = rng.int(2, 9); net = 100 - g.ballOn - endOpp;
      ev.result = `${oc.abbr} punt downed at the ${ydLine(endOpp)}.`; ev.factors.push('pinned inside the 10');
    } else {
      endOpp = 20; net = 100 - g.ballOn - 20; ev.result = `${oc.abbr} punt into the end zone — touchback.`;
    }
    addStat(g, punter, 'puntYds', net);
    return settle();
  }
  const catchAt = 100 - landing;
  const fairBase = style === 'directional' ? 0.55 : style === 'rugby' ? 0.15 : 0.4;
  const fair = catchAt < 15 || rng.chance(clamp(fairBase + (pr === 'fair' ? 0.45 : 0), 0, 0.95));
  const retMean = (style === 'directional' ? 4 : style === 'rugby' ? 5 : 7) - (pr === 'block' ? 3 : 0) + ((dc.stCoach ?? 40) - (oc.stCoach ?? 40)) / 20;
  let ret = fair ? 0 : Math.max(-2, Math.round(rng.normal(retMean, 6)));
  const bigP = pr === 'block' ? 0.004 : style === 'normal' ? 0.012 : 0.006;
  if (!fair && rng.chance(bigP)) ret = 100;
  endOpp = clamp(catchAt + ret, 1, 100);
  ev.returner = dc.depth.WR[2] ?? dc.depth.RB[1];
  addStat(g, punter, 'puntYds', gross);
  if (!fair && endOpp < 100 && rng.chance(0.008)) {
    // muffed punt
    ev.result = `${dc.abbr} MUFFS the punt — ${oc.abbr} recovers at the ${ydLine(100 - catchAt)}!`; ev.turnover = 'fumble';
    g.team[side(g, def)].turnovers++;
    g.ballOn = clamp(100 - catchAt, 1, 99); newSeries(g);
    ev.anim = { type: 'punt', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(Math.min(99, landing), ev.dirOffense), catchX: absX(Math.min(100, landing), ev.dirOffense) };
    g.clock = Math.max(0, g.clock - 7); g.clockRunning = false; g.drives++; g.team[side(g, off)].drives++;
    g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
    return ev;
  }
  if (endOpp >= 100) {
    ev.result = `${dc.abbr} returns the punt for a TOUCHDOWN!`; g.possession = def; g.ballOn = 100;
    ev.score = { team: def, pts: 6, type: 'PR TD' }; score(g, def, 6);
    ev.anim = { type: 'punt', startX: absX(ev.ballOn, ev.dirOffense), endX: absX(100, -ev.dirOffense as 1 | -1), catchX: absX(landing, ev.dirOffense) };
    g.phase = 'pat'; g.clock = Math.max(0, g.clock - 12); g.clockRunning = false;
    return ev;
  }
  ev.result = fair ? `${oc.abbr} punts ${gross} yards; fair catch at the ${ydLine(endOpp)}.` : `${oc.abbr} punts ${gross} yards, returned ${ret} to the ${ydLine(endOpp)}.`;
  ev.returnYards = ret;
  return settle();
}

/** Fake punt / fake field goal: the defense is in its return or block unit, so a short conversion is live. */
function doFake(g: LiveGameState, rng: Rng, from: 'punt' | 'fg', rules: Ruleset): PlayEvent {
  const off = g.possession, def = other(g, off);
  const oc = ctxOf(g, off), dc = ctxOf(g, def);
  const S = side(g, off);
  const ev = baseEvent(g, 'run', '');
  const margin = g.score[side(g, def)] - g.score[S];
  const expected = (g.quarter === 4 && margin > 8) || (g.quarter >= 4 && g.clock < 120 && margin > 0);
  const passFake = rng.chance(from === 'fg' ? 0.55 : 0.45);
  let pSucc = 0.5 - (g.distance - 2) * 0.05 + (expected ? -0.12 : 0.05) - (from === 'fg' ? 0.05 : 0);
  if (from === 'punt' && planOf(g, def).pr === 'block') pSucc += 0.08; // rushers vacate coverage
  pSucc = clamp(pSucc, 0.08, 0.75);
  ev.factors.push(`fake ${from === 'fg' ? 'field goal' : 'punt'}`, expected ? 'defense alert to a fake' : 'caught the defense in its return unit', `success chance ${Math.round(pSucc * 100)}%`);
  const success = rng.chance(pSucc);
  let gain = success ? g.distance + Math.max(0, Math.round(rng.normal(4, 8))) : Math.max(-6, Math.round(rng.normal(-1, 2.5)));
  gain = Math.min(gain, 100 - g.ballOn);
  if (passFake) {
    ev.kind = 'pass';
    const thrower = from === 'fg' ? oc.depth.P[0] ?? oc.depth.K[0] : oc.depth.P[0] ?? oc.depth.QB[0];
    const target = oc.depth.TE[0] ?? oc.depth.WR[0];
    ev.passer = thrower; ev.target = target;
    addStat(g, thrower, 'passAtt');
    if (success) { addStat(g, thrower, 'passCmp'); addStat(g, thrower, 'passYds', gain); addStat(g, target, 'rec'); addStat(g, target, 'recYds', gain); g.team[S].passYds += gain; }
    else gain = 0;
    ev.result = success ? `FAKE ${from === 'fg' ? 'FIELD GOAL' : 'PUNT'}! ${oc.abbr} completes it for ${gain} yards.` : `Fake ${from === 'fg' ? 'field goal' : 'punt'} pass falls incomplete.`;
  } else {
    const runner = from === 'fg' ? oc.depth.K[0] : oc.depth.RB[1] ?? oc.depth.RB[0];
    ev.rusher = runner;
    addStat(g, runner, 'rushAtt'); addStat(g, runner, 'rushYds', gain); g.team[S].rushYds += gain;
    ev.result = success ? `FAKE ${from === 'fg' ? 'FIELD GOAL' : 'PUNT'}! ${oc.abbr} runs for ${gain} yards.` : `Fake ${from === 'fg' ? 'field goal' : 'punt'} stuffed for ${gain} yards.`;
  }
  ev.yards = gain; g.team[S].plays++; g.team[S].yds += gain;
  const startX = absX(g.ballOn, ev.dirOffense);
  g.ballOn += gain;
  ev.anim = { type: passFake ? 'pass' : 'run', startX, endX: absX(g.ballOn, ev.dirOffense) };
  g.clock = Math.max(0, g.clock - (g.ot.period ? 0 : 6)); g.clockRunning = false;
  if (g.ballOn >= 100) {
    ev.result += ' TOUCHDOWN!'; ev.score = { team: off, pts: 6, type: 'TD' }; score(g, off, 6);
    g.phase = 'pat';
    return ev;
  }
  advanceDown(g, ev, gain, rules);
  return ev;
}

export function fgProbability(dist: number, kpw: number, kac: number, wind: number) {
  const range = 47 + (kpw - 60) * 0.35 - wind / 4;
  return clamp(1 / (1 + Math.exp((dist - range) / 5.2)) + (kac - 70) / 400, 0.02, 0.99);
}

function doFieldGoal(g: LiveGameState, rng: Rng, rules: Ruleset): PlayEvent {
  const off = g.possession, def = other(g, off);
  const oc = ctxOf(g, off);
  const ev = baseEvent(g, 'fg', '');
  const k = oc.depth.K[0]; ev.kicker = k;
  const a = aggregate(oc).k;
  const dist = 100 - g.ballOn + 17;
  const p = fgProbability(dist, a.kpw, a.kac, g.weather.wind);
  addStat(g, k, 'fga'); g.team[side(g, off)].plays++;
  ev.anim = { type: 'kick', startX: absX(g.ballOn - 7, ev.dirOffense), endX: absX(100, ev.dirOffense) };
  g.clock = Math.max(0, g.clock - (g.ot.period ? 0 : 5));
  if (rng.chance(p)) {
    addStat(g, k, 'fgm'); score(g, off, 3); ev.score = { team: off, pts: 3, type: 'FG' };
    ev.result = `${dist}-yard field goal is GOOD.`;
    ev.factors.push(`kick probability ${(p * 100).toFixed(0)}%`);
    postScore(g, off, rules);
    return ev;
  }
  ev.result = `${dist}-yard field goal is NO GOOD.`;
  ev.factors.push(`kick probability ${(p * 100).toFixed(0)}%${g.weather.wind > 12 ? ', strong wind' : ''}`);
  if (g.ot.period > 0) { endOtPossession(g, rules); return ev; }
  const spot = g.ballOn - 7;
  g.possession = def; g.ballOn = Math.max(20, 100 - spot); newSeries(g); g.clockRunning = false; g.drives++; g.team[side(g, def)].drives++;
  g.lastDriveStart = g.ballOn; g.possStartClock = g.clock;
  return ev;
}

// ---------------- periods & overtime ----------------
function endOfPeriod(g: LiveGameState, rng: Rng, rules: Ruleset): PlayEvent {
  const ev = baseEvent(g, 'end', '');
  g.clockRunning = false;
  if (g.quarter === 2) {
    ev.result = 'End of first half.';
    g.quarter = 3; g.clock = rules.clock.quarterSeconds; g.timeouts = { home: 3, away: 3 };
    g.phase = 'kickoff'; g.possession = g.firstHalfKicker; g.ballOn = 25; g.down = 1; g.distance = 10; g.halftimeDone = false;
    for (const k of Object.keys(g.fatigue)) g.fatigue[k] *= 0.3;
  } else if (g.quarter === 4) {
    if (g.score.home !== g.score.away) { ev.result = 'FINAL'; g.phase = 'final'; }
    else {
      ev.result = 'End of regulation — OVERTIME.';
      const first = rng.chance(0.5) ? g.homeId : g.awayId;
      g.quarter = 5; g.clock = 0; g.ot = { period: 1, firstPoss: first, possCount: 0, twoPtShootout: false };
      startOtPossession(g, first, rules);
    }
  } else {
    ev.result = `End of quarter ${g.quarter}.`;
    g.quarter++; g.clock = rules.clock.quarterSeconds;
  }
  return ev;
}

function startOtPossession(g: LiveGameState, team: string, rules: Ruleset) {
  g.possession = team; g.ballOn = rules.overtime.startYardLine; g.down = 1; g.distance = 10; g.phase = 'scrimmage';
  g.ot.twoPtShootout = g.ot.period >= rules.overtime.twoPointShootoutFromPeriod;
  if (g.ot.twoPtShootout) { g.ballOn = 97; g.distance = 3; }
  g.drives++; g.team[side(g, team)].drives++;
}

function endOtPossession(g: LiveGameState, rules: Ruleset) {
  g.ot.possCount++;
  g.clockRunning = false;
  if (g.ot.possCount === 1) { startOtPossession(g, other(g, g.ot.firstPoss!), rules); return; }
  if (g.score.home !== g.score.away) { g.phase = 'final'; g.down = 1; g.distance = 10; return; } // no stale 5th down on the last play
  g.ot.period++; g.quarter = 4 + g.ot.period; g.ot.possCount = 0;
  g.ot.firstPoss = other(g, g.ot.firstPoss!);
  startOtPossession(g, g.ot.firstPoss, rules);
}

// ---------------- play resolution ----------------
function pickWeighted(rng: Rng, ids: string[], w: (id: string) => number): string | undefined {
  if (!ids.length) return undefined;
  return rng.weighted(ids, ids.map((id) => Math.max(0.1, w(id))));
}

function resolvePlay(g: LiveGameState, rng: Rng, offCall: OffCall, defCall: DefCall, isTry: boolean, env: { bust?: boolean; noise?: number } = {}): Resolved {
  const off = g.possession, def = other(g, off);
  const oc = ctxOf(g, off), dc = ctxOf(g, def);
  const A = aggregate(oc), B = aggregate(dc);
  const concept = CONCEPTS[offCall.concept] ?? CONCEPTS.inside_zone;
  const form = FORMATIONS[offCall.formation] ?? FORMATIONS.gun11;
  const front = FRONTS[resolveFront(dc.defScheme, defCall.front)] ?? FRONTS['43'];
  const cov = COVERAGES[defCall.coverage] ?? COVERAGES.c3;
  const ev = baseEvent(g, 'run', '');
  ev.offCall = offCall; ev.defCall = defCall;
  const fatO = 1 - (g.fatigue[`${off}:off`] ?? 0) / 260, fatD = 1 - (g.fatigue[`${def}:def`] ?? 0) / 260;
  const scheme = OFF_SCHEMES[oc.offScheme];
  const inScheme = scheme?.concepts.includes(concept.id) ?? false;
  const famO = (oc.famO / 100) * (inScheme ? 1 : 0.55) * Math.min(1, oc.installO / Math.max(1, concept.install * 3));
  const famD = dc.famD / 100;
  const prepEdge = (oc.prepO - dc.prepD) / 110 + (famO - famD) * 0.75 + (oc.homeBoost - dc.homeBoost) * 0.18 + (schemeFit(oc, 'offense') - schemeFit(dc, 'defense')) * 1.2 + ((oc.form ?? 0) - (dc.form ?? 0)) * 0.9;
  const blitz = defCall.pressure !== 'none';
  const blitzBonus = { none: 0, lb: 7, db: 9, zero: 15 }[defCall.pressure];
  const qb = oc.depth.QB[0];
  const rz = g.ballOn >= 80;
  const emph = (unit: string[], e: string) => unit.includes(e);
  let res: Resolved;
  const cat = concept.cat;
  const factor = (s: string) => { if (!ev.factors.includes(s)) ev.factors.push(s); };
  if (!inScheme) factor(`${concept.name} is not in the ${scheme?.name ?? ''} playbook — low familiarity`);
  if (famO < 0.45) factor('offense still learning the scheme (low familiarity)');
  if ((g.fatigue[`${def}:def`] ?? 0) > 45) factor('defensive fatigue slowed pursuit');
  if ((g.fatigue[`${off}:off`] ?? 0) > 45) factor('offensive fatigue showed up up front');

  const isRunCall = cat === 'inside_run' || cat === 'outside_run' || cat === 'option';
  // RPO conversion: QB reads a loaded box and throws
  let rpoThrow = false;
  if (concept.id === 'rpo_glance') {
    const read = 0.55 + (A.qb.iq - 65) / 120 + famO * 0.15;
    rpoThrow = (defCall.emphasis === 'run' || front.box >= 7) ? rng.chance(read) : rng.chance(1 - read);
  }
  if (isRunCall && !rpoThrow) {
    const outside = cat === 'outside_run';
    const rbSkill = outside ? A.rb.spd * 0.45 + A.rb.agi * 0.3 + A.rb.car * 0.25 : A.rb.car * 0.35 + A.rb.agi * 0.3 + A.rb.str * 0.2 + A.rb.spd * 0.15;
    const offRun = (A.ol.rbk * 0.55 + A.te.rbk * 0.12 + rbSkill * 0.33) * fatO * (emph(oc.emphO, 'run_blocking') ? 1.03 : 1);
    const defRun = (B.dl.rsd * 0.42 + B.lb.rsd * 0.33 + B.lb.tak * 0.13 + B.s.tak * 0.12) * fatD * (emph(dc.emphD, 'tackling') ? 1.03 : 1) * (emph(dc.emphD, 'pursuit') && outside ? 1.03 : 1);
    const diff = (offRun - defRun) / 9;
    let mods = form.runMod * 0.25 - front.run * 0.45 + prepEdge;
    if (defCall.emphasis === 'run') mods += concept.vsRunEmph * 0.8;
    if (defCall.emphasis === 'pass') mods += concept.vsPassEmph * 0.8;
    if (defCall.contain) mods += concept.vsContain * 0.8;
    if (blitz) mods += concept.vsBlitz * 0.6;
    if (cat === 'option' && emph(dc.emphD, 'option_defense')) mods -= 1;
    if (rz) mods -= 0.6;
    if (env.bust) { mods -= 2.8; factor('crowd noise: the line never heard the call (missed assignment)'); }
    if (oc.comms === 'silent' && env.noise) mods -= 0.25;
    let gapVacated = false;
    if (blitz && rng.chance(0.25)) { mods += 3.5; gapVacated = true; } else if (blitz) mods -= 0.8;
    let mean = 3.7 + diff + mods;
    let sample = () => Math.round(rng.normal(mean, 3.4));
    let y = sample();
    // backs rotate: the RB2 gets about a third of the carries
    let ballCarrier = (oc.depth.RB[1] && rng.chance(0.33) ? oc.depth.RB[1] : oc.depth.RB[0]) ?? qb;
    if (cat === 'option') {
      const goodRead = rng.chance(clamp(0.5 + (A.qb.iq - B.lb.iq) / 150 + famO * 0.2, 0.2, 0.9));
      const y2 = sample();
      y = goodRead ? Math.max(y, y2) : Math.min(y, y2);
      ballCarrier = rng.chance(0.45) ? qb : ballCarrier;
      factor(goodRead ? 'QB made the correct option read' : 'QB misread the unblocked defender');
    }
    if (concept.id === 'draw' && rng.chance(0.4)) ballCarrier = qb;
    if (concept.id === 'jet' && oc.depth.WR[0]) ballCarrier = oc.depth.WR[1] ?? oc.depth.WR[0];
    y = Math.max(y, -6);
    const breakP = clamp(0.035 + (A.rb.spd - B.s.spd) / 350 + (gapVacated ? 0.08 : 0) + (outside && !defCall.contain ? 0.03 : 0) + (fatD < 0.85 ? 0.02 : 0), 0.005, 0.2);
    if (y > 3 && rng.chance(breakP)) { y += Math.round(8 + -Math.log(Math.max(1e-6, rng.next())) * 16); factor('ballcarrier broke into the secondary'); }
    if (gapVacated) factor(y > 6 ? 'blitz vacated a gap' : 'blitz shot the gap');
    if (diff > 1.3) factor('OL won at the point of attack'); else if (diff < -1.3) factor('DL controlled the line of scrimmage');
    if (outside) { if (defCall.contain) factor(y <= 3 ? 'edge contain set the boundary' : 'runner got outside the contain anyway'); else if (y >= 7) factor('poor edge containment enabled the gain'); }
    if (defCall.emphasis === 'run' && y <= 2) factor('run-emphasis call loaded the box');
    if (defCall.emphasis === 'pass' && y >= 5) factor('light box against a pass-emphasis call');
    y = Math.min(y, 100 - g.ballOn);
    ev.kind = 'run'; ev.rusher = ballCarrier; ev.yards = y;
    const tackler = y >= 100 - g.ballOn ? undefined : pickWeighted(rng, [...dc.depth.LB.slice(0, 3), ...dc.depth.DL.slice(0, 4), ...dc.depth.S.slice(0, 2), ...dc.depth.CB.slice(0, 2)], (id) => {
      const p = dc.pl[id]; const base = p.r.tak; return p.pos === 'LB' ? base * 1.8 : p.pos === 'S' ? base * (y > 8 ? 2.2 : 0.7) : p.pos === 'DL' ? base * (y < 3 ? 1.6 : 0.6) : base * (y > 6 ? 1.2 : 0.4);
    });
    ev.tackler = tackler;
    // fumble
    const fumP = clamp(0.009 + (70 - (oc.pl[ballCarrier]?.r.car ?? 60)) / 2500 - (emph(oc.emphO, 'ball_security') ? 0.004 : 0) + (g.weather.rain ? 0.006 : 0), 0.003, 0.04);
    let turnover: Resolved['turnover'] = null;
    if (!isTry && rng.chance(fumP) && rng.chance(0.5) && g.force !== 'no-fumble') {
      turnover = 'fumble'; ev.turnover = 'fumble'; factor(emph(oc.emphO, 'ball_security') ? 'fumble despite ball-security work' : 'ball security broke down');
      addStat(g, ballCarrier, 'fumLost'); addStat(g, tackler, 'ff');
    }
    addStat(g, ballCarrier, 'rushAtt'); addStat(g, ballCarrier, 'rushYds', y);
    addStat(g, tackler, 'tkl');
    const S = side(g, off); g.team[S].yds += y; g.team[S].rushYds += y;
    if (y >= 100 - g.ballOn && !turnover && !isTry) addStat(g, ballCarrier, 'rushTd');
    const oob = outside && rng.chance(0.3);
    ev.result = `${oc.pl[ballCarrier]?.name ?? 'Runner'} ${y >= 0 ? `runs for ${y}` : `is stopped for a loss of ${-y}`}${tackler && !turnover ? `, tackled by ${dc.pl[tackler]?.name}` : ''}.${turnover ? ` FUMBLE — recovered by ${dc.abbr}.` : ''}`;
    ev.anim = { type: turnover ? 'fumble' : 'run', startX: absX(g.ballOn, ev.dirOffense), endX: absX(g.ballOn + y, ev.dirOffense), formation: form.id, coverage: cov.name, lateral: outside ? (rng.chance(0.5) ? 1 : -1) : 0 };
    res = { ev, gain: y, turnover, clockStops: oob && (g.clock <= 120 && (g.quarter === 2 || g.quarter >= 4)), elapsed: rng.int(4, 7), returnTd: false };
    if (!isTry && !turnover && y > 3 && y < 100 - g.ballOn && rng.chance(0.02) && g.force !== 'no-flag') return holding(g, ev, rng, form.id);
    if (!isTry && !turnover && y < 100 - g.ballOn && rng.chance(0.007) && g.force !== 'no-flag') personalFoul(g, ev, res, tackler ? dc.pl[tackler]?.name : undefined, 'Face mask');
    if (turnover) { const ret = Math.max(0, Math.round(rng.normal(2, 4))); res.retYds = ret; res.turnoverSpot = g.ballOn + y; ev.returnYards = ret; ev.anim.turnoverX = ev.anim.endX; ev.anim.endX = absX(g.ballOn + y - ret, ev.dirOffense); }
    return res;
  }

  // ---------------- passing ----------------
  const depth = rpoThrow ? 7 : concept.depth;
  const isScreen = cat === 'screen';
  const quick = cat === 'quick_pass' || rpoThrow;
  let fooled = false;
  if (cat === 'play_action') { fooled = defCall.emphasis === 'run' ? rng.chance(0.8) : rng.chance(0.25); factor(fooled ? 'play fake froze the second level' : 'defense did not bite on the play fake'); }
  const pro = (A.ol.pbk * 0.85 + A.qb.iq * 0.15) * fatO + (emph(oc.emphO, 'pass_protection') ? 3 : 0) + form.passMod * 0.5;
  const rush = (B.dl.prs * 0.75 + B.lb.prs * 0.25) * fatD + blitzBonus + (emph(dc.emphD, 'pass_rush') ? 3 : 0);
  const timeF = quick ? -0.13 : isScreen ? -0.05 : depth >= 20 ? 0.09 : cat === 'play_action' ? (fooled ? -0.02 : 0.07) : 0.02;
  const pressureP = clamp(0.19 + (rush - pro) / 60 + timeF + (oc.comms === 'silent' && env.noise ? 0.03 : 0), 0.04, 0.75);
  const pressured = rng.chance(pressureP);
  const S = side(g, off);
  // sack / scramble
  if (pressured && !isScreen) {
    const escape = ((A.qb.spd + A.qb.agi) / 2 - 60) / 160;
    const sackP = clamp((quick ? 0.12 : depth >= 20 ? 0.42 : 0.33) - escape, 0.05, 0.6);
    if (!isTry && rng.chance(sackP)) {
      const loss = Math.min(g.ballOn, Math.max(1, Math.round(rng.normal(6.5, 2.5))));
      const sacker = pickWeighted(rng, [...dc.depth.DL.slice(0, 4), ...dc.depth.LB.slice(0, 3), ...(defCall.pressure === 'db' || defCall.pressure === 'zero' ? dc.depth.S.slice(0, 2) : [])], (id) => dc.pl[id].r.prs + (dc.pl[id].pos === 'DL' ? 15 : 0));
      ev.kind = 'sack'; ev.yards = -loss; ev.passer = qb; ev.tackler = sacker;
      factor(blitz ? `${defCall.pressure === 'zero' ? 'zero blitz' : 'blitz'} got home before the throw` : 'four-man rush beat the protection');
      if (rush - pro > 8) factor('pass rush overmatched the offensive line');
      addStat(g, qb, 'sacked'); addStat(g, sacker, 'sacks'); addStat(g, sacker, 'tkl');
      g.team[side(g, def)].sacks++; g.team[S].yds -= loss; g.team[S].passYds -= loss;
      let turnover: Resolved['turnover'] = null;
      if (rng.chance(0.09) && rng.chance(0.55) && g.force !== 'no-fumble') { turnover = 'fumble'; ev.turnover = 'fumble'; addStat(g, sacker, 'ff'); addStat(g, qb, 'fumLost'); factor('strip sack'); }
      ev.result = `${oc.pl[qb]?.name ?? 'QB'} SACKED by ${dc.pl[sacker!]?.name ?? 'the rush'} for a loss of ${loss}.${turnover ? ` FUMBLE — ${dc.abbr} recovers!` : ''}`;
      ev.anim = { type: turnover ? 'fumble' : 'sack', startX: absX(g.ballOn, ev.dirOffense), endX: absX(g.ballOn - loss, ev.dirOffense), formation: form.id, coverage: cov.name };
      const r: Resolved = { ev, gain: -loss, turnover, clockStops: false, elapsed: rng.int(5, 7), returnTd: false };
      if (turnover) { r.turnoverSpot = g.ballOn - loss; r.retYds = Math.max(0, Math.round(rng.normal(3, 6))); ev.anim.turnoverX = ev.anim.endX; ev.anim.endX = absX(g.ballOn - loss - r.retYds, ev.dirOffense); }
      return r;
    }
    if (A.qb.spd > 66 && rng.chance(0.3 + (A.qb.spd - 66) / 100)) {
      const y = Math.min(100 - g.ballOn, Math.max(-2, Math.round(rng.normal(4 + (A.qb.spd - 70) / 8, 4.5))));
      ev.kind = 'scramble'; ev.yards = y; ev.rusher = qb;
      const tackler = pickWeighted(rng, [...dc.depth.LB.slice(0, 3), ...dc.depth.S.slice(0, 2)], (id) => dc.pl[id].r.tak);
      ev.tackler = tackler;
      factor('pressure flushed the QB from the pocket'); if (y > 6) factor('QB mobility turned pressure into yards');
      addStat(g, qb, 'rushAtt'); addStat(g, qb, 'rushYds', y); addStat(g, tackler, 'tkl');
      g.team[S].yds += y; g.team[S].rushYds += y;
      if (y >= 100 - g.ballOn && !isTry) addStat(g, qb, 'rushTd');
      ev.result = `${oc.pl[qb]?.name ?? 'QB'} scrambles for ${y}.`;
      ev.anim = { type: 'run', startX: absX(g.ballOn, ev.dirOffense), endX: absX(g.ballOn + y, ev.dirOffense), formation: form.id, lateral: rng.chance(0.5) ? 1 : -1 };
      return { ev, gain: y, turnover: null, clockStops: rng.chance(0.4) && g.clock <= 120, elapsed: rng.int(5, 8), returnTd: false };
    }
  }
  // target
  const targetPool = concept.id === 'rb_screen' ? oc.depth.RB.slice(0, 1) : concept.id === 'te_screen' ? oc.depth.TE.slice(0, 1) : [...oc.depth.WR.slice(0, 3), ...oc.depth.TE.slice(0, 1), ...oc.depth.RB.slice(0, 1)];
  const target = pickWeighted(rng, targetPool.length ? targetPool : oc.depth.WR, (id) => {
    const p = oc.pl[id]; const base = p.r.cth + p.r.rte + (depth >= 20 ? p.r.spd : 0);
    return p.pos === 'WR' ? base * 1.6 : p.pos === 'TE' ? base * (depth < 15 ? 1.0 : 0.5) : base * (depth <= 5 ? 0.8 : 0.25);
  }) ?? qb;
  const tr = oc.pl[target]?.r ?? A.wr;
  const routeQ = (tr.rte * 0.4 + tr.spd * 0.3 + tr.cth * 0.3) * fatO;
  const covQ = (B.cb.cov * 0.5 + B.s.cov * 0.3 + B.lb.cov * 0.2) * fatD + (emph(dc.emphD, 'coverage_communication') ? 2.5 : 0) + front.pass * 1.2 - (fooled ? 7 : 0);
  let sep = (routeQ - covQ) / 11 + prepEdge * 0.8;
  sep += cov.man ? concept.vsMan : concept.vsZone;
  if (blitz) sep += concept.vsBlitz * (rpoThrow ? 0.5 : 1);
  if (cov.deep >= 3 && depth >= 15) sep += concept.vsDeepShell * (cov.deep - 2) / 2;
  if (cov.under >= 1 && (quick || isScreen)) sep -= 0.8;
  if (defCall.emphasis === 'pass') sep -= 0.6; else if (defCall.emphasis === 'run') sep += 1;
  if (defCall.contain) sep += concept.vsContain * 0.5;
  if (rz) sep -= 0.7;
  if (emph(oc.emphO, 'red_zone') && rz) sep += 0.6;
  if (emph(oc.emphO, 'third_down') && g.down === 3) sep += 0.6;
  if (emph(dc.emphD, 'third_down') && g.down === 3) sep -= 0.6;
  if (emph(oc.emphO, 'two_minute') && g.clock < 150 && (g.quarter === 2 || g.quarter === 4)) sep += 0.5;
  const baseComp = isScreen ? 0.86 : depth <= 6 ? 0.76 : depth <= 12 ? 0.67 : depth <= 18 ? 0.6 : 0.43;
  let comp = baseComp + sep * 0.035 + (A.qb.tha - 70) * 0.006 + (pressured ? (isScreen ? 0.03 : -0.19) : 0) - (depth >= 18 ? g.weather.wind / 120 : 0) - (g.weather.rain ? 0.04 : 0);
  if (oc.comms === 'signals') comp -= depth >= 12 ? 0.025 : 0.01; // simplified menu from the sideline
  if (env.bust) { comp *= 0.45; sep -= 3; factor('crowd noise: the receiver ran the wrong route'); }
  comp = clamp(comp, 0.04, 0.95);
  let intP = 0.021 + (depth > 15 ? 0.018 : 0) - sep * 0.004 + (pressured ? 0.024 : 0) - (A.qb.iq - 70) * 0.0008 + (isScreen ? -0.01 : 0) + (env.bust ? 0.03 : 0);
  intP = clamp(intP, 0.004, 0.12);
  if (isTry) intP *= 0.5;
  const dpiP = !isScreen && depth >= 10 ? 0.022 : 0.006;
  addStat(g, qb, 'passAtt'); addStat(g, target, 'tgt');
  ev.kind = 'pass'; ev.passer = qb; ev.target = target; ev.airYards = depth;
  if (pressured) factor(isScreen ? 'screen punished the aggressive rush' : 'pressure forced a rushed throw');
  if (sep > 2) factor(cov.man ? 'receiver won his matchup in man coverage' : 'receiver found the soft spot in the zone');
  else if (sep < -2) factor(`${cov.name} took the route away`);
  if (blitz && concept.vsBlitz > 1.5 && !pressured) factor('blitz beater was the right call');
  const roll = rng.next();
  const covDefs = [...dc.depth.CB.slice(0, 3), ...dc.depth.S.slice(0, 2), ...dc.depth.LB.slice(0, 2)];
  const defender = pickWeighted(rng, covDefs, (id) => dc.pl[id].r.cov + (dc.pl[id].pos === 'CB' ? 20 : dc.pl[id].pos === 'S' && depth >= 15 ? 25 : 0));
  ev.defender = defender;
  const start = absX(g.ballOn, ev.dirOffense);
  const drop = g.force === 'drop';
  if (roll < intP && !drop) {
    const intAt = Math.min(99, g.ballOn + Math.max(1, depth + Math.round(rng.normal(0, 3))));
    let ret = Math.max(0, Math.round(rng.normal(8, 11)));
    if (rng.chance(0.04)) ret += 40;
    const retTd = (100 - intAt) + ret >= 100;
    ev.turnover = 'int'; ev.returnYards = ret;
    addStat(g, qb, 'passInt'); addStat(g, defender, 'ints');
    factor(pressured ? 'pressure caused an errant throw' : sep < -1 ? 'defender jumped the route' : 'QB forced the ball into coverage');
    ev.result = `${oc.pl[qb]?.name} pass INTERCEPTED by ${dc.pl[defender!]?.name ?? dc.abbr}, returned ${ret} yards.`;
    ev.anim = { type: 'int', startX: start, catchX: absX(intAt, ev.dirOffense), turnoverX: absX(intAt, ev.dirOffense), endX: absX(Math.max(0, intAt - ret), ev.dirOffense), formation: form.id, coverage: cov.name };
    return { ev, gain: intAt - g.ballOn, turnover: 'int', clockStops: true, elapsed: rng.int(6, 9), returnTd: retTd, turnoverSpot: intAt, retYds: ret };
  }
  if ((roll < intP + comp && !drop) || (g.force === 'catch' && roll >= intP + comp)) {
    const air = isScreen ? Math.round(rng.normal(depth, 1.2)) : Math.max(-2, Math.round(rng.normal(depth, depth * 0.22 + 1.5)));
    const yacMean = isScreen ? 5 + (tr.agi - 65) / 10 + (blitz ? 2.5 : 0) : 3.2 + ((tr.spd + tr.agi) / 2 - 70) / 12 + sep * 0.35 + (cov.man && sep > 1 ? 1.5 : 0) - (B.s.tak - 70) / 18;
    let yac = Math.max(0, Math.round(rng.normal(yacMean, 3)));
    if (rng.chance(isScreen ? 0.07 : 0.05)) { yac += Math.round(8 + -Math.log(Math.max(1e-6, rng.next())) * 18); factor('broke a tackle after the catch'); }
    let y = Math.min(100 - g.ballOn, air + yac);
    if (g.ballOn + air >= 100) y = 100 - g.ballOn;
    const tackler = y >= 100 - g.ballOn ? undefined : defender;
    ev.yards = y; ev.tackler = tackler;
    addStat(g, qb, 'passCmp'); addStat(g, qb, 'passYds', y); addStat(g, target, 'rec'); addStat(g, target, 'recYds', y);
    addStat(g, tackler, 'tkl');
    if (y >= 100 - g.ballOn && !isTry) { addStat(g, qb, 'passTd'); addStat(g, target, 'recTd'); }
    g.team[S].yds += y; g.team[S].passYds += y;
    ev.result = `${oc.pl[qb]?.name} complete to ${oc.pl[target]?.name ?? 'receiver'} for ${y}${y === 1 ? ' yard' : ' yards'}.`;
    // holding (accepted only if the gain was positive)
    if (!isTry && y > 3 && rng.chance(0.022) && g.force !== 'no-flag') return holding(g, ev, rng, form.id);
    const oob = rng.chance(isScreen ? 0.15 : 0.3);
    ev.anim = { type: 'pass', startX: start, catchX: absX(Math.min(100, Math.max(0, g.ballOn + air)), ev.dirOffense), endX: absX(g.ballOn + y, ev.dirOffense), formation: form.id, coverage: cov.name, routes: [concept.id] };
    const done: Resolved = { ev, gain: y, turnover: null, clockStops: oob && g.clock <= 120 && (g.quarter === 2 || g.quarter >= 4), elapsed: rng.int(5, 8), returnTd: false };
    if (!isTry && pressured && y < 100 - g.ballOn && rng.chance(0.04) && g.force !== 'no-flag') personalFoul(g, ev, done, undefined, 'Roughing the passer');
    return done;
  }
  // incomplete (possibly DPI)
  if (!isTry && rng.chance(dpiP) && g.force !== 'no-flag') {
    const yds = Math.min(15, Math.max(5, depth), 100 - g.ballOn - 1);
    const S2 = side(g, def);
    ev.kind = 'penalty'; ev.penalty = { on: def, yards: yds, name: 'Pass interference', live: true };
    addStat(g, qb, 'passAtt', -1); addStat(g, target, 'tgt', -1);
    g.team[S2].penalties++; g.team[S2].penYds += yds;
    ev.result = `Pass interference on ${dc.pl[defender!]?.name ?? dc.abbr}. ${yds} yards, automatic first down.`;
    factor('defender was beaten and grabbed');
    ev.yards = yds;
    ev.anim = { type: 'pass', startX: start, catchX: absX(g.ballOn + yds, ev.dirOffense), endX: absX(g.ballOn + yds, ev.dirOffense), formation: form.id };
    const r: Resolved = { ev, gain: yds, turnover: null, clockStops: true, elapsed: rng.int(5, 7), returnTd: false };
    // force first down
    g.distance = Math.min(g.distance, yds);
    return r;
  }
  if (!isTry && rng.chance(pressured ? 0.03 : 0.012) && g.force !== 'no-flag') {
    const rough = pressured;
    const yds = Math.min(rough ? 15 : 5, 100 - g.ballOn - 1);
    const S2 = side(g, def);
    ev.kind = 'penalty'; ev.penalty = { on: def, yards: yds, name: rough ? 'Roughing the passer' : 'Defensive holding', live: true };
    addStat(g, qb, 'passAtt', -1); addStat(g, target, 'tgt', -1);
    g.team[S2].penalties++; g.team[S2].penYds += yds;
    ev.result = rough ? `Incomplete, but ${dc.abbr} is flagged for roughing the passer. ${yds} yards, automatic first down.` : `Incomplete, but defensive holding on ${dc.pl[defender!]?.name ?? dc.abbr}. ${yds} yards, automatic first down.`;
    factor(rough ? 'late hit on the quarterback' : 'defender grabbed the receiver off the line');
    ev.yards = yds;
    ev.anim = { type: 'pass', startX: start, catchX: absX(Math.min(100, g.ballOn + Math.max(1, depth)), ev.dirOffense), endX: absX(g.ballOn + yds, ev.dirOffense), formation: form.id };
    g.distance = Math.min(g.distance, yds);
    return { ev, gain: yds, turnover: null, clockStops: true, elapsed: rng.int(4, 7), returnTd: false };
  }
  if (rng.chance(0.35) && defender) { addStat(g, defender, 'pbu'); ev.result = `Pass to ${oc.pl[target]?.name ?? 'receiver'} broken up by ${dc.pl[defender]?.name}.`; }
  else ev.result = `${oc.pl[qb]?.name}'s pass to ${oc.pl[target]?.name ?? 'receiver'} falls incomplete.`;
  ev.anim = { type: 'pass', startX: start, catchX: absX(Math.min(100, g.ballOn + Math.max(1, depth)), ev.dirOffense), endX: start, formation: form.id, coverage: cov.name, routes: [concept.id] };
  return { ev, gain: 0, turnover: null, clockStops: true, elapsed: rng.int(4, 7), returnTd: false };
}

function holding(g: LiveGameState, ev: PlayEvent, rng: Rng, form: string): Resolved {
  const off = g.possession;
  const S = side(g, off);
  // undo the completion stats and enforce 10 yards from the previous spot
  const y = ev.yards;
  if (ev.kind === 'run') {
    addStat(g, ev.rusher, 'rushAtt', -1); addStat(g, ev.rusher, 'rushYds', -y);
    g.team[S].yds -= y; g.team[S].rushYds -= y;
  } else {
    addStat(g, ev.passer, 'passCmp', -1); addStat(g, ev.passer, 'passYds', -y); addStat(g, ev.target, 'rec', -1); addStat(g, ev.target, 'recYds', -y);
    addStat(g, ev.passer, 'passAtt', -1); addStat(g, ev.target, 'tgt', -1);
    g.team[S].yds -= y; g.team[S].passYds -= y;
  }
  addStat(g, ev.tackler, 'tkl', -1);
  const yds = Math.min(10, Math.floor(g.ballOn / 2));
  ev.kind = 'penalty'; ev.penalty = { on: off, yards: -yds, name: 'Holding', live: true }; ev.yards = -yds;
  g.team[S].penalties++; g.team[S].penYds += yds;
  ev.result = `Holding on ${ctxOf(g, off).abbr} wipes out a ${y}-yard gain. ${yds}-yard penalty, replay the down.`;
  ev.factors.push(ev.rusher ? 'a blocker held to spring the run' : 'offensive line held to sustain the block');
  ev.anim = { type: 'none', startX: absX(g.ballOn, ev.dirOffense), endX: absX(g.ballOn - yds, ev.dirOffense), formation: form };
  g.ballOn -= yds; g.distance += yds; g.down--; // replay down (advanceDown will add it back)
  return { ev, gain: 0, turnover: null, clockStops: true, elapsed: rng.int(5, 7), returnTd: false };
}

/** Replay review moved the spot: fix the gain and the box score. */
function adjustGain(g: LiveGameState, r: Resolved, delta: number) {
  const ev = r.ev, S = side(g, g.possession);
  const old = r.gain, wasTd = g.ballOn + old >= 100;
  r.gain += delta; ev.yards += delta;
  const carrier = ev.kind === 'pass' ? ev.target : ev.rusher;
  if (ev.kind === 'pass') { addStat(g, ev.passer, 'passYds', delta); addStat(g, ev.target, 'recYds', delta); g.team[S].passYds += delta; }
  else { addStat(g, ev.rusher, 'rushYds', delta); g.team[S].rushYds += delta; }
  g.team[S].yds += delta;
  if (wasTd && g.ballOn + r.gain < 100) {
    if (ev.kind === 'pass') { addStat(g, ev.passer, 'passTd', -1); addStat(g, ev.target, 'recTd', -1); } else addStat(g, carrier, 'rushTd', -1);
  }
  ev.result = ev.result.replace(`for ${old}`, `for ${r.gain}`);
  ev.anim.endX = absX(g.ballOn + r.gain, ev.dirOffense);
}

/** 15-yard personal foul tacked onto the end of a play: automatic first down. */
function personalFoul(g: LiveGameState, ev: PlayEvent, res: Resolved, who: string | undefined, name: string) {
  const def = other(g, g.possession);
  const yds = Math.min(15, Math.floor((100 - g.ballOn - res.gain) / 2)); // half the distance near the goal
  if (yds < 1) return;
  const S2 = side(g, def);
  ev.penalty = { on: def, yards: yds, name, live: true };
  g.team[S2].penalties++; g.team[S2].penYds += yds;
  ev.result += ` FLAG: ${name}${who ? ` on ${who}` : ''}, ${yds} yards tacked on, automatic first down.`;
  ev.factors.push(name === 'Face mask' ? 'tackler grabbed the face mask' : 'late hit on the quarterback');
  res.gain += yds; res.clockStops = true;
  ev.anim.endX = absX(g.ballOn + res.gain, ev.dirOffense);
  g.distance = Math.min(g.distance, res.gain);
}

// ---------------- replay review ----------------
function hash01(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
/** Marks close calls a coach could challenge (or penalties a team could decline). Uses a hash, not the game RNG, so play outcomes are unchanged. */
function tagReview(g: LiveGameState, ev: PlayEvent) {
  const roll = hash01(`${g.seed}:${ev.n}:${g.events.length}:review`);
  const truth = hash01(`${g.seed}:${g.events.length}:truth`);
  const off = ev.offense, def = ev.defense;
  let r: Omit<NonNullable<PlayEvent['review']>, 'hint' | 'wrong'> & { p: number } | null = null;
  const incomplete = ev.kind === 'pass' && !ev.turnover && !ev.score && /incomplete|broken up/.test(ev.result);
  if (ev.penalty?.live) r = { force: 'no-flag', benefits: ev.penalty.on, label: `${ev.penalty.name} flag`, p: 0.3 };
  else if (ev.turnover === 'fumble') r = { force: 'no-fumble', benefits: off, label: 'Fumble — was he down first?', p: 0.35 };
  else if (ev.turnover === 'int') r = { force: 'drop', benefits: off, label: 'Interception — did it hit the ground?', p: 0.25 };
  else if (ev.score?.type === 'TD' && ev.ballOn + ev.yards >= 100 && (ev.kind === 'run' || ev.kind === 'pass') && 100 - ev.ballOn <= 12) r = { force: 'short', benefits: def, label: 'Touchdown — did the ball break the plane?', p: 0.25 };
  else if (incomplete && roll < 0.18) r = { force: 'catch', benefits: off, label: 'Incomplete — was it a catch?', p: 0.32 };
  else if (ev.kind === 'pass' && !ev.turnover && !ev.score && ev.yards > 6 && roll < 0.06) r = { force: 'drop', benefits: def, label: 'Catch — did he secure it?', p: 0.28 };
  else if ((ev.kind === 'run' || ev.kind === 'pass' || ev.kind === 'scramble') && !ev.firstDown && !ev.turnover && ev.distance - ev.yards === 1 && roll < 0.6) r = { force: 'first', benefits: off, label: `Spot — short of the line to gain by inches`, p: 0.4 };
  if (!r) return;
  const wrong = truth < r.p;
  const hints: Record<ForceKind, [string, string]> = {
    'catch': ['The end-zone angle shows both feet down and control', 'One angle looks like a catch, another shows the ball moving'],
    'drop': ['The ball clearly hits the turf before he controls it', 'Hard to tell — his hands look underneath it'],
    'no-flag': ['The replay shows almost no contact', 'There was contact; it could go either way'],
    'no-fumble': ['His knee looks down before the ball comes out', 'The ball looks loose right as he hits the ground'],
    'first': ['The broadcast angle has the nose of the ball past the stick', 'It is going to be close — inches either way'],
    'short': ['His knee touches at the 1 before the ball crosses', 'The ball looks like it just breaks the plane'],
  };
  const strong = wrong ? truth < r.p * 0.75 : truth > 0.85;
  ev.review = { force: r.force, benefits: r.benefits, label: r.label, hint: hints[r.force][strong ? 0 : 1] + (strong ? '.' : '…'), wrong };
}

// ---------------- full simulation ----------------
export function simulateToEnd(g: LiveGameState, rules: Ruleset, maxEvents = 600, until?: (g: LiveGameState) => boolean) {
  let guard = 0;
  while (g.phase !== 'final' && guard++ < maxEvents) {
    if (until && until(g)) return;
    step(g, {}, g.events.length, rules);
  }
  if (g.phase !== 'final') {
    // safety valve: should never happen; end the game with current score (counted in soak test)
    g.phase = 'final';
  }
}

/** Injury roll used by the season layer after a game (per-player exposure from participation). */
export function participants(ctx: GameTeamCtx): string[] {
  const ids: string[] = [];
  for (const [pos, n] of Object.entries(STARTERS)) ids.push(...ctx.depth[pos as keyof typeof STARTERS].slice(0, n + 1));
  return ids;
}
export type { OffCategory };
