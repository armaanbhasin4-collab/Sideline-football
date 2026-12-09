// Head-coach staff hiring: authority, candidate pools, offers, budget, and AI searches staying out of the user's way.
import 'fake-indexeddb/auto';
import { newWorld, advance } from './util';
import { userSchool } from '../src/sim/world';
import { staffPool, fireStaff, hireStaff, staffBudget, staffSpend } from '../src/sim/staff';

describe('staff hiring authority', () => {
  test('a coordinator cannot hire or fire', () => {
    const w = newWorld('iowa', 'DC', 'staff-dc');
    const pr = w.programs[userSchool(w)!];
    expect(fireStaff(w, pr.staff.OC!).ok).toBe(false);
    const cand = staffPool(w, pr.id, 'POS')[0];
    expect(hireStaff(w, 'POS', cand.id, cand.market).ok).toBe(false);
  });
});

describe('head coach builds a staff', () => {
  const w = newWorld('cornell', 'HC', 'staff-hc');
  const sid = userSchool(w)!, pr = w.programs[sid];
  test('dismissing the OC opens a user-run search with real options', () => {
    const oc = pr.staff.OC!;
    const r = fireStaff(w, oc);
    expect(r.ok).toBe(true);
    expect(pr.staff.OC).toBeNull();
    expect(w.coaches[oc].job).toBeNull();
    expect(pr.vacancy.some((v) => v.role === 'OC')).toBe(true);
    expect(staffSpend(w, sid)).toBeGreaterThan(0);
    const pool = staffPool(w, sid, 'OC');
    expect(pool.length).toBeGreaterThanOrEqual(3);
    expect(pool.filter((x) => x.free).length).toBeGreaterThanOrEqual(3);
  });
  test('the AI does not fill the job while the head coach is choosing', () => {
    advance(w, 20);
    expect(pr.staff.OC).toBeNull();
  });
  test('offers outside the salary band or the pool are refused; a fair offer eventually lands', () => {
    const pool = staffPool(w, sid, 'OC');
    expect(hireStaff(w, 'OC', pool[0].id, pool[0].market * 3).ok).toBe(false);
    expect(hireStaff(w, 'OC', 'nobody', 100000).ok).toBe(false);
    let hired: string | null = null;
    for (const c of staffPool(w, sid, 'OC', 40)) {
      const sal = Math.min(Math.round(c.market * 1.3 / 5000) * 5000, staffBudget(w, sid) - staffSpend(w, sid));
      if (sal < c.market * 0.7) continue;
      const r = hireStaff(w, 'OC', c.id, sal);
      if (r.ok) { hired = c.id; break; }
      expect(w.user.staffDeclined![c.id]).toBe(w.season);
    }
    expect(hired).not.toBeNull();
    expect(pr.staff.OC).toBe(hired);
    expect(pr.offScheme).toBe(w.coaches[hired!].offScheme);
    expect(pr.vacancy.some((v) => v.role === 'OC')).toBe(false);
    expect(staffSpend(w, sid)).toBeLessThanOrEqual(staffBudget(w, sid));
    expect(hireStaff(w, 'OC', staffPool(w, sid, 'OC')[0].id, 100000).ok).toBe(false); // job filled
  });
  test('an empty job is filled by the athletic director after five weeks', () => {
    expect(fireStaff(w, pr.staff.ST!).ok).toBe(true);
    advance(w, 30);
    expect(pr.staff.ST).toBeNull();
    advance(w, 12);
    expect(pr.staff.ST).not.toBeNull();
  });
});
