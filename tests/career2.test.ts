// Coaching ladder, conference realignment and the legacy (son or daughter) handoff.
import { newWorld } from './util';
import { userCoach } from '../src/sim/world';
import { ladderBlock, careerLevel, jobLevel } from '../src/sim/career';
import { realignOffseason, realignment } from '../src/sim/realign';
import { passTheWhistle, legacyStart } from '../src/sim/legacy';
import { Rng } from '../src/sim/rng';
import schools from '../src/data/schools2026.json';

test('an FCS head coach cannot jump straight to Georgia, but can reach a G5 job', () => {
  const w = newWorld('montana', 'HC', 'ladder');
  const c = userCoach(w);
  expect(careerLevel(w, c)).toBe(2);
  expect(jobLevel(w, 'georgia', 'HC')).toBeGreaterThan(jobLevel(w, 'montana', 'HC'));
  expect(ladderBlock(w, c, 'georgia', 'HC')).toBeTruthy();
  const g5 = Object.values(w.schools).find((s) => s.conference === 'mac')!;
  expect(ladderBlock(w, c, g5.id, 'HC')).toBeNull();
});

test('realignment announces moves a year ahead and applies them without touching the dataset', () => {
  const w = newWorld('iowa', 'HC', 'realign');
  const rng = new Rng([4, 5, 6, 7] as any);
  const start = w.season;
  for (let i = 0; i < 40; i++) { realignOffseason(w, rng); w.season++; }
  w.season = start;
  const ra = realignment(w);
  expect(ra.history.length).toBeGreaterThan(0);
  for (const m of ra.history) {
    expect(m.effective - m.announced).toBe(2);
    expect(w.schools[m.schoolId].conference === m.to || ra.history.some((x) => x.schoolId === m.schoolId && x !== m)).toBe(true);
    expect(m.kind).toBe('reclassify');
    expect(m.fromSub).toBe('FCS');
    expect(m.toSub).toBe('FBS');
    expect(['army', 'navy', 'air-force']).not.toContain(m.schoolId);
  }
  const moved = ra.history[0].schoolId;
  expect((schools as any).schools.find((s: any) => s.id === moved).conference).toBe(ra.history[0].from);
});

test('passing the whistle makes the kid the user coach with the family name', () => {
  const w = newWorld('iowa', 'HC', 'legacy');
  const old = userCoach(w);
  const { sid, role } = passTheWhistle(w, 'Jordan', 30);
  const kid = userCoach(w);
  expect(kid.id).not.toBe(old.id);
  expect(kid.last).toBe(old.last);
  expect(kid.parentId).toBe(old.id);
  expect(old.retired).toBe(true);
  legacyStart(w, sid!, role as 'HC');
  expect(kid.job?.schoolId).toBe('iowa');
  expect(w.inbox.some((m) => m.subject === 'Proud of you, kid')).toBe(true);
});
