// Recruit priorities (top 5), deeper scouting, Top 10/5/3 lists, and the live transfer portal.
import { newWorld, advanceTo } from './util';
import { priorities, importance, catScore } from '../src/sim/pitch';
import { hsStats, otherPositions, verdict, scoutLevel } from '../src/sim/scouting';
import { scout, contact, portalOffer, portalPitch } from '../src/sim/actions';
import { scoutEst } from '../src/sim/recruiting';
import { rulesetFor } from '../src/sim/season';
import { userSchool } from '../src/sim/world';

test('each recruit has five ranked priorities; distance from home is per player', () => {
  const w = newWorld('georgia', 'HC', 'prio');
  const ps = Object.values(w.prospects).slice(0, 50);
  for (const p of ps) { const pr = priorities(p); expect(pr.length).toBe(5); expect(new Set(pr).size).toBe(5); const imp = importance(p); expect(Object.values(imp).filter((v) => v > 0).length).toBe(5); }
  const ga = Object.values(w.prospects).find((p) => p.state === 'GA')!, far = Object.values(w.prospects).find((p) => p.state === 'WA' || p.state === 'CA')!;
  expect(catScore(w, 'georgia', 'home', ga)).toBeGreaterThan(catScore(w, 'georgia', 'home', far) + 30);
});

test('scouting unlocks stats, traits, other positions and a gem/bust verdict', () => {
  const w = newWorld('georgia', 'HC', 'scout');
  const sid = userSchool(w)!;
  const p = Object.values(w.prospects).find((x) => x.classYear === w.season + 1 && x.stars === 3 && x.pos === 'WR')!;
  expect(hsStats(p).length).toBeGreaterThan(2);
  const start = scoutLevel(scoutEst(w, p, sid).acc);
  for (let i = 0; i < 4; i++) { w.user.weeklyHoursUsed = 0; scout(w, p.id); }
  expect(scoutLevel(scoutEst(w, p, sid).acc)).toBe(3);
  expect(scoutLevel(scoutEst(w, p, sid).acc)).toBeGreaterThan(start);
  expect(Array.isArray(otherPositions(p))).toBe(true);
  const tags = Object.values(w.prospects).filter((x) => x.classYear === w.season + 1).map((x) => verdict(w, x).tag);
  expect(tags.filter((t) => t === 'gem').length).toBeGreaterThan(20);
  expect(tags.filter((t) => t === 'bust').length).toBeGreaterThan(20);
  expect(tags.filter((t) => t === 'as-rated').length).toBeGreaterThan(tags.length / 3);
  void contact;
});

test('prospects narrow to Top 10, 5 and 3 and commit only to a school on the list', () => {
  const w = newWorld('georgia', 'HC', 'lists');
  advanceTo(w, rulesetFor(w).recruiting.earlySigningDay - 1);
  const cls = Object.values(w.prospects).filter((p) => p.classYear === w.season + 1);
  const listed = cls.filter((p) => p.list);
  expect(listed.length).toBeGreaterThan(100);
  expect(listed.every((p) => p.list!.length <= (p.listSize ?? 10))).toBe(true);
  const committed = cls.filter((p) => p.committedTo && p.list);
  expect(committed.length).toBeGreaterThan(20);
  expect(committed.every((p) => p.list!.includes(p.committedTo!))).toBe(true);
  expect(listed.some((p) => p.listSize === 3)).toBe(true);
});

test('portal players list five schools, narrow to three, and the user can offer and pitch', () => {
  const w = newWorld('georgia', 'HC', 'portal');
  const [open, close] = rulesetFor(w).portal.windows[0];
  advanceTo(w, open + 1);
  const sid = userSchool(w)!;
  const entered = Object.values(w.players).filter((p) => p.portal === 'entered');
  expect(entered.length).toBeGreaterThan(8);
  expect(entered.every((p) => p.portalList && p.portalList.length <= 5)).toBe(true);
  const target = entered.find((p) => !p.portalList!.includes(sid) && portalOffer(w, p.id).ok);
  if (target) { w.user.weeklyHoursUsed = 0; expect(portalPitch(w, target.id, ['pt', 'contender']).ok).toBe(true); }
  advanceTo(w, close + 1);
  const moved = Object.values(w.players).filter((p) => p.history.some((h) => h.startsWith('Transferred from')));
  expect(moved.length).toBeGreaterThan(5);
});
