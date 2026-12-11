// Recruiting pitch: report-card grades, phone pitch, official-visit itinerary, home visit, coordinator targets.
import { newWorld, advance } from './util';
import { contact, scheduleVisit, homeVisit, seedBoard } from '../src/sim/actions';
import { reportCard, importance, known, catScore } from '../src/sim/pitch';
import { userSchool } from '../src/sim/world';
import { pendingDecisions as decisions } from '../src/sim/decisions';

test('report card has 15 graded categories and stronger programs grade higher', () => {
  const w = newWorld('ohio-state', 'HC', 'rc');
  const rc = reportCard(w, 'ohio-state');
  expect(rc.length).toBe(15);
  expect(catScore(w, 'ohio-state', 'stadium')).toBeGreaterThan(catScore(w, 'toledo', 'stadium'));
  expect(catScore(w, 'ohio-state', 'conf')).toBeGreaterThan(catScore(w, 'toledo', 'conf'));
});

test('calls, visits and home visits move interest, reveal priorities and cost hours', () => {
  const w = newWorld('ohio-state', 'HC', 'pitch');
  const sid = userSchool(w)!;
  const p = Object.values(w.prospects).find((x) => x.classYear === w.season + 1 && x.stars >= 3 && x.status === 'open')!;
  const imp = importance(p);
  const top = (Object.keys(imp) as (keyof typeof imp)[]).find((k) => imp[k] === 3)!;
  const before = p.interest[sid] ?? 0, h0 = w.user.weeklyHoursUsed;
  const r = contact(w, p.id, [top]);
  expect(r.ok).toBe(true);
  expect(w.user.weeklyHoursUsed).toBe(h0 + 1);
  expect(known(w, p.id).has(top)).toBe(true);
  expect(contact(w, p.id, ['pt']).ok).toBe(false); // one call a week
  const v = scheduleVisit(w, p.id, ['stadium', 'facilities']);
  expect(v.ok).toBe(true);
  expect(w.user.weeklyHoursUsed).toBe(h0 + 1 + 4);
  expect(scheduleVisit(w, p.id, ['stadium']).ok).toBe(false);
  expect(homeVisit(w, p.id, 'solo', ['academic', 'stability']).ok).toBe(true);
  expect(homeVisit(w, p.id, 'solo', ['academic']).ok).toBe(false);
  expect(p.interest[sid]).toBeGreaterThan(before);
  expect(w.user.pitchLog![p.id].length).toBe(3);
});

test('coordinators are not nagged about an empty board and get the head coach target list', () => {
  const w = newWorld('iowa', 'OC', 'oc');
  w.user.board = [];
  expect(decisions(w).some((d) => /board is empty/.test(d.text))).toBe(false);
  expect(seedBoard(w).ok).toBe(true);
  expect(w.user.board.length).toBeGreaterThan(0);
  w.user.board = [];
  advance(w, 8);
  expect(w.user.board.length).toBeGreaterThan(0);
});
