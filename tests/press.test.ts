// Post-game press conference: questions follow the result, answers apply once and make the news.
import { newWorld } from './util';
import { advanceDay, userGameToday } from '../src/sim/season';
import { watchUserGame, simLive, finishUserGame } from '../src/sim/actions';
import { pressQuestions, pressAnswer } from '../src/sim/press';
import { userSchool } from '../src/sim/world';

test('press conference questions, one answer each, news quote', () => {
  const w = newWorld('iowa', 'HC', 'press');
  let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w);
  watchUserGame(w); simLive(w, 'game');
  const qs = pressQuestions(w, w.live!);
  expect(qs.length).toBeGreaterThanOrEqual(2);
  const sid = userSchool(w)!;
  const won = (w.live!.homeId === sid ? w.live!.score.home : w.live!.score.away) > (w.live!.homeId === sid ? w.live!.score.away : w.live!.score.home);
  expect(qs[0].options.some((o) => o.key === (won ? 'players' : 'blame'))).toBe(true);
  const n0 = w.news.length;
  expect(pressAnswer(w, 'result', qs[0].options[0].key)).not.toBe('');
  expect(pressAnswer(w, 'result', qs[0].options[1].key)).toBe('Already answered.');
  expect(w.news.length).toBeGreaterThan(n0);
  expect(finishUserGame(w).ok).toBe(true);
});
