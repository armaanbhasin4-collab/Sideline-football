import { newWorld } from './util';
import { createLive, rulesetFor } from '../src/sim/season';
import { simulateToEnd } from '../src/sim/engine/game';
import { noiseRisk, liveNoise, crowdLevel, capitalCampaign, startProject, venueWeekly, canBuild, rivalry, setRival, pregameOdds, rivalryForm, setComms } from '../src/sim/venue';
import { catScore, letter } from '../src/sim/pitch';
import type { Comms } from '../src/sim/venue';

test('noise risk: louder is worse, signals help, nothing makes it zero', () => {
  const quiet = noiseRisk(0.3), loud = noiseRisk(1);
  expect(loud.bust).toBeGreaterThan(quiet.bust * 5);
  expect(noiseRisk(1, 'signals').bust).toBeLessThan(loud.bust * 0.5);
  expect(noiseRisk(1, 'signals', 90, true).bust).toBeGreaterThan(0);
  expect(noiseRisk(1, 'silent').falseStart).toBeLessThan(loud.falseStart * 0.5);
  expect(liveNoise(0.9, -21, 3)).toBeLessThan(liveNoise(0.9, 3, 4)); // blowout quiets it, close 4th roars
});

test('a deafening stadium busts road calls; hand signals cut it down', () => {
  const w = newWorld('michigan', 'HC', 'venue-noise');
  const games = Object.values(w.games).filter((g) => g.season === w.season && !g.neutral && w.schools[g.homeId].subdivision === 'FBS').slice(0, 10);
  const run = (c: Comms) => {
    let busts = 0, fs = 0;
    for (const g of games) {
      const live = createLive(w, g.id);
      live.ctx.home.crowd = 1; live.ctx.away.comms = c;
      simulateToEnd(live, rulesetFor(w));
      busts += live.events.filter((e) => e.noiseBust && e.offense === g.awayId).length;
      fs += live.events.filter((e) => e.penalty?.name === 'False start' && e.offense === g.awayId).length;
      expect(live.events.filter((e) => e.noiseBust && e.offense === g.homeId).length).toBe(0); // the home offense never hears it
    }
    return { busts, fs };
  };
  const v = run('verbal'), s = run('signals');
  expect(v.busts).toBeGreaterThan(15);
  expect(s.busts).toBeLessThan(v.busts);
  expect(v.fs).toBeGreaterThan(5);
  // crowd level comes from the stadium
  const big = games.find((g) => w.schools[g.homeId].capacity > 90000);
  if (big) expect(crowdLevel(w, big)).toBeGreaterThan(0.7);
  expect(setComms(w, 'signals').ok).toBe(true);
  expect(w.programs['michigan'].comms).toBe('signals');
});

test('booster money builds facilities that raise the grades recruits see', () => {
  const w = newWorld('kansas', 'HC', 'venue-build');
  const sid = 'kansas';
  const r1 = capitalCampaign(w);
  expect(r1.ok).toBe(true);
  expect(capitalCampaign(w).ok).toBe(false); // once a month
  expect(w.programs[sid].finances.facilityFund).toBeGreaterThan(0);
  w.programs[sid].finances.facilityFund = 200e6;
  const before = catScore(w, sid, 'stadium'), fac = catScore(w, sid, 'facilities');
  expect(startProject(w, 'renovate').ok).toBe(true);
  expect(startProject(w, 'training').ok).toBe(true);
  expect(startProject(w, 'board').ok).toBe(false); // two at a time
  expect(canBuild(w, sid, 'renovate').level).toBe(1);
  w.day += 200; venueWeekly(w);
  expect(w.programs[sid].venue!.active.length).toBe(0);
  expect(catScore(w, sid, 'stadium')).toBeCloseTo(Math.min(99, before + 12), 5);
  expect(catScore(w, sid, 'facilities')).toBe(Math.min(99, fac + 7));
  expect(letter(catScore(w, sid, 'stadium')) <= letter(before)).toBe(true); // 'A' < 'B' alphabetically: better or equal
  const cap = w.schools[sid].capacity;
  expect(startProject(w, 'expand').ok).toBe(true);
  w.day += 300; venueWeekly(w);
  expect(w.schools[sid].capacity).toBeGreaterThan(cap);
  expect(w.programs[sid].venue!.crowd).toBeGreaterThan(0);
});

test('rivalries: tagged, editable, and they tilt the odds toward the underdog', () => {
  const w = newWorld('michigan', 'HC', 'venue-rival');
  expect(rivalry(w, 'michigan', 'ohio-state').on).toBe(true);
  expect(rivalry(w, 'michigan', 'ohio-state').upset).toBeGreaterThan(0.2);
  expect(rivalry(w, 'michigan', 'hawaii').on).toBe(false);
  expect(setRival(w, 'michigan', 'hawaii', true)).toBeNull();
  expect(w.schools['hawaii'].rivals).toContain('michigan');
  expect(rivalry(w, 'hawaii', 'michigan').on).toBe(true);
  setRival(w, 'michigan', 'hawaii', false);
  expect(rivalry(w, 'michigan', 'hawaii').on).toBe(false);
  // a lopsided rivalry game: the underdog gets game-day form, and the odds move toward a coin flip
  const g = Object.values(w.games).find((x) => (x.homeId === 'michigan' && x.awayId === 'ohio-state') || (x.awayId === 'michigan' && x.homeId === 'ohio-state'))!;
  w.programs['ohio-state'].elo = w.programs['michigan'].elo + 300;
  const o = pregameOdds(w, g);
  expect(Math.abs(o.adj - 0.5)).toBeLessThan(Math.abs(o.base - 0.5));
  const f = rivalryForm(w, g);
  expect(f.underdog).toBe('michigan');
  expect(g.homeId === 'michigan' ? f.home : f.away).toBeGreaterThan(0.2);
  const live = createLive(w, g.id);
  const myForm = g.homeId === 'michigan' ? live.ctx.home.form : live.ctx.away.form;
  expect(typeof myForm).toBe('number');
});
