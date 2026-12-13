import { describe, it, expect } from 'vitest';
import { createSportWorld, advance, runDay, startNextSeason, userSchedule, seasonSummary, startLive, finishLive, userGameToday } from '../src/sports/world';
import { hoopsSimTo } from '../src/sports/hoops/engine';
import { basePitch, baseDecide } from '../src/sports/base/engine';
import { Rng } from '../src/sim/rng';
import { genRoster } from '../src/sports/gen';
import { hoopsTeam, newHoopsGame, simHoopsQuiet } from '../src/sports/hoops/engine';
import { baseTeam, newBaseGame, simBaseQuiet } from '../src/sports/base/engine';
import type { SportWorld } from '../src/sports/types';

function playSeason(w: SportWorld) {
  let guard = 0;
  while (w.phase !== 'offseason' && guard++ < 400) {
    const r = advance(w, 'week');
    if (r === 'user') runDay(w, true);
  }
}

describe('sport engines', () => {
  it('basketball box scores look like college basketball', () => {
    const rng = new Rng([1, 2, 3, 4]); const tot: Record<string, number> = {}; let pts = 0; const N = 120;
    for (let i = 0; i < N; i++) {
      const L = newHoopsGame('g', hoopsTeam(genRoster('hoops', 45, 'a', rng), { id: 'a', abbr: 'A', color: '#f00', home: true, tactics: 60 }), hoopsTeam(genRoster('hoops', 45, 'b', rng), { id: 'b', abbr: 'B', color: '#00f', home: false, tactics: 60 }), [i + 1, 7, 9, 11], true);
      simHoopsQuiet(L); pts += L.score.home + L.score.away;
      for (const s of Object.values(L.stats)) for (const [k, v] of Object.entries(s)) tot[k] = (tot[k] ?? 0) + v;
    }
    const ppg = pts / N / 2;
    expect(ppg).toBeGreaterThan(62); expect(ppg).toBeLessThan(82);
    expect(tot.fgm / tot.fga).toBeGreaterThan(0.39); expect(tot.fgm / tot.fga).toBeLessThan(0.48);
    expect(tot.tpm / tot.tpa).toBeGreaterThan(0.3); expect(tot.tpm / tot.tpa).toBeLessThan(0.39);
  });
  it('baseball box scores look like college baseball', () => {
    const rng = new Rng([5, 6, 7, 8]); const tot: Record<string, number> = {}; let runs = 0; const N = 120;
    for (let i = 0; i < N; i++) {
      const a = genRoster('base', 45, 'a', rng), b = genRoster('base', 45, 'b', rng);
      const sp = (r: any[]) => r.find((p) => p.pos === 'SP').id;
      const L = newBaseGame('g', baseTeam(a, { id: 'a', abbr: 'A', color: '#f00', home: true, tactics: 60, sp: sp(a) }), baseTeam(b, { id: 'b', abbr: 'B', color: '#00f', home: false, tactics: 60, sp: sp(b) }), [i + 1, 3, 5, 7], true);
      simBaseQuiet(L); runs += L.score.home + L.score.away;
      for (const [id, s] of Object.entries(L.stats)) for (const [k, v] of Object.entries(s)) if (!['k', 'bb', 'hbp'].includes(k) || a.concat(b).find((p) => p.id === id)!.pos.length !== 2 || !/P$/.test(a.concat(b).find((p) => p.id === id)!.pos)) tot[k] = (tot[k] ?? 0) + v;
    }
    const rpg = runs / N / 2;
    expect(rpg).toBeGreaterThan(4); expect(rpg).toBeLessThan(8);
    expect(tot.h / tot.ab).toBeGreaterThan(0.25); expect(tot.h / tot.ab).toBeLessThan(0.32);
  });
});

describe('sport careers', () => {
  it('runs a full basketball season to a national champion through a 76-team field', () => {
    const w = createSportWorld({ sport: 'hoops', schoolId: 'georgia', first: 'Test', last: 'Coach', seed: 'hoops-1' });
    expect(Object.keys(w.programs).length).toBeGreaterThan(350);
    const sched = userSchedule(w);
    expect(sched.length).toBeGreaterThanOrEqual(28); expect(sched.length).toBeLessThanOrEqual(34);
    playSeason(w);
    expect(w.post.field!.seeds.length).toBe(76);
    // real 2027 sites: every game has a named site; each first/second-round city hosts two pods from different regions
    const slots = Object.values(w.post.bracket!);
    for (const s of slots) expect(s.site).toBeTruthy();
    const pods: Record<string, string[]> = {};
    for (const s of slots.filter((x) => x.round === 1)) (pods[s.site!] ??= []).push(s.region!);
    expect(Object.keys(pods).length).toBe(8);
    for (const regs of Object.values(pods)) { expect(regs.length).toBe(2); expect(new Set(regs).size).toBe(2); }
    expect(new Set(slots.filter((x) => x.round === 2).map((x) => x.site)).size).toBe(4);
    for (const s of slots.filter((x) => x.round === 0)) expect(w.post.bracket![s.next!].site).toBe(s.site);
    expect(Object.keys(w.post.confChamps).length).toBe(Object.keys(w.confs).length);
    // conference tournaments: the SEC runs a 16-team bracket with double byes for the top four
    const sec = w.post.ctourn.sec;
    expect(sec.champion).toBeTruthy();
    const top4 = sec.teams.slice(0, 4);
    for (const id of top4) expect(Object.values(sec.slots).filter((s) => s.a === id || s.b === id).sort((a, b) => a.round - b.round)[0].label).toBe('SEC quarterfinal');
    expect(w.post.champion).toBeTruthy();
    expect(w.post.final4!.length).toBe(4);
    const notes = startNextSeason(w);
    expect(notes.length).toBeGreaterThan(0);
    expect(w.season).toBe(2028);
    for (const p of Object.values(w.programs)) expect(p.roster.length).toBeGreaterThanOrEqual(11);
  }, 120000);
  it('runs a full baseball season through regionals, supers and Omaha', () => {
    const w = createSportWorld({ sport: 'base', schoolId: 'lsu', first: 'Test', last: 'Coach', seed: 'base-1' });
    const sched = userSchedule(w);
    expect(sched.length).toBeGreaterThanOrEqual(48); expect(sched.length).toBeLessThanOrEqual(60);
    playSeason(w);
    expect(w.post.regionals!.length).toBe(16);
    for (const ct of Object.values(w.post.ctourn)) expect(ct.champion).toBeTruthy();
    expect(Object.values(w.post.ctourn).some((ct) => ct.pools && ct.pools.every((p) => p.de.champion))).toBe(true);
    expect(w.post.supers!.length).toBe(8);
    expect(w.post.cws!.final!.winner).toBeTruthy();
    expect(w.post.champion).toBe(w.post.cws!.final!.winner);
    const s = seasonSummary(w); expect(s.w + s.l).toBeGreaterThan(40);
  }, 120000);
  it('lets the user coach a live game in each sport', () => {
    for (const sport of ['hoops', 'base'] as const) {
      const w = createSportWorld({ sport, schoolId: sport === 'hoops' ? 'duke' : 'arkansas', first: 'Live', last: 'Coach', seed: `live-${sport}` });
      while (!userGameToday(w)) runDay(w, false);
      const g = userGameToday(w)!;
      const L: any = startLive(w, g.id);
      let guard = 0;
      while (!L.final && guard++ < 5000) {
        if (sport === 'hoops') hoopsSimTo(L, 'poss');
        else if (L.pending) baseDecide(L, true); else basePitch(L, { type: 'FB', loc: 'down-away' });
      }
      expect(L.final).toBe(true);
      finishLive(w);
      expect(w.games[g.id].status).toBe('final');
      expect(w.boxes[w.games[g.id].result!.boxId]).toBeTruthy();
    }
  }, 60000);
});
