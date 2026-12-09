// Special teams: user kickoff/punt/fake calls and standing return plans resolve in the engine,
// produce the expected tendencies over many trials, and stay internally consistent.
import { newLiveGame, step, simulateToEnd } from '../src/sim/engine/game';
import { RULESET_2026 } from '../src/data/ruleset2026';
import { synthCtx } from './helpers';
import type { LiveGameState, PlayEvent, STPlan } from '../src/sim/types';
import { DEFAULT_ST_PLAN } from '../src/sim/types';

const R = RULESET_2026;
const fresh = (i: number) => {
  const h = synthCtx('home', 66, 'h' + i), a = synthCtx('away', 66, 'a' + i);
  return newLiveGame('st' + i, h, a, 'st-seed' + i, { temp: 60, wind: 4, rain: false });
};
/** Opening kickoff: away receives or kicks depending on the coin toss; returns the event. */
const kickoff = (i: number, kick: 'deep' | 'squib' | 'onside', plan?: Partial<STPlan>) => {
  const g = fresh(i);
  if (plan) g.stPlan = { [g.possession]: { ...DEFAULT_ST_PLAN, ...plan } }; // receiving team's plan
  const kicking = g.possession === g.homeId ? g.awayId : g.homeId;
  const ev = step(g, { mgmt: { kick } }, 0, R)!;
  return { g, ev, kicking };
};
/** A 4th-down snapshot at a given spot and distance. */
const fourth = (i: number, ballOn: number, distance: number, defPlan?: Partial<STPlan>) => {
  const g = fresh(i);
  step(g, {}, 0, R); // opening kickoff
  g.phase = 'scrimmage';
  g.ballOn = ballOn; g.down = 4; g.distance = distance; g.quarter = 2; g.clock = 600; g.clockRunning = false;
  if (defPlan) g.stPlan = { [g.possession === g.homeId ? g.awayId : g.homeId]: { ...DEFAULT_ST_PLAN, ...defPlan } };
  return g;
};
const N = 600;

describe('kickoffs', () => {
  test('squib kicks never go for touchbacks and shorten returns', () => {
    let tb = 0, retY = 0, n = 0, start = 0;
    for (let i = 0; i < N; i++) {
      const { ev, g } = kickoff(i, 'squib');
      if (ev.result.includes('touchback')) tb++;
      if (ev.yards > 0) { retY += ev.yards; n++; }
      start += g.ballOn;
    }
    expect(tb).toBe(0);
    expect(retY / n).toBeLessThan(12);
    expect(start / N).toBeGreaterThan(22); // the price: a decent starting spot for the receiver
  });
  test('surprise onside kicks recover far more often than expected ones', () => {
    let rec = 0;
    for (let i = 0; i < N; i++) { const { g, kicking } = kickoff(i, 'onside'); if (g.possession === kicking) rec++; }
    expect(rec / N).toBeGreaterThan(0.3); // opening kickoff is never an "obvious" onside situation
    let recLate = 0;
    for (let i = 0; i < N; i++) {
      const g = fresh(i);
      const kicking = g.possession === g.homeId ? g.awayId : g.homeId;
      g.quarter = 4; g.clock = 120; g.score = kicking === g.homeId ? { home: 14, away: 21 } : { home: 21, away: 14 };
      step(g, { mgmt: { kick: 'onside' } }, 0, R);
      if (g.possession === kicking) recLate++;
    }
    expect(recLate / N).toBeLessThan(0.2);
  });
  test('a safe kick-return plan fair-catches short kicks and cuts big returns', () => {
    let fairSafe = 0, fairNormal = 0, longSafe = 0, longNormal = 0;
    for (let i = 0; i < N; i++) {
      const a = kickoff(i, 'deep', { kr: 'safe' }).ev, b = kickoff(i, 'deep', { kr: 'return' }).ev;
      if (a.result.startsWith('Fair catch')) fairSafe++;
      if (b.result.startsWith('Fair catch')) fairNormal++;
      if (a.yards >= 40) longSafe++;
      if (b.yards >= 40) longNormal++;
    }
    expect(fairSafe).toBeGreaterThan(fairNormal);
    expect(longSafe).toBeLessThan(longNormal);
  });
});

describe('punts and fakes', () => {
  const punt = (g: LiveGameState, style: 'normal' | 'directional' | 'rugby') => step(g, { mgmt: { fourth: 'punt', punt: style } }, g.events.length, R)!;
  test('directional punts pin more often but travel shorter than standard punts', () => {
    let pinD = 0, pinN = 0, grossD = 0, grossN = 0;
    for (let i = 0; i < N; i++) {
      const d = punt(fourth(i, 55, 8), 'directional'), n = punt(fourth(i, 55, 8), 'normal');
      if (d.newBallOn < 10) pinD++;
      if (n.newBallOn < 10) pinN++;
      const gD = fourth(i + 5000, 25, 8), gN = fourth(i + 5000, 25, 8);
      grossD += punt(gD, 'directional').yards; grossN += punt(gN, 'normal').yards;
    }
    expect(pinD).toBeGreaterThan(pinN);
    expect(grossD).toBeLessThan(grossN);
  });
  test('rugby punts get fewer fair catches; a block rush blocks more but draws roughing', () => {
    let fairR = 0, fairN = 0, blk = 0, blkBase = 0, rough = 0;
    for (let i = 0; i < N * 2; i++) {
      if (punt(fourth(i, 30, 9), 'rugby').result.includes('fair catch')) fairR++;
      if (punt(fourth(i, 30, 9), 'normal').result.includes('fair catch')) fairN++;
      const e = punt(fourth(i, 30, 9, { pr: 'block' }), 'normal');
      if (e.result.includes('BLOCKED')) blk++;
      if (e.penalty?.name === 'Roughing the kicker') rough++;
      if (punt(fourth(i, 30, 9), 'normal').result.includes('BLOCKED')) blkBase++;
    }
    expect(fairR).toBeLessThan(fairN);
    expect(blk).toBeGreaterThan(blkBase);
    expect(rough).toBeGreaterThan(0);
  });
  test('fakes convert sometimes, fail sometimes, and keep downs/score consistent', () => {
    let conv = 0, fail = 0;
    for (let i = 0; i < N; i++) {
      for (const from of ['punt', 'fg'] as const) {
        const g = fourth(i, from === 'fg' ? 75 : 40, 2);
        const off = g.possession;
        const ev: PlayEvent = step(g, { mgmt: { fourth: from, fake: true } }, g.events.length, R)!;
        expect(ev.factors.some((f) => f.startsWith('fake'))).toBe(true);
        if (ev.firstDown || ev.score) { conv++; expect(g.possession).toBe(off); } else { fail++; expect(ev.turnover).toBe('downs'); expect(g.possession).not.toBe(off); }
      }
    }
    expect(conv / (conv + fail)).toBeGreaterThan(0.3);
    expect(fail / (conv + fail)).toBeGreaterThan(0.2);
  });
  test('games with every special teams plan still finish consistently', () => {
    const plans: Partial<STPlan>[] = [{ kick: 'squib', punt: 'rugby', kr: 'safe', pr: 'block' }, { kick: 'deep', punt: 'directional', kr: 'return', pr: 'fair' }];
    for (let i = 0; i < 30; i++) {
      const g = fresh(900 + i);
      g.stPlan = { [g.homeId]: { ...DEFAULT_ST_PLAN, ...plans[i % 2] }, [g.awayId]: { ...DEFAULT_ST_PLAN, ...plans[(i + 1) % 2] } };
      simulateToEnd(g, R);
      expect(g.phase).toBe('final');
      const s = { home: 0, away: 0 };
      for (const e of g.events) if (e.score?.pts) s[e.score.team === g.homeId ? 'home' : 'away'] += e.score.pts;
      expect(s).toEqual(g.score);
    }
  });
});

// ---------------------------------------------------------------- permissions (action layer)
import 'fake-indexeddb/auto';
import { newWorld, advance } from './util';
import * as A from '../src/sim/actions';
import { userGameToday } from '../src/sim/season';
import type { WorldState } from '../src/sim/types';

const toGame = (w: WorldState) => { let guard = 0; while (!userGameToday(w) && guard++ < 120) advance(w, 1, () => {}); expect(A.startUserGame(w).ok).toBe(true); return w.live!; };
const userKicks = (w: WorldState) => { const g = w.live!; g.phase = 'kickoff'; g.possession = g.userTeam === g.homeId ? g.awayId : g.homeId; g.pending = undefined; };

describe('special teams authority', () => {
  test('a coordinator without special teams authority cannot set the plan or call kicks', () => {
    const w = newWorld('iowa', 'DC', 'st-dc');
    expect(A.setSTPlan(w, { kick: 'squib' }).ok).toBe(false);
    const g = toGame(w);
    expect(g.userControls!.special).toBe(false);
    userKicks(w);
    expect(A.userNeed(w).kind).toBe('auto');
    expect(A.userSnap(w, { mgmt: { kick: 'squib' } }, g.events.length).ok).toBe(false);
  });
  test('the head coach sets a standing plan and calls kickoffs, onside kicks and fakes', () => {
    const w = newWorld('cornell', 'HC', 'st-hc');
    expect(A.setSTPlan(w, { punt: 'rugby', pr: 'block' }).ok).toBe(true);
    expect(A.setSTPlan(w, { punt: 'banana' as any }).ok).toBe(false);
    const g = toGame(w);
    expect(g.stPlan![g.userTeam!].punt).toBe('rugby');
    userKicks(w);
    const need = A.userNeed(w);
    expect(need.kind).toBe('special-kickoff');
    const r = A.userSnap(w, { mgmt: { kick: 'squib' } }, g.events.length);
    expect(r.ok).toBe(true);
    expect(r.event!.factors).toContain('squib kick');
    // a fake on someone else's down is refused
    g.phase = 'scrimmage'; g.down = 4; g.distance = 2; g.possession = g.userTeam === g.homeId ? g.awayId : g.homeId;
    expect(A.userSnap(w, { mgmt: { fourth: 'punt', fake: true } }, g.events.length).ok).toBe(false);
    g.possession = g.userTeam!; g.ballOn = 40; g.pending = undefined;
    expect(A.userNeed(w).kind).toBe('mgmt-fourth');
    const f = A.userSnap(w, { mgmt: { fourth: 'punt', fake: true } }, g.events.length);
    expect(f.ok).toBe(true);
    expect(f.event!.factors.some((x) => x.startsWith('fake'))).toBe(true);
  });
});

import { createLive } from '../src/sim/season';
describe('AI special teams plans', () => {
  test('AI staffs vary their plans by matchup, and the same game always gets the same plan', () => {
    const w = newWorld('iowa', 'DC', 'st-ai');
    const games = Object.values(w.games).filter((g) => g.season === w.season).slice(0, 400);
    const tally: Record<string, Record<string, number>> = { kick: {}, punt: {}, kr: {}, pr: {} };
    for (const g of games) {
      const live = createLive(w, g.id);
      expect(createLive(w, g.id).stPlan).toEqual(live.stPlan);
      for (const p of Object.values(live.stPlan!)) for (const k of ['kick', 'punt', 'kr', 'pr'] as const) tally[k][p[k]] = (tally[k][p[k]] ?? 0) + 1;
    }
    console.log(JSON.stringify(tally));
    const n = games.length * 2;
    for (const [k, opts] of Object.entries({ kick: ['deep', 'squib'], punt: ['normal', 'directional', 'rugby'], kr: ['return', 'safe'], pr: ['return', 'fair', 'block'] })) {
      for (const o of opts) expect(tally[k][o] ?? 0, `${k}=${o}`).toBeGreaterThan(n * 0.03);
      expect(Math.max(...Object.values(tally[k])), `${k} not dominated by one option`).toBeLessThan(n * 0.92);
    }
  });
});
