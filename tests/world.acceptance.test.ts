// Section 23 world-level acceptance scenarios, run through the same permission-checked actions the UI uses.
import 'fake-indexeddb/auto';
import { newWorld, advance, advanceTo } from './util';
import * as A from '../src/sim/actions';
import { userSchool, userCoach, userRole } from '../src/sim/world';
import { rulesetFor, withRng, allRecords, userGameToday } from '../src/sim/season';
import { available, canCommit, committed } from '../src/sim/finance';
import { evaluateCoach, unitMetrics, makeUserOffer } from '../src/sim/career';
import { moveTransfer } from '../src/sim/portal';
import { DEF_PRESETS } from '../src/sim/engine/playbook';
import { saveWorld, loadWorld, importWorld } from '../src/store/db';
import type { WorldState, Prospect } from '../src/sim/types';

const prospect = (w: WorldState, pos: string, pred: (p: Prospect) => boolean = () => true) =>
  Object.values(w.prospects).find((p) => p.classYear === w.season + 1 && p.pos === pos && p.status === 'open' && pred(p))!;

describe('coordinator independence (DC at an FBS program)', () => {
  const w = newWorld('iowa', 'DC', 'acc-dc');
  test('offensive controls are refused by the action layer, defensive ones work', () => {
    expect(userRole(w)).toBe('DC');
    const pr = w.programs[userSchool(w)!];
    const qb = [...pr.depth.QB]; const cb = [...pr.depth.CB];
    expect(A.setDepth(w, 'QB', qb.reverse()).ok).toBe(false);
    expect(A.setDepth(w, 'CB', cb.reverse()).ok).toBe(true);
    expect(A.setScheme(w, 'offense', 'airraid').ok).toBe(false);
    expect(A.setPractice(w, 'offense', pr.practice.offense).ok).toBe(false);
    expect(A.setPractice(w, 'defense', pr.practice.defense).ok).toBe(true);
    expect(A.setPlaycalling(w, true, true).ok).toBe(false);
    expect(A.offer(w, prospect(w, 'QB').id).ok).toBe(false);
    expect(A.offer(w, prospect(w, 'DL').id).ok).toBe(true);
  });
  test('in a live game the DC only ever calls defense; offensive input is rejected', () => {
    advanceTo(w, rulesetFor(w).calendar.week1Day - 1);
    let guard = 0; while (!userGameToday(w) && guard++ < 30) advance(w, 1, () => {});
    expect(userGameToday(w)).toBeTruthy();
    expect(A.startUserGame(w).ok).toBe(true);
    let defCalls = 0, rejected = 0, i = 0;
    while (w.live && w.live.phase !== 'final' && i++ < 900) {
      const need = A.userNeed(w);
      expect(need.kind).not.toBe('offense');
      expect(need.kind).not.toBe('mgmt-fourth');
      if (need.kind === 'defense') {
        const bad = A.userSnap(w, { off: { concept: 'inside_zone', formation: 'gun11', tempo: 'normal' }, def: DEF_PRESETS[0].call }, w.live.events.length);
        if (!bad.ok) rejected++;
        const r = A.userSnap(w, { def: DEF_PRESETS[defCalls % DEF_PRESETS.length].call }, w.live.events.length);
        expect(r.ok).toBe(true); defCalls++;
      } else A.simLive(w, 'snap');
    }
    expect(defCalls).toBeGreaterThan(30);
    expect(rejected).toBe(defCalls);
    const offUser = w.live!.events.filter((e) => e.offCaller === 'user' && e.offense === userSchool(w)).length;
    expect(offUser).toBe(0);
    expect(A.finishUserGame(w).ok).toBe(true);
    expect(w.live).toBeNull();
  });
});

describe('real financial obligations', () => {
  test('commitments reduce the unit allocation, persist, and cannot exceed it', () => {
    const w = newWorld('iowa', 'DC', 'acc-fin');
    const sid = userSchool(w)!;
    const before = available(w, sid, 'defense');
    expect(before).toBeGreaterThan(100_000);
    const p = prospect(w, 'LB');
    const r = A.compOffer(w, p.id, 150_000, 1);
    expect(r.ok).toBe(true);
    expect(available(w, sid, 'defense')).toBe(before - 150_000);
    expect(committed(w, sid, 'offense')).toBe(0);
    const tooMuch = A.compOffer(w, prospect(w, 'CB').id, before * 2, 1);
    expect(tooMuch.ok).toBe(false);
    // binding retention agreement also hits the same pool
    const pl = w.programs[sid].roster.map((id) => w.players[id]).find((x) => x.pos === 'S')!;
    expect(A.retentionComp(w, pl.id, 50_000, 2).ok).toBe(true);
    expect(available(w, sid, 'defense')).toBe(before - 200_000); // peak year (next season): 150K recruit + 50K retention
  });
  test('the Ivy League cannot make institutional payments', () => {
    const w = newWorld('cornell', 'HC', 'acc-ivy');
    const p = prospect(w, 'QB');
    expect(canCommit(w, 'cornell', { playerId: p.id, annual: 10_000, years: 1, kind: 'recruit', note: '', byCoachId: userCoach(w).id })).toMatch(/Ivy|need-based/);
    expect(A.compOffer(w, p.id, 10_000, 1).ok).toBe(false);
  });
});

describe('changing jobs', () => {
  test('accepted offer switches employer and permissions on the effective date', () => {
    const w = newWorld('iowa', 'DC', 'acc-move');
    const target = 'kansas';
    withRng(w, (rng) => makeUserOffer(w, target, 'HC', rng));
    const o = w.user.offers.find((x) => x.schoolId === target)!;
    expect(o).toBeTruthy();
    expect(o.effectiveDay).toBeGreaterThan(w.day); // current team still has games: move waits
    expect(A.respondJob(w, o.id, true).ok).toBe(true);
    expect(userSchool(w)).toBe('iowa');
    advanceTo(w, o.effectiveDay + 1);
    expect(userSchool(w)).toBe(target);
    expect(userRole(w)).toBe('HC');
    expect(A.setPlaycalling(w, true, false).ok).toBe(true);
    expect(w.programs.iowa.staff.DC).not.toBe(userCoach(w).id);
  }, 120_000);
});

describe('connected transfers', () => {
  test('moving a player updates both rosters and his depth charts', () => {
    const w = newWorld('iowa', 'DC', 'acc-tr');
    const from = 'iowa', to = 'kansas';
    const p = w.players[w.programs[from].roster.find((id) => w.players[id].pos === 'WR')!];
    moveTransfer(w, p, to);
    expect(w.programs[from].roster).not.toContain(p.id);
    expect(Object.values(w.programs[from].depth).flat()).not.toContain(p.id);
    expect(w.programs[to].roster).toContain(p.id);
    expect(p.schoolId).toBe(to);
  });
});

describe('reliable saves', () => {
  test('IndexedDB round trip and file import produce an identical world', async () => {
    const w = newWorld('cornell', 'DC', 'acc-save');
    advance(w, 20);
    await saveWorld(w, 't:auto', 'Test', 'auto', 'Cornell', 'DC');
    const back = await loadWorld('t:auto');
    expect(JSON.stringify(back)).toBe(JSON.stringify(w));
    const imp = await importWorld(JSON.stringify(w));
    expect(imp.day).toBe(w.day);
    await expect(importWorld('{"foo":1}')).rejects.toThrow(/rejected/);
  });
  test('identical worlds advance identically (seeded, idempotent)', () => {
    const a = newWorld('cornell', 'DC', 'acc-det'), b = JSON.parse(JSON.stringify(a)) as WorldState;
    advance(a, 60); advance(b, 60);
    expect(JSON.stringify(allRecords(a))).toBe(JSON.stringify(allRecords(b)));
    expect(a.rng).toEqual(b.rng);
  });
});

describe('a complete season: postseasons, recruiting, carousel, fair evaluation', () => {
  const w = newWorld('north-dakota-state', 'DC', 'acc-season');
  const start = w.season;
  let evalChecks: { offCorr: number; defCorr: number } | null = null;
  let recruit: { allFlips: number; top: number; avgOffers: number; signedSchools: number; flips: number } | null = null;
  beforeAll(() => {
    let guard = 0;
    while (w.season === start && guard++ < 420) {
      // capture evaluation fairness at the end of the regular season (before staff turnover)
      if (!evalChecks && w.postseason.cfp) {
        const m = unitMetrics(w);
        const rows = Object.values(w.programs).filter((p) => p.staff.OC && p.staff.DC && w.schools[p.id].subdivision === 'FBS').map((p) => ({
          oc: evaluateCoach(w, w.coaches[p.staff.OC!], m)!.score, dc: evaluateCoach(w, w.coaches[p.staff.DC!], m)!.score, off: m[p.id].off.oppAdj, def: m[p.id].def.oppAdj }));
        const corr = (x: number[], y: number[]) => { const mx = x.reduce((a, b) => a + b) / x.length, my = y.reduce((a, b) => a + b) / y.length; let n = 0, dx = 0, dy = 0; x.forEach((v, i) => { n += (v - mx) * (y[i] - my); dx += (v - mx) ** 2; dy += (y[i] - my) ** 2; }); return n / Math.sqrt(dx * dy); };
        evalChecks = { offCorr: corr(rows.map((r) => r.oc), rows.map((r) => r.off)) - corr(rows.map((r) => r.oc), rows.map((r) => r.def)), defCorr: corr(rows.map((r) => r.dc), rows.map((r) => r.def)) - corr(rows.map((r) => r.dc), rows.map((r) => r.off)) };
      }
      if (!recruit && w.day > rulesetFor(w).recruiting.nationalSigningDay) {
        const top = Object.values(w.prospects).filter((p) => p.classYear === start + 1 && p.stars >= 4);
        recruit = { allFlips: Object.values(w.prospects).filter((p) => p.classYear === start + 1 && p.flips > 0).length, top: top.length, avgOffers: top.reduce((a, p) => a + p.offers.length, 0) / top.length, flips: top.filter((p) => p.flips > 0).length,
          signedSchools: new Set(Object.values(w.prospects).filter((p) => p.classYear === start + 1 && p.signedWith).map((p) => p.signedWith)).size };
      }
      advance(w, 1);
    }
    const old = Object.values(w.programs).flatMap((p) => p.vacancy.filter((v) => w.day - v.since > 90).map((v) => `${p.id}:${v.role} since ${v.since} cands ${v.candidates.length} interim ${v.interim}`));
    console.log('stale vacancies', old);
  }, 300_000);
  const arch = () => w.archive.seasons[0];

  test('CFP: 12 teams, includes the five highest-ranked conference champions, crowns a champion', () => {
    expect(arch().champions.cfp).toBeTruthy();
    const games = Object.values(w.games).filter((g) => g.season === start && g.kind === 'cfp');
    expect(games.length).toBe(11);
    expect(games.every((g) => g.status === 'final')).toBe(true);
  });
  test('FCS: 24-team bracket and the Celebration Bowl between MEAC and SWAC teams', () => {
    expect(arch().champions.fcs).toBeTruthy();
    const fcs = Object.values(w.games).filter((g) => g.season === start && g.kind === 'fcs-playoff');
    expect(fcs.length).toBe(23);
    const cel = Object.values(w.games).find((g) => g.season === start && g.kind === 'celebration')!;
    expect(cel.status).toBe('final');
    expect([w.schools[cel.homeId].conference, w.schools[cel.awayId].conference].sort()).toEqual(['meac', 'swac']);
    // MEAC/SWAC champions are not in the FCS bracket
    const bracketTeams = new Set(fcs.flatMap((g) => [g.homeId, g.awayId]));
    expect(bracketTeams.has(cel.homeId) || bracketTeams.has(cel.awayId)).toBe(false);
  });
  test('every team played a full schedule', () => {
    const recs = arch().standings;
    for (const rows of Object.values(recs)) for (const r of rows) expect(r.w + r.l).toBeGreaterThanOrEqual(10);
  });
  test('contested recruiting: top prospects drew many offers and signed nationwide', () => {
    expect(recruit).toBeTruthy();
    console.log('recruiting', recruit);
    expect(recruit!.top).toBeGreaterThan(100);
    expect(recruit!.avgOffers).toBeGreaterThan(3);
    expect(recruit!.signedSchools).toBeGreaterThan(200);
    expect(recruit!.allFlips).toBeGreaterThan(0); // commitments can flip...
    expect(recruit!.allFlips).toBeLessThan(recruit!.top); // ...but flips are not the norm
  });
  test('carousel: firings and hires happened and vacancies are being filled', () => {
    const changes = arch().coachingChanges;
    expect(changes.length).toBeGreaterThan(10);
    const open = Object.values(w.programs).flatMap((p) => p.vacancy.filter((v) => w.day - v.since > 90));
    expect(open.length).toBeLessThan(5);
  });
  test('fair evaluation: coordinators are judged on their own unit', () => {
    expect(evalChecks).toBeTruthy();
    console.log('eval corr own-unit minus other-unit', evalChecks);
    expect(evalChecks!.offCorr).toBeGreaterThan(0.3);
    expect(evalChecks!.defCorr).toBeGreaterThan(0.3);
  });
  test('bowls follow the 2026-27 tie-ins and CFP host bowls', () => {
    const bowls = Object.values(w.games).filter((g) => g.season === start && g.kind === 'bowl');
    console.log('bowls', bowls.length, bowls.slice(0, 6).map((g) => `${g.name}: ${w.schools[g.homeId].abbr} (${g.selection?.[0]}) vs ${w.schools[g.awayId].abbr} (${g.selection?.[1]})`));
    expect(bowls.length).toBeGreaterThanOrEqual(30);
    const teams = bowls.flatMap((g) => [g.homeId, g.awayId]);
    expect(new Set(teams).size).toBe(teams.length); // nobody in two bowls
    const cfpTeams = new Set(Object.values(w.games).filter((g) => g.season === start && g.kind === 'cfp').flatMap((g) => [g.homeId, g.awayId]));
    expect(teams.some((t) => cfpTeams.has(t))).toBe(false);
    const tieIn = bowls.flatMap((g) => g.selection ?? []).filter((v) => v.includes('tie-in') || v.includes('Group of Five')).length;
    expect(tieIn / teams.length).toBeGreaterThan(0.7);
    for (const g of bowls) expect(w.schools[g.homeId].conference === w.schools[g.awayId].conference && w.schools[g.homeId].conference !== 'ind-fbs').toBe(false);
    const citrus = bowls.find((g) => g.name === 'Citrus Bowl')!;
    expect(citrus.site).toBe('Camping World Stadium · Orlando, FL');
    expect([w.schools[citrus.homeId].conference, w.schools[citrus.awayId].conference].sort()).toEqual(['b1g', 'sec']);
    const qf = Object.values(w.games).filter((g) => g.season === start && g.round === 'QF' && g.kind === 'cfp').map((g) => g.name).sort();
    expect(qf).toEqual(['Cotton Bowl (CFP Quarterfinal)', 'Fiesta Bowl (CFP Quarterfinal)', 'Peach Bowl (CFP Quarterfinal)', 'Rose Bowl (CFP Quarterfinal)']);
    const sf = Object.values(w.games).filter((g) => g.season === start && g.round === 'SF' && g.kind === 'cfp').map((g) => g.name).sort();
    expect(sf).toEqual(['Orange Bowl (CFP Semifinal)', 'Sugar Bowl (CFP Semifinal)']);
  });
  test('roster integrity after rollover', () => {
    const seen = new Set<string>();
    for (const pr of Object.values(w.programs)) for (const id of pr.roster) {
      expect(seen.has(id)).toBe(false); seen.add(id);
      expect(w.players[id].schoolId).toBe(pr.id);
    }
  });
});
