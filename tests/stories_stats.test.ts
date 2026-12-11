// End-of-game stats (drives built from the play log) and locker-room storylines.
import { newWorld, advance } from './util';
import { advanceDay, userGameToday } from '../src/sim/season';
import { watchUserGame, simLive, finishUserGame } from '../src/sim/actions';
import { drivesOf } from '../src/ui/components/GameStats';
import { activeStories, choose } from '../src/sim/stories';
import { userSchool } from '../src/sim/world';

test('drives cover every scrimmage play and alternate possession', () => {
  const w = newWorld('iowa', 'OC', 'drives');
  let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w);
  watchUserGame(w); simLive(w, 'game');
  const ev = w.live!.events;
  const ds = drivesOf(ev);
  expect(ds.length).toBeGreaterThan(12);
  const scrim = ev.filter((e) => ['run', 'pass', 'sack', 'scramble'].includes(e.kind)).length;
  const inDrives = ds.reduce((a, d) => a + d.plays.filter((e) => ['run', 'pass', 'sack', 'scramble'].includes(e.kind)).length, 0);
  expect(inDrives).toBe(scrim);
  for (const d of ds) expect(d.result).toBeTruthy();
  const tds = ds.filter((d) => d.result === 'Touchdown').length;
  const scoreTds = ev.filter((e) => e.score?.type === 'TD').length;
  expect(tds).toBe(scoreTds);
  expect(finishUserGame(w).ok).toBe(true);
});

test('a season produces storylines for the user team, with coach decisions that resolve', () => {
  const w = newWorld('iowa', 'HC', 'stories');
  const sid = userSchool(w)!;
  advance(w, 110);
  const mine = Object.values(w.stories ?? {}).filter((s) => s.schoolId === sid);
  expect(mine.length).toBeGreaterThan(0);
  for (const s of mine) { expect(s.beats.length).toBeGreaterThan(0); expect(w.players[s.playerId]).toBeTruthy(); }
  const open = activeStories(w, sid).find((s) => s.choices && !s.chosen);
  if (open) { expect(choose(w, open.id, open.choices![0].key).ok).toBe(true); expect(open.chosen).toBeTruthy(); }
  // finished games write a beat from the player's real stat line
  expect(mine.some((s) => s.status === 'resolved')).toBe(true);
});
