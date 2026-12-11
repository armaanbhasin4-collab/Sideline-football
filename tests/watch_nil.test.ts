// Watching games (own game in watch mode, spectating others, the watch list) and NIL deals.
import { newWorld, advance } from './util';
import { advanceDay, rulesetFor, userGameToday } from '../src/sim/season';
import { watchUserGame, takeControl, simLive, finishUserGame, toggleWatch, spectate, finishWatched, userNeed } from '../src/sim/actions';
import { nilStatus, offerNil, nilValue } from '../src/sim/nil';
import { userSchool } from '../src/sim/world';
import { ovr } from '../src/sim/players';
import { step } from '../src/sim/engine/game';

function toGameDay(w: ReturnType<typeof newWorld>) { let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w); }

test('watch the sim: the staff call every snap until the user takes control', () => {
  const w = newWorld('iowa', 'HC', 'watch');
  toGameDay(w);
  expect(watchUserGame(w).ok).toBe(true);
  expect(userNeed(w).kind).toBe('auto');
  for (let i = 0; i < 20; i++) simLive(w, 'snap');
  expect(w.live!.events.length).toBe(20);
  expect(takeControl(w).ok).toBe(true);
  expect(w.live!.userControls!.offense || w.live!.userControls!.defense).toBe(true);
  simLive(w, 'game');
  expect(finishUserGame(w).ok).toBe(true);
});

test('spectating another game records its result; the watch list stops the calendar', () => {
  const w = newWorld('iowa', 'HC', 'spect');
  toGameDay(w);
  const sid = userSchool(w)!;
  const other = Object.values(w.games).find((g) => g.day === w.day && g.status === 'scheduled' && g.homeId !== sid && g.awayId !== sid)!;
  const r = spectate(w, other.id);
  expect(r.ok).toBe(true);
  const live = r.live!;
  for (let i = 0; i < 30; i++) step(live, {}, live.events.length, rulesetFor(w));
  finishWatched(w, live);
  expect(w.games[other.id].status).toBe('final');
  // finish our own game, then put a future non-user game on the watch list
  watchUserGame(w); simLive(w, 'game'); finishUserGame(w);
  const later = Object.values(w.games).filter((g) => g.day > w.day && g.status === 'scheduled' && g.homeId !== sid && g.awayId !== sid && !Object.values(w.games).some((x) => x.day === g.day && (x.homeId === sid || x.awayId === sid))).sort((a, b) => a.day - b.day)[0];
  expect(toggleWatch(w, later.id).ok).toBe(true);
  let stopped: string[] = [];
  let guard = 0;
  while (w.day < later.day && guard++ < 60) { if (userGameToday(w)) { watchUserGame(w); simLive(w, 'game'); finishUserGame(w); } stopped = advanceDay(w).stopped; }
  expect(w.day).toBe(later.day);
  expect(stopped.some((s) => s.startsWith('Featured game'))).toBe(true);
  expect(w.games[later.id].status).toBe('scheduled');
  // moving on plays the rest of that day's games
  advanceDay(w);
  expect(w.games[later.id].status).toBe('final');
  expect(Object.values(w.games).filter((g) => g.day === later.day && g.status === 'scheduled').length).toBe(0);
});

test('NIL: values track talent and position, and a fair offer gets signed', () => {
  const w = newWorld('ohio-state', 'HC', 'nil');
  const sid = userSchool(w)!;
  const ros = w.programs[sid].roster.map((id) => w.players[id]);
  const qb = ros.filter((p) => p.pos === 'QB').sort((a, b) => ovr(b) - ovr(a))[0];
  const k = ros.find((p) => p.pos === 'K')!;
  expect(nilValue(w, qb)).toBeGreaterThan(nilValue(w, k));
  const st = nilStatus(w, qb);
  const res = offerNil(w, qb.id, Math.round((st.value - st.brands) / 1000) * 1000 + 10_000, 2);
  expect(res.ok).toBe(true);
  expect(nilStatus(w, qb).mood).not.toBe('underpaid');
  expect(offerNil(w, qb.id, 50_000, 1).ok).toBe(false); // once a week
});

test('players carry a start-of-season overall for development tracking', () => {
  const w = newWorld('iowa', 'HC', 'dev');
  const p = w.players[w.programs['iowa'].roster[0]];
  expect(p.ovrStart).toBe(ovr(p));
  expect(p.ovrHist?.[0].s).toBe(w.season);
  advance(w, 1);
});
