// Betting lines, expert picks and the "Nobody believes in us" speech.
import { describe, it, expect } from 'vitest';
import { makeLine, expertPicks, moneyline, pickedAgainst, sportLine, spreadText } from '../src/sim/picks';
import { fbLine, fbPicks } from '../src/sim/picksfb';
import { newWorld } from './util';
import { advanceDay, userGameToday } from '../src/sim/season';
import { startUserGame } from '../src/sim/actions';
import { speechFit } from '../src/sim/media';

describe('lines and picks', () => {
  it('turns a win chance into a sensible spread, moneyline and total', () => {
    const even = makeLine('fb', 'h', 'a', 0.5, 51);
    expect(even.fav).toBeNull(); expect(spreadText(even, (x) => x, 'fb')).toBe("Pick'em");
    const l = makeLine('fb', 'h', 'a', 0.8, 51);
    expect(l.fav).toBe('h'); expect(l.spread).toBeGreaterThan(10); expect(l.spread).toBeLessThan(14);
    expect(l.ml.h).toBeLessThan(-300); expect(l.ml.a).toBeGreaterThan(250);
    expect(l.total % 1).toBe(0.5);
    const dog = makeLine('fb', 'h', 'a', 0.3, 45);
    expect(dog.fav).toBe('a'); expect(dog.ml.h).toBeGreaterThan(0);
    expect(moneyline(0.5)).toBe(-110);
    const b = makeLine('base', 'h', 'a', 0.6, 11.2);
    expect(b.spread).toBe(1.5); expect(b.fav).toBe('h');
  });
  it('the stats model follows the numbers and a guest picker takes the home team', () => {
    const panel = [{ who: 'A', role: 'Studio host' }, { who: 'M', role: 'Stats model' }];
    const p = expertPicks('k', 'h', 'a', 0.7, panel, { who: 'G', role: 'Guest' });
    expect(p.find((x) => x.who === 'M')!.team).toBe('h');
    expect(p.find((x) => x.guest)).toBeTruthy();
    expect(pickedAgainst([{ who: 'x', role: '', team: 'a' }, { who: 'y', role: '', team: 'h' }], 'h')).toBe(0.5);
    const big = Array.from({ length: 40 }, (_, i) => expertPicks(`k${i}`, 'h', 'a', 0.9, panel)).flat();
    expect(big.filter((x) => x.team === 'h').length / big.length).toBeGreaterThan(0.85);
  });
  it('gives every football game a line and picks, and ties the underdog speech to them', () => {
    const w = newWorld('iowa', 'HC', 'sp');
    const any = Object.values(w.games).find((g) => g.kind === 'regular' && g.status !== 'final')!;
    expect(fbLine(w, any).total).toBeGreaterThan(30);
    expect(fbPicks(w, any).picks.length).toBeGreaterThanOrEqual(5);
    let guard = 0; while (!userGameToday(w) && guard++ < 300) advanceDay(w);
    startUserGame(w);
    const g = w.live!, ref = w.games[g.gameId], me = g.userTeam!;
    const share = pickedAgainst(fbPicks(w, ref).picks, me);
    const s = speechFit(w, g, 'underdog', 'pregame');
    expect(s.read).toMatch(/picked/);
    if (share <= 0.25) expect(s.fit).toBeLessThan(0); else if (share >= 0.5) expect(s.fit).toBeGreaterThan(0.1);
  });
  it('sets basketball and baseball lines from the ratings', () => {
    const h = sportLine('hoops', 's', 'g1', 'h', 'a', 1700, 1500, false);
    expect(h.line.fav).toBe('h'); expect(h.line.total).toBeGreaterThan(120); expect(h.picks.length).toBe(4);
    const b = sportLine('base', 's', 'g2', 'h', 'a', 1500, 1500, true);
    expect(b.line.total).toBeGreaterThan(8); expect(b.line.total).toBeLessThan(15);
  });
});
