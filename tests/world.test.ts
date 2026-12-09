import { createWorld } from '../src/sim/world';
import { generateSchedule, validateSchedule } from '../src/sim/schedule';
import { RULESET_2026 } from '../src/data/ruleset2026';
import { Rng } from '../src/sim/rng';
test('world + schedule', () => {
  const t0 = Date.now();
  const w = createWorld({ seed: 'x', mode: 'open', difficulty: 'normal', coach: { first: 'A', last: 'B', age: 38, homeState: 'NY', offScheme: 'spread', defScheme: '425', background: 'defense' }, schoolId: 'cornell', role: 'DC' });
  console.log('create ms', Date.now() - t0, 'players', Object.keys(w.players).length, 'coaches', Object.keys(w.coaches).length);
  const games = generateSchedule(w, RULESET_2026, new Rng(w.rng));
  for (const g of games) w.games[g.id] = g;
  const probs = validateSchedule(w, 2026, RULESET_2026);
  console.log('games', games.length, 'problems', probs.length, probs.slice(0, 15));
  const counts: Record<number, number> = {};
  for (const s of Object.values(w.schools)) { const n = games.filter((g) => g.homeId === s.id || g.awayId === s.id).length; counts[n] = (counts[n] ?? 0) + 1; }
  console.log(counts, 'cornell', games.filter((g) => g.homeId === 'cornell' || g.awayId === 'cornell').map((g) => `${g.week}:${g.homeId}-${g.awayId}`).join(' '));
  console.log(JSON.stringify(w).length / 1e6, 'MB');
});
