// Season orchestration: one shared calendar, daily processing, game days, rankings, postseason,
// offseason rollover. Every processor is idempotent (keys in w.processed).
import type { BoxScore, GameRef, LiveGameState, Player, SeasonStats, WorldState, CalendarEvent, SeasonRecord } from './types';
import { RULESETS, rulesetForSeason, type Ruleset, dayOf, dateLabel } from '../data/ruleset2026';
import { G5, IND_POOL, type BowlDef } from '../data/bowls2026';
import { Rng, clamp, seedRng } from './rng';
import { generateSchedule, weekDay } from './schedule';
import { buildCtx } from './engine/context';
import { newLiveGame, simulateToEnd, participants } from './engine/game';
import { aiSTPlan } from './engine/ai';
import { CONCEPTS } from './engine/playbook';
import { ovr, emptyStats, prospectToPlayer, makePlayer, setPidCounter, getPidCounter, fullName } from './players';
import { autoDepth, nextId, ROSTER_TEMPLATE, rosterTarget, talentBase, tierOf, userSchool, userCoach } from './world';
import { aiPlan, resolvePractice } from './practice';
import { generateClass, rebuildBoards, recruitingWeek, signingDay, recountCommits } from './recruiting';
import { addNews, sendInbox } from './news';
import { endRegularSeasonCareer, processSearches, applyPendingMove, seasonEndCareer, midseasonCheck, updateUserInterest } from './career';
import { portalStage, portalDaily } from './portal';
import { expireCommitments, offseasonFinances } from './finance';
import type { Pos } from './types';
import { resolvePromises } from './actions';
import { realignOffseason } from './realign';
import { quickGame } from './quick';
import { nilWeekly } from './nil';
import { storiesWeekly, storiesAfterGame, storiesInjury } from './stories';
import { feedWeekly, feedAfterGame, hcDirective, judgeDirective } from './media';
import { boostersSeasonEnd } from './boosters';
import { draftDecisionsOpen, draftDeadline, runDraft } from './draft';
import { skillsWeekly, skillsAfterWin, skillsSeasonEnd, coordinatorDepartures, departuresDaily, gameRepsDev, repsFactor } from './skills';
import { seedBoard } from './actions';
import { advanceBracket, autoBidsFor, bracketSize, cfpSite, confTitleGames, fbsPlayoffSize, fcsPlayoffSize, fcsSite } from './bracket';
import { NY6, CELEBRATION_BOWL, semiPair, venueLabel } from '../data/venues';
import { recordsAfterGame, recordsSeasonEnd, milestonesAfterGame, recordTitle, selectAllTeams } from './trophies';
import { tvWeekly, tvAfterGame } from './tv';
import { contractSeasonEnd } from './negotiate';
import { scoutAfterGame, selfScout, scoutReport } from './scout';
import { COVERAGES } from './engine/playbook';
import { crowdLevel, liveNoise, aiComms, rivalryForm, venueWeekly, aiOffseasonBuild } from './venue';
const COVERAGE_NAME = (k: string) => COVERAGES[k]?.name ?? k;
import { refreshInvites } from './marquee';
import { recordFootballH2H } from './h2hfb';
import { cfpReveal, heismanFinalists, awardsShow, heismanCeremony, addCeremony } from './honors';

export function rulesetFor(w: WorldState): Ruleset {
  const r = rulesetForSeason(RULESETS[w.rulesetId], w.season);
  const fbs = fbsPlayoffSize(w), fcs = fcsPlayoffSize(w);
  if (fbs === r.cfp.teams && fcs === r.fcsPlayoffs.teams) return r;
  // never mutate the shared ruleset: copy the parts the playoff size changes
  return { ...r, cfp: { ...r.cfp, teams: fbs, autoConfChamps: autoBidsFor(fbs), byes: bracketSize(fbs) - fbs }, fcsPlayoffs: { ...r.fcsPlayoffs, teams: fcs, seeds: bracketSize(fcs) - fcs } };
}
export const dow = (day: number) => (4 + day) % 7; // 0 = Sunday (day 0 = Thu Jan 1, 2026)
const yearShift = (w: WorldState) => Math.round((w.season - 2026) * 364);

export function withRng<T>(w: WorldState, fn: (r: Rng) => T): T { const r = new Rng(w.rng); const out = fn(r); w.rng = r.state; return out; }
export function withPids<T>(w: WorldState, fn: () => T): T { setPidCounter(w.counters.pid ?? 0); const out = fn(); w.counters.pid = getPidCounter(); return out; }

// ---------------------------------------------------------------- season start
export function startSeason(w: WorldState) {
  const key = `season-start:${w.season}`;
  if (w.processed[key]) return;
  w.processed[key] = true;
  const r = rulesetFor(w);
  withRng(w, (rng) => {
    for (const g of generateSchedule(w, r, rng)) w.games[g.id] = g;
    refreshInvites(w, rng);
    for (const pr of Object.values(w.programs)) {
      const starters = pr.roster.map((id) => w.players[id]).filter(Boolean).sort((a, b) => ovr(b) - ovr(a)).slice(0, 24);
      const avg = starters.reduce((a, p) => a + ovr(p), 0) / Math.max(1, starters.length);
      const fresh = 1500 + (avg - 58) * 22;
      pr.elo = pr.history.length ? pr.elo * 0.45 + fresh * 0.55 : fresh;
      pr.tendencies = {}; pr.scout = {}; pr.scoutGames = 0; pr.board = []; pr.classCommits = 0;
    }
    for (const p of Object.values(w.players)) { if (!p.schoolId) continue; const o = ovr(p); p.ovrStart = o; if (!w.fastSim || p.schoolId === userSchool(w)) { const h = (p.ovrHist ??= []); if (!h.length || h[h.length - 1].s !== w.season) h.push({ s: w.season, o }); if (h.length > 6) h.shift(); } }
    if (!w.fastSim) { generateClass(w, w.season + 1, rng); rebuildBoards(w, rng, userSchool(w), userAuth(w)); } // fast-forward signs quick classes at rollover
  });
  buildCalendar(w);
  updateRankings(w);
  addNews(w, 'season', `The ${w.season} season begins: ${Object.keys(w.schools).length} programs (${Object.values(w.schools).filter((s) => s.subdivision === 'FBS').length} FBS, ${Object.values(w.schools).filter((s) => s.subdivision === 'FCS').length} FCS).`, [], []);
}

export function userAuth(w: WorldState) {
  const c = userCoach(w);
  if (w.user.autoRecruit) return { offense: false, defense: false }; // delegated: the staff build the board for every position
  return { offense: !!c.job?.authority.offenseRecruit, defense: !!c.job?.authority.defenseRecruit };
}

function buildCalendar(w: WorldState) {
  const r = rulesetFor(w), sh = yearShift(w);
  const ev = (day: number, kind: string, label: string): CalendarEvent => ({ id: `${kind}:${w.season}`, day, kind, label, done: false });
  const lastFbs = weekDay(r, r.calendar.regularWeeksFBS), lastFcs = weekDay(r, r.calendar.regularWeeksFCS);
  w.calendar = [
    ev(dayOf(2026, 8, 3) + sh, 'camp', 'Fall camp opens'),
    ev(lastFcs + 1, 'fcs-selection', 'FCS playoff selection'),
    ev(lastFbs + 1, 'regular-end', 'Regular season ends: evaluations & coaching changes'),
    ev(r.recruiting.earlySigningDay, 'early-signing', 'Early signing period'),
    ev(weekDay(r, r.calendar.confChampWeek) + 1, 'cfp-selection', 'CFP selection & bowl invitations'),
    ev(dayOf(2026, 12, 7) + sh, 'heisman-finalists', 'Heisman Trophy finalists announced'),
    ev(dayOf(2026, 12, 10) + sh, 'awards', 'College Football Awards show'),
    ev(dayOf(2026, 12, 12) + sh, 'heisman', 'Heisman Trophy ceremony'),
    ev(r.portal.windows[0][0], 'portal-open', 'Transfer portal window opens'),
    ev(r.portal.windows[0][1], 'portal-close', 'Transfer portal window closes'),
    ev(r.cfp.finalDay + 1, 'season-end', 'Season complete: archive & offseason'),
    ev(r.recruiting.nationalSigningDay, 'nsd', 'National signing day'),
    ...draftEvents(w),
    // CFP committee rankings: Tuesdays from the week after week 9 until the week of selection
    ...rankingRevealDays(w).map((day, i) => ({ id: `cfp-rank${i + 1}:${w.season}`, day, kind: 'cfp-rank', label: `CFP rankings reveal #${i + 1}`, done: false })),
    ev(dayOf(2027, 3, 20) + sh, 'spring', 'Spring practice'),
    ev(dayOf(2027, 5, 20) + sh, 'rollover', `Roster turnover → ${w.season + 1} season`),
  ];
}

function draftEvents(w: WorldState): CalendarEvent[] {
  const r = rulesetFor(w), sh = yearShift(w);
  const ev = (day: number, kind: string, label: string): CalendarEvent => ({ id: `${kind}:${w.season}`, day, kind, label, done: false });
  return [
    ev(r.cfp.finalDay + 1, 'draft-open', 'NFL draft decisions: underclassmen weigh leaving'),
    ev(r.cfp.finalDay + 8, 'draft-deadline', 'NFL early-entry deadline (game date)'),
    ev(dayOf(2027, 4, 29) + sh, 'nfl-draft', w.season === 2026 ? 'NFL Draft (Washington, D.C.)' : 'NFL Draft'),
  ];
}

/** 2026: Nov 3, 10, 17, 24 and Dec 1; the final ranking comes with selection on Dec 6. */
export function rankingRevealDays(w: WorldState) {
  const r = rulesetFor(w), sel = weekDay(r, r.calendar.confChampWeek) + 1, out: number[] = [];
  for (let d = dayOf(2026, 11, 3) + yearShift(w); d < sel; d += 7) out.push(d);
  return out;
}

// ---------------------------------------------------------------- daily processing
export interface AdvanceResult { stopped: string[] }

export function userGameToday(w: WorldState): GameRef | null {
  const sid = userSchool(w);
  if (!sid) return null;
  return Object.values(w.games).find((g) => g.day === w.day && g.status !== 'final' && (g.homeId === sid || g.awayId === sid)) ?? null;
}

/** Advance exactly one day. Will not leave a day on which the user's game is unplayed. */
export function advanceDay(w: WorldState): AdvanceResult {
  const stopped: string[] = [];
  if (w.live) return { stopped: ['A game is in progress — finish it first.'] };
  const ug = userGameToday(w);
  if (ug) return { stopped: ['Your game today has not been played.'] };
  // finish today's remaining games (left open when the user stayed to watch some) then move to tomorrow
  const left = Object.values(w.games).filter((g) => g.day === w.day && g.status === 'scheduled');
  if (left.length || (w.processed[`gday-open:${w.day}`] && !w.processed[`gday:${w.day}`])) resolveGameDay(w);
  w.day += 1;
  w.processed[`day:${w.day}`] = true;
  const d = dow(w.day);
  const sid = userSchool(w);
  // pending job move takes effect on its effective date
  applyPendingMove(w);
  if (!w.calendar.some((e) => e.kind === 'nfl-draft')) w.calendar.push(...draftEvents(w).filter((e) => e.day >= w.day)); // saves from before the draft existed
  for (const ev of w.calendar) if (ev.day === w.day && !ev.done) { runCalendarEvent(w, ev); ev.done = true; stopped.push(ev.label); }
  if (w.phase === 'preseason' && w.day >= rulesetFor(w).calendar.week1Day - 6) w.phase = 'regular';
  // weekly cadence
  if (d === 0) weeklySunday(w);
  if (d === 3 && !w.fastSim) withRng(w, (rng) => { if (inRecruitingSeason(w)) recruitingWeek(w, rng, sid); });
  if (d === 4) practiceDay(w);
  if (!w.fastSim) { withRng(w, (rng) => portalDaily(w, rng)); departuresDaily(w); }
  if (d === 1) { w.user.weeklyHoursUsed = 0; w.user.lastHoursReset = w.day; }
  // searches & offers move every few days
  if (d === 2 || d === 5) withRng(w, (rng) => processSearches(w, rng));
  // game day: other games resolve; the user's game stops the clock for the user
  const games = Object.values(w.games).filter((g) => g.day === w.day && g.status === 'scheduled');
  const mine = games.find((g) => sid && (g.homeId === sid || g.awayId === sid));
  if (mine) { stopped.push('Game day'); return { stopped }; }
  const watched = games.filter((g) => w.user.watch?.includes(g.id));
  if (watched.length) { w.processed[`gday-open:${w.day}`] = true; stopped.push(`Featured game today: ${w.schools[watched[0].awayId].name} at ${w.schools[watched[0].homeId].name}`); return { stopped }; }
  if (games.length) resolveGameDay(w);
  // offers about to expire
  for (const o of w.user.offers) if (o.status === 'open' && o.deadline - w.day <= 1) stopped.push(`Job offer from ${w.schools[o.schoolId].name} expires soon`);
  return { stopped };
}

function inRecruitingSeason(w: WorldState) {
  const r = rulesetFor(w);
  return w.day <= r.recruiting.nationalSigningDay;
}

/** Resolve today's remaining games. `userPlayed` = the user's game just finished, so brackets advance even if it was the only game today. */
export function resolveGameDay(w: WorldState, userPlayed = false) {
  const games = Object.values(w.games).filter((g) => g.day === w.day && g.status === 'scheduled');
  for (const g of games) simGame(w, g.id);
  if (games.length || userPlayed || w.processed[`gday-open:${w.day}`]) { afterGameDay(w); w.processed[`gday:${w.day}`] = true; }
  if (w.user.watch) w.user.watch = w.user.watch.filter((id) => w.games[id]?.status === 'scheduled');
}

export function weatherFor(w: WorldState, g: GameRef, rng: Rng) {
  const s = w.schools[g.homeId];
  const seasonDay = g.day - rulesetFor(w).calendar.week1Day;
  const temp = Math.round(86 - seasonDay * 0.33 - (s.lat - 30) * 1.3 + rng.normal(0, 6));
  return { temp, wind: Math.max(0, Math.round(rng.normal(7, 5))), rain: rng.chance(0.12) };
}

export function createLive(w: WorldState, gameId: string): LiveGameState {
  const g = w.games[gameId];
  const home = buildCtx(w, g.homeId, !g.neutral), away = buildCtx(w, g.awayId, false);
  const rng = new Rng(seedRng(`${w.seed}:${gameId}:wx`));
  const weather = weatherFor(w, g, rng);
  const live = newLiveGame(gameId, home, away, `${w.seed}:${gameId}`, weather);
  // each AI staff picks its special teams plan for this matchup (the user's plan replaces theirs in startUserGame)
  const plan = (self: typeof home, opp: typeof home) => { const { why: _w, ...p } = aiSTPlan(self, opp, weather, new Rng(seedRng(`${w.seed}:${gameId}:st:${self.id}`))); return p; };
  live.stPlan = { [g.homeId]: plan(home, away), [g.awayId]: plan(away, home) };
  // the staff facing the user may break its own coverage tendency
  const sid = userSchool(w);
  const H = live.ctx.home, A = live.ctx.away; // newLiveGame copies the contexts: set game-day fields on the live copies
  if (sid && (g.homeId === sid || g.awayId === sid)) { const ai = g.homeId === sid ? A : H; ai.avoidCov = selfScout(w, ai.id, gameId); }
  // crowd noise for the visiting offense, and how each staff handles it
  H.crowd = crowdLevel(w, g);
  const noisy = liveNoise(H.crowd, 0, 1);
  const commsFor = (c: typeof H) => c.id === sid ? (w.programs[c.id].comms ?? 'verbal') : aiComms(noisy, c.tacticsHC, `${w.seed}:${gameId}:comms:${c.id}`);
  A.comms = commsFor(A); H.comms = sid === H.id ? (w.programs[H.id].comms ?? 'verbal') : 'verbal';
  // rivalry: throw out the records
  const rf = rivalryForm(w, g);
  H.form = (H.form ?? 0) + rf.home; A.form = (A.form ?? 0) + rf.away;
  return live;
}

export function simGame(w: WorldState, gameId: string) {
  const g = w.games[gameId];
  if (g.status === 'final') return;
  if (w.fastSim) { const r = quickGame(w, gameId); if (r) updateElo(w, g, r.home, r.away); return; }
  const live = createLive(w, gameId);
  simulateToEnd(live, rulesetFor(w));
  applyGameResult(w, live);
}

const STAT_KEYS = Object.keys(emptyStats()) as (keyof SeasonStats)[];

export function applyGameResult(w: WorldState, live: LiveGameState) {
  const g = w.games[live.gameId];
  if (g.status === 'final') return; // idempotent
  const sid = userSchool(w);
  const isUser = !!sid && (g.homeId === sid || g.awayId === sid);
  const box: BoxScore = {
    id: nextId(w, 'b'), gameId: g.id, homeId: g.homeId, awayId: g.awayId, home: live.score.home, away: live.score.away,
    ot: Math.max(0, live.ot.period), quarters: live.quarterScores, team: live.team, players: live.stats,
    events: isUser ? live.events : undefined,
    summary: live.events.filter((e) => e.score).map((e) => `Q${e.quarter > 4 ? 'OT' : e.quarter} ${w.schools[e.score!.team].abbr} ${e.score!.type}: ${e.result}`),
  };
  w.boxes[box.id] = box;
  g.result = { home: live.score.home, away: live.score.away, ot: box.ot, boxId: box.id };
  g.status = 'final';
  recordFootballH2H(w, g);
  w.counters.finals = (w.counters.finals ?? 0) + 1;
  // player stats & participation
  for (const [pid, st] of Object.entries(live.stats)) {
    const p = w.players[pid]; if (!p) continue;
    for (const k of STAT_KEYS) if (st[k]) p.stats[k] += st[k]!;
  }
  withRng(w, (rng) => {
    for (const side of ['home', 'away'] as const) {
      const ctx = live.ctx[side];
      const ids = new Set([...participants(ctx), ...Object.keys(live.stats).filter((id) => w.players[id]?.schoolId === ctx.id)]);
      for (const id of ids) {
        const p = w.players[id]; if (!p) continue;
        p.stats.gp++; p.gamesThisSeason++;
        if (['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos)) p.stats.snapsOff += 1; else if (p.pos !== 'K' && p.pos !== 'P') p.stats.snapsDef += 1;
        // game injuries
        const exp = 0.012 * ((110 - p.durability) / 40);
        if (!p.injury && rng.chance(exp)) {
          const weeks = rng.weighted([1, 2, 3, 4, 6, 10], [35, 22, 15, 12, 9, 7]);
          p.injury = { weeks, desc: rng.pick(['ankle sprain', 'knee', 'shoulder', 'concussion', 'hamstring', 'foot', 'wrist']) };
          if (ovr(p) >= 70 || isUser) addNews(w, 'injury', `${w.schools[ctx.id].abbr} ${p.pos} ${fullName(p)} injured (${p.injury.desc}), out ~${weeks} wk.`, [ctx.id], [p.id]);
        }
        p.fatigue = clamp(p.fatigue + 18, 0, 100);
      }
      if (!w.fastSim) gameRepsDev(w, [...ids], live.stats, live.score.home === live.score.away ? null : live.score.home > live.score.away ? g.homeId : g.awayId, rng);
      // offensive tendencies for scouting
      const pr = w.programs[ctx.id];
      const t = live.tendencies[ctx.id] ?? {};
      for (const [k, v] of Object.entries(t)) if (k.startsWith('cat:')) pr.tendencies[k.slice(4)] = (pr.tendencies[k.slice(4)] ?? 0) + v;
      scoutAfterGame(pr, t);
    }
  });
  const res = updateElo(w, g, live.score.home, live.score.away);
  if (!w.fastSim && res !== 0.5) skillsAfterWin(w, res === 1 ? g.homeId : g.awayId);
  if (!w.fastSim) { recordsAfterGame(w, g, box); milestonesAfterGame(w, g); tvAfterGame(w, g); }
  if (isUser && sid) {
    const opp = g.homeId === sid ? live.ctx.away : live.ctx.home;
    if (opp.avoidCov) {
      const t = live.tendencies[opp.id] ?? {}, tot = Object.entries(t).filter(([k]) => k.startsWith('cov:')).reduce((a, [, v]) => a + v, 0) || 1;
      const used = (t[`cov:${opp.avoidCov}`] ?? 0) / tot, season = scoutReport(w, opp.id).covs.find((c) => c.key === opp.avoidCov)?.pct ?? 0;
      sendInbox(w, 'Quality control', `${w.schools[opp.id].abbr} broke tendency`, `They knew their own numbers too: ${COVERAGE_NAME(opp.avoidCov)} was ${Math.round(season * 100)}% of their calls on the season and ${Math.round(used * 100)}% against us.`, 'scouting');
    }
  }
  if (isUser && !w.fastSim) { storiesAfterGame(w, g.id, live.stats); storiesInjury(w); if (sid) feedAfterGame(w, live, sid); if (live.userTeam) judgeDirective(w, live); }
  if (isUser) {
    const won = (g.homeId === sid && res === 1) || (g.awayId === sid && res === 0);
    const opp = g.homeId === sid ? g.awayId : g.homeId;
    sendInbox(w, 'Staff', `${won ? 'Win' : 'Loss'} vs ${w.schools[opp].name}: ${g.homeId === sid ? box.home : box.away}-${g.homeId === sid ? box.away : box.home}`, box.summary.slice(0, 8).join('\n') || 'Box score available.', 'game');
  }
  if (g.kind !== 'regular') addNews(w, 'postseason', `${g.name ?? g.kind}: ${w.schools[g.homeId].name} ${box.home}, ${w.schools[g.awayId].name} ${box.away}${box.ot ? ' (OT)' : ''}.`, [g.homeId, g.awayId], []);
}

function updateElo(w: WorldState, g: GameRef, home: number, away: number) {
  const H = w.programs[g.homeId], A = w.programs[g.awayId];
  const hfa = g.neutral ? 0 : 55;
  const exp = 1 / (1 + Math.pow(10, (A.elo - H.elo - hfa) / 400));
  const res = home > away ? 1 : home < away ? 0 : 0.5;
  const mov = Math.log(Math.abs(home - away) + 1) * (2.2 / ((res === 1 ? H.elo - A.elo : A.elo - H.elo) * 0.001 + 2.2));
  const k = 28 * Math.max(0.6, mov);
  H.elo += k * (res - exp); A.elo -= k * (res - exp);
  return res;
}

function afterGameDay(w: WorldState) {
  advanceBrackets(w);
}

function weeklySunday(w: WorldState) {
  const key = `sunday:${w.day}`;
  if (w.processed[key]) return; w.processed[key] = true;
  tvWeekly(w);
  venueWeekly(w);
  for (const p of Object.values(w.players)) {
    if (p.injury) { p.injury.weeks--; if (p.injury.weeks <= 0) p.injury = null; }
    p.fatigue = Math.max(0, p.fatigue - 25);
  }
  updateRankings(w);
  if (!w.fastSim) { skillsWeekly(w); nilWeekly(w); withRng(w, (rng) => storiesWeekly(w, rng)); coordinatorTargets(w); withRng(w, (rng) => { feedWeekly(w, rng); hcDirective(w, rng); }); }
  const wk = Math.floor((w.day - rulesetFor(w).calendar.week1Day) / 7) + 1;
  if (wk === 5) resolvePromises(w);
  // depth charts: AI units keep depth current (user's units are user-owned unless delegated)
  const sid = userSchool(w), c = userCoach(w);
  const thin = w.fastSim && Math.floor(w.day / 7) % 2 === 1; // fast-forward: depth charts every other week
  for (const pr of Object.values(w.programs)) {
    if (thin) continue;
    if (pr.id !== sid) autoDepth(w, pr.id);
    else {
      const keep: ('offense' | 'defense' | 'special')[] = [];
      if (c.job?.authority.callOffense && !w.user.autoPractice) keep.push('offense');
      if (c.job?.authority.callDefense && !w.user.autoPractice) keep.push('defense');
      if (c.job?.role === 'HC' && !w.user.autoPractice) keep.push('special');
      const auto = (['offense', 'defense', 'special'] as const).filter((u) => !keep.includes(u));
      autoDepth(w, pr.id, keep.length ? auto : undefined);
    }
  }
  if (w.phase === 'regular' || w.phase === 'preseason') {
    withRng(w, (rng) => { if ((w.day % 28) < 7 && !w.fastSim) rebuildBoards(w, rng, sid, userAuth(w)); midseasonCheck(w, rng); });
    updateUserInterest(w);
  }
  // scouting report for the user's next opponent
  if (sid) {
    const next = Object.values(w.games).filter((g) => g.status === 'scheduled' && (g.homeId === sid || g.awayId === sid) && g.day > w.day).sort((a, b) => a.day - b.day)[0];
    if (next && next.day - w.day <= 6) {
      const opp = next.homeId === sid ? next.awayId : next.homeId;
      const t = w.programs[opp].tendencies;
      const tot = Object.values(t).reduce((a, b) => a + b, 0) || 1;
      const runPct = ((t.inside_run ?? 0) + (t.outside_run ?? 0) + (t.option ?? 0)) / tot;
      sendInbox(w, 'Quality control', `Scouting report: ${w.schools[opp].name}`, `${w.schools[opp].name} runs a ${w.programs[opp].offScheme} offense and a ${w.programs[opp].defScheme} defense. Season run rate ${(runPct * 100).toFixed(0)}%. Elo ${Math.round(w.programs[opp].elo)} vs our ${Math.round(w.programs[sid].elo)}.`, 'scouting');
    }
  }
}

function practiceDay(w: WorldState) {
  if (w.phase === 'offseason' || w.fastSim) return;
  const sid = userSchool(w), c = userCoach(w);
  withRng(w, (rng) => {
    const key = `${w.season}:${w.day}`;
    for (const pr of Object.values(w.programs)) {
      for (const unit of ['offense', 'defense'] as const) {
        const userOwns = pr.id === sid && !w.user.autoPractice && ((unit === 'offense' && c.job?.authority.callOffense) || (unit === 'defense' && c.job?.authority.callDefense));
        if (!userOwns) pr.practice[unit] = aiPlan(w, pr.id, unit, rng);
        const res = resolvePractice(w, pr.id, unit, key, rng);
        if (res && userOwns && res.injuries.length) sendInbox(w, unit === 'offense' ? 'Offensive staff' : 'Defensive staff', `Practice report (${unit})`, res.reports.join('\n') || 'Solid week of work.', 'practice');
      }
    }
  });
}

// ---------------------------------------------------------------- standings & rankings
export interface StandRow { id: string; w: number; l: number; cw: number; cl: number; pf: number; pa: number }
export function teamRecord(w: WorldState, id: string, season = w.season, includePost = true): StandRow {
  const row: StandRow = { id, w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0 };
  for (const g of Object.values(w.games)) {
    if (g.season !== season || g.status !== 'final' || !g.result) continue;
    if (g.homeId !== id && g.awayId !== id) continue;
    if (!includePost && g.kind !== 'regular') continue;
    const mine = g.homeId === id ? g.result.home : g.result.away, theirs = g.homeId === id ? g.result.away : g.result.home;
    row.pf += mine; row.pa += theirs;
    if (mine > theirs) { row.w++; if (g.confGame) row.cw++; } else { row.l++; if (g.confGame) row.cl++; }
  }
  return row;
}
const REC_CACHE = new WeakMap<WorldState, { key: string; val: Record<string, StandRow> }>();
export function allRecords(w: WorldState, season = w.season): Record<string, StandRow> {
  const key = `${season}:${w.counters.finals ?? 0}`;
  const c = REC_CACHE.get(w);
  if (c && c.key === key) return c.val;
  const val = computeRecords(w, season);
  REC_CACHE.set(w, { key, val });
  return val;
}
function computeRecords(w: WorldState, season: number): Record<string, StandRow> {
  const out: Record<string, StandRow> = {};
  for (const id of Object.keys(w.schools)) out[id] = { id, w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0 };
  for (const g of Object.values(w.games)) {
    if (g.season !== season || g.status !== 'final' || !g.result) continue;
    for (const id of [g.homeId, g.awayId]) {
      const row = out[id]; if (!row) continue;
      const mine = g.homeId === id ? g.result.home : g.result.away, theirs = g.homeId === id ? g.result.away : g.result.home;
      row.pf += mine; row.pa += theirs;
      if (mine > theirs) { row.w++; if (g.confGame) row.cw++; } else { row.l++; if (g.confGame) row.cl++; }
    }
  }
  return out;
}

/** Conference standings with tiebreakers: conf win%, head-to-head, overall win%, rating. */
export function confStandings(w: WorldState, confId: string, season = w.season): (StandRow & { tiebreak?: string })[] {
  const recs = allRecords(w, season);
  const ids = Object.values(w.schools).filter((s) => s.conference === confId).map((s) => s.id);
  const pct = (a: number, b: number) => (a + b ? a / (a + b) : 0);
  // head-to-head results inside the conference, indexed once
  const inConf = new Set(ids), pair = new Map<string, number>();
  for (const g of Object.values(w.games)) {
    if (g.season !== season || g.status !== 'final' || !g.result || !inConf.has(g.homeId) || !inConf.has(g.awayId)) continue;
    const hw = g.result.home > g.result.away ? 1 : -1;
    pair.set(`${g.homeId}|${g.awayId}`, (pair.get(`${g.homeId}|${g.awayId}`) ?? 0) + hw);
    pair.set(`${g.awayId}|${g.homeId}`, (pair.get(`${g.awayId}|${g.homeId}`) ?? 0) - hw);
  }
  const h2h = (a: string, b: string) => pair.get(`${a}|${b}`) ?? 0;
  const rows = ids.map((id) => ({ ...recs[id] }));
  rows.sort((x, y) => {
    const d = pct(y.cw, y.cl) - pct(x.cw, x.cl); if (Math.abs(d) > 1e-9) return d;
    const h = h2h(y.id, x.id); if (h) { (x as any).tiebreak = (y as any).tiebreak = 'head-to-head'; return h; }
    const o = pct(y.w, y.l) - pct(x.w, x.l); if (Math.abs(o) > 1e-9) { (x as any).tiebreak = (y as any).tiebreak = 'overall record'; return o; }
    (x as any).tiebreak = (y as any).tiebreak = 'rating'; return w.programs[y.id].elo - w.programs[x.id].elo;
  });
  return rows;
}

export function rankScore(w: WorldState, id: string, rec: StandRow) {
  return w.programs[id].elo + rec.w * 18 - rec.l * 30;
}
export function updateRankings(w: WorldState) {
  const recs = allRecords(w);
  const sortSub = (sub: 'FBS' | 'FCS') => Object.values(w.schools).filter((s) => s.subdivision === sub).map((s) => s.id).sort((a, b) => rankScore(w, b, recs[b]) - rankScore(w, a, recs[a]));
  w.rankings = { fbs: sortSub('FBS'), fcs: sortSub('FCS'), week: w.day };
}
export const rankOf = (w: WorldState, id: string) => {
  const sub = w.schools[id].subdivision === 'FBS' ? w.rankings.fbs : w.rankings.fcs;
  const i = sub.indexOf(id); return i >= 0 ? i + 1 : 999;
};

// ---------------------------------------------------------------- postseason
function addGame(w: WorldState, g: Omit<GameRef, 'id' | 'season' | 'status' | 'week'>): GameRef {
  const ref: GameRef = { ...g, id: nextId(w, 'g'), season: w.season, week: 99, status: 'scheduled' };
  w.games[ref.id] = ref;
  return ref;
}

const BOWLS = ['Gasparilla', 'Cure', 'Myrtle Beach', 'Frisco', 'Boca Raton', 'New Mexico', 'LA', 'Independence', 'Hawai\'i', 'Camellia', 'Famous Idaho Potato', 'GameAbove Sports', 'Armed Forces', 'Birmingham', 'First Responder', 'Rate', 'Fenway', 'Pinstripe', 'Military', 'Music City', 'Holiday', 'Las Vegas', 'Texas', 'Alamo', 'Sun', 'Liberty', 'Duke\'s Mayo', 'Pop-Tarts', 'Gator', 'Arizona', 'Citrus', 'ReliaQuest', 'Bahamas', 'Go Bowling', 'Salute to Veterans', 'Xbox'];

function runCalendarEvent(w: WorldState, ev: CalendarEvent) {
  const key = `cal:${ev.id}`;
  if (w.processed[key]) return; w.processed[key] = true;
  const r = rulesetFor(w);
  switch (ev.kind) {
    case 'camp': w.phase = 'preseason'; break;
    case 'fcs-selection': fcsSelection(w, r); break;
    case 'regular-end': {
      w.phase = 'postseason';
      confChampionships(w, r);
      withRng(w, (rng) => { endRegularSeasonCareer(w, rng); portalStage(w, rng, 'season-end'); });
      break;
    }
    case 'early-signing': withRng(w, (rng) => signingDay(w, rng, false)); break;
    case 'cfp-selection': cfpSelection(w, r); bowlSelection(w, r); conferenceTitles(w); break;
    case 'cfp-rank': if (!w.fastSim) cfpReveal(w, false); break;
    case 'heisman-finalists': heismanFinalists(w); break;
    case 'awards': if (ev.label === 'Awards announced') awards(w); else awardsShow(w); selectAllTeams(w); break; // older saves keep the old event
    case 'heisman': heismanCeremony(w); break;
    case 'portal-open': withRng(w, (rng) => portalStage(w, rng, 'open')); break;
    case 'portal-close': withRng(w, (rng) => portalStage(w, rng, 'close')); break;
    case 'season-end': archiveSeason(w); w.phase = 'offseason'; withRng(w, (rng) => { seasonEndCareer(w, rng); skillsSeasonEnd(w); boostersSeasonEnd(w); contractSeasonEnd(w); if (!w.fastSim) coordinatorDepartures(w, rng); }); break;
    case 'draft-open': draftDecisionsOpen(w); break;
    case 'draft-deadline': draftDeadline(w); break;
    case 'nfl-draft': runDraft(w); break;
    case 'nsd': withRng(w, (rng) => signingDay(w, rng, true)); break;
    case 'spring': springPractice(w); break;
    case 'rollover': rollover(w); break;
  }
}

export function champion(w: WorldState, confId: string): string | undefined {
  const g = Object.values(w.games).find((x) => x.season === w.season && x.kind === 'conf-champ' && x.name?.startsWith(w.conferences[confId].short) && x.status === 'final');
  if (g?.result) return g.result.home > g.result.away ? g.homeId : g.awayId;
  return confStandings(w, confId)[0]?.id;
}

function confChampionships(w: WorldState, r: Ruleset) {
  for (const c of Object.values(w.conferences)) {
    if (!c.championshipGame || c.confGames === 0) continue;
    if (c.subdivision === 'FCS' && c.fcsPlayoffs !== false) continue; // FCS playoff conferences crown regular-season champions
    if (c.subdivision === 'FBS' && !confTitleGames(w)) continue; // a 24-team playoff replaces title games
    const st = confStandings(w, c.id);
    if (st.length < 2) continue;
    const [a, b] = st;
    addGame(w, { day: weekDay(r, r.calendar.confChampWeek), homeId: a.id, awayId: b.id, neutral: true, kind: 'conf-champ', confGame: false, name: `${c.short} Championship` });
    addNews(w, 'postseason', `${c.short} Championship set: ${w.schools[a.id].name} vs ${w.schools[b.id].name}.`, [a.id, b.id], []);
  }
}

function fcsSelection(w: WorldState, r: Ruleset) {
  updateRankings(w);
  const auto: string[] = [];
  for (const c of Object.values(w.conferences)) if (c.subdivision === 'FCS' && c.autoBid && c.confGames > 0) { const ch = confStandings(w, c.id)[0]?.id; if (ch) { auto.push(ch); w.postseason.confChamps[c.id] = ch; } }
  const excluded = new Set<string>();
  for (const c of Object.values(w.conferences)) if (c.subdivision === 'FCS' && c.fcsPlayoffs === false) {
    for (const s of Object.values(w.schools)) if (s.conference === c.id && (c.id === 'swac' || confStandings(w, c.id)[0]?.id === s.id)) excluded.add(s.id);
  }
  const fr = (id: string) => { const i = w.rankings.fcs.indexOf(id); return i < 0 ? 999 : i; };
  // a small field can hold fewer teams than there are automatic bids: the best-ranked champions get in
  const field = [...auto].sort((a, b) => fr(a) - fr(b)).slice(0, r.fcsPlayoffs.teams);
  for (const id of w.rankings.fcs) { if (field.length >= r.fcsPlayoffs.teams) break; if (!field.includes(id) && !excluded.has(id)) field.push(id); }
  const seeded = [...field].sort((a, b) => fr(a) - fr(b));
  w.postseason.fcs = { seeds: seeded, field, games: [] };
  advanceBracket(w, seeded, w.postseason.fcs.games, (rd) => fcsSite(r, rd), (g) => addGame(w, g), 'fcs-playoff');
  addNews(w, 'postseason', `FCS playoff field announced (${field.length} teams). Top seed: ${w.schools[seeded[0]].name}. Automatic bids: ${auto.length}.`, field, []);
  const sid = userSchool(w);
  if (sid && w.schools[sid].subdivision === 'FCS') sendInbox(w, 'Athletics', field.includes(sid) ? 'We are in the FCS playoffs!' : 'FCS playoff field announced', field.includes(sid) ? `Seed #${seeded.indexOf(sid) + 1} of ${field.length}.` : 'We did not make the field this year.', 'news');
}

function winner(w: WorldState, gid: string) { const g = w.games[gid]; return g.result!.home > g.result!.away ? g.homeId : g.awayId; }

function advanceBrackets(w: WorldState) {
  const r = rulesetFor(w);
  const fcs = w.postseason.fcs;
  if (fcs && !fcs.champion) {
    const ch = advanceBracket(w, fcs.seeds, fcs.games, (rd) => fcsSite(r, rd), (g) => addGame(w, g), 'fcs-playoff');
    if (ch) {
      fcs.champion = ch;
      wonTitle(w, ch, 'national', 'FCS National Champions');
      addNews(w, 'champion', `${w.schools[fcs.champion].name} wins the ${w.season} FCS national championship!`, [fcs.champion], []);
    }
  }
  // SWAC title game → Celebration Bowl
  const swac = Object.values(w.games).find((g) => g.season === w.season && g.kind === 'conf-champ' && g.name?.startsWith('SWAC') && g.status === 'final');
  const meac = Object.values(w.conferences).find((c) => c.id === 'meac');
  if (swac && meac && !Object.values(w.games).some((g) => g.season === w.season && g.kind === 'celebration')) {
    const meacChamp = confStandings(w, 'meac')[0]?.id;
    if (meacChamp) addGame(w, { day: r.fcsPlayoffs.celebrationBowlDay, homeId: winner(w, swac.id), awayId: meacChamp, neutral: true, kind: 'celebration', confGame: false, name: 'Celebration Bowl', site: venueLabel(CELEBRATION_BOWL) });
  }
  const cfp = w.postseason.cfp;
  if (cfp && !cfp.champion) {
    const ch = advanceBracket(w, cfp.seeds, cfp.games, (rd, i) => cfpSite(r, w.season, cfp.seeds.length, rd, i), (g) => addGame(w, g), 'cfp');
    if (ch) {
      cfp.champion = ch;
      wonTitle(w, ch, 'national', 'National Champions');
      addNews(w, 'champion', `${w.schools[cfp.champion].name} wins the ${w.season} College Football Playoff national championship!`, [cfp.champion], []);
    }
  }
}

/** Banners for every conference champion; the user's staff gets a ring ceremony. */
function conferenceTitles(w: WorldState) {
  for (const c of Object.values(w.conferences)) if (c.confGames > 0) { const ch = champion(w, c.id); if (ch) wonTitle(w, ch, 'conference', `${c.short} Champions`); }
}
function wonTitle(w: WorldState, schoolId: string, kind: 'national' | 'conference', label: string) {
  recordTitle(w, schoolId, kind, label);
  if (schoolId === userSchool(w) && !w.fastSim) {
    sendInbox(w, 'Athletic Director', `${w.season} ${label}!`, kind === 'national' ? 'A national title. Rings are ordered and the banner goes up at the home opener.' : 'Conference champions. Rings are ordered for every player and coach, and a new banner goes up in the stadium.', 'awards');
    addCeremony(w, 'title', `${w.season} ${w.schools[schoolId].name} · ${label}`);
  }
}

function cfpSelection(w: WorldState, r: Ruleset) {
  updateRankings(w);
  const champs: string[] = [];
  for (const c of Object.values(w.conferences)) if (c.subdivision === 'FBS' && c.confGames > 0) { const ch = champion(w, c.id); if (ch) { champs.push(ch); w.postseason.confChamps[c.id] = ch; } }
  const rank = (id: string) => w.rankings.fbs.indexOf(id);
  const autoIn = [...champs].sort((a, b) => rank(a) - rank(b)).slice(0, r.cfp.autoConfChamps);
  const field = [...autoIn];
  for (const id of w.rankings.fbs) { if (field.length >= r.cfp.teams) break; if (!field.includes(id)) field.push(id); }
  const seeds = r.cfp.straightSeeding ? [...field].sort((a, b) => rank(a) - rank(b)) : field;
  w.postseason.cfp = { seeds, games: [] };
  cfpReveal(w, true);
  advanceBracket(w, seeds, w.postseason.cfp.games, (rd, i) => cfpSite(r, w.season, seeds.length, rd, i), (g) => addGame(w, g), 'cfp');
  addNews(w, 'postseason', `${seeds.length}-team CFP field: ${seeds.map((id, i) => `${i + 1}. ${w.schools[id].name}`).join(', ')}. Auto-qualifying conference champions: ${autoIn.map((id) => w.schools[id].abbr).join(', ')}.`, seeds, []);
}

/** Tie-in selection (2026.2+): bowls pick in pecking order from their tied conferences; open slots go at-large. */
function tieInBowlSelection(w: WorldState, r: Ruleset, bowls: BowlDef[]) {
  const recs = allRecords(w);
  const inCfp = new Set([...(w.postseason.cfp?.seeds ?? []), ...w.postseason.bowls.flatMap((id) => [w.games[id].homeId, w.games[id].awayId])]);
  const order = w.rankings.fbs.filter((id) => w.schools[id].subdivision === 'FBS' && !inCfp.has(id));
  const elig = order.filter((id) => recs[id].w >= r.bowlMinWins);
  const used = new Set<string>();
  const pool = (id: string) => IND_POOL[id] ?? w.schools[id].conference;
  const fits = (id: string, codes: string[]) => codes.some((c) => c === 'any' || c === pool(id) || (c === 'g5' && G5.includes(pool(id))));
  const played = (a: string, b: string) => Object.values(w.games).some((g) => g.season === w.season && ((g.homeId === a && g.awayId === b) || (g.homeId === b && g.awayId === a)));
  const ok = (id: string, other: string | null) => !used.has(id) && (!other || (pool(id) !== pool(other) && !played(id, other)));
  const picks: { bowl: BowlDef; teams: (string | null)[]; via: string[] }[] = bowls.map((bowl) => ({ bowl, teams: [null, null], via: ['', ''] }));
  // 1) tie-in pass, in pecking order; within a slot, conferences are tried in listed priority
  for (const pk of picks) for (let si = 0; si < 2; si++) {
    const other = pk.teams[1 - si];
    for (const code of pk.bowl.slots[si]) {
      const t = elig.find((id) => fits(id, [code]) && ok(id, other));
      if (t) { pk.teams[si] = t; used.add(t); pk.via[si] = code === 'any' ? 'at-large' : code === 'g5' ? 'Group of Five slot' : `${w.conferences[code]?.short ?? code} tie-in`; break; }
    }
  }
  // 2) at-large pass for open slots: eligible teams first, then 5-win teams if the pool runs short
  const fiveWin = order.filter((id) => recs[id].w === r.bowlMinWins - 1);
  for (const pk of picks) for (let si = 0; si < 2; si++) {
    if (pk.teams[si]) continue;
    const other = pk.teams[1 - si];
    let t = elig.find((id) => ok(id, other)), via = 'at-large';
    if (!t) { t = fiveWin.find((id) => ok(id, other)); via = '5-7 at-large (not enough bowl-eligible teams)'; }
    if (t) { pk.teams[si] = t; used.add(t); pk.via[si] = via; }
  }
  let n = 0;
  for (const pk of picks) {
    const [a, b] = pk.teams;
    if (!a || !b) { addNews(w, 'postseason', `${pk.bowl.name} will not be played: not enough eligible teams.`, [], []); continue; }
    const g = addGame(w, { day: pk.bowl.day, homeId: a, awayId: b, neutral: true, kind: 'bowl', confGame: false, name: pk.bowl.name, site: pk.bowl.stadium ? `${pk.bowl.stadium} · ${pk.bowl.city}` : pk.bowl.city, selection: pk.via });
    w.postseason.bowls.push(g.id); n++;
    if (a === userSchool(w) || b === userSchool(w)) {
      const me = a === userSchool(w) ? 0 : 1;
      sendInbox(w, 'Athletic Director', `Bowl bid: ${pk.bowl.name}`, `We accepted a bid to the ${pk.bowl.name}${pk.bowl.stadium ? ` at ${pk.bowl.stadium}` : ''} in ${pk.bowl.city} (${dateLabel(pk.bowl.day)}) against ${w.schools[pk.teams[1 - me]!].name}. Selected via ${pk.via[me]}.`, 'postseason');
    }
  }
  addNews(w, 'postseason', `${n} bowl matchups announced under the 2026-27 tie-ins.`, [], []);
}

/** Four-team format: the New Year's Six bowls that are not semifinals this year pair the best teams left,
 *  with the highest-ranked Group of Five champion guaranteed a spot (as in 2014-2023). */
function ny6Bowls(w: WorldState, r: Ruleset) {
  const pair = semiPair(w.season);
  const names = Object.keys(NY6).filter((n) => !pair.includes(n));
  const inCfp = new Set(w.postseason.cfp?.seeds ?? []);
  const pool = w.rankings.fbs.filter((id) => w.schools[id].subdivision === 'FBS' && !inCfp.has(id));
  const g5champ = pool.find((id) => G5.includes(w.schools[id].conference) && w.postseason.confChamps[w.schools[id].conference] === id);
  const picks = pool.slice(0, names.length * 2);
  if (g5champ && !picks.includes(g5champ)) picks[picks.length - 1] = g5champ;
  const days: Record<string, number> = { 'Rose Bowl': r.cfp.qfDay, 'Sugar Bowl': r.cfp.qfDay, 'Peach Bowl': r.cfp.qfDay, 'Cotton Bowl': r.cfp.qfDay - 2, 'Fiesta Bowl': r.cfp.qfDay - 2, 'Orange Bowl': r.cfp.qfDay - 1 };
  for (const name of names) {
    const a = picks.shift(); if (!a) break;
    let j = picks.findIndex((x) => w.schools[x].conference !== w.schools[a].conference); if (j < 0) j = 0;
    const b = picks.splice(j, 1)[0]; if (!b) break;
    const g = addGame(w, { day: days[name], homeId: a, awayId: b, neutral: true, kind: 'bowl', confGame: false, name, site: venueLabel(NY6[name]), selection: ['New Year\'s Six at-large', b === g5champ ? 'Group of Five champion' : 'New Year\'s Six at-large'] });
    w.postseason.bowls.push(g.id);
    if (a === userSchool(w) || b === userSchool(w)) sendInbox(w, 'Athletic Director', `New Year's Six: ${name}`, `We are headed to the ${name} at ${NY6[name].stadium} (${dateLabel(g.day)}) against ${w.schools[a === userSchool(w) ? b : a].name}.`, 'postseason');
  }
}

function bowlSelection(w: WorldState, r: Ruleset) {
  if ((w.postseason.cfp?.seeds.length ?? 12) <= 4) ny6Bowls(w, r);
  if (r.bowls?.length) return tieInBowlSelection(w, r, r.bowls);
  const recs = allRecords(w);
  const inCfp = new Set(w.postseason.cfp?.seeds ?? []);
  const elig = w.rankings.fbs.filter((id) => !inCfp.has(id) && recs[id].w >= r.bowlMinWins);
  const pool = [...elig];
  const days = [r.cfp.firstRoundDay - 2, r.cfp.firstRoundDay, r.cfp.firstRoundDay + 4, r.cfp.firstRoundDay + 7, r.cfp.firstRoundDay + 9, r.cfp.qfDay - 1, r.cfp.qfDay + 1];
  let bi = 0;
  while (pool.length >= 2 && bi < BOWLS.length) {
    const a = pool.shift()!;
    let j = pool.findIndex((x) => w.schools[x].conference !== w.schools[a].conference);
    if (j < 0) j = 0;
    const b = pool.splice(j, 1)[0];
    const g = addGame(w, { day: days[bi % days.length], homeId: a, awayId: b, neutral: true, kind: 'bowl', confGame: false, name: `${BOWLS[BOWLS.length - 1 - bi]} Bowl` });
    w.postseason.bowls.push(g.id);
    bi++;
  }
  addNews(w, 'postseason', `${bi} bowl matchups announced.`, [], []);
}

function awards(w: WorldState) {
  // assistant awards based on coordinator unit evaluations (computed at regular-season end)
  const coords = Object.values(w.coaches).filter((c) => c.lastEval && c.lastEval.season === w.season && (c.lastEval.role === 'DC' || c.lastEval.role === 'OC'));
  for (const sub of ['FBS', 'FCS'] as const) {
    for (const role of ['OC', 'DC'] as const) {
      const best = coords.filter((c) => c.lastEval!.role === role && c.job && w.schools[c.job.schoolId].subdivision === sub).sort((a, b) => b.lastEval!.score - a.lastEval!.score)[0];
      if (best) {
        const name = `${sub} ${role === 'DC' ? 'Defensive' : 'Offensive'} Coordinator of the Year`;
        best.awards.push(`${w.season} ${name}`); best.reputation = clamp(best.reputation + 6, 0, 99);
        addNews(w, 'awards', `${best.first} ${best.last} (${w.schools[best.job!.schoolId].name}) named ${name}.`, [best.job!.schoolId], [best.id]);
      }
    }
  }
}

export function archiveSeason(w: WorldState) {
  const key = `archive:${w.season}`;
  if (w.processed[key]) return; w.processed[key] = true;
  updateRankings(w);
  const recs = allRecords(w);
  if (!w.fastSim) recordsSeasonEnd(w, recs);
  const standings: Record<string, any[]> = {};
  for (const c of Object.values(w.conferences)) standings[c.id] = confStandings(w, c.id).map((r) => ({ id: r.id, w: r.w, l: r.l, cw: r.cw, cl: r.cl }));
  const conf: Record<string, string> = {};
  for (const c of Object.values(w.conferences)) if (c.confGames > 0) { const ch = champion(w, c.id); if (ch) conf[c.id] = ch; }
  w.archive.seasons.push({
    season: w.season, champions: { cfp: w.postseason.cfp?.champion, fcs: w.postseason.fcs?.champion, conf },
    finalTop25: w.rankings.fbs.slice(0, 25), fcsTop25: w.rankings.fcs.slice(0, 25), standings,
    coachingChanges: w.news.filter((n) => n.season === w.season && n.kind === 'carousel').map((n) => n.text).slice(0, 80),
    awards: w.news.filter((n) => n.season === w.season && n.kind === 'awards').map((n) => n.text),
  });
  const byTeam = new Map<string, GameRef[]>();
  for (const g of Object.values(w.games)) if (g.season === w.season && g.status === 'final') for (const id of [g.homeId, g.awayId]) { const a = byTeam.get(id); if (a) a.push(g); else byTeam.set(id, [g]); }
  for (const pr of Object.values(w.programs)) {
    const rec = recs[pr.id];
    const mine = byTeam.get(pr.id) ?? [];
    const box = mine.map((g) => w.boxes[g.result!.boxId]).filter(Boolean);
    const offPlays = box.reduce((a, b) => a + (b.homeId === pr.id ? b.team.home.plays : b.team.away.plays), 0);
    const offYds = box.reduce((a, b) => a + (b.homeId === pr.id ? b.team.home.yds : b.team.away.yds), 0);
    const defPlays = box.reduce((a, b) => a + (b.homeId === pr.id ? b.team.away.plays : b.team.home.plays), 0);
    const defYds = box.reduce((a, b) => a + (b.homeId === pr.id ? b.team.away.yds : b.team.home.yds), 0);
    let post: string | undefined;
    const pg = mine.filter((g) => g.kind !== 'regular').sort((a, b) => a.day - b.day);
    if (pg.length) { const last = pg[pg.length - 1]; post = `${last.name}: ${winner(w, last.id) === pr.id ? 'W' : 'L'}`; }
    if (w.postseason.cfp?.champion === pr.id || w.postseason.fcs?.champion === pr.id) post = 'National champion';
    const sr: SeasonRecord = {
      season: w.season, w: rec.w, l: rec.l, cw: rec.cw, cl: rec.cl, pf: rec.pf, pa: rec.pa, rank: rankOf(w, pr.id), postseason: post,
      hc: pr.staff.HC ?? undefined, oc: pr.staff.OC ?? undefined, dc: pr.staff.DC ?? undefined,
      offYpp: offPlays ? +(offYds / offPlays).toFixed(2) : undefined, defYpp: defPlays ? +(defYds / defPlays).toFixed(2) : undefined,
      offPpg: box.length ? +(rec.pf / box.length).toFixed(1) : undefined, defPpg: box.length ? +(rec.pa / box.length).toFixed(1) : undefined,
    };
    if (!pr.history.some((h) => h.season === w.season)) pr.history.push(sr);
  }
}

function springPractice(w: WorldState) {
  withRng(w, (rng) => {
    for (const pr of Object.values(w.programs)) for (const unit of ['offense', 'defense'] as const) resolvePractice(w, pr.id, unit, `spring:${w.season}`, rng, { offseason: true });
  });
  addNews(w, 'season', 'Spring practice wraps up across the country.', [], []);
}

// ---------------------------------------------------------------- rollover
export function rollover(w: WorldState) {
  const key = `rollover:${w.season}`;
  if (w.processed[key]) return; w.processed[key] = true;
  const r = rulesetFor(w);
  archiveSeason(w);
  withRng(w, (rng) => withPids(w, () => {
    // 1. eligibility clock & departures
    for (const p of Object.values(w.players)) {
      if (!p.schoolId) continue;
      p.career.push({ season: w.season, schoolId: p.schoolId, stats: compactStats(p.stats) });
      if (p.gamesThisSeason > r.eligibility.redshirtGameLimit || p.redshirtUsed) p.eligUsed++;
      else p.redshirtUsed = true;
      p.year++;
      p.gamesThisSeason = 0; p.stats = emptyStats();
      let reason: string | null = null;
      if (p.eligUsed >= r.eligibility.seasons || p.year > 6) reason = 'Exhausted eligibility';
      else if (p.declared) reason = p.history.some((h) => h.includes('NFL Draft: round')) ? 'Drafted into the NFL' : 'Declared for the NFL Draft';
      else if (!w.drafts?.[w.season] && p.eligUsed >= 3 && ovr(p) >= 74 && w.schools[p.schoolId].subdivision === 'FBS' && rng.chance(0.55)) reason = 'Declared for the NFL Draft';
      else if (p.academics < 35 && rng.chance(0.2)) reason = 'Academically ineligible';
      if (reason) departPlayer(w, p, reason);
    }
    if (w.fastSim) quickClasses(w, rng);
    // 2. transfers already moved at commitment; 3. signed recruits enroll
    for (const pr of Object.values(w.prospects)) {
      if (pr.status === 'signed' && pr.signedWith && w.programs[pr.signedWith]) {
        const p = prospectToPlayer(pr, pr.signedWith);
        w.players[p.id] = p; w.programs[pr.signedWith].roster.push(p.id);
      }
    }
    w.prospects = {};
    // 4. offseason development (summer); aging regression for low work ethic
    const usid = userSchool(w);
    const before = new Map(usid ? w.programs[usid].roster.map((id) => [id, w.players[id] ? ovr(w.players[id]) : 0] as [string, number]) : []);
    for (const p of Object.values(w.players)) {
      if (!p.schoolId) continue;
      const gap = Math.max(0, p.pot - ovr(p));
      const pr = w.programs[p.schoolId];
      const teach = w.coaches[pr.staff.HC ?? '']?.attrs.teaching ?? 50;
      const grow = gap * (0.18 + (p.work - 60) / 300 + (teach - 55) / 500 + (pr.facilities - 50) / 800) * rng.float(0.6, 1.3) * repsFactor(p);
      p.reps = 0;
      const keys = Object.keys(p.r) as (keyof typeof p.r)[];
      let budget = Math.max(0, Math.round(grow * 2.2));
      while (budget-- > 0) { const k = rng.pick(keys); p.r[k] = Math.min(99, p.r[k] + 1); }
      if (p.work < 45 && rng.chance(0.3)) { const k = rng.pick(keys); p.r[k] = Math.max(1, p.r[k] - 2); }
      p.morale = clamp(p.morale + 5, 0, 100); p.dissatisfaction = Math.max(0, p.dissatisfaction - 20);
      if (p.portal !== 'none') p.portal = 'none';
      p.fatigue = 0;
    }
    if (usid && !w.fastSim) {
      const rows = [...before].filter(([id]) => w.players[id]?.schoolId === usid).map(([id, from]) => ({ id, from, to: ovr(w.players[id]) }));
      w.user.devReport = { season: w.season + 1, rows };
      const up = rows.filter((r) => r.to > r.from).sort((a, b) => (b.to - b.from) - (a.to - a.from));
      const top = up.slice(0, 5).map((r) => `${w.players[r.id].first} ${w.players[r.id].last} (${w.players[r.id].pos}) ${r.from} → ${r.to}`).join('\n');
      sendInbox(w, 'Strength & conditioning', 'Offseason progression report', `${up.length} of ${rows.length} returning players improved over the summer. Biggest jumps:\n${top}\n\nFull report: Roster → Development.`, 'roster');
    }
    // 5. roster limits and walk-ons
    for (const pr of Object.values(w.programs)) {
      pr.roster = pr.roster.filter((id) => w.players[id]?.schoolId === pr.id);
      const s = w.schools[pr.id];
      const limit = s.subdivision === 'FBS' ? r.roster.fbsLimitOptIn : r.roster.fcsTypical;
      if (pr.roster.length > limit) {
        const sorted = pr.roster.map((id) => w.players[id]).sort((a, b) => ovr(a) - ovr(b));
        while (pr.roster.length > limit) { const cut = sorted.shift()!; departPlayer(w, cut, 'Released (roster limit)'); pr.roster = pr.roster.filter((x) => x !== cut.id); }
      }
      const scale = rosterTarget(s) / Object.values(ROSTER_TEMPLATE).reduce((a, b) => a + b, 0);
      for (const pos of Object.keys(ROSTER_TEMPLATE) as Pos[]) {
        const want = Math.max(2, Math.round(ROSTER_TEMPLATE[pos] * scale * 0.8));
        let have = pr.roster.filter((id) => w.players[id].pos === pos).length;
        while (have < want) {
          const p = makePlayer(rng, pos, Math.round(talentBase(s) - 12 + rng.normal(0, 4)), 1, pr.id, s.state);
          p.eligUsed = 0; p.redshirtUsed = false; p.history.push(`Joined ${s.name} as a walk-on (${w.season + 1})`); p.stars = 1;
          w.players[p.id] = p; pr.roster.push(p.id); have++;
        }
      }
      // overall floor: programs top up with walk-ons at the thinnest position so rosters don't erode over years
      while (pr.roster.length < rosterTarget(s) - 4) {
        const counts = (Object.keys(ROSTER_TEMPLATE) as Pos[]).map((pos) => ({ pos, gap: ROSTER_TEMPLATE[pos] * scale - pr.roster.filter((id) => w.players[id].pos === pos).length }));
        const pos = counts.sort((a, b) => b.gap - a.gap)[0].pos;
        const p = makePlayer(rng, pos, Math.round(talentBase(s) - 14 + rng.normal(0, 4)), 1, pr.id, s.state);
        p.eligUsed = 0; p.redshirtUsed = false; p.history.push(`Joined ${s.name} as a walk-on (${w.season + 1})`); p.stars = 1;
        w.players[p.id] = p; pr.roster.push(p.id);
      }
      // prestige & momentum (bounded, slow)
      const last = pr.history[pr.history.length - 1];
      if (last) {
        const wp = last.w / Math.max(1, last.w + last.l);
        pr.momentum = Math.round(clamp(pr.momentum * 0.5 + wp * 100 * 0.5, 5, 95));
        const target = tierOf(s) === 'fcs' ? 20 + wp * 50 : 25 + wp * 60;
        pr.prestige = Math.round(clamp(pr.prestige + (target - pr.prestige) * 0.06 + (s.prestige - pr.prestige) * 0.03, 5, 99));
      }
    }
    // 6. coaches age
    for (const c of Object.values(w.coaches)) {
      c.age++;
      if (!c.isUser && c.age >= 67 && rng.chance(0.25) && c.job) {
        const sch = c.job.schoolId, role = c.job.role;
        addNews(w, 'carousel', `${c.first} ${c.last} retires as ${role} at ${w.schools[sch].name}.`, [sch], [c.id]);
        c.retired = true;
        import_releaseAndVacate(w, c.id, `Retired`);
      }
    }
    expireCommitments(w);
    offseasonFinances(w, rng);
    aiOffseasonBuild(w, rng);
    realignOffseason(w, rng);
  }));
  // 7. next season
  w.season += 1;
  w.postseason = { bowls: [], confChamps: {} };
  pruneOld(w);
  for (const pr of Object.values(w.programs)) autoDepth(w, pr.id);
  startSeason(w);
  w.phase = 'preseason';
  addNews(w, 'season', `Rosters turn over: freshmen enroll and the ${w.season} cycle begins.`, [], []);
}

import { vacate as import_vacate } from './career';
import { releaseCoach } from './world';
function import_releaseAndVacate(w: WorldState, coachId: string, note: string) {
  const c = w.coaches[coachId];
  if (!c.job) return;
  const sid = c.job.schoolId, role = c.job.role;
  releaseCoach(w, coachId, note);
  if (role !== 'POS') import_vacate(w, sid, role);
}

export function departPlayer(w: WorldState, p: Player, reason: string) {
  const sid = p.schoolId;
  if (sid && w.programs[sid]) {
    const pr = w.programs[sid];
    pr.roster = pr.roster.filter((x) => x !== p.id);
    for (const pos of Object.keys(pr.depth)) pr.depth[pos] = pr.depth[pos].filter((x) => x !== p.id);
  }
  w.archive.departedPlayers[p.id] = { id: p.id, name: fullName(p), pos: p.pos, lastSchool: sid ?? '', seasons: p.career.length, reason, career: p.career };
  delete w.players[p.id];
}

/** Season stat lines keep only non-zero fields (gp always) so long careers don't bloat saves. */
/** Fast-forward recruiting: each program signs a class sized to its departures, with talent set by
 *  prestige, facilities and the head coach's recruiting. */
function quickClasses(w: WorldState, rng: Rng) {
  for (const pr of Object.values(w.programs)) {
    const s = w.schools[pr.id];
    const roster = pr.roster.filter((id) => w.players[id]?.schoolId === pr.id);
    const n = clamp(rosterTarget(s) - roster.length, 12, 26);
    const hc = w.coaches[pr.staff.HC ?? ''];
    const scale = rosterTarget(s) / Object.values(ROSTER_TEMPLATE).reduce((a, b) => a + b, 0);
    const counts: Record<string, number> = {};
    for (const id of roster) counts[w.players[id].pos] = (counts[w.players[id].pos] ?? 0) + 1;
    for (let i = 0; i < n; i++) {
      const pos = (Object.keys(ROSTER_TEMPLATE) as Pos[]).map((p) => ({ p, gap: ROSTER_TEMPLATE[p] * scale - (counts[p] ?? 0) + rng.next() })).sort((a, b) => b.gap - a.gap)[0].p;
      counts[pos] = (counts[pos] ?? 0) + 1;
      const target = talentBase(s, pr.prestige) - 9 + ((hc?.attrs.recruiting ?? 50) - 55) / 6 + (pr.facilities - 50) / 15 + rng.normal(0, 4.5);
      const p = makePlayer(rng, pos, Math.round(target), 1, pr.id, s.state);
      p.eligUsed = 0; p.redshirtUsed = false; p.stars = clamp(Math.round((target - 38) / 7), 1, 5);
      p.history.push(`Signed with ${s.name} (${w.season + 1} class)`);
      w.players[p.id] = p; pr.roster.push(p.id);
    }
  }
}

function compactStats(st: SeasonStats): SeasonStats {
  const out: Partial<SeasonStats> = { gp: st.gp };
  for (const [k, v] of Object.entries(st)) if (v) (out as any)[k] = v;
  return out as SeasonStats;
}

function pruneOld(w: WorldState) {
  // Games and box scores: keep the current and previous season in full detail. Older national games are
  // removed (results live on in the archive and in team/coach histories); the user's own games stay as
  // score-only boxes. User games are recognized by their recorded play log.
  for (const g of Object.values(w.games)) {
    if (g.season >= w.season - 1) continue;
    const b = g.result ? w.boxes[g.result.boxId] : undefined;
    const userGame = !!b?.events || !!(b as any)?.user;
    if (!userGame) { if (b) delete w.boxes[b.id]; delete w.games[g.id]; continue; }
    if (b) { (b as any).user = true; b.events = undefined; b.players = {}; }
  }
  for (const b of Object.values(w.boxes)) { const g = w.games[b.gameId]; if (g && g.season < w.season && !b.events) b.players = {}; }
  // departed players: keep anyone who actually played, with compact stat lines
  for (const [id, d] of Object.entries(w.archive.departedPlayers)) {
    const gp = d.career.reduce((a, c) => a + (c.stats.gp ?? 0), 0);
    if (gp < 3) { delete w.archive.departedPlayers[id]; continue; }
    d.career = d.career.map((c) => ({ ...c, stats: compactStats(c.stats) }));
  }
  // coaches long out of the game: keep anyone with a real head-coaching résumé, an award, or family ties
  const parents = new Set(Object.values(w.coaches).map((c) => c.parentId).filter(Boolean));
  for (const c of Object.values(w.coaches)) {
    if (c.isUser || c.job || parents.has(c.id)) continue;
    const notable = c.awards.length || c.history.filter((h) => h.role === 'HC').length >= 4;
    const lastSeason = c.history[c.history.length - 1]?.season ?? 0;
    const stale = lastSeason < w.season - 3 && w.season - 3 > 2026; // out of work three seasons
    if (!(c.retired || c.age > 70 || (stale && c.age > 45))) continue;
    if (notable && !(c.age > 85)) continue;
    delete w.coaches[c.id];
  }
  for (const pr of Object.values(w.programs)) for (const v of pr.vacancy) v.candidates = v.candidates.filter((id) => w.coaches[id]);
  const dep = Object.keys(w.archive.departedPlayers);
  for (const id of dep.slice(0, Math.max(0, dep.length - 8000))) delete w.archive.departedPlayers[id]; // oldest first
  for (const k of Object.keys(w.processed)) if (k.startsWith('practice:') || k.startsWith('day:') || k.startsWith('sunday:') || k.startsWith('recruit:')) delete w.processed[k];
}

export { CONCEPTS };

/** A coordinator's board is never empty: the head coach hands over a target list at your positions. */
function coordinatorTargets(w: WorldState) {
  const c = userCoach(w);
  if (!c.job || c.job.role === 'HC' || w.user.autoRecruit || w.user.board.length > 0) return;
  if (w.day > rulesetFor(w).recruiting.nationalSigningDay) return;
  const r = seedBoard(w);
  if (r.ok) sendInbox(w, 'Head coach', 'Your recruiting targets', `${r.msg} They're on your board. Call them, plan their official visits and get into their homes; I'll handle the rest of the class.`, 'recruiting');
}
