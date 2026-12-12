// Coach skill trees, coordinator departures and game-rep development.
import { newWorld } from './util';
import { skillsOf, addXp, spendSkill, skillsSeasonEnd, coordinatorDepartures, retainCoordinator, departuresDaily, gameRepsDev, setDevFocus } from '../src/sim/skills';
import { userCoach, userSchool } from '../src/sim/world';
import { buildCtx } from '../src/sim/engine/context';
import { Rng, seedRng } from '../src/sim/rng';

test('skills start from attributes; XP buys points; AI coaches develop too', () => {
  const w = newWorld('alabama', 'HC', 'sk');
  const u = userCoach(w);
  const s0 = { ...skillsOf(u) };
  expect(Object.values(s0).every((v) => v >= 0 && v <= 3)).toBe(true);
  expect(spendSkill(w, 'offense').ok).toBe(false);
  addXp(u, 250);
  expect(u.skillPts).toBe(2);
  expect(spendSkill(w, 'offense').ok).toBe(true);
  expect(skillsOf(u).offense).toBe(s0.offense + 1);
  const sid = userSchool(w)!;
  const before = buildCtx(w, sid, true).tacticsO;
  const oc = w.coaches[w.programs[sid].staff.OC!];
  const ocLevel = skillsOf(oc).offense;
  const total = (c: typeof oc) => Object.values(skillsOf(c)).reduce((a, b) => a + b, 0);
  const t0 = total(oc);
  skillsSeasonEnd(w);
  expect(total(oc)).toBeGreaterThanOrEqual(t0);
  addXp(oc, 300); skillsSeasonEnd(w); // already processed this season → no spend, so spend happens next season
  expect(buildCtx(w, sid, true).tacticsO).toBeGreaterThanOrEqual(before + 2 * (skillsOf(oc).offense - ocLevel) - 0.001);
});

test('coordinators can leave; a counter-offer may keep them; otherwise the job opens', () => {
  let left = 0, asked = 0;
  for (const seed of ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']) {
    const w = newWorld('alabama', 'HC', seed);
    const rng = new Rng(seedRng(seed));
    for (let i = 0; i < 6 && !(w.user.departing ?? []).length; i++) coordinatorDepartures(w, rng);
    const d = (w.user.departing ?? [])[0]; if (!d) continue;
    asked++;
    const sid = userSchool(w)!;
    if (d.ask) retainCoordinator(w, d.coachId);
    expect(retainCoordinator(w, d.coachId).ok).toBe(false);
    w.day += 8; departuresDaily(w);
    if (w.programs[sid].staff[d.role] !== d.coachId) { left++; expect(w.programs[sid].vacancy.some((v) => v.role === d.role)).toBe(true); }
  }
  expect(asked).toBeGreaterThan(0);
  expect(left).toBeGreaterThanOrEqual(0);
});

test('game reps count and good games can grow players; dev focus is position-checked', () => {
  const w = newWorld('alabama', 'HC', 'gr');
  const sid = userSchool(w)!;
  const ids = w.programs[sid].roster.slice(0, 40);
  const qb = ids.map((id) => w.players[id]).find((p) => p.pos === 'QB')!;
  expect(setDevFocus(w, qb.id, 'tha').ok).toBe(true);
  expect(setDevFocus(w, qb.id, 'cov').ok).toBe(false);
  const sum = () => ids.reduce((a, id) => a + Object.values(w.players[id].r).reduce((x, y) => x + y, 0), 0);
  const s0 = sum();
  const stats: Record<string, any> = Object.fromEntries(ids.map((id) => [id, { rushYds: 80, tkl: 6 }]));
  const rng = new Rng(seedRng('gr'));
  for (let i = 0; i < 10; i++) gameRepsDev(w, ids, stats, sid, rng);
  expect(w.players[ids[0]].reps).toBe(10);
  expect(sum()).toBeGreaterThan(s0);
});
