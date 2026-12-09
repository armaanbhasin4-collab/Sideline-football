import { newWorld } from './util';
import { simGame, withRng, rulesetFor } from '../src/sim/season';
import { recruitingWeek, rebuildBoards } from '../src/sim/recruiting';
import { resolvePractice } from '../src/sim/practice';
test('profile', () => {
  const w = newWorld();
  let t = Date.now();
  const games = Object.values(w.games).filter((g) => g.week === 1);
  for (const g of games) simGame(w, g.id);
  console.log('week1 games', games.length, Date.now() - t, 'ms'); t = Date.now();
  withRng(w, (r) => recruitingWeek(w, r, null)); console.log('recruitWeek', Date.now() - t); t = Date.now();
  withRng(w, (r) => rebuildBoards(w, r, null, { offense: false, defense: false })); console.log('rebuild', Date.now() - t); t = Date.now();
  withRng(w, (r) => { for (const pr of Object.values(w.programs)) for (const u of ['offense', 'defense'] as const) resolvePractice(w, pr.id, u, 'x', r); }); console.log('practice', Date.now() - t);
});
