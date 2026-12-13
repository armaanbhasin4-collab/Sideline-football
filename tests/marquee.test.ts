import { describe, it, expect } from 'vitest';
import { newWorld } from './util';
import { validateSchedule, generateSchedule } from '../src/sim/schedule';
import { Rng } from '../src/sim/rng';
import { rulesetFor } from '../src/sim/season';
import { bookGame, bookingCheck, nonConfSlots, acceptInvite } from '../src/sim/marquee';

describe('football marquee games and scheduling', () => {
  it('places the real 2026 neutral-site games and keeps the schedule valid', () => {
    const w = newWorld('georgia', 'HC', 'marquee-1');
    const reg = Object.values(w.games).filter((g) => g.season === 2026 && g.kind === 'regular');
    const find = (a: string, b: string) => reg.find((g) => (g.homeId === a && g.awayId === b) || (g.homeId === b && g.awayId === a));
    const aflac = find('auburn', 'baylor');
    expect(aflac?.neutral).toBe(true); expect(aflac?.site).toContain('Mercedes-Benz');
    expect(find('tcu', 'north-carolina')?.site).toContain('Aviva');
    const cocktail = find('georgia', 'florida');
    expect(cocktail?.neutral).toBe(true); expect(cocktail?.site).toContain('Atlanta'); expect(cocktail?.week).toBe(10);
    expect(find('texas', 'oklahoma')?.site).toContain('Cotton Bowl');
    expect(validateSchedule(w, 2026, rulesetFor(w))).toEqual([]);
  });
  it('lets the head coach book non-conference games for next season', () => {
    const w = newWorld('georgia', 'HC', 'marquee-2');
    const slots = nonConfSlots(w, 'georgia');
    expect(slots.rivals).toContain('georgia-tech');
    expect(bookingCheck(w, 'kennesaw-state', 'home').ok).toBe(true);
    expect(bookGame(w, 'kennesaw-state', 'home')).toMatch(/Booked/);
    expect(bookGame(w, 'ohio-state', 'away')).toMatch(/Booked/);
    for (let i = 0; i < (w.sched?.invites.length ?? 0); i++) acceptInvite(w, 0);
    expect(w.sched!.season).toBe(2027);
    expect(w.sched!.picks.length).toBeLessThanOrEqual(slots.total);
  });
  it('puts the booked games on the schedule when it is drawn', () => {
    const w = newWorld('georgia', 'HC', 'marquee-3');
    for (const g of Object.values(w.games)) if (g.season === 2026 && g.kind === 'regular') delete w.games[g.id];
    w.sched = { season: 2026, picks: [{ opp: 'ohio-state', site: 'neutral', venue: 'Mercedes-Benz Stadium, Atlanta', event: 'aflac' }, { opp: 'kennesaw-state', site: 'home' }], invites: [] };
    const games = generateSchedule(w, rulesetFor(w), new Rng(w.rng));
    const osu = games.find((g) => [g.homeId, g.awayId].includes('georgia') && [g.homeId, g.awayId].includes('ohio-state'))!;
    expect(osu.neutral).toBe(true); expect(osu.name).toBe('Aflac Kickoff Game'); expect(osu.week).toBe(2);
    const ksu = games.find((g) => g.homeId === 'georgia' && g.awayId === 'kennesaw-state');
    expect(ksu).toBeTruthy();
    // the announced 2026 Aflac game still happens too (two games that weekend is fine: different teams)
    expect(games.some((g) => g.name === 'Aflac Kickoff Game' && g.homeId === 'auburn')).toBe(true);
  });
});

import { createSportWorld, advance as sportAdvance, sportBook, sportBookingCheck, buildSchedule } from '../src/sports/world';
describe('basketball and baseball marquee events', () => {
  it('runs the 2026-27 events with full multi-team brackets', () => {
    const w = createSportWorld({ sport: 'hoops', schoolId: 'georgia', first: 'T', last: 'C', seed: 'mq-h' });
    const gs = Object.values(w.games);
    const cc = gs.filter((g) => g.name === 'Champions Classic');
    expect(cc.length).toBe(2); expect(cc[0].site).toContain('United Center');
    expect(gs.some((g) => g.name === 'Jimmy V Classic' && [g.homeId, g.awayId].includes('georgia'))).toBe(true);
    expect(gs.some((g) => g.name === 'Border Showdown' && g.neutral)).toBe(true);
    for (let i = 0; i < 70; i++) sportAdvance(w, 'day', true);
    const maui = Object.values(w.events!.maui.slots);
    expect(maui.every((s) => s.winner)).toBe(true);
    // each of the eight Maui teams played three games
    const mg = Object.values(w.games).filter((g) => g.round?.startsWith('Maui Invitational'));
    expect(mg.length).toBe(12);
  });
  it('runs the baseball showcases and neutral-site rivalries, and books series', () => {
    const w = createSportWorld({ sport: 'base', schoolId: 'georgia', first: 'T', last: 'C', seed: 'mq-b' });
    const gs = Object.values(w.games);
    const sh = gs.filter((g) => g.name === "Shriners Children's College Showdown");
    expect(sh.length).toBe(9);
    expect(gs.some((g) => g.name === 'Spring Classic' && g.site?.includes('Truist Park'))).toBe(true);
    expect(gs.filter((g) => g.name === 'Palmetto Series').length).toBe(3);
    expect(sportBookingCheck(w, 'georgia-tech', 'neutral').ok).toBe(false);
    expect(sportBook(w, 'mercer', 'home')).toMatch(/Booked/);
    // next season's draw includes the booked series
    w.season++; for (const id of Object.keys(w.games)) delete w.games[id];
    buildSchedule(w);
    expect(Object.values(w.games).filter((g) => g.homeId === 'georgia' && g.awayId === 'mercer' && g.name === 'Series').length).toBe(3);
  });
});
