// Five complete simulated seasons with integrity checks after each rollover.
import { newWorld, advance } from './util';
import { validateSchedule } from '../src/sim/schedule';
import { rulesetFor } from '../src/sim/season';
import { footballAllocation, committed } from '../src/sim/finance';
import { STARTERS } from '../src/sim/engine/context';
import type { Pos } from '../src/sim/types';

test('five seasons stay stable', async () => {
  const w = newWorld('iowa', 'DC', 'soak');
  const startSeason = w.season;
  const report: string[] = [];
  for (let s = 0; s < 5; s++) {
    const season = w.season, t0 = Date.now();
    let guard = 0;
    while (w.season === season && guard++ < 420) { advance(w, 1); if (guard % 20 === 0) await new Promise((r) => setTimeout(r, 0)); } // yield so the test runner stays responsive
    expect(w.season).toBe(season + 1);
    const problems: string[] = [];
    // people: no duplicates, consistent links
    const seen = new Set<string>();
    for (const pr of Object.values(w.programs)) {
      for (const id of pr.roster) {
        if (seen.has(id)) problems.push(`dup player ${id}`); seen.add(id);
        if (w.players[id]?.schoolId !== pr.id) problems.push(`player ${id} link mismatch`);
      }
      // rosters: enough players at every position to field a team
      for (const pos of Object.keys(STARTERS) as Pos[]) if ((pr.depth[pos] ?? []).length < STARTERS[pos]) problems.push(`${pr.id} short at ${pos}`);
      if (pr.roster.length < 60 || pr.roster.length > 120) problems.push(`${pr.id} roster size ${pr.roster.length}`);
      // staff links
      for (const role of ['HC', 'OC', 'DC'] as const) { const cid = pr.staff[role]; if (cid && w.coaches[cid]?.job?.schoolId !== pr.id) problems.push(`${pr.id} ${role} link mismatch`); }
      // stuck vacancies
      for (const v of pr.vacancy) if (w.day - v.since > 60) problems.push(`${pr.id} ${v.role} vacant ${w.day - v.since} days`);
      // finances
      const alloc = footballAllocation(w, pr.id), com = committed(w, pr.id, 'all');
      if (!Number.isFinite(com) || com > alloc * 1.05 + 1) problems.push(`${pr.id} commitments ${com} > allocation ${alloc}`);
      if (!Number.isFinite(pr.finances.athleteCompPool) || pr.finances.athleteCompPool > 40e6) problems.push(`${pr.id} pool ${pr.finances.athleteCompPool}`);
    }
    const coachJobs = new Map<string, number>();
    for (const c of Object.values(w.coaches)) if (c.job) coachJobs.set(c.id, (coachJobs.get(c.id) ?? 0) + 1);
    // schedule for the new season
    problems.push(...validateSchedule(w, w.season, rulesetFor(w)).map((p) => `schedule: ${p}`));
    // history
    const arch = w.archive.seasons[w.archive.seasons.length - 1];
    if (arch.season !== season || !arch.champions.cfp || !arch.champions.fcs || arch.finalTop25.length !== 25) problems.push(`archive incomplete for ${season}`);
    const players = Object.keys(w.players).length, size = JSON.stringify(w).length / 1e6;
    report.push(`${season}: ${((Date.now() - t0) / 1000).toFixed(1)}s, CFP ${w.schools[arch.champions.cfp!]?.name}, FCS ${w.schools[arch.champions.fcs!]?.name}, players ${players}, coaching changes ${arch.coachingChanges.length}, save ${size.toFixed(1)}MB, problems ${problems.length}`);
    if (problems.length) console.log(season, problems.slice(0, 20));
    expect(problems).toEqual([]);
    expect(players).toBeLessThan(40_000);
  }
  console.log(report.join('\n'));
  expect(w.archive.seasons.length).toBe(5);
  expect(w.season).toBe(startSeason + 5);
}, 600_000);
