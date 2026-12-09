import { createWorld } from '../src/sim/world';
import { startSeason, advanceDay, userGameToday } from '../src/sim/season';
import { simUserGame } from '../src/sim/actions';
import type { WorldState } from '../src/sim/types';
export function newWorld(schoolId = 'cornell', role: 'HC' | 'OC' | 'DC' = 'DC', seed = 'test') {
  const w = createWorld({ seed, mode: 'open', difficulty: 'normal', coach: { first: 'Test', last: 'Coach', age: 38, homeState: 'NY', offScheme: 'spread', defScheme: '425', background: 'defense' }, schoolId, role });
  startSeason(w);
  return w;
}
/** Advance N days, simulating the user's games through the same engine. */
export function advance(w: WorldState, days: number, onUserGame?: (w: WorldState) => void) {
  for (let i = 0; i < days; i++) {
    if (userGameToday(w)) { if (onUserGame) onUserGame(w); else simUserGame(w); }
    advanceDay(w);
  }
}
export function advanceTo(w: WorldState, day: number, onUserGame?: (w: WorldState) => void) { advance(w, Math.max(0, day - w.day), onUserGame); }
