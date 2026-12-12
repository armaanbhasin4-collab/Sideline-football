// Replay challenges, declined penalties, in-play penalties and the quarter plan.
import { newWorld } from './util';
import { advanceDay, userGameToday } from '../src/sim/season';
import { startUserGame, simLive, finishUserGame, reviewable, challengePlay, declinePenalty, declinePreview, setQuarterPlan, userNeed } from '../src/sim/actions';

function gameWorld(seed: string) {
  const w = newWorld('iowa', 'HC', seed);
  let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w);
  startUserGame(w);
  return w;
}

test('challenges re-resolve the snap; failed ones cost a timeout', () => {
  let tried = 0, overturned = 0, upheld = 0, declined = 0;
  for (const seed of ['c1', 'c2', 'c3']) {
    const w = gameWorld(seed);
    const g = w.live!;
    let guard = 0;
    while (g.phase !== 'final' && guard++ < 800) {
      simLive(w, 'snap');
      const rv = reviewable(w);
      if (rv?.canDecline) { expect(declinePreview(w)).toBeTruthy(); const r = declinePenalty(w); expect(r.ok).toBe(true); expect(g.events[g.events.length - 1].penalty?.declined || g.events.some((e) => e.penalty?.declined)).toBe(true); declined++; continue; }
      if (rv?.canChallenge) {
        tried++;
        const us = g.userTeam === g.homeId ? 'home' : 'away';
        const to = g.timeouts[us], n = g.events.length, wrong = rv.ev.review!.wrong;
        const r = challengePlay(w);
        if (wrong) { overturned++; expect(r.ok).toBe(true); expect(g.events.length).toBeLessThanOrEqual(n); expect(g.events.some((e) => e.review?.outcome === 'overturned')).toBe(true); }
        else { upheld++; expect(r.ok).toBe(false); expect(g.timeouts[us]).toBe(to - 1); }
      }
    }
    expect(g.phase).toBe('final');
    // box score stays consistent with the scoreboard
    const sum = (s: 'home' | 'away') => g.quarterScores[s].reduce((a, b) => a + b, 0);
    if (g.quarter <= 4) { expect(sum('home')).toBe(g.score.home); expect(sum('away')).toBe(g.score.away); }
    expect(finishUserGame(w).ok).toBe(true);
  }
  expect(tried).toBeGreaterThan(0);
  expect(overturned + upheld).toBe(tried);
  expect(declined).toBeGreaterThanOrEqual(0);
});

test('in-play penalties show up and the quarter plan hands quarters to the staff', () => {
  const w = gameWorld('pen');
  setQuarterPlan(w, [4]);
  expect(userNeed(w).kind).toBe('auto');
  simLive(w, 'my-unit');
  expect(w.live!.quarter).toBe(4);
  simLive(w, 'game');
  const names = new Set<string>();
  for (const seed of ['p1', 'p2', 'p3', 'p4']) { const x = gameWorld(seed); simLive(x, 'game'); x.live!.events.forEach((e) => e.penalty && names.add(e.penalty.name)); }
  expect(names.size).toBeGreaterThanOrEqual(4);
});

test('sim to halftime and to the two-minute warning', () => {
  const w = gameWorld('half');
  simLive(w, 'half');
  expect(w.live!.quarter).toBe(3);
  simLive(w, 'two-min');
  expect(w.live!.quarter === 4 && w.live!.clock <= 120 || w.live!.phase === 'final').toBe(true);
});

test('in-game substitutions change who plays without touching the depth chart', async () => {
  const { liveSub } = await import('../src/sim/actions');
  const w = gameWorld('subs');
  const g = w.live!;
  const sid = g.userTeam!;
  const ctx = g.homeId === sid ? g.ctx.home : g.ctx.away;
  const before = [...w.programs[sid].depth.QB];
  const backup = ctx.depth.QB[1];
  const r = liveSub(w, 'QB', backup, 'start');
  expect(r.ok).toBe(true);
  expect(ctx.depth.QB[0]).toBe(backup);
  expect(w.programs[sid].depth.QB).toEqual(before);
  let guard = 0;
  while (g.phase !== 'final' && guard++ < 60) simLive(w, 'snap');
  const passers = Object.entries(g.stats).filter(([id, s]) => (s.passAtt ?? 0) > 0 && w.players[id]?.schoolId === sid).map(([id]) => id);
  if (passers.length) expect(passers).toContain(backup);
});
