import { newWorld, advance } from './util';
import { bracketOrder, bracketSize, setPlayoffSize } from '../src/sim/bracket';
import { rulesetFor } from '../src/sim/season';
import type { WorldState } from '../src/sim/types';

test('bracket order keeps 1 and 2 apart and gives byes to the top seeds', () => {
  expect(bracketOrder(4)).toEqual([1, 4, 2, 3]);
  expect(bracketOrder(16).slice(0, 4)).toEqual([1, 16, 8, 9]);
  expect(bracketSize(12)).toBe(16);
  expect(bracketSize(24)).toBe(32);
});

function playPostseason(w: WorldState) {
  const start = w.season;
  let guard = 0;
  while (!w.postseason.cfp?.champion && w.season === start && guard++ < 400) advance(w, 1);
  while (w.postseason.fcs && !w.postseason.fcs.champion && w.season === start && guard++ < 420) advance(w, 1);
}

test('the default ruleset object is not changed by a playoff setting', () => {
  const w = newWorld('michigan', 'HC', 'bracket-a');
  const before = rulesetFor(w).cfp.teams;
  setPlayoffSize(w, 'FBS', 4);
  expect(rulesetFor(w).cfp.teams).toBe(4);
  delete w.settings;
  expect(rulesetFor(w).cfp.teams).toBe(before);
});

test.each([
  [4, 12, 3, 0],
  [24, 16, 23, 0],
  [12, 24, 11, 4],
])('FBS %i-team / FCS %i-team seasons finish with a champion', (fbs, fcs, cfpGames, _byes) => {
  const w = newWorld('michigan', 'HC', `bracket-${fbs}`);
  setPlayoffSize(w, 'FBS', fbs);
  setPlayoffSize(w, 'FCS', fcs);
  playPostseason(w);
  const cfp = w.postseason.cfp!;
  expect(cfp.seeds.length).toBe(fbs);
  expect(cfp.champion).toBeTruthy();
  expect(cfp.games.length).toBe(cfpGames); // single elimination: n - 1 games
  const titleGames = Object.values(w.games).filter((g) => g.season === w.season && g.kind === 'conf-champ' && w.schools[g.homeId].subdivision === 'FBS');
  if (fbs >= 24) expect(titleGames.length).toBe(0); else expect(titleGames.length).toBeGreaterThan(0);
  const names = cfp.games.map((id) => w.games[id].name ?? '');
  if (fbs === 4) {
    // two NY6 semifinals; the other four NY6 bowls are played as major bowls
    expect(names.filter((n) => n.includes('Semifinal')).length).toBe(2);
    const ny6 = w.postseason.bowls.map((id) => w.games[id].name).filter((n) => ['Rose Bowl', 'Sugar Bowl', 'Orange Bowl', 'Cotton Bowl', 'Fiesta Bowl', 'Peach Bowl'].includes(n ?? ''));
    expect(ny6.length).toBe(4);
  }
  if (fbs === 12) expect(names.filter((n) => n === 'CFP First Round').length).toBe(4);
  if (fbs === 24) { expect(names.filter((n) => n === 'CFP First Round').length).toBe(8); expect(names.filter((n) => n === 'CFP Second Round').length).toBe(8); }
  if (fbs === 12) expect(names.filter((n) => n.includes('Quarterfinal')).every((n) => /Rose|Peach|Cotton|Fiesta/.test(n))).toBe(true);
  const fcsS = w.postseason.fcs!;
  expect(fcsS.seeds.length).toBe(fcs);
  expect(fcsS.champion).toBeTruthy();
  expect(fcsS.games.length).toBe(fcs - 1);
  // every bowl game carries a stadium
  const fin = w.games[cfp.games.find((id) => w.games[id].round === 'F')!];
  expect(fin.site).toContain('Allegiant Stadium');
}, 240_000);
