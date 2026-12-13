import { describe, it, expect } from 'vitest';
import { emptyBook, recordH2H, teamVsTeam, coachVsSchool, coachVsCoach, recordText } from '../src/sim/h2h';
import { newWorld, advance } from './util';
import { createSportWorld, advance as sportAdvance } from '../src/sports/world';

describe('head-to-head records', () => {
  it('keeps school, coach-vs-school and coach-vs-coach records from either side', () => {
    const b = emptyBook();
    const game = (season: number, home: string, away: string, hs: number, as: number, hc: string, ac: string, neutral = false) =>
      recordH2H(b, { season, day: season, home, away, hs, as, neutral, name: neutral ? 'Rivalry' : undefined, homeCoaches: [hc], awayCoaches: [ac], coachBook: true });
    game(2026, 'georgia', 'florida', 27, 8, 'smart', 'napier', true);
    game(2027, 'florida', 'georgia', 24, 21, 'napier', 'smart');
    game(2028, 'georgia', 'florida', 30, 10, 'me', 'napier', true); // new Georgia coach
    const uga = teamVsTeam(b, 'georgia', 'florida')!, uf = teamVsTeam(b, 'florida', 'georgia')!;
    expect(recordText(uga)).toBe('2-1'); expect(recordText(uf)).toBe('1-2');
    expect(uga.streak).toBe('W1'); expect(uga.rows[0]).toMatchObject({ season: 2028, mine: 30, theirs: 10, site: 'neutral', name: 'Rivalry' });
    expect(uga.rows[1].site).toBe('away');
    expect(recordText(coachVsSchool(b, 'smart', 'florida'))).toBe('1-1');
    expect(recordText(coachVsSchool(b, 'napier', 'georgia'))).toBe('1-2');
    expect(recordText(coachVsCoach(b, 'napier', 'smart'))).toBe('1-1');
    expect(recordText(coachVsCoach(b, 'me', 'napier'))).toBe('1-0');
    expect(coachVsCoach(b, 'me', 'smart')).toBeNull();
  });

  it('records football games from the start of the save, for the school and the coaches', () => {
    const w = newWorld('georgia', 'HC', 'h2h-fb');
    expect(w.h2h).toBeUndefined(); // nothing before the save
    advance(w, 30);
    const mine = Object.values(w.games).filter((g) => g.status === 'final' && (g.homeId === 'georgia' || g.awayId === 'georgia'));
    expect(mine.length).toBeGreaterThanOrEqual(1);
    for (const g of mine) {
      const opp = g.homeId === 'georgia' ? g.awayId : g.homeId;
      const v = teamVsTeam(w.h2h, 'georgia', opp)!;
      expect(v.w + v.l + v.t).toBe(1);
      expect(recordText(coachVsSchool(w.h2h, w.user.coachId, opp))).toBe(recordText(v));
      const hc = w.programs[opp].staff.HC!;
      expect(recordText(coachVsCoach(w.h2h, w.user.coachId, hc))).toBe(recordText(v));
      expect(teamVsTeam(w.h2h, opp, 'georgia')!.l).toBe(v.w);
    }
    // other teams' games count toward school series too
    expect(Object.keys(w.h2h!.t).length).toBeGreaterThan(mine.length * 5);
  });

  it('records basketball games for the user and their opponents', () => {
    const w = createSportWorld({ sport: 'hoops', schoolId: 'georgia', first: 'T', last: 'C', seed: 'h2h-h' });
    for (let i = 0; i < 25; i++) sportAdvance(w, 'day', true);
    const mine = Object.values(w.games).filter((g) => g.status === 'final' && (g.homeId === 'georgia' || g.awayId === 'georgia'));
    expect(mine.length).toBeGreaterThanOrEqual(2);
    const g = mine[0], opp = g.homeId === 'georgia' ? g.awayId : g.homeId;
    const v = teamVsTeam(w.h2h, 'georgia', opp)!;
    expect(v.w + v.l).toBeGreaterThan(0);
    expect(coachVsSchool(w.h2h, w.user.coachId, opp)!.w).toBe(v.w);
    expect(coachVsSchool(w.h2h, w.programs[opp].coachId, 'georgia')!.w).toBe(v.l);
  });
});
