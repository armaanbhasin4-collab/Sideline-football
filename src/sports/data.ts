// School lists for the basketball and baseball careers: the football file's schools plus each sport's extras.
import { DATA } from '../sim/world';
import { HOOPS_EXTRA_SCHOOLS, HOOPS_CONFS, HOOPS_PRESTIGE, HOOPS_VENUES, HOOPS_FACTS, HOOPS_TOP25 } from '../data/hoops2026';
import { BASE_EXTRA_SCHOOLS, BASE_CONFS, BASE_PRESTIGE, BASE_VENUES, BASE_FACTS, BASE_TOP25 } from '../data/baseball2027';
import type { SportId, SSchool, SConf } from './types';

/** Classic rivalries that football's list doesn't carry (pairs, both directions). */
const EXTRA_RIVALS: Record<SportId, [string, string][]> = {
  hoops: [['duke', 'north-carolina'], ['kentucky', 'louisville'], ['kansas', 'kansas-state'], ['kansas', 'missouri'], ['indiana', 'purdue'], ['michigan', 'michigan-state'], ['villanova', 'georgetown'], ['syracuse', 'georgetown'], ['arizona', 'arizona-state'], ['ucla', 'usc'], ['gonzaga', 'saint-marys'], ['xavier', 'cincinnati'], ['uconn', 'syracuse'], ['marquette', 'wisconsin'], ['creighton', 'nebraska'], ['st-johns', 'villanova'], ['memphis', 'tennessee'], ['houston', 'texas'], ['nc-state', 'north-carolina'], ['wake-forest', 'duke']],
  base: [['lsu', 'ole-miss'], ['florida', 'florida-state'], ['texas', 'texas-am'], ['arkansas', 'lsu'], ['vanderbilt', 'tennessee'], ['ucla', 'usc'], ['oregon-state', 'oregon'], ['north-carolina', 'nc-state'], ['stanford', 'california'], ['miami', 'florida-state'], ['georgia', 'georgia-tech'], ['wake-forest', 'nc-state'], ['texas', 'oklahoma'], ['mississippi-state', 'ole-miss'], ['cal-state-fullerton', 'long-beach-state']],
};

export function sportFacts(sport: SportId) { return sport === 'hoops' ? HOOPS_FACTS : BASE_FACTS; }
export function sportTop25(sport: SportId) { return sport === 'hoops' ? HOOPS_TOP25 : BASE_TOP25; }

export function sportSchools(sport: SportId): { schools: Record<string, SSchool>; confs: Record<string, SConf>; members: Record<string, string[]> } {
  const extras = sport === 'hoops' ? HOOPS_EXTRA_SCHOOLS : BASE_EXTRA_SCHOOLS;
  const confList = sport === 'hoops' ? HOOPS_CONFS : BASE_CONFS;
  const prestige = sport === 'hoops' ? HOOPS_PRESTIGE : BASE_PRESTIGE;
  const venues = sport === 'hoops' ? HOOPS_VENUES : BASE_VENUES;
  const fb = new Map(DATA.schools.map((s: any) => [s.id, s]));
  const ex = new Map(extras.map((s) => [s.id, s]));
  const schools: Record<string, SSchool> = {}, confs: Record<string, SConf> = {}, members: Record<string, string[]> = {};
  for (const c of confList) {
    if (!c.members.length) continue;
    confs[c.id] = { id: c.id, name: c.name, short: c.short, tier: c.tier };
    members[c.id] = [];
    for (const id of c.members) {
      const s: any = ex.get(id) ?? fb.get(id);
      if (!s || schools[id]) continue;
      const v = venues[id];
      const p = prestige[id] ?? 20;
      schools[id] = {
        id, name: s.name, fullName: s.fullName, nickname: s.nickname, abbr: s.abbr, city: s.city, state: s.state, lat: s.lat, lon: s.lon,
        colors: s.colors, conf: c.id, venue: v?.[0] ?? (sport === 'hoops' ? `${s.name} Arena` : `${s.name} Ballpark`),
        capacity: v?.[1] ?? (sport === 'hoops' ? 2500 + p * 60 : 800 + p * 30), prestige: p, rivals: [],
      };
      members[c.id].push(id);
    }
  }
  // rivals: football's list where both play the sport, plus the classic pairs
  for (const s of Object.values(schools)) {
    const f: any = fb.get(s.id);
    for (const r of f?.rivals ?? []) if (schools[r] && !s.rivals.includes(r)) s.rivals.push(r);
  }
  for (const [a, b] of EXTRA_RIVALS[sport]) if (schools[a] && schools[b]) { if (!schools[a].rivals.includes(b)) schools[a].rivals.push(b); if (!schools[b].rivals.includes(a)) schools[b].rivals.push(a); }
  for (const s of Object.values(schools)) s.rivals = s.rivals.slice(0, 4);
  return { schools, confs, members };
}
