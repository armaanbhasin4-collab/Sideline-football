// Delegated recruiting: with the switch on, the user's staff build a board, offer and land commits.
import { newWorld, advance } from './util';
import { setAutoRecruit } from '../src/sim/actions';
import { dayOf } from '../src/data/ruleset2026';
import { pendingDecisions } from '../src/sim/decisions';

test('assistants recruit the user positions when delegated', async () => {
  const w = newWorld('iowa', 'HC', 'autorec');
  expect(setAutoRecruit(w, true).ok).toBe(true);
  expect(w.programs.iowa.board.length).toBeGreaterThan(20);
  expect(pendingDecisions(w).some((d) => d.text.includes('recruiting board is empty'))).toBe(false);
  let guard = 0;
  while (w.day < dayOf(2026, 11, 1) && guard++ < 400) { advance(w, 1); if (guard % 20 === 0) await new Promise((r) => setTimeout(r, 0)); }
  const pool = Object.values(w.prospects);
  expect(pool.filter((p) => p.offers.includes('iowa')).length).toBeGreaterThan(15);
  expect(pool.filter((p) => p.committedTo === 'iowa').length).toBeGreaterThan(3);
  expect(w.user.weeklyHoursUsed).toBe(0); // nothing was done by hand
}, 120_000);
