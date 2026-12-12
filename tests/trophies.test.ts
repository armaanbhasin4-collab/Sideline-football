import { newWorld, advance } from './util';
import { bannersOf, coachTitles, hcWins, seniorDay } from '../src/sim/trophies';

test('a season produces All-Americans, record books, title banners, rings and senior day', () => {
  const w = newWorld('michigan', 'HC', 'trophies');
  const me = w.coaches[w.user.coachId];
  const sid = me.job!.schoolId;
  // the last home game of the regular season is senior day
  const homes = Object.values(w.games).filter((g) => g.season === w.season && g.kind === 'regular' && g.homeId === sid && !g.neutral).sort((a, b) => a.day - b.day);
  expect(seniorDay(w, homes[homes.length - 1].id)?.length).toBeGreaterThan(0);
  expect(seniorDay(w, homes[0].id)).toBeNull();

  const start = w.season;
  let guard = 0;
  while (w.season === start && guard++ < 400) advance(w, 1);

  const at = w.allTeams!.find((a) => a.season === start)!;
  expect(at.america.FBS.filter((p) => p.team === 1).length).toBe(25);
  expect(at.america.FBS.filter((p) => p.team === 2).length).toBe(25);
  expect(Object.keys(at.conf).length).toBeGreaterThan(10);
  const aa = w.players[at.america.FBS[0].id] ?? null;
  if (aa) expect(aa.history.some((h) => h.includes('All-American'))).toBe(true);

  expect(w.records!.FBS.game.passYds.value).toBeGreaterThan(250);
  expect(w.records!.school[sid].team.wins.value).toBeGreaterThan(0);

  const titles = (w.titles ?? []).filter((t) => t.season === start);
  expect(titles.filter((t) => t.kind === 'national').length).toBe(2); // FBS and FCS
  expect(titles.filter((t) => t.kind === 'conference').length).toBeGreaterThan(15);
  const champ = titles.find((t) => t.kind === 'national')!;
  expect(bannersOf(w, champ.schoolId).some((b) => b.kind === 'national' && b.season === start)).toBe(true);
  const hc = champ.coaches.find((c) => c.role === 'HC')!;
  expect(coachTitles(w, hc.id).length).toBeGreaterThan(0);

  if (hcWins(w, me.id) > 0) expect(me.awards.some((a) => a.includes('first career win'))).toBe(true);
}, 240_000);
