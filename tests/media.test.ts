// Speeches, game plans, the feed and rival call-outs.
import { newWorld, advance } from './util';
import { advanceDay, userGameToday } from '../src/sim/season';
import { startUserGame, simLive, finishUserGame } from '../src/sim/actions';
import { giveSpeech, setGameplan, feedFor, answerCallout, speechFit } from '../src/sim/media';
import { userSchool } from '../src/sim/world';
import { buildCtx } from '../src/sim/engine/context';

test('pregame and halftime speeches change game-day form once', () => {
  const w = newWorld('iowa', 'HC', 'sp');
  let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w);
  startUserGame(w);
  const g = w.live!;
  const fit = speechFit(w, g, 'underdog', 'pregame').fit;
  const ctx = g.userTeam === g.homeId ? g.ctx.home : g.ctx.away;
  const before = ctx.form ?? 0;
  expect(giveSpeech(w, 'underdog', 'pregame').ok).toBe(true);
  expect((ctx.form ?? 0) - before).toBeCloseTo(fit, 5);
  expect(giveSpeech(w, 'fire', 'pregame').ok).toBe(false);
  simLive(w, 'half');
  expect(giveSpeech(w, 'challenge', 'halftime').ok).toBe(true);
  simLive(w, 'game');
  expect(finishUserGame(w).ok).toBe(true);
  expect(feedFor(w).length).toBeGreaterThanOrEqual(2);
});

test('game plan reaches the coordinators and a coordinator cannot set it', () => {
  const w = newWorld('iowa', 'HC', 'gp');
  expect(setGameplan(w, { run: 1, aggr: 0, blitz: 1 }).ok).toBe(true);
  const sid = userSchool(w)!;
  expect(buildCtx(w, sid, true).plan).toEqual({ run: 1, aggr: 0, blitz: 1 });
  const oc = newWorld('iowa', 'OC', 'gp2');
  expect(setGameplan(oc, { run: 1, aggr: 0, blitz: 0 }).ok).toBe(false);
});

test('rival coaches call you out and you can answer', () => {
  let found = false;
  for (const seed of ['r1', 'r2', 'r3']) {
    const w = newWorld('michigan', 'HC', seed);
    advance(w, 90);
    const p = (w.feed ?? []).find((x) => x.callout && w.games[x.callout.gameId]?.status === 'scheduled');
    if (p) { found = true; expect(answerCallout(w, p.id, 'board').ok).toBe(true); expect(w.motivation?.[p.callout!.gameId]?.us).toBeGreaterThan(0); expect(answerCallout(w, p.id, 'fire').ok).toBe(false); break; }
    if ((w.feed ?? []).some((x) => x.callout)) found = true;
  }
  expect(found).toBe(true);
});
