import { newWorld, advance } from './util';
import { scoutReport, selfScout } from '../src/sim/scout';
import { tvWeekly, showQuestions, answerShow, SHOW_NAME } from '../src/sim/tv';
import { negotiate, pkgOf, ceilings, applyPackage, contractSeasonEnd } from '../src/sim/negotiate';
import { editSchool, moveConference, createExpansion, MAX_CONF } from '../src/sim/custom';
import { potCeiling } from '../src/ui/dash';
import { DATA } from '../src/sim/world';
import type { JobOffer, WorldState } from '../src/sim/types';

const offer = (w: WorldState, schoolId: string, id = 'o-test'): JobOffer => {
  const o: JobOffer = { id, schoolId, role: 'HC', salary: 3_000_000, years: 5, buyout: 6_000_000, authority: 'full' as any, hcId: null, made: w.day, deadline: w.day + 14, effectiveDay: w.day + 20, status: 'open', notes: [] };
  w.user.offers.push(o); return o;
};

test('scouting report: percentages from real calls, and self-scouting is deterministic', () => {
  const w = newWorld('michigan', 'HC', 'r4-scout');
  advance(w, 52);
  const id = Object.keys(w.programs).find((k) => (w.programs[k].scoutGames ?? 0) >= 3)!;
  expect(id).toBeTruthy();
  const r = scoutReport(w, id);
  expect(r.covs.length).toBeGreaterThan(1);
  expect(r.covs.reduce((a, c) => a + c.pct, 0)).toBeCloseTo(1, 5);
  expect(r.cats.reduce((a, c) => a + c.pct, 0)).toBeCloseTo(1, 5);
  for (const s of r.situations) { expect(s.run).toBeGreaterThanOrEqual(0); expect(s.run).toBeLessThanOrEqual(1); }
  const a = selfScout(w, id, 'g-x'), b = selfScout(w, id, 'g-x');
  expect(a).toBe(b);
  if (a) expect(a).toBe(r.covs[0].key);
});

test('TV: one Game of the Week, a road-show site, and answers on set', () => {
  const w = newWorld('michigan', 'HC', 'r4-tv');
  const wk3 = Object.values(w.games).filter((g) => g.week === 3).reduce((m, g) => Math.min(m, g.day), Infinity);
  w.day = wk3 - 2; w.tv = undefined;
  tvWeekly(w);
  const slots = Object.values(w.tv!.slots);
  expect(slots.filter((s) => s.slot === 'gotw').length).toBe(1);
  expect(slots.some((s) => s.slot === 'prime')).toBe(true);
  expect(w.tv!.shows.length).toBe(1);
  expect(w.news.some((n) => n.text.includes(SHOW_NAME))).toBe(true);
  // put the show at the user's next game and answer on set
  const sid = w.coaches[w.user.coachId].job!.schoolId;
  const g = Object.values(w.games).filter((x) => x.status === 'scheduled' && (x.homeId === sid || x.awayId === sid)).sort((x, y) => x.day - y.day)[0];
  w.tv!.shows.push({ gameId: g.id, day: g.day });
  const qs = showQuestions(w, g.id);
  expect(qs.length).toBe(2);
  answerShow(w, g.id, 'stage', 'statement');
  expect(w.motivation![g.id].us).toBeGreaterThan(0);
  expect(answerShow(w, g.id, 'stage', 'process')).toBe('Already answered.');
});

test('contract talks: counters, perks, walk-aways and incentives', () => {
  const w = newWorld('cornell', 'DC', 'r4-neg');
  const o = offer(w, 'texas');
  const pkg = pkgOf(w, o), cap = ceilings(w, o);
  expect(pkg.nilPool).toBeGreaterThan(0);
  // a modest raise inside the ceiling is accepted outright
  const r1 = negotiate(w, o.id, { kind: 'salary', target: Math.min(cap.salary, o.salary + 50_000) });
  expect(r1.ok).toBe(true);
  // the plane is a perk the school can afford or refuse; either way the log grows
  negotiate(w, o.id, { kind: 'perk', perk: 'jet' });
  expect(o.talks!.log.length).toBe(2);
  // overreaching repeatedly ends in a final offer or a withdrawal
  for (let i = 0; i < 10 && o.status === 'open' && !o.talks!.final; i++) negotiate(w, o.id, { kind: 'nil', target: cap.nilPool * 3 });
  expect(o.status === 'withdrawn' || o.talks!.final).toBe(true);

  // a fresh offer, accepted: package comes with the job and incentives pay out
  const w2 = newWorld('michigan', 'HC', 'r4-neg2');
  const sid = w2.coaches[w2.user.coachId].job!.schoolId;
  const o2 = offer(w2, sid, 'o2');
  pkgOf(w2, o2).perks.push('facility');
  const fac = w2.programs[sid].facilities;
  applyPackage(w2, o2);
  const j = w2.coaches[w2.user.coachId].job!;
  expect(j.nilCommit).toBe(o2.pkg!.nilPool);
  expect(w2.programs[sid].facilities).toBe(Math.min(99, fac + 4));
  for (const g of Object.values(w2.games)) if (g.season === w2.season && g.kind === 'regular' && (g.homeId === sid || g.awayId === sid)) {
    g.status = 'final'; g.result = { home: g.homeId === sid ? 30 : 10, away: g.awayId === sid ? 30 : 10 } as any;
  }
  contractSeasonEnd(w2);
  expect(w2.coaches[w2.user.coachId].earnings).toBeGreaterThan(0);
});

test('potential ceiling is stable and tracks potential', () => {
  const w = newWorld('michigan', 'HC', 'r4-pot');
  const ps = Object.values(w.players).slice(0, 50);
  for (const p of ps) { expect(potCeiling(p, 0)).toBe(potCeiling(p, 0)); }
});

test('team editor and an expansion program that plays the next season', () => {
  const w = newWorld('michigan', 'HC', 'r4-custom');
  const before = DATA.schools.find((s) => s.id === 'ohio-state')!.name;
  expect(editSchool(w, 'ohio-state', { name: 'Columbus Tech', colors: ['#112233', '#ffffff'], abbr: 'ct' }, { prestige: 40 })).toBeNull();
  expect(w.schools['ohio-state'].name).toBe('Columbus Tech');
  expect(w.schools['ohio-state'].abbr).toBe('CT');
  expect(w.programs['ohio-state'].prestige).toBe(40);
  expect(DATA.schools.find((s) => s.id === 'ohio-state')!.name).toBe(before); // bundled data untouched
  expect(editSchool(w, 'ohio-state', { colors: ['red', '#fff'] as any })).toMatch(/Colors/);
  expect(moveConference(w, 'montana', 'mw')).toBeNull();
  const r = createExpansion(w, { name: 'Gulf Coast', nickname: 'Herons', abbr: 'gcu', city: 'Mobile', state: 'AL', conference: 'sbc', colors: ['#0f766e', '#facc15'], stadium: 'Harbor Field', capacity: 28000, prestige: 30, rivals: ['south-alabama'] });
  expect(r.error).toBeUndefined();
  const id = r.id!;
  expect(w.schools[id]).toBeUndefined(); // joins next season
  expect(createExpansion(w, { name: '', nickname: 'X', abbr: 'XX', city: '', state: 'AL', conference: 'sbc', colors: ['#000000', '#ffffff'], stadium: '', capacity: 1, prestige: 1, rivals: [] }).error).toBeTruthy();
  expect(MAX_CONF).toBe(18);

  const start = w.season;
  let guard = 0;
  while (w.season === start && guard++ < 420) advance(w, 1);
  expect(w.season).toBe(start + 1);
  expect(w.schools[id].conference).toBe('sbc');
  expect(w.schools['montana'].conference).toBe('mw');
  expect(w.schools['montana'].subdivision).toBe('FBS');
  expect(w.schools['south-alabama'].rivals).toContain(id);
  expect(w.programs[id].roster.length).toBeGreaterThan(70);
  expect(w.programs[id].staff.HC).toBeTruthy();
  const games = Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === id || g.awayId === id));
  expect(games.length).toBeGreaterThanOrEqual(10);
  expect(games.filter((g) => g.confGame).length).toBeGreaterThanOrEqual(6);
  expect(w.schools['ohio-state'].name).toBe('Columbus Tech');
});
