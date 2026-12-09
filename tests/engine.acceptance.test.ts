// Section 23 engine-level checks: accurate visualization, consistent football, replay never re-resolves,
// meaningful preparation, and deterministic resume from a mid-game snapshot.
import { newLiveGame, simulateToEnd, step, absX, currentNeed } from '../src/sim/engine/game';
import { RULESET_2026 } from '../src/data/ruleset2026';
import { synthCtx } from './helpers';
import type { LiveGameState } from '../src/sim/types';

const game = (i: number, hl = 66, al = 66) => {
  const h = synthCtx('home', hl, 'h' + i); h.homeBoost = 1;
  const a = synthCtx('away', al, 'a' + i);
  return newLiveGame('g' + i, h, a, 'seed' + i, { temp: 60, wind: 5, rain: false });
};

describe('consistent football', () => {
  const games: LiveGameState[] = [];
  beforeAll(() => { for (let i = 0; i < 40; i++) { const g = game(i); simulateToEnd(g, RULESET_2026); games.push(g); } });

  test('every game reaches a final with a winner', () => {
    for (const g of games) { expect(g.phase).toBe('final'); expect(g.score.home).not.toBe(g.score.away); }
  });
  test('final score equals the sum of scoring events and the quarter line', () => {
    for (const g of games) {
      const s = { home: 0, away: 0 };
      for (const e of g.events) if (e.score && e.score.pts) s[e.score.team === g.homeId ? 'home' : 'away'] += e.score.pts;
      expect(s).toEqual(g.score);
      expect(g.quarterScores.home.reduce((a, b) => a + b, 0)).toBe(g.score.home);
      expect(g.quarterScores.away.reduce((a, b) => a + b, 0)).toBe(g.score.away);
      expect(g.events[g.events.length - 1].scoreAfter).toEqual(g.score);
    }
  });
  test('downs, distance, ball position and clock stay legal', () => {
    for (const g of games) {
      for (const e of g.events) {
        if (e.kind === 'end') continue; // period change resets the clock
        expect(e.newDown).toBeGreaterThanOrEqual(1); expect(e.newDown).toBeLessThanOrEqual(4);
        expect(e.newBallOn).toBeGreaterThanOrEqual(0); expect(e.newBallOn).toBeLessThanOrEqual(100);
        expect(e.clockAfter).toBeGreaterThanOrEqual(0); expect(e.clockAfter).toBeLessThanOrEqual(e.clockBefore);
        if (e.quarter <= 4) expect(e.clockBefore).toBeLessThanOrEqual(900);
      }
      for (let i = 1; i < g.events.length; i++) { const a = g.events[i - 1], b = g.events[i]; expect(b.n).toBe(a.n + 1); expect(b.quarter).toBeGreaterThanOrEqual(a.quarter); }
    }
  });
  test('team box totals match the play-by-play', () => {
    for (const g of games) for (const side of ['home', 'away'] as const) {
      const id = side === 'home' ? g.homeId : g.awayId;
      const scrim = g.events.filter((e) => e.offense === id && (e.kind === 'run' || e.kind === 'pass' || e.kind === 'sack' || e.kind === 'scramble') && !e.penalty);
      const yds = scrim.reduce((a, e) => a + e.yards, 0);
      expect(Math.abs(g.team[side].yds - yds)).toBeLessThanOrEqual(Math.max(15, Math.abs(yds) * 0.08));
    }
  });
});

describe('accurate visualization', () => {
  test('animation starts at the snap spot and the ball ends where the engine put it', () => {
    let checked = 0;
    for (let i = 0; i < 30; i++) {
      const g = game(100 + i); simulateToEnd(g, RULESET_2026);
      for (const e of g.events) {
        if (!['run', 'pass', 'sack', 'scramble'].includes(e.kind)) continue;
        expect(e.anim.startX).toBeCloseTo(absX(e.ballOn, e.dirOffense), 5);
        if (e.turnover || e.score || e.penalty) continue;
        // ball finishes at the new line of scrimmage (same offense, same direction)
        expect(e.newPossession).toBe(e.offense);
        expect(e.anim.endX).toBeCloseTo(absX(e.newBallOn, e.dirOffense), 5);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(2000);
  });
  test('replay/skip cannot re-resolve: a stale event count is refused', () => {
    const g = game(7);
    simulateToEnd(g, RULESET_2026, 600, (x) => x.events.length >= 20);
    const n = g.events.length, snapshot = JSON.stringify(g);
    const need = currentNeed(g, RULESET_2026);
    expect(need).toBeTruthy();
    expect(step(g, {} as any, n - 1, RULESET_2026)).toBeNull();
    expect(step(g, {} as any, n + 1, RULESET_2026)).toBeNull();
    expect(JSON.stringify(g)).toBe(snapshot);
  });
});

describe('determinism and resume', () => {
  test('a mid-game JSON snapshot resumes to the identical result', () => {
    const g = game(11);
    simulateToEnd(g, RULESET_2026, 600, (x) => x.events.length >= 60);
    const copy: LiveGameState = JSON.parse(JSON.stringify(g));
    simulateToEnd(g, RULESET_2026); simulateToEnd(copy, RULESET_2026);
    expect(copy.score).toEqual(g.score);
    expect(copy.events.map((e) => e.result)).toEqual(g.events.map((e) => e.result));
  });
  test('same seed, same game', () => {
    const a = game(12), b = game(12); simulateToEnd(a, RULESET_2026); simulateToEnd(b, RULESET_2026);
    expect(a.score).toEqual(b.score);
  });
});

describe('meaningful preparation and talent', () => {
  const margin = (prepHome: number, n = 160) => {
    let m = 0;
    for (let i = 0; i < n; i++) {
      const h = synthCtx('home', 66, 'h' + i); const a = synthCtx('away', 66, 'a' + i);
      h.prepO = prepHome; h.prepD = prepHome; h.famO = prepHome; h.famD = prepHome;
      const g = newLiveGame('p' + i, h, a, 'prep' + i, { temp: 60, wind: 5, rain: false });
      simulateToEnd(g, RULESET_2026); m += g.score.home - g.score.away;
    }
    return m / n;
  };
  test('well-prepared teams outscore poorly prepared ones on average, without guaranteeing wins', () => {
    const hi = margin(90), lo = margin(25);
    console.log('avg margin prep90', hi.toFixed(1), 'prep25', lo.toFixed(1));
    expect(hi - lo).toBeGreaterThan(3);
    expect(hi - lo).toBeLessThan(18);
  });
  test('more talented teams usually win but upsets still happen', () => {
    let fav = 0; const n = 200;
    for (let i = 0; i < n; i++) { const g = game(300 + i, 72, 64); simulateToEnd(g, RULESET_2026); if (g.score.home > g.score.away) fav++; }
    console.log('72 vs 64 favorite win%', (100 * fav / n).toFixed(0));
    expect(fav / n).toBeGreaterThan(0.6);
    expect(fav / n).toBeLessThan(0.99);
    // a modest edge (about a one-score favorite) loses often
    let fav3 = 0;
    for (let i = 0; i < n; i++) { const g = game(700 + i, 68, 65); simulateToEnd(g, RULESET_2026); if (g.score.home > g.score.away) fav3++; }
    console.log('68 vs 65 favorite win%', (100 * fav3 / n).toFixed(0));
    expect(fav3 / n).toBeGreaterThan(0.5);
    expect(fav3 / n).toBeLessThan(0.9);
  });
  test('evenly matched teams rarely produce blowouts', () => {
    let big = 0, total = 0; const n = 200;
    for (let i = 0; i < n; i++) { const g = game(1100 + i, 66, 66); simulateToEnd(g, RULESET_2026); const m = Math.abs(g.score.home - g.score.away); total += m; if (m >= 45) big++; }
    console.log('even teams: avg margin', (total / n).toFixed(1), '45+ share', (big / n).toFixed(3));
    expect(big / n).toBeLessThan(0.06);
    expect(total / n).toBeLessThan(22);
  });
});
