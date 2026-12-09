// CFP rankings reveals, Heisman and the awards show over one simulated season.
import { newWorld, advance } from './util';
import { dayOf, dateLabel } from '../src/data/ruleset2026';
import { rankingRevealDays } from '../src/sim/season';

test('rankings reveals, Heisman and awards happen on the real 2026 dates', async () => {
  const w = newWorld('iowa', 'HC', 'honors');
  expect(rankingRevealDays(w).map(dateLabel)).toEqual([dayOf(2026, 11, 3), dayOf(2026, 11, 10), dayOf(2026, 11, 17), dayOf(2026, 11, 24), dayOf(2026, 12, 1)].map(dateLabel));
  let guard = 0;
  while (w.day < dayOf(2026, 12, 13) && guard++ < 400) { advance(w, 1); if (guard % 20 === 0) await new Promise((r) => setTimeout(r, 0)); }
  const h = w.honors!;
  expect(h.season).toBe(2026);
  expect(h.reveals.length).toBe(6);
  expect(h.reveals[5].final).toBe(true);
  for (const rv of h.reveals) { expect(rv.top25.length).toBe(25); expect(new Set(rv.seeds).size).toBe(12); expect(rv.autoIn.length).toBe(5); }
  // the final reveal is the actual field
  expect(h.reveals[5].seeds).toEqual(w.postseason.cfp!.seeds);
  // rankings move between reveals
  expect(h.reveals[1].top25.join()).not.toBe(h.reveals[0].top25.join());
  // Heisman
  expect(h.heisman?.finalists.length).toBeGreaterThanOrEqual(3);
  expect(h.heisman?.winner).toBe(h.heisman?.votes[0].id);
  const win = h.heisman!.votes[0];
  expect(win.first + h.heisman!.votes.slice(1).reduce((s, v) => s + v.first, 0)).toBe(891);
  expect(w.players[win.id].history.some((x) => x.includes('Heisman'))).toBe(true);
  // awards
  const names = h.awards.map((a) => a.award);
  for (const n of ['Maxwell Award', 'Davey O\'Brien Award', 'Doak Walker Award', 'Biletnikoff Award', 'Bronko Nagurski Trophy', 'Lou Groza Award', 'Paul "Bear" Bryant Award', 'Walter Payton Award', 'Broyles Award']) expect(names).toContain(n);
  for (const a of h.awards) if (a.kind === 'player') expect(w.players[a.id].schoolId).toBe(a.schoolId);
  const heis = w.players[win.id];
  console.log('Heisman:', heis.first, heis.last, heis.pos, w.schools[win.schoolId].name, win.line, win.pts, '| finalists', h.heisman!.finalists.length, '| ceremonies', h.ceremonies.map((c) => c.kind).join(','));
  console.log('Top4 by reveal:', h.reveals.map((r) => r.top25.slice(0, 4).map((id) => w.schools[id].abbr).join('/')).join(' | '));
  console.log(h.awards.map((a) => `${a.award}: ${a.kind === 'player' ? w.players[a.id].last + ' ' + w.players[a.id].pos : w.coaches[a.id].last} (${w.schools[a.schoolId].abbr}) ${a.line}`).join('\n'));
}, 300000);
