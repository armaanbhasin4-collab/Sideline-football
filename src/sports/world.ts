// Basketball and baseball careers: world creation, schedules, daily sim, polls, postseason and offseason.
import { Rng, seedRng, clamp } from '../sim/rng';
import { firstName, lastName } from '../sim/names';
import { dayOf, dateLabel } from '../data/ruleset2026';
import type { SportWorld, SportId, SGame, SGameKind, SPlayer, SProgram, SCoach, Slot, Series, DoubleElim, TeamRec, SBox, Recruit } from './types';
import { sportSchools, sportFacts, sportTop25 } from './data';
import { ctSpec } from './ctourney';
import { HOOPS_EVENTS, HOOPS_NEUTRAL, BASE_EVENTS, BASE_NEUTRAL, type HoopsEvent, type BaseEvent } from '../data/marquee';
import { recordH2H, emptyBook } from '../sim/h2h';
import { willAccept, type Site as BookSite, type SchedPlan } from '../sim/booking';
import { genRoster, genPlayer, genRecruit, ovrOf, HOOPS_TEMPLATE, BASE_TEMPLATE, newId } from './gen';
import { hoopsTeam, newHoopsGame, simHoopsQuiet, type HoopsLive } from './hoops/engine';
import { baseTeam, newBaseGame, simBaseQuiet, baseOvr, type BaseLive } from './base/engine';

export const SPORT_VERSION = 1;
export const dow = (day: number) => (day + 4) % 7; // Jan 1, 2026 was a Thursday; 0 = Sunday
export const fmtDay = (day: number) => dateLabel(day);
const rngOf = (w: SportWorld) => new Rng(w.rng);
const seed4 = (r: Rng): [number, number, number, number] => [r.int(1, 2 ** 31), r.int(1, 2 ** 31), r.int(1, 2 ** 31), r.int(1, 2 ** 31)];

// ---------------------------------------------------------------- calendar
export function calendar(sport: SportId, season: number) {
  if (sport === 'hoops') {
    const y = season - 1;
    const nonconf = [[11, 3], [11, 7], [11, 11], [11, 14], [11, 18], [11, 21], [11, 25], [11, 27], [12, 2], [12, 6], [12, 10], [12, 14], [12, 20]].map(([m, d]) => dayOf(y, m, d));
    const confStart = dayOf(y, 12, 30);
    const sel = dayOf(season, 3, 14);
    return {
      preseason: dayOf(y, 10, 15), nonconf, neutral: [dayOf(y, 11, 25), dayOf(y, 11, 27)], confRounds: Array.from({ length: 20 }, (_, i) => confStart + i * 3),
      ctFinal: { power: sel - 1, high: sel - 1, mid: sel - 5, low: sel - 7 } as Record<string, number>, selection: sel,
      opening: [sel + 2, sel + 3], rounds: [sel + 4, sel + 6, sel + 11, sel + 13, dayOf(season, 4, 3), dayOf(season, 4, 5)],
    };
  }
  // baseball: opening Friday nearest Feb 19
  let open = dayOf(season, 2, 19); while (dow(open) !== 5) open--;
  const weekends = Array.from({ length: 14 }, (_, k) => open + 7 * k);
  const midweek = Array.from({ length: 13 }, (_, k) => open + 7 * k + 4);
  const lastSun = weekends[13] + 2;
  const sel = lastSun + 8; // Monday after conference tournament week
  const reg = sel + 4, sup = reg + 7, cws = sup + 7;
  return { preseason: open - 18, weekends, midweek, ctFinal: lastSun + 7, selection: sel, regional: [reg, reg + 1, reg + 2, reg + 2, reg + 3], supers: [sup, sup + 1, sup + 2], cws: [[cws, cws + 2, cws + 4, cws + 5, cws + 6], [cws + 1, cws + 3, cws + 5, cws + 6, cws + 7]], cwsFinal: [cws + 8, cws + 9, cws + 10] };
}

// ---------------------------------------------------------------- creation
export interface NewSportOpts { sport: SportId; schoolId: string; first: string; last: string; seed?: string }
export function createSportWorld(o: NewSportOpts): SportWorld {
  const seed = o.seed ?? `${o.sport}-${Date.now()}`;
  const rng = new Rng(seedRng(seed));
  const { schools, confs } = sportSchools(o.sport);
  const season = 2027;
  const cal = calendar(o.sport, season);
  const w: SportWorld = {
    kind: 'sport', sport: o.sport, version: SPORT_VERSION, seed, rng: rng.state, season, day: cal.preseason, phase: 'preseason',
    schools, confs, programs: {}, players: {}, coaches: {}, games: {}, boxes: {}, recruits: {},
    user: { coachId: '', schoolId: o.schoolId, board: [], points: 0, autoPitch: false, sendPrompts: true, security: 60, offers: [] },
    news: [], inbox: [], rankings: { top25: [], prev: [], day: 0 }, post: { confChamps: {}, ctourn: {} }, archive: [], live: null,
    counters: { g: 0 }, processed: {}, table: {},
  };
  const top = sportTop25(o.sport);
  for (const s of Object.values(schools)) {
    const roster = genRoster(o.sport, s.prestige, s.id, rng);
    const coach: SCoach = { id: newId('c', rng), first: firstName(rng), last: lastName(rng), age: rng.int(36, 66), schoolId: s.id, isUser: false, tactics: clamp(Math.round(45 + s.prestige * 0.4 + rng.normal(0, 8)), 30, 95), recruiting: clamp(Math.round(40 + s.prestige * 0.45 + rng.normal(0, 8)), 30, 95), development: clamp(Math.round(45 + rng.normal(0, 12)), 30, 95), w: 0, l: 0, history: [] };
    w.coaches[coach.id] = coach;
    for (const p of roster) w.players[p.id] = p;
    const rank = top.indexOf(s.id);
    w.programs[s.id] = { id: s.id, roster: roster.map((p) => p.id), elo: 1500 + (s.prestige - 50) * 7 + (rank >= 0 ? (25 - rank) * 4 : 0), prestige: s.prestige, coachId: coach.id, history: [], commits: [] };
  }
  // the user replaces the incumbent
  const old = w.coaches[w.programs[o.schoolId].coachId];
  const me: SCoach = { id: newId('c', rng), first: o.first, last: o.last, age: 38, schoolId: o.schoolId, isUser: true, tactics: 62, recruiting: 62, development: 62, w: 0, l: 0, history: [] };
  delete w.coaches[old.id];
  w.coaches[me.id] = me; w.programs[o.schoolId].coachId = me.id; w.user.coachId = me.id;
  w.rng = rng.state;
  buildSchedule(w);
  refreshPoll(w, true);
  newRecruitPool(w);
  const s = w.schools[o.schoolId];
  inbox(w, 'Athletic Director', `Welcome to ${s.name}`, `${s.name} ${o.sport === 'hoops' ? 'basketball' : 'baseball'} is yours. ${expectationText(w)} Your first game is ${fmtDay(firstGameDay(w))}.`);
  news(w, `${o.first} ${o.last} named ${s.name} head ${o.sport === 'hoops' ? 'basketball' : 'baseball'} coach.`, [o.schoolId]);
  return w;
}

export function inbox(w: SportWorld, from: string, subject: string, body: string) { w.inbox.unshift({ id: `m${w.counters.m = (w.counters.m ?? 0) + 1}`, day: w.day, from, subject, body, read: false }); if (w.inbox.length > 80) w.inbox.length = 80; }
export function news(w: SportWorld, text: string, ids: string[] = []) { w.news.unshift({ day: w.day, text, ids }); if (w.news.length > 200) w.news.length = 200; }
const firstGameDay = (w: SportWorld) => Math.min(...Object.values(w.games).filter((g) => g.season === w.season).map((g) => g.day));

export function expectation(w: SportWorld, id = w.user.schoolId): { goal: string; level: number } {
  const p = w.programs[id].prestige;
  if (p >= 85) return { goal: w.sport === 'hoops' ? 'reach the Sweet 16' : 'reach a super regional', level: 3 };
  if (p >= 68) return { goal: 'make the NCAA tournament', level: 2 };
  if (p >= 45) return { goal: 'finish above .500', level: 1 };
  return { goal: 'show progress: win at least 40% of games', level: 0 };
}
export const expectationText = (w: SportWorld) => `The board expects you to ${expectation(w).goal} this season.`;

// ---------------------------------------------------------------- schedules
function addGame(w: SportWorld, season: number, day: number, homeId: string, awayId: string, kind: SGameKind, extra: Partial<SGame> = {}): SGame {
  const id = `g${season}-${(w.counters.g = (w.counters.g ?? 0) + 1)}`;
  const g: SGame = { id, season, day, homeId, awayId, neutral: false, kind, conf: false, status: 'scheduled', ...extra };
  w.games[id] = g; return g;
}
/** Circle-method round robin. Returns rounds of [home, away] pairs (byes dropped). */
function roundRobin(ids: string[], rng: Rng): [string, string][][] {
  const t = rng.shuffle([...ids]); if (t.length % 2) t.push('BYE');
  const n = t.length, rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a !== 'BYE' && b !== 'BYE') pairs.push(r % 2 ? [a, b] : [b, a]); }
    rounds.push(pairs);
    t.splice(1, 0, t.pop()!);
  }
  return rounds;
}
const dist = (w: SportWorld, a: string, b: string) => { const A = w.schools[a], B = w.schools[b]; return Math.hypot(A.lat - B.lat, (A.lon - B.lon) * 0.8); };

/** Pair every team once for a non-conference date: nearby, similar-level opponents when possible. */
function pairNonConf(w: SportWorld, rng: Rng, played: Set<string>, nearby: boolean, skip?: Set<string>): [string, string][] {
  const ids = rng.shuffle(Object.keys(w.programs).filter((id) => !skip?.has(id)));
  const used = new Set<string>(), out: [string, string][] = [];
  for (const a of ids) {
    if (used.has(a)) continue;
    let best: string | null = null, bestS = Infinity;
    for (let k = 0; k < 40; k++) {
      const b = ids[rng.int(0, ids.length - 1)];
      if (b === a || used.has(b) || w.schools[b].conf === w.schools[a].conf || played.has(`${a}|${b}`)) continue;
      const s = (nearby ? dist(w, a, b) * 3 : dist(w, a, b) * 0.6) + Math.abs(w.programs[a].prestige - w.programs[b].prestige) / (nearby ? 30 : 12) + rng.next() * 2;
      if (s < bestS) { bestS = s; best = b; }
    }
    if (!best) continue;
    used.add(a); used.add(best); played.add(`${a}|${best}`); played.add(`${best}|${a}`);
    // the stronger program usually hosts (guarantee games)
    const pa = w.programs[a].prestige, pb = w.programs[best].prestige;
    out.push(rng.chance(pa >= pb ? 0.75 : 0.25) ? [a, best] : [best, a]);
  }
  return out;
}

export function buildSchedule(w: SportWorld) {
  const rng = rngOf(w), season = w.season;
  const byConf: Record<string, string[]> = {};
  for (const s of Object.values(w.schools)) (byConf[s.conf] ??= []).push(s.id);
  const played = new Set<string>();
  const busy: Record<number, Set<string>> = {};
  const B = (d: number) => (busy[d] ??= new Set());
  const met = (a: string, b: string) => { played.add(`${a}|${b}`); played.add(`${b}|${a}`); };
  const plan = w.sched?.season === season ? w.sched : undefined;
  const sid = w.user.schoolId;
  w.events = {};
  if (w.sport === 'hoops') {
    const cal = calendar('hoops', season) as ReturnType<typeof calendar> & { nonconf: number[]; neutral: number[]; confRounds: number[] };
    // marquee events and neutral-site rivalries first
    for (const ev of HOOPS_EVENTS) {
      const day0 = dayOf(season - 1, ev.date[0], ev.date[1]);
      const days = ev.kind === 'mte' ? (ev.size === 8 ? [day0, day0 + 1, day0 + 2] : [day0, day0 + 1]) : [day0];
      const teams = eventField(w, ev, season, rng, plan).filter((id) => days.every((d) => !B(d).has(id)));
      const site = `${ev.venue}, ${ev.city}`;
      if (ev.kind === 'pair') {
        for (let i = 0; i + 1 < teams.length; i += 2) { addGame(w, season, day0, teams[i], teams[i + 1], 'regular', { neutral: true, site, name: ev.name }); B(day0).add(teams[i]).add(teams[i + 1]); met(teams[i], teams[i + 1]); }
      } else if (teams.length >= 4) {
        const field = teams.slice(0, teams.length >= 8 ? 8 : 4).sort((a, b) => power(w, b) - power(w, a));
        w.events[ev.id] = { name: ev.name, site, slots: mteSlots(ev, field, days) };
        for (const d of days) for (const id of field) B(d).add(id);
      }
    }
    for (const r of HOOPS_NEUTRAL) {
      if (r.seasons && !r.seasons.includes(season)) continue;
      if (!w.programs[r.a] || !w.programs[r.b] || !r.date) continue;
      const d = dayOf(season - 1, r.date[0], r.date[1]);
      if (B(d).has(r.a) || B(d).has(r.b)) continue;
      addGame(w, season, d, r.a, r.b, 'regular', { neutral: true, site: `${r.venue}, ${r.city}`, name: r.name }); B(d).add(r.a).add(r.b); met(r.a, r.b);
    }
    // the user's bookings on open non-conference dates
    const open = rng.shuffle(cal.nonconf.filter((d) => !cal.neutral.includes(d)));
    for (const pk of plan?.picks ?? []) {
      if (pk.event || !w.programs[pk.opp] || played.has(`${sid}|${pk.opp}`)) continue;
      const d = open.find((x) => !B(x).has(sid) && !B(x).has(pk.opp)); if (d === undefined) continue;
      const home = pk.site === 'away' ? pk.opp : sid;
      addGame(w, season, d, home, home === sid ? pk.opp : sid, 'regular', pk.site === 'neutral' ? { neutral: true, site: pk.venue ?? 'Neutral site' } : {});
      B(d).add(sid).add(pk.opp); met(sid, pk.opp);
    }
    for (const d of cal.nonconf) {
      const neutral = cal.neutral.includes(d);
      for (const [h, a] of pairNonConf(w, rng, played, false, B(d))) addGame(w, season, d, h, a, 'regular', neutral ? { neutral: true, site: 'Holiday tournament (neutral site)' } : {});
    }
    for (const ids of Object.values(byConf)) {
      const single = roundRobin(ids, rng);
      const rounds = [...single, ...single.map((r) => r.map(([h, a]) => [a, h] as [string, string]))].slice(0, 20);
      rounds.forEach((r, i) => { for (const [h, a] of r) addGame(w, season, cal.confRounds[i], h, a, 'regular', { conf: true }); });
    }
  } else {
    const cal = calendar('base', season) as any;
    const wk = (k: number) => [0, 1, 2].map((d) => cal.weekends[k] + d);
    const freeWk = (k: number, ...ids: string[]) => wk(k).every((d) => ids.every((id) => !B(d).has(id)));
    const take = (k: number, ...ids: string[]) => { for (const d of wk(k)) for (const id of ids) B(d).add(id); };
    // showcase weekends at MLB and minor-league parks
    for (const ev of BASE_EVENTS) {
      const teams = eventField(w, ev, season, rng, plan).filter((id) => freeWk(ev.weekend, id));
      const field = teams.slice(0, ev.size >= 6 && teams.length >= 6 ? 6 : 4);
      if (field.length < 4) continue;
      take(ev.weekend, ...field);
      const rr = roundRobin(field, rng).slice(0, 3);
      rr.forEach((r, i) => { for (const [h, a] of r) { addGame(w, season, cal.weekends[ev.weekend] + i, h, a, 'regular', { neutral: true, site: `${ev.venue}, ${ev.city}`, name: ev.name }); met(h, a); } });
    }
    // neutral-site rivalries: a midweek game at a pro park, or a series with the middle game there
    for (const r of BASE_NEUTRAL) {
      if (!w.programs[r.a] || !w.programs[r.b] || !r.date) continue;
      const target = dayOf(season, r.date[0], r.date[1]);
      const [venue, city] = r.venues?.[season] ?? [r.venue, r.city];
      if ((r.games ?? 1) >= 3) {
        const k = [0, 1, 2, 3].sort((x, y) => Math.abs(cal.weekends[x] - target) - Math.abs(cal.weekends[y] - target)).find((x) => freeWk(x, r.a, r.b));
        if (k === undefined) continue;
        take(k, r.a, r.b); met(r.a, r.b);
        addGame(w, season, cal.weekends[k], r.a, r.b, 'regular', { name: r.name });
        addGame(w, season, cal.weekends[k] + 1, r.b, r.a, 'regular', { neutral: true, site: `${venue}, ${city}`, name: r.name });
        addGame(w, season, cal.weekends[k] + 2, r.b, r.a, 'regular', { name: r.name });
      } else {
        const d = (cal.midweek as number[]).slice().sort((x, y) => Math.abs(x - target) - Math.abs(y - target))[0];
        if (B(d).has(r.a) || B(d).has(r.b)) continue;
        addGame(w, season, d, r.a, r.b, 'regular', { neutral: true, site: `${venue}, ${city}`, name: r.name }); B(d).add(r.a).add(r.b);
      }
    }
    // the user's series bookings
    for (const pk of plan?.picks ?? []) {
      if (pk.event || !w.programs[pk.opp] || played.has(`${sid}|${pk.opp}`)) continue;
      const k = rng.shuffle([0, 1, 2, 3]).find((x) => freeWk(x, sid, pk.opp)); if (k === undefined) continue;
      take(k, sid, pk.opp); met(sid, pk.opp);
      const home = pk.site === 'away' ? pk.opp : sid;
      for (let d = 0; d < 3; d++) addGame(w, season, cal.weekends[k] + d, home, home === sid ? pk.opp : sid, 'regular', { name: 'Series' });
    }
    // four non-conference weekend series, then ten conference weekends
    for (let k = 0; k < 4; k++) for (const [h, a] of pairNonConf(w, rng, played, false, B(cal.weekends[k]))) for (let d = 0; d < 3; d++) addGame(w, season, cal.weekends[k] + d, h, a, 'regular', { name: `Series` });
    for (const ids of Object.values(byConf)) {
      const single = roundRobin(ids, rng);
      let rounds = single; while (rounds.length < 10) rounds = [...rounds, ...single.map((r) => r.map(([h, a]) => [a, h] as [string, string]))];
      rounds.slice(0, 10).forEach((r, i) => { for (const [h, a] of r) for (let d = 0; d < 3; d++) addGame(w, season, cal.weekends[4 + i] + d, h, a, 'regular', { conf: true }); });
    }
    // midweek games against nearby schools
    for (const d of cal.midweek) for (const [h, a] of pairNonConf(w, rng, new Set(), true, B(d))) addGame(w, season, d, h, a, 'regular', { name: 'Midweek' });
  }
  w.rng = rng.state;
  for (const id of Object.keys(w.programs)) w.table[id] = { w: 0, l: 0, cw: 0, cl: 0, streak: 0, last: [] };
  refreshSportInvites(w);
}

// ---------------------------------------------------------------- marquee events and the user's bookings
/** The teams in an event this season: the announced field, a returning pool, or invited programs. */
function eventField(w: SportWorld, ev: HoopsEvent | BaseEvent, season: number, rng: Rng, plan?: SchedPlan): string[] {
  const sid = w.user.schoolId;
  const fixed = ev.teams[season];
  if (fixed) return fixed.filter((id) => w.programs[id]);
  const size = 'kind' in ev ? (ev.kind === 'pair' ? ev.size * 2 : ev.size) : ev.size;
  const mine = plan?.picks.find((p) => p.event === ev.id);
  const pool = 'pool' in ev && ev.pool ? ev.pool.filter((id) => w.programs[id]) : null;
  if (pool && pool.length === 4) { const k = season % 3; return [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]][k].map((i) => pool[i]); }
  const out: string[] = [];
  if (mine) { out.push(sid); if (mine.opp) out.push(mine.opp); }
  const cands = rng.shuffle(Object.keys(w.programs).filter((id) => id !== sid && !out.includes(id) && w.programs[id].prestige >= ev.minPrestige - 8)).sort((a, b) => w.programs[b].prestige - w.programs[a].prestige).slice(0, size * 3);
  for (const id of rng.shuffle(cands)) { if (out.length >= size) break; out.push(id); }
  return out;
}
/** Bracket for a multi-team event: every team plays every day (championship and consolation sides). */
function mteSlots(ev: HoopsEvent, t: string[], days: number[]): Record<string, Slot> {
  const id = ev.id, S: Record<string, Slot> = {};
  const mk = (key: string, day: number, round: number, label: string, x: Partial<Slot> = {}) => (S[key] = { key, day, round, label: `${ev.name}: ${label}`, ...x });
  if (t.length === 4) {
    mk(`${id}-0-0`, days[0], 0, 'semifinal', { a: t[0], b: t[3], seedA: 1, seedB: 4, next: `${id}-1-0`, side: 'a', loserNext: `${id}-1-1`, loserSide: 'a' });
    mk(`${id}-0-1`, days[0], 0, 'semifinal', { a: t[1], b: t[2], seedA: 2, seedB: 3, next: `${id}-1-0`, side: 'b', loserNext: `${id}-1-1`, loserSide: 'b' });
    mk(`${id}-1-0`, days[1], 1, 'championship'); mk(`${id}-1-1`, days[1], 1, 'third place');
    return S;
  }
  const qf: [number, number][] = [[0, 7], [3, 4], [1, 6], [2, 5]];
  qf.forEach(([a, b], i) => mk(`${id}-0-${i}`, days[0], 0, 'quarterfinal', { a: t[a], b: t[b], seedA: a + 1, seedB: b + 1, next: `${id}-1-${i >> 1}`, side: i % 2 ? 'b' : 'a', loserNext: `${id}-c-${i >> 1}`, loserSide: i % 2 ? 'b' : 'a' }));
  for (const i of [0, 1]) {
    mk(`${id}-1-${i}`, days[1], 1, 'semifinal', { next: `${id}-2-0`, side: i ? 'b' : 'a', loserNext: `${id}-2-1`, loserSide: i ? 'b' : 'a' });
    mk(`${id}-c-${i}`, days[1], 1, 'consolation', { next: `${id}-2-2`, side: i ? 'b' : 'a', loserNext: `${id}-2-3`, loserSide: i ? 'b' : 'a' });
  }
  mk(`${id}-2-0`, days[2], 2, 'championship'); mk(`${id}-2-1`, days[2], 2, 'third place'); mk(`${id}-2-2`, days[2], 2, 'fifth place'); mk(`${id}-2-3`, days[2], 2, 'seventh place');
  return S;
}
function tickEvents(w: SportWorld): boolean {
  let changed = false;
  for (const ev of Object.values(w.events ?? {})) changed = tickSlots(w, ev.slots, 'regular', (s) => ({ home: s.a!, away: s.b!, neutral: true, site: ev.site })) || changed;
  return changed;
}
export const sportEvents = () => (/** for the UI */ { hoops: HOOPS_EVENTS, base: BASE_EVENTS });
export const sportBookingSeason = (w: SportWorld) => w.season + 1;
export const sportSlots = (w: SportWorld) => (w.sport === 'hoops' ? 6 : 4);
const splan = (w: SportWorld): SchedPlan => { const season = sportBookingSeason(w); if (!w.sched || w.sched.season !== season) w.sched = { season, picks: [], invites: [] }; return w.sched; };
export function sportBookingCheck(w: SportWorld, opp: string, site: BookSite) {
  const sid = w.user.schoolId;
  if (w.schools[opp].conf === w.schools[sid].conf) return { ok: false, why: 'Conference opponents are already on the schedule.' };
  if (w.sport === 'base' && site === 'neutral') return { ok: false, why: 'Neutral-site baseball weekends are organized events; accept an invitation instead.' };
  return willAccept(w.programs[sid].prestige, w.programs[opp].prestige, site);
}
export function sportBook(w: SportWorld, opp: string, site: BookSite): string {
  const p = splan(w);
  if (p.picks.length >= sportSlots(w)) return 'Your non-conference slate is full. Cancel one first.';
  if (p.picks.some((x) => x.opp === opp)) return `${w.schools[opp].name} is already booked.`;
  const c = sportBookingCheck(w, opp, site);
  if (!c.ok) return `${w.schools[opp].name} declined: ${c.why}`;
  p.picks.push({ opp, site });
  return `Booked for ${w.sport === 'hoops' ? `${p.season - 1}-${String(p.season).slice(2)}` : p.season}: ${site === 'away' ? 'at' : 'vs'} ${w.schools[opp].name}${w.sport === 'base' ? ' (three-game series)' : ''}.`;
}
export function sportCancel(w: SportWorld, i: number) { const p = w.sched; if (p && !p.picks[i]?.contract) p.picks.splice(i, 1); }
export function sportAcceptInvite(w: SportWorld, i: number): string {
  const p = w.sched; const inv = p?.invites[i]; if (!p || !inv) return '';
  if (p.picks.length >= sportSlots(w)) return 'Your non-conference slate is full. Cancel one first.';
  p.picks.push({ opp: inv.opp, site: 'neutral', event: inv.event, venue: inv.venue }); p.invites.splice(i, 1);
  return `You're in the ${inv.name} at ${inv.venue}.`;
}
export function sportDeclineInvite(w: SportWorld, i: number) { w.sched?.invites.splice(i, 1); }
/** After a schedule is drawn: contracts and invitations for next season. */
function refreshSportInvites(w: SportWorld) {
  const sid = w.user.schoolId, season = w.season + 1, p = splan(w);
  const events: (HoopsEvent | BaseEvent)[] = w.sport === 'hoops' ? HOOPS_EVENTS : BASE_EVENTS;
  for (const ev of events) {
    const t = ev.teams[season]; if (!t || !t.includes(sid) || p.picks.some((x) => x.event === ev.id)) continue;
    const i = t.indexOf(sid), partner = 'kind' in ev && ev.kind === 'pair' ? t[i % 2 ? i - 1 : i + 1] ?? '' : '';
    p.picks.push({ opp: partner, site: 'neutral', event: ev.id, venue: `${ev.venue}, ${ev.city}`, contract: true });
  }
  if (p.invites.length) return;
  const me = w.programs[sid].prestige;
  const rng = rngOf(w);
  const open = events.filter((ev) => !ev.teams[season] && !('pool' in ev && ev.pool) && me >= ev.minPrestige - 6 && !p.picks.some((x) => x.event === ev.id));
  for (const ev of rng.shuffle(open).slice(0, 2)) {
    let opp = '';
    if ('kind' in ev && ev.kind === 'pair') {
      const pool = Object.keys(w.programs).filter((id) => id !== sid && w.schools[id].conf !== w.schools[sid].conf && Math.abs(w.programs[id].prestige - me) <= 15 && w.programs[id].prestige >= ev.minPrestige - 6);
      if (!pool.length) continue; opp = pool[rng.int(0, pool.length - 1)];
    }
    p.invites.push({ event: ev.id, name: ev.name, venue: `${ev.venue}, ${ev.city}`, opp });
  }
  w.rng = rng.state;
  if (p.invites.length) inbox(w, 'Athletic Director', 'Marquee event invitations', p.invites.map((x) => `${x.name} at ${x.venue}${x.opp ? ` vs ${w.schools[x.opp].name}` : ''}.`).join(' ') + ' Accept or decline on the Schedule screen.');
}

// ---------------------------------------------------------------- playing a game
export function rosterOf(w: SportWorld, id: string): SPlayer[] { return w.programs[id].roster.map((pid) => w.players[pid]).filter(Boolean); }

export function rotationOf(w: SportWorld, id: string): string[] {
  const pr = w.programs[id], ps = rosterOf(w, id).filter((p) => p.pos === 'SP' || p.pos === 'RP');
  const closer = pr.base?.closer;
  const auto = ps.filter((p) => !p.injury && p.id !== closer).sort((a, b) => baseOvr('SP', b.r) + (b.pos === 'SP' ? 15 : 0) - baseOvr('SP', a.r) - (a.pos === 'SP' ? 15 : 0)).map((p) => p.id).slice(0, 5);
  const want = (pr.base?.rotation ?? []).filter((x) => ps.some((p) => p.id === x && !p.injury));
  return [...want, ...auto.filter((x) => !want.includes(x))].slice(0, 5);
}
function starterFor(w: SportWorld, id: string, day: number): string {
  const rot = rotationOf(w, id), d = dow(day);
  const slot = d === 5 ? 0 : d === 6 ? 1 : d === 0 ? 2 : (w.counters[`mw-${id}`] = ((w.counters[`mw-${id}`] ?? 0) + 1)) % 2 ? 3 : 4;
  if (w.phase === 'postseason' || w.phase === 'ctourn') { const k = (w.counters[`ps-${id}`] = ((w.counters[`ps-${id}`] ?? 0) + 1)); return rot[(k - 1) % 4] ?? rot[0]; }
  return rot[Math.min(slot, rot.length - 1)];
}

export function teamFor(w: SportWorld, id: string, home: boolean, day: number) {
  const s = w.schools[id], pr = w.programs[id], coach = w.coaches[pr.coachId];
  const ps = rosterOf(w, id);
  if (w.sport === 'hoops') return hoopsTeam(ps, { id, abbr: s.abbr, color: s.colors[0], home, tactics: coach?.tactics ?? 55, starters: pr.hoops?.starters, rotation: pr.hoops?.rotation });
  const pen = pr.base?.bullpen?.length ? pr.base.bullpen : undefined;
  const sp = starterFor(w, id, day);
  const closer = pr.base?.closer ?? ps.filter((p) => p.pos === 'RP' && !p.injury).sort((a, b) => baseOvr('RP', b.r) - baseOvr('RP', a.r))[0]?.id ?? null;
  return baseTeam(ps, { id, abbr: s.abbr, color: s.colors[0], home, tactics: coach?.tactics ?? 55, order: pr.base?.order, field: pr.base?.field, sp, bullpen: pen?.filter((x) => x !== sp), closer });
}

export function newLive(w: SportWorld, g: SGame, quiet: boolean): HoopsLive | BaseLive {
  const rng = rngOf(w);
  const home = teamFor(w, g.homeId, !g.neutral, g.day), away = teamFor(w, g.awayId, false, g.day);
  const L = w.sport === 'hoops' ? newHoopsGame(g.id, home as any, away as any, seed4(rng), quiet) : newBaseGame(g.id, home as any, away as any, seed4(rng), quiet);
  w.rng = rng.state;
  return L;
}

export function simGame(w: SportWorld, g: SGame) {
  const L = newLive(w, g, true);
  if (L.sport === 'hoops') simHoopsQuiet(L); else simBaseQuiet(L);
  recordResult(w, g, L);
}

export function startLive(w: SportWorld, gameId: string) {
  const g = w.games[gameId];
  const L = newLive(w, g, false);
  L.userTeam = w.user.schoolId;
  if (L.sport === 'base') L.sendPrompts = w.user.sendPrompts;
  w.live = L;
  return L;
}
export function finishLive(w: SportWorld) {
  const L = w.live as HoopsLive | BaseLive | null; if (!L || !L.final) return;
  recordResult(w, w.games[L.gameId], L);
  w.live = null;
}

function elo(w: SportWorld, g: SGame, hs: number, as: number) {
  const H = w.programs[g.homeId], A = w.programs[g.awayId];
  const hfa = g.neutral ? 0 : w.sport === 'hoops' ? 90 : 35;
  const e = 1 / (1 + 10 ** ((A.elo - H.elo - hfa) / 400));
  const s = hs > as ? 1 : 0, mov = Math.log(1 + Math.abs(hs - as));
  const k = (w.sport === 'hoops' ? 16 : 6) * (1 + mov / 3) * (g.kind !== 'regular' ? 1.2 : 1);
  H.elo += k * (s - e); A.elo -= k * (s - e);
}

export function recordResult(w: SportWorld, g: SGame, L: HoopsLive | BaseLive) {
  const hs = L.score.home, as = L.score.away;
  const extra = L.sport === 'hoops' ? Math.max(0, L.period - 2) : Math.max(0, L.inning - 9);
  g.status = 'final';
  const user = g.homeId === w.user.schoolId || g.awayId === w.user.schoolId;
  recordH2H((w.h2h ??= emptyBook()), {
    season: g.season, day: g.day, home: g.homeId, away: g.awayId, hs, as, neutral: g.neutral, name: g.name ?? g.round,
    homeCoaches: [w.programs[g.homeId].coachId], awayCoaches: [w.programs[g.awayId].coachId], coachBook: user,
  });
  let boxId = '';
  if (user) {
    boxId = `b${g.id}`;
    const names: Record<string, string> = {};
    for (const pid of Object.keys(L.stats)) { const p = w.players[pid]; if (p) names[pid] = `${p.first} ${p.last}|${p.pos}|${p.schoolId}`; }
    const box: SBox = { id: boxId, gameId: g.id, home: g.homeId, away: g.awayId, lines: L.stats, names, teams: {}, byPeriod: L.sport === 'hoops' ? { [g.homeId]: L.byPeriod.home, [g.awayId]: L.byPeriod.away } : { [g.homeId]: L.line.home, [g.awayId]: L.line.away }, notes: L.events.filter((e: any) => e.big).slice(-12).map((e: any) => e.text) };
    if (L.sport === 'base') box.teams = { [g.homeId]: { r: hs, h: L.hits.home, e: L.errors.home }, [g.awayId]: { r: as, h: L.hits.away, e: L.errors.away } };
    w.boxes[boxId] = box;
  }
  g.result = { home: hs, away: as, extra, boxId };
  // player stats
  for (const [pid, s] of Object.entries(L.stats)) {
    const p = w.players[pid]; if (!p) continue;
    p.stats.g = (p.stats.g ?? 0) + 1;
    for (const [k, v] of Object.entries(s)) p.stats[k] = (p.stats[k] ?? 0) + v;
  }
  // injuries (rare)
  const rng = rngOf(w);
  for (const id of [g.homeId, g.awayId]) for (const pid of w.programs[id].roster) if (L.stats[pid] && rng.chance(w.sport === 'hoops' ? 0.004 : 0.002)) {
    const p = w.players[pid]; p.injury = rng.int(3, 24);
    if (id === w.user.schoolId) inbox(w, 'Athletic trainer', `${p.first} ${p.last} injured`, `${p.first} ${p.last} (${p.pos}) is out about ${p.injury} days.`);
  }
  w.rng = rng.state;
  // table + Elo
  const hw = hs > as, W = hw ? g.homeId : g.awayId, Lo = hw ? g.awayId : g.homeId;
  const tw = w.table[W] ??= blankRec(), tl = w.table[Lo] ??= blankRec();
  tw.w++; tl.l++; if (g.conf) { tw.cw++; tl.cl++; }
  tw.streak = tw.streak > 0 ? tw.streak + 1 : 1; tl.streak = tl.streak < 0 ? tl.streak - 1 : -1;
  tw.last = [...tw.last, 'W'].slice(-10); tl.last = [...tl.last, 'L'].slice(-10);
  elo(w, g, hs, as);
  for (const id of [W, Lo]) { const c = w.coaches[w.programs[id].coachId]; if (c) { if (id === W) c.w++; else c.l++; } }
  if (user) {
    const won = W === w.user.schoolId, opp = won ? Lo : W;
    const sc = `${Math.max(hs, as)}-${Math.min(hs, as)}`;
    news(w, `${w.schools[w.user.schoolId].name} ${won ? 'beat' : 'fell to'} ${w.schools[opp].name} ${sc}${extra ? (w.sport === 'hoops' ? ' (OT)' : ` (${9 + extra})`) : ''}.`, [w.user.schoolId, opp]);
  } else if (g.kind !== 'regular' || (rank(w, Lo) && rank(w, Lo)! <= 10 && (!rank(w, W) || rank(w, W)! > rank(w, Lo)! + 8))) {
    if (g.kind === 'regular') news(w, `Upset: ${w.schools[W].name} beat No. ${rank(w, Lo)} ${w.schools[Lo].name} ${Math.max(hs, as)}-${Math.min(hs, as)}.`, [W, Lo]);
  }
}
const blankRec = (): TeamRec => ({ w: 0, l: 0, cw: 0, cl: 0, streak: 0, last: [] });
export const rank = (w: SportWorld, id: string) => { const i = w.rankings.top25.indexOf(id); return i >= 0 ? i + 1 : null; };

// ---------------------------------------------------------------- ratings, polls
/** A NET/RPI-like rating: Elo plus a little for winning. */
export function power(w: SportWorld, id: string) { const t = w.table[id]; const n = t ? t.w + t.l : 0; return w.programs[id].elo + (n ? ((t.w - t.l) / n) * (w.sport === 'hoops' ? 60 : 40) : 0); }
export function netRanks(w: SportWorld): string[] { return Object.keys(w.programs).sort((a, b) => power(w, b) - power(w, a)); }
export function refreshPoll(w: SportWorld, preseason = false) {
  w.rankings.prev = w.rankings.top25;
  w.rankings.top25 = preseason ? Object.keys(w.programs).sort((a, b) => w.programs[b].elo - w.programs[a].elo).slice(0, 25) : netRanks(w).slice(0, 25);
  w.rankings.day = w.day;
}

// ---------------------------------------------------------------- single-elimination brackets
function order(P: number): number[] { let o = [1]; while (o.length < P) { const n = o.length * 2; o = o.flatMap((s) => [s, n + 1 - s]); } return o; }
/** Build slots for seeded teams; byes advance at once. days[r] is the date of round r. */
function buildSE(prefix: string, teams: string[], days: number[], label: (r: number, R: number) => string, region?: string): Record<string, Slot> {
  const k = teams.length; let P = 1; while (P < k) P *= 2;
  const R = Math.log2(P), slots: Record<string, Slot> = {};
  for (let r = 0; r < R; r++) for (let i = 0; i < P / 2 ** (r + 1); i++) {
    const key = `${prefix}${r}-${i}`;
    slots[key] = { key, day: days[Math.min(r, days.length - 1)], round: r, label: label(r, R), region, next: r < R - 1 ? `${prefix}${r + 1}-${Math.floor(i / 2)}` : undefined, side: i % 2 ? 'b' : 'a' };
  }
  const o = order(P);
  for (let i = 0; i < P / 2; i++) {
    const s = slots[`${prefix}0-${i}`], sa = o[2 * i], sb = o[2 * i + 1];
    if (sa <= k) { s.a = teams[sa - 1]; s.seedA = sa; }
    if (sb <= k) { s.b = teams[sb - 1]; s.seedB = sb; }
    if (s.a && !s.b) advanceSlot(slots, s, s.a, sa);
  }
  return slots;
}
function advanceSlot(slots: Record<string, Slot>, s: Slot, winner: string, seed?: number) {
  s.winner = winner;
  if (!s.next) return;
  const n = slots[s.next]; if (!n) return;
  if (s.side === 'a') { n.a = winner; n.seedA = seed; } else { n.b = winner; n.seedB = seed; }
}
/** Create games for ready slots and push winners forward. Returns true if anything changed. */
function tickSlots(w: SportWorld, slots: Record<string, Slot>, kind: SGameKind, site: (s: Slot) => { home: string; away: string; neutral: boolean; site: string }): boolean {
  let changed = false;
  for (const s of Object.values(slots)) {
    if (s.gameId && !s.winner) {
      const g = w.games[s.gameId];
      if (g.status === 'final') {
        const win = g.result!.home > g.result!.away ? g.homeId : g.awayId; advanceSlot(slots, s, win, win === s.a ? s.seedA : s.seedB); changed = true;
        const lose = win === s.a ? s.b! : s.a!, ln = s.loserNext ? slots[s.loserNext] : undefined;
        if (ln) { if (s.loserSide === 'a') { ln.a = lose; ln.seedA = win === s.a ? s.seedB : s.seedA; } else { ln.b = lose; ln.seedB = win === s.a ? s.seedB : s.seedA; } }
      }
    }
  }
  for (const s of Object.values(slots)) {
    if (!s.gameId && !s.winner && s.a && s.b && s.day <= w.day) {
      const x = site(s);
      const g = addGame(w, w.season, w.day, x.home, x.away, kind, { neutral: x.neutral, site: x.site, round: s.label, slot: s.key });
      s.gameId = g.id; changed = true;
    }
  }
  return changed;
}

// ---------------------------------------------------------------- conference tournaments
function confStandings(w: SportWorld, conf: string): string[] {
  return Object.values(w.schools).filter((s) => s.conf === conf).map((s) => s.id)
    .sort((a, b) => { const A = w.table[a], B = w.table[b]; const pa = A.cw / Math.max(1, A.cw + A.cl), pb = B.cw / Math.max(1, B.cw + B.cl); return pb - pa || power(w, b) - power(w, a); });
}
export { confStandings };
/** A bracket as a tree: a leaf is a seed, a pair is a game. */
type BNode = number | [BNode, BNode];
function buildTree(prefix: string, teams: string[], root: BNode, dayOf: (r: number, R: number) => number, label: (r: number, R: number) => string): Record<string, Slot> {
  const depth = (n: BNode): number => (typeof n === 'number' ? 0 : 1 + Math.max(depth(n[0]), depth(n[1])));
  const R = depth(root), slots: Record<string, Slot> = {}, idx: number[] = Array(R).fill(0);
  const walk = (n: [BNode, BNode], d: number, next?: string, side?: 'a' | 'b') => {
    const r = R - 1 - d, key = `${prefix}${r}-${idx[r]++}`;
    const s: Slot = { key, day: dayOf(r, R), round: r, label: label(r, R), next, side };
    slots[key] = s;
    n.forEach((c, i) => {
      const sd = i ? 'b' : 'a';
      if (typeof c === 'number') { if (sd === 'a') { s.a = teams[c - 1]; s.seedA = c; } else { s.b = teams[c - 1]; s.seedB = c; } }
      else walk(c, d + 1, key, sd);
    });
  };
  walk(root as [BNode, BNode], 0);
  return slots;
}
/** Top four seeds wait for the quarterfinals, 5-8 for the second round (9 to 16 teams). */
function ladderTree(k: number): BNode {
  const q = (t: number): BNode => {
    const lo = 8 + t, hi = 17 - t;
    const low: BNode | null = hi <= k ? [lo, hi] : lo <= k ? lo : null;
    const mid: BNode = low === null ? 9 - t : [9 - t, low];
    return 9 - t <= k ? [t, mid] : t;
  };
  const root: BNode = [[q(1), q(4)], [q(2), q(3)]];
  // past 16 teams the lowest seeds play in: 16 vs 17, 15 vs 18, ...
  const ext = (n: BNode): BNode => (typeof n === 'number' ? (k > 16 && n >= 33 - k && n <= 16 ? [n, 33 - n] : n) : [ext(n[0]), ext(n[1])]);
  return ext(root);
}
/** Stepladder: 1-2 wait for the semifinals, 3-4 for the quarterfinals (8 to 10 teams). */
function stepTree(k: number): BNode {
  const x5: BNode = k >= 9 ? [5, [8, 9]] : [5, 8];
  const x6: BNode = k >= 10 ? [6, [7, 10]] : [6, 7];
  return [[1, [4, x5]], [2, [3, x6]]];
}
/** "1-4 start in the quarterfinals · 5-8 in round 2 · 9-16 in round 1" from where each seed first plays. */
function describeEntry(slots: Record<string, Slot>, k: number): string {
  const all = Object.values(slots), R = Math.max(...all.map((x) => x.round)) + 1;
  const entry = (seed: number) => Math.min(...all.filter((x) => x.seedA === seed || x.seedB === seed).map((x) => x.round));
  const name = (r: number) => (r === R - 2 ? 'the semifinals' : r === R - 3 ? 'the quarterfinals' : `round ${r + 1}`);
  const parts: string[] = []; let from = 1;
  for (let sd = 1; sd <= k; sd++) if (sd === k || entry(sd + 1) !== entry(sd)) { parts.push(`${from === sd ? from : `${from}-${sd}`} start in ${name(entry(sd))}`); from = sd + 1; }
  return parts.join(' · ');
}
const treeDepth = (n: BNode): number => (typeof n === 'number' ? 0 : 1 + Math.max(treeDepth(n[0]), treeDepth(n[1])));
function ctTree(fmt: string, k: number): BNode | null {
  if (fmt === 'ladder' && k >= 9) return ladderTree(k);
  if (fmt === 'step' && k >= 8 && k <= 10) return stepTree(k);
  return null;
}
/** First day of a conference's tournament (for knowing when tournaments start). */
function ctPlan(w: SportWorld, cid: string) {
  const cal = calendar(w.sport, w.season) as any, c = w.confs[cid];
  const members = confStandings(w, cid).length;
  const spec = ctSpec(w.sport, cid, c.tier, members);
  const base = w.sport === 'hoops' ? cal.selection : cal.ctFinal;
  const final = base + (spec.fin ?? (w.sport === 'hoops' ? cal.ctFinal[c.tier] - cal.selection : 0));
  const k = Math.min(members, spec.n === 'all' ? members : spec.n);
  let R: number;
  const tree = ctTree(spec.fmt, k);
  if (spec.fmt === 'pools') R = 5; // four DE days, then the final (or semis + final with four pools)
  else if (spec.fmt === 'de4') R = 4;
  else if (tree) R = treeDepth(tree);
  else { let P = 1; while (P < k) P *= 2; R = Math.log2(P); }
  const offs = spec.offsets && spec.offsets.length === R ? spec.offsets : Array.from({ length: R }, (_, r) => R - 1 - r);
  const days = offs.map((o) => final - o);
  return { spec, k, R, days, final, start: days[0] };
}
function setupConfTournaments(w: SportWorld) {
  for (const c of Object.values(w.confs)) {
    const st = confStandings(w, c.id); if (st.length < 2) continue;
    const { spec, k, days } = ctPlan(w, c.id);
    const teams = st.slice(0, k);
    const lab = (r: number, R2: number) => (r === R2 - 1 ? `${c.short} final` : r === R2 - 2 ? `${c.short} semifinal` : r === R2 - 3 ? `${c.short} quarterfinal` : `${c.short} tournament`);
    const site = spec.fmt === 'campus' ? 'Campus sites' : spec.venue ?? `${c.short} Tournament`;
    const base = { teams, site, city: spec.city, est: spec.est, campus: spec.fmt === 'campus' };
    if (spec.fmt === 'pools' && k >= 8) {
      const np = k >= 16 ? 4 : 2, per = Math.floor(k / np);
      const field = teams.slice(0, np * per);
      // snake the seeds into pools
      const pools: string[][] = Array.from({ length: np }, () => []);
      field.forEach((id, i) => { const row = Math.floor(i / np), col = row % 2 ? np - 1 - (i % np) : i % np; pools[col].push(id); });
      const pdays = [days[0], days[1], days[2], days[2], days[3]];
      const letters = 'ABCD';
      const P = pools.map((t, i) => ({ de: { teams: t.slice(0, 4), games: [], label: `${c.short} Pool ${letters[i]}` } as DoubleElim, days: pdays }));
      const slots = np === 2
        ? { [`ct-${c.id}-0-0`]: { key: `ct-${c.id}-0-0`, day: days[4], round: 0, label: `${c.short} final` } as Slot }
        : buildSE(`ct-${c.id}-`, ['', '', '', ''], [days[4], days[4]], (r) => (r ? `${c.short} final` : `${c.short} semifinal`));
      for (const sl of Object.values(slots)) { sl.a = undefined; sl.b = undefined; sl.seedA = undefined; sl.seedB = undefined; sl.winner = undefined; }
      if (np === 4) { const f = slots[`ct-${c.id}-1-0`]; f.day = days[4] + 1; }
      w.post.ctourn[c.id] = { ...base, slots, pools: P, format: `${field.length} teams · ${np} double-elimination pools of ${per}, then ${np === 2 ? 'a one-game final' : 'semifinals and a final'}` };
      continue;
    }
    if (spec.fmt === 'de4' && k >= 4) {
      const pdays = [days[0], days[1], days[2], days[2], days[3]];
      w.post.ctourn[c.id] = { ...base, teams: teams.slice(0, 4), slots: {}, pools: [{ de: { teams: teams.slice(0, 4), games: [], label: `${c.short} tournament` }, days: pdays }], format: '4 teams · double elimination' };
      continue;
    }
    const tree = ctTree(spec.fmt, k);
    const slots = tree ? buildTree(`ct-${c.id}-`, teams, tree, (r) => days[r], lab) : buildSE(`ct-${c.id}-`, teams, days, lab);
    let byes = 0, P2 = 1; while (P2 < k) P2 *= 2; byes = P2 - k;
    const format = tree ? `${k} teams · ${describeEntry(slots, k)}` : `${k} teams${byes === 1 ? ' · top seed gets a bye' : byes ? ` · top ${byes} get byes` : ''}${spec.fmt === 'campus' ? ' · higher seed hosts' : ''}`;
    w.post.ctourn[c.id] = { ...base, slots, format };
  }
  w.phase = 'ctourn';
  news(w, `Conference tournament week: automatic bids are on the line.`);
}
function tickConfTournaments(w: SportWorld): boolean {
  let changed = false;
  for (const [cid, ct] of Object.entries(w.post.ctourn)) {
    if (ct.champion) continue;
    if (ct.pools) {
      for (const p of ct.pools) changed = tickDE(w, p.de, p.days, 'ctourn', null, ct.site) || changed;
      const fin = Object.values(ct.slots).filter((s) => s.round === 0).sort((x, y) => x.key.localeCompare(y.key));
      if (ct.pools.length > 1) ct.pools.forEach((p, i) => {
        if (!p.de.champion) return;
        const sl = ct.pools!.length === 2 ? fin[0] : fin[i >> 1];
        const side = i % 2 ? 'b' : 'a';
        if (side === 'a' && !sl.a) { sl.a = p.de.champion; sl.seedA = ct.teams.indexOf(p.de.champion) + 1; changed = true; }
        if (side === 'b' && !sl.b) { sl.b = p.de.champion; sl.seedB = ct.teams.indexOf(p.de.champion) + 1; changed = true; }
      });
    }
    changed = tickSlots(w, ct.slots, 'ctourn', (s) => {
      const host = (s.seedA ?? 99) <= (s.seedB ?? 99) ? s.a! : s.b!;
      return { home: host, away: host === s.a ? s.b! : s.a!, neutral: !ct.campus, site: ct.campus ? w.schools[host].venue : ct.site };
    }) || changed;
    const fin = Object.values(ct.slots).find((s) => !s.next) ?? (ct.pools?.length === 1 && ct.pools[0].de.champion ? { winner: ct.pools[0].de.champion } : undefined);
    if (fin?.winner) { ct.champion = fin.winner; w.post.confChamps[cid] = fin.winner; news(w, `${w.schools[fin.winner].name} wins the ${w.confs[cid].short} tournament and an automatic bid.`, [fin.winner]); changed = true; }
  }
  return changed;
}

// ---------------------------------------------------------------- March Madness (76 teams from 2027)
// 2027 sites (NCAA announcement). Regions are named for their regional city's part of the country.
type Site = { name: string; lat: number; lon: number };
const REGIONALS: Record<string, Site & { late: boolean }> = {
  South: { name: 'Frost Bank Center, San Antonio', lat: 29.42, lon: -98.49, late: false },
  West: { name: 'Crypto.com Arena, Los Angeles', lat: 34.04, lon: -118.27, late: false },
  East: { name: 'Madison Square Garden, New York', lat: 40.75, lon: -73.99, late: true },
  Midwest: { name: 'T-Mobile Center, Kansas City', lat: 39.1, lon: -94.58, late: true },
};
// first/second rounds: Thu/Sat sites and Fri/Sun sites
const POD_SITES: (Site & { late: boolean })[] = [
  { name: 'Dickies Arena, Fort Worth', lat: 32.75, lon: -97.33, late: false },
  { name: 'CHI Health Center, Omaha', lat: 41.26, lon: -95.94, late: false },
  { name: 'PPG Paints Arena, Pittsburgh', lat: 40.44, lon: -80.0, late: false },
  { name: 'Spokane Arena, Spokane', lat: 47.66, lon: -117.43, late: false },
  { name: 'Spectrum Center, Charlotte', lat: 35.23, lon: -80.84, late: true },
  { name: 'KFC Yum! Center, Louisville', lat: 38.25, lon: -85.76, late: true },
  { name: 'Target Center, Minneapolis', lat: 44.98, lon: -93.27, late: true },
  { name: 'Golden 1 Center, Sacramento', lat: 38.58, lon: -121.49, late: true },
];
const OPENING_SITES: Site[] = [{ name: 'UD Arena, Dayton', lat: 39.76, lon: -84.19 }, { name: 'INTRUST Bank Arena, Wichita', lat: 37.69, lon: -97.34 }];
const siteDist = (w: SportWorld, id: string, x: Site) => { const A = w.schools[id]; return Math.hypot(A.lat - x.lat, (A.lon - x.lon) * 0.8); };
function selectHoops(w: SportWorld) {
  const cal = calendar('hoops', w.season) as any;
  const auto = Object.values(w.post.confChamps);
  const ranked = netRanks(w);
  const nAt = 76 - auto.length;
  const atLarge = ranked.filter((id) => !auto.includes(id)).slice(0, nAt);
  const firstOut = ranked.filter((id) => !auto.includes(id)).slice(nAt, nAt + 4);
  const byNet = (a: string, b: string) => ranked.indexOf(a) - ranked.indexOf(b);
  const autoS = [...auto].sort(byNet), alS = [...atLarge].sort(byNet);
  const orAQ = autoS.slice(-12), orAL = alS.slice(-12);
  const direct = [...auto, ...atLarge].filter((id) => !orAQ.includes(id) && !orAL.includes(id)).sort(byNet);
  // lines: 1-10 direct (40), 11: 4 opening winners, 12: 2 opening + 2 direct, 13-14 direct, 15: 2 direct + 2 opening, 16: 4 opening
  type Entry = { id?: string; or?: number };
  const lines: Entry[][] = [];
  let di = 0;
  for (let l = 1; l <= 10; l++) lines.push([0, 1, 2, 3].map(() => ({ id: direct[di++] })));
  lines.push([0, 1, 2, 3].map((i) => ({ or: i }))); // AL games 0-3
  lines.push([{ or: 4 }, { or: 5 }, { id: direct[di++] }, { id: direct[di++] }]);
  lines.push([0, 1, 2, 3].map(() => ({ id: direct[di++] })));
  lines.push([0, 1, 2, 3].map(() => ({ id: direct[di++] })));
  lines.push([{ id: direct[di++] }, { id: direct[di++] }, { or: 6 }, { or: 7 }]);
  lines.push([0, 1, 2, 3].map((i) => ({ or: 8 + i })));
  const bracket: Record<string, Slot> = {};
  const seeds: NonNullable<typeof w.post.field>['seeds'] = [];
  const roundDays = cal.rounds as number[];
  const labels = ['First round', 'Second round', 'Sweet 16', 'Elite Eight'];
  const regionSlots: Record<string, Slot>[] = [];
  const open = Object.keys(REGIONALS), REGIONS: string[] = [];
  for (let ri = 0; ri < 4; ri++) {
    const one = lines[0][ri].id!;
    open.sort((a, b) => siteDist(w, one, REGIONALS[a]) - siteDist(w, one, REGIONALS[b]));
    REGIONS[ri] = open.shift()!;
  }
  REGIONS.forEach((reg, ri) => {
    const teams: (string | undefined)[] = [];
    const orRefs: Record<number, number> = {};
    for (let l = 0; l < 16; l++) {
      const col = l % 2 === 0 ? ri : 3 - ri; // serpentine S-curve
      const e = lines[l][col];
      if (e.id) { teams[l] = e.id; seeds.push({ id: e.id, seed: l + 1, region: reg, auto: auto.includes(e.id) }); }
      else orRefs[l + 1] = e.or!;
    }
    // build region rounds (16 teams, 4 rounds) with placeholders for opening-round winners
    const slots = buildSE(`R-${reg}-`, Array.from({ length: 16 }, (_, i) => teams[i] ?? `TBD`), roundDays.slice(0, 4), (r) => labels[r], reg);
    for (const s of Object.values(slots)) { if (s.a === 'TBD') s.a = undefined; if (s.b === 'TBD') s.b = undefined; }
    // final four links
    // overall 1 and 4 meet in one semifinal, 2 and 3 in the other
    const top = slots[`R-${reg}-3-0`]; top.next = `F4-${ri === 0 || ri === 3 ? 0 : 1}`; top.side = ri < 2 ? 'a' : 'b';
    const late = REGIONALS[reg].late;
    for (const sl of Object.values(slots)) if (sl.round >= 2) { sl.site = REGIONALS[reg].name; sl.day = roundDays[sl.round] + (late ? 1 : 0); }
    for (const [seed, k] of Object.entries(orRefs)) {
      const target = Object.values(slots).find((s) => s.round === 0 && (s.seedA === +seed || s.seedB === +seed))!;
      (target as any)[`or${k}`] = true;
      // opening-round game feeds this slot
      const pool = k < 6 ? orAL : orAQ; // games 0-5: last at-large teams; 6-11: lowest automatic qualifiers
      const gi = k < 6 ? k : k - 6;
      const a = pool[gi * 2], b = pool[gi * 2 + 1];
      const key = `OR-${k}`;
      bracket[key] = { key, a, b, day: cal.opening[k % 2], round: -1, label: 'Opening round', region: reg, next: target.key, side: target.seedA === +seed ? 'a' : 'b', seedA: +seed, seedB: +seed };
      seeds.push({ id: a, seed: +seed, region: reg, auto: auto.includes(a), opening: true }, { id: b, seed: +seed, region: reg, auto: auto.includes(b), opening: true });
    }
    regionSlots.push(slots);
  });
  for (const s of regionSlots) Object.assign(bracket, s);
  // pods: each second-round game and the games that feed it go to one site, placed by protected seed (best first) nearest home
  const pods = Object.values(bracket).filter((s) => s.round === 1).map((s) => {
    const firsts = Object.values(bracket).filter((f) => f.round === 0 && f.next === s.key);
    const seed = Math.min(...firsts.flatMap((f) => [f.seedA ?? 16, f.seedB ?? 16]));
    const f = firsts.find((x) => x.seedA === seed || x.seedB === seed)!;
    const id = f.seedA === seed ? f.a! : f.b!;
    return { s, firsts, seed, id, col: REGIONS.indexOf(s.region!) };
  }).sort((a, b) => a.seed - b.seed || a.col - b.col);
  const used: Record<string, string[]> = {};
  for (const p of pods) {
    const ok = POD_SITES.filter((x) => (used[x.name] ?? []).length < 2 && !(used[x.name] ?? []).includes(p.s.region!));
    const site = (ok.length ? ok : POD_SITES.filter((x) => (used[x.name] ?? []).length < 2)).sort((a, b) => siteDist(w, p.id, a) - siteDist(w, p.id, b))[0];
    (used[site.name] ??= []).push(p.s.region!);
    for (const sl of [p.s, ...p.firsts]) { sl.site = site.name; sl.day = roundDays[sl.round] + (site.late ? 1 : 0); }
  }
  for (const o of Object.values(bracket).filter((s) => s.round === -1)) {
    const tgt = bracket[o.next!];
    const pod = POD_SITES.find((x) => x.name === tgt.site)!;
    const site = [...OPENING_SITES].sort((a, b) => Math.hypot(a.lat - pod.lat, a.lon - pod.lon) - Math.hypot(b.lat - pod.lat, b.lon - pod.lon))[0];
    o.site = site.name;
  }
  bracket['F4-0'] = { key: 'F4-0', day: roundDays[4], round: 4, label: 'Final Four', next: 'CH', side: 'a', site: 'Ford Field, Detroit' };
  bracket['F4-1'] = { key: 'F4-1', day: roundDays[4], round: 4, label: 'Final Four', next: 'CH', side: 'b', site: 'Ford Field, Detroit' };
  bracket['CH'] = { key: 'CH', day: roundDays[5], round: 5, label: 'National championship', site: 'Ford Field, Detroit' };
  // fix seeds carried from opening round: winners take the slot's seed
  w.post.field = { seeds, lastFour: alS.slice(-4), firstOut };
  w.post.bracket = bracket;
  w.phase = 'postseason';
  const me = seeds.find((s) => s.id === w.user.schoolId);
  const myOpen = Object.values(bracket).find((s) => s.round === -1 && (s.a === w.user.schoolId || s.b === w.user.schoolId));
  const myPod = myOpen ? bracket[myOpen.next!] : Object.values(bracket).find((s) => s.round === 0 && (s.a === w.user.schoolId || s.b === w.user.schoolId));
  news(w, `Selection Sunday: the 76-team field is set. ${w.schools[seeds.find((s) => s.seed === 1)!.id].name} is the No. 1 overall seed.`);
  inbox(w, 'NCAA', me ? `You're in: No. ${me.seed} seed, ${me.region}` : 'Left out of the field', me ? `${w.schools[w.user.schoolId].name} is the No. ${me.seed} seed in the ${me.region} region${myOpen ? ` and plays in the Opening Round at ${myOpen.site}` : ''}. ${myPod ? `First and second rounds: ${myPod.site}.` : ''}` : `${w.schools[w.user.schoolId].name} did not make the NCAA tournament.${firstOut.includes(w.user.schoolId) ? ' You were among the first four out.' : ''}`);
}
function tickHoopsBracket(w: SportWorld): boolean {
  const b = w.post.bracket!; if (!b) return false;
  const changed = tickSlots(w, b, 'ncaa', (s) => {
    const better = (s.seedA ?? 16) <= (s.seedB ?? 16) ? s.a! : s.b!;
    return { home: better, away: better === s.a ? s.b! : s.a!, neutral: true, site: s.site ?? 'Neutral site' };
  });
  const ch = b.CH;
  if (ch.winner && !w.post.champion) {
    w.post.champion = ch.winner; w.post.runnerUp = ch.winner === ch.a ? ch.b : ch.a;
    w.post.final4 = [b['F4-0'].a, b['F4-0'].b, b['F4-1'].a, b['F4-1'].b].filter(Boolean) as string[];
    crown(w);
  }
  return changed;
}

// ---------------------------------------------------------------- baseball: regionals, supers, Omaha
const SUPER_PAIRS = [[0, 15], [7, 8], [4, 11], [3, 12], [2, 13], [5, 10], [6, 9], [1, 14]];
function selectBase(w: SportWorld) {
  const cal = calendar('base', w.season) as any;
  const auto = Object.values(w.post.confChamps);
  const ranked = netRanks(w);
  const nAt = 64 - auto.length;
  const atLarge = ranked.filter((id) => !auto.includes(id)).slice(0, nAt);
  const firstOut = ranked.filter((id) => !auto.includes(id)).slice(nAt, nAt + 4);
  const field = [...auto, ...atLarge].sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  const nat = field.slice(0, 16), twos = field.slice(16, 32);
  let threes = field.slice(32, 48), fours = field.slice(48, 64);
  const regionals: NonNullable<typeof w.post.regionals> = [];
  nat.forEach((host, i) => {
    const two = twos[15 - i];
    const near = (pool: string[]) => pool.sort((a, b) => dist(w, host, a) - dist(w, host, b))[0];
    const three = near(threes); threes = threes.filter((x) => x !== three);
    const four = near(fours); fours = fours.filter((x) => x !== four);
    regionals.push({ host, teams: [host, two, three, four], de: { teams: [host, two, three, four], games: [], label: `${w.schools[host].city} Regional` }, site: w.schools[host].venue, days: cal.regional, nseed: i + 1 });
  });
  w.post.field = { seeds: field.map((id, i) => ({ id, seed: i < 16 ? 1 : i < 32 ? 2 : i < 48 ? 3 : 4, region: regionals.find((r) => r.teams.includes(id))!.de.label, auto: auto.includes(id) })), lastFour: atLarge.slice(-4), firstOut, nationalSeeds: nat };
  w.post.regionals = regionals;
  w.phase = 'postseason';
  const me = w.post.field.seeds.find((s) => s.id === w.user.schoolId);
  news(w, `Selection Monday: ${w.schools[nat[0]].name} is the No. 1 national seed. Sixteen regionals start Friday.`);
  const ns = nat.indexOf(w.user.schoolId);
  inbox(w, 'NCAA', me ? `In the field: ${me.region}` : 'Left out of the field', me ? `${w.schools[w.user.schoolId].name} is the No. ${me.seed} seed in the ${me.region}${ns >= 0 ? ` and the No. ${ns + 1} national seed: you host` : ''}.` : `${w.schools[w.user.schoolId].name} did not make the 64-team field.`);
}
/** Four-team double elimination. Returns true when it scheduled or decided something. */
function tickDE(w: SportWorld, de: DoubleElim, days: number[], kind: SGameKind, host: string | null, site: string): boolean {
  if (de.champion) return false;
  const G = de.games;
  for (const g of G) if (g.gameId && !g.winner) { const x = w.games[g.gameId]; if (x.status === 'final') { g.winner = x.result!.home > x.result!.away ? x.homeId : x.awayId; g.loser = g.winner === x.homeId ? x.awayId : x.homeId; } }
  if (G.some((g) => !g.winner && g.gameId)) return false;
  const [t1, t2, t3, t4] = de.teams;
  const add = (a: string, b: string, label: string) => G.push({ a, b, label });
  const n = G.length;
  if (!G.some((g) => !g.winner)) {
    if (n === 0) { add(t1, t4, 'Game 1'); add(t2, t3, 'Game 2'); }
    else if (n === 2) { add(G[0].winner!, G[1].winner!, 'Winners bracket'); add(G[0].loser!, G[1].loser!, 'Elimination game'); }
    else if (n === 4) add(G[2].loser!, G[3].winner!, 'Elimination game');
    else if (n === 5) add(G[2].winner!, G[4].winner!, 'Championship');
    else if (n === 6) { if (G[5].winner === G[2].winner) de.champion = G[5].winner; else add(G[5].a, G[5].b, 'Championship (if necessary)'); }
    else if (n === 7) de.champion = G[6].winner;
  }
  if (de.champion) return true;
  const roundIdx = ({ 2: 0, 4: 1, 5: 2, 6: 3, 7: 4 } as Record<number, number>)[G.length] ?? 0;
  const day = days[Math.min(roundIdx, days.length - 1)];
  let made = false;
  for (const g of G) if (!g.gameId && day <= w.day) {
    const home = host && (g.a === host || g.b === host) ? host : g.a;
    const x = addGame(w, w.season, w.day, home, home === g.a ? g.b : g.a, kind, { neutral: !host || (g.a !== host && g.b !== host), site, round: `${de.label}: ${g.label}` });
    g.gameId = x.id; made = true;
  }
  return made || G.length !== n;
}
function tickSeries(w: SportWorld, s: Series, kind: SGameKind, site: string): boolean {
  if (s.winner) return false;
  const last = s.games.length ? w.games[s.games[s.games.length - 1]] : null;
  if (last && last.status !== 'final') return false;
  // recount wins
  s.wins = { [s.a]: 0, [s.b]: 0 };
  for (const id of s.games) { const g = w.games[id]; if (g.status === 'final') { const win = g.result!.home > g.result!.away ? g.homeId : g.awayId; s.wins[win]++; } }
  const done = Object.entries(s.wins).find(([, v]) => v >= 2);
  if (done) { s.winner = done[0]; return true; }
  const day = s.days[Math.min(s.games.length, s.days.length - 1)];
  if (day > w.day) return false;
  const k = s.games.length;
  const home = kind === 'cws' ? (k % 2 ? s.b : s.a) : s.host;
  const g = addGame(w, w.season, w.day, home, home === s.a ? s.b : s.a, kind, { neutral: kind === 'cws', site, round: `${s.label}, game ${k + 1}` });
  s.games.push(g.id); return true;
}
function tickBase(w: SportWorld): boolean {
  const cal = calendar('base', w.season) as any;
  let changed = false;
  const P = w.post;
  for (const r of P.regionals ?? []) changed = tickDE(w, r.de, r.days, 'regional', r.host, r.site) || changed;
  if (P.regionals && !P.supers && P.regionals.every((r) => r.de.champion)) {
    P.supers = SUPER_PAIRS.map(([i, j]) => {
      const a = P.regionals![i].de.champion!, b = P.regionals![j].de.champion!;
      const nat = P.field!.nationalSeeds!;
      const sa = nat.indexOf(a), sb = nat.indexOf(b);
      const host = sa >= 0 && (sb < 0 || sa < sb) ? a : sb >= 0 ? b : power(w, a) >= power(w, b) ? a : b;
      return { a, b, host, wins: { [a]: 0, [b]: 0 }, games: [], days: cal.supers, label: `${w.schools[host].city} Super Regional` };
    });
    news(w, `Super regionals set: sixteen teams left, eight trips to Omaha up for grabs.`);
    changed = true;
  }
  for (const s of P.supers ?? []) changed = tickSeries(w, s, 'super', w.schools[s.host].venue) || changed;
  if (P.supers && !P.cws && P.supers.every((s) => s.winner)) {
    const ws = P.supers.map((s) => s.winner!);
    P.cws = { brackets: [{ de: { teams: ws.slice(0, 4), games: [], label: 'Omaha Bracket 1' }, days: cal.cws[0] }, { de: { teams: ws.slice(4, 8), games: [], label: 'Omaha Bracket 2' }, days: cal.cws[1] }] };
    news(w, `The Men's College World Series field is set: ${ws.map((id) => w.schools[id].name).join(', ')}.`, ws);
    changed = true;
  }
  if (P.cws) {
    for (const b of P.cws.brackets) changed = tickDE(w, b.de, b.days, 'cws', null, 'Charles Schwab Field Omaha') || changed;
    if (!P.cws.final && P.cws.brackets.every((b) => b.de.champion)) {
      const a = P.cws.brackets[0].de.champion!, b = P.cws.brackets[1].de.champion!;
      P.cws.final = { a, b, host: a, wins: { [a]: 0, [b]: 0 }, games: [], days: cal.cwsFinal, label: 'CWS Finals' };
      changed = true;
    }
    if (P.cws.final) {
      changed = tickSeries(w, P.cws.final, 'cws', 'Charles Schwab Field Omaha') || changed;
      if (P.cws.final.winner && !P.champion) {
        P.champion = P.cws.final.winner; P.runnerUp = P.champion === P.cws.final.a ? P.cws.final.b : P.cws.final.a;
        P.final4 = P.cws.brackets.flatMap((b) => b.de.teams);
        crown(w);
      }
    }
  }
  return changed;
}

function crown(w: SportWorld) {
  const c = w.post.champion!;
  news(w, `${w.schools[c].name} ${w.sport === 'hoops' ? 'wins the national championship!' : 'wins the Men\'s College World Series!'}`, [c]);
  if (c === w.user.schoolId) inbox(w, 'Athletic Director', 'NATIONAL CHAMPIONS', `You did it. ${w.schools[c].name} are national champions. Banner day.`);
  w.phase = 'offseason';
  refreshPoll(w);
}

// ---------------------------------------------------------------- the daily loop
function postTick(w: SportWorld): boolean {
  const cal = calendar(w.sport, w.season) as any;
  let changed = tickEvents(w);
  const regDone = !Object.values(w.games).some((g) => g.season === w.season && g.kind === 'regular' && g.status !== 'final');
  const firstCT = w.processed.ct || !regDone ? Infinity : Math.min(...Object.values(w.confs).filter((c) => confStandings(w, c.id).length >= 2).map((c) => ctPlan(w, c.id).start));
  if (w.phase === 'preseason' && w.day >= firstGameDay(w)) { w.phase = 'regular'; changed = true; }
  if ((w.phase === 'regular' || w.phase === 'preseason') && regDone && w.day >= firstCT - 1 && !w.processed.ct) { w.processed.ct = true; setupConfTournaments(w); changed = true; }
  if (w.phase === 'ctourn') changed = tickConfTournaments(w) || changed;
  if (w.phase === 'ctourn' && !w.processed.sel && (w.day > cal.selection || (w.day === cal.selection && Object.values(w.post.ctourn).every((c) => c.champion)))) {
    // any unfinished conference tournament: best remaining seed takes the bid
    for (const [cid, ct] of Object.entries(w.post.ctourn)) if (!ct.champion) { ct.champion = ct.teams[0]; w.post.confChamps[cid] = ct.teams[0]; }
    w.processed.sel = true;
    if (w.sport === 'hoops') selectHoops(w); else selectBase(w);
    changed = true;
  }
  if (w.phase === 'postseason') changed = (w.sport === 'hoops' ? tickHoopsBracket(w) : tickBase(w)) || changed;
  return changed;
}

export function gamesOn(w: SportWorld, day = w.day) { return Object.values(w.games).filter((g) => g.day === day && g.season === w.season); }
export function userGameToday(w: SportWorld): SGame | undefined {
  postTick(w);
  return gamesOn(w).find((g) => g.status === 'scheduled' && (g.homeId === w.user.schoolId || g.awayId === w.user.schoolId));
}

/** Play today. Stops (returning 'user') before the user's game unless simUser. */
export function runDay(w: SportWorld, simUser = false): 'user' | 'ok' {
  for (let wave = 0; wave < 8; wave++) {
    postTick(w);
    const todays = gamesOn(w).filter((g) => g.status === 'scheduled');
    if (!todays.length) break;
    const mine = todays.find((g) => g.homeId === w.user.schoolId || g.awayId === w.user.schoolId);
    for (const g of todays) if (g !== mine) simGame(w, g);
    if (mine) { if (!simUser) return 'user'; simGame(w, mine); }
  }
  postTick(w);
  // end of day
  for (const p of Object.values(w.players)) if (p.injury) { p.injury--; if (p.injury <= 0) delete p.injury; }
  w.day++;
  if (dow(w.day) === 1) weekly(w);
  return 'ok';
}

/** Advance until something needs the user: their game, the end of the week, or the next phase. */
export function advance(w: SportWorld, until: 'day' | 'week' | 'game' | 'phase', simUser = false): 'user' | 'ok' | 'offseason' {
  const startPhase = w.phase, start = w.day;
  for (let i = 0; i < 400; i++) {
    if (w.phase === 'offseason') return 'offseason';
    const r = runDay(w, simUser && i === 0 ? true : false);
    if (r === 'user') return 'user';
    if (until === 'day') return 'ok';
    if (until === 'week' && w.day - start >= 7) return 'ok';
    if (until === 'phase' && w.phase !== startPhase) return 'ok';
    if (until === 'game' && userGameToday(w)) return 'ok';
  }
  return 'ok';
}

// ---------------------------------------------------------------- weekly: polls, recruiting
function weekly(w: SportWorld) {
  if (w.phase === 'regular' || w.phase === 'ctourn') {
    const prev = rank(w, w.user.schoolId);
    refreshPoll(w);
    const now = rank(w, w.user.schoolId);
    if (now && (!prev || now < prev - 2)) news(w, `${w.schools[w.user.schoolId].name} ${prev ? `climbs to No. ${now}` : `enters the Top 25 at No. ${now}`}.`, [w.user.schoolId]);
  }
  recruitingWeek(w);
}

// ---------------------------------------------------------------- recruiting
export const ROSTER_SIZE = (s: SportId) => (s === 'hoops' ? HOOPS_TEMPLATE.length : BASE_TEMPLATE.length);
export function openSlots(w: SportWorld, id = w.user.schoolId) {
  const leaving = rosterOf(w, id).filter((p) => p.year >= 4).length;
  return Math.max(0, ROSTER_SIZE(w.sport) - rosterOf(w, id).length + leaving - w.programs[id].commits.length);
}
export function newRecruitPool(w: SportWorld) {
  const rng = rngOf(w);
  w.recruits = {};
  const n = w.sport === 'hoops' ? 320 : 480;
  const progs = Object.values(w.programs).sort((a, b) => b.prestige - a.prestige);
  for (let i = 0; i < n; i++) {
    const r = genRecruit(w.sport, rng);
    // the program most likely to land them, by stars vs prestige
    const band = progs.filter((p) => Math.abs(p.prestige - (r.stars * 18 - 5)) < 22 && p.id !== w.user.schoolId);
    r.rival = (band.length ? rng.pick(band) : rng.pick(progs)).id;
    r.interest = { [r.rival]: rng.int(5, 35) };
    w.recruits[r.id] = r;
  }
  w.rng = rng.state;
}
export function recruitFit(w: SportWorld, r: Recruit, id = w.user.schoolId) {
  const s = w.schools[id], pr = w.programs[id];
  const want = r.stars * 18 - 5; // the prestige a recruit of this level expects
  const prestige = clamp(1 - (want - pr.prestige) / 60, 0.25, 1.4);
  const home = s.state === r.state ? 1.25 : 1;
  const need = rosterOf(w, id).filter((p) => p.pos === r.pos && p.year < 4).length;
  const pt = need <= 1 ? 1.2 : need >= 3 ? 0.85 : 1;
  return prestige * home * pt;
}
export function weeklyPoints(w: SportWorld) { return 60 + w.coaches[w.user.coachId].recruiting; }
function recruitingWeek(w: SportWorld) {
  if (w.phase === 'offseason') return;
  const rng = rngOf(w);
  const me = w.user.schoolId;
  const board = w.user.board.filter((id) => w.recruits[id] && !w.recruits[id].committed);
  w.user.board = board;
  const pts = weeklyPoints(w);
  for (const id of board) {
    const r = w.recruits[id];
    const gain = (pts / Math.max(3, board.length)) * 0.55 * recruitFit(w, r) * (r.offered ? 1.3 : 0.8);
    r.interest[me] = (r.interest[me] ?? 0) + gain;
  }
  for (const r of Object.values(w.recruits)) {
    if (r.committed) continue;
    const rv = r.rival!;
    r.interest[rv] = (r.interest[rv] ?? 0) + rng.float(3, 9) * (0.7 + w.programs[rv].prestige / 120);
    const mine = r.interest[me] ?? 0, theirs = r.interest[rv];
    if (mine >= 100 && mine >= theirs && openSlots(w) > 0 && r.offered) {
      r.committed = me; w.programs[me].commits.push(r.id);
      news(w, `${r.stars}-star ${r.pos} ${r.first} ${r.last} commits to ${w.schools[me].name}!`, [me]);
      inbox(w, 'Recruiting coordinator', `Commitment: ${r.first} ${r.last}`, `${r.stars}-star ${r.pos} from ${r.state} is coming to ${w.schools[me].name}.`);
    } else if (theirs >= 100 && theirs > mine) {
      r.committed = rv;
      if (board.includes(r.id)) inbox(w, 'Recruiting coordinator', `Lost: ${r.first} ${r.last}`, `${r.first} ${r.last} committed to ${w.schools[rv].name}.`);
    }
  }
  w.rng = rng.state;
}
export function visitRecruit(w: SportWorld, id: string): string {
  const r = w.recruits[id]; if (!r || r.committed) return 'Not available.';
  if (r.visited) return 'Already visited.';
  if ((w.counters[`visits-${w.season}`] ?? 0) >= 8) return 'You have used all 8 official visits this season.';
  w.counters[`visits-${w.season}`] = (w.counters[`visits-${w.season}`] ?? 0) + 1;
  r.visited = true; r.interest[w.user.schoolId] = (r.interest[w.user.schoolId] ?? 0) + 25 * recruitFit(w, r);
  return `${r.first} ${r.last} took an official visit. Interest +${Math.round(25 * recruitFit(w, r))}.`;
}

// ---------------------------------------------------------------- offseason
export function seasonSummary(w: SportWorld, id = w.user.schoolId) {
  const t = w.table[id] ?? blankRec();
  let post: string | undefined;
  if (w.sport === 'hoops' && w.post.bracket) {
    const inField = w.post.field?.seeds.some((s) => s.id === id);
    if (inField) {
      const lost = Object.values(w.post.bracket).filter((s) => s.winner && (s.a === id || s.b === id) && s.winner !== id)[0];
      const names: Record<number, string> = { [-1]: 'Opening round', 0: 'First round', 1: 'Second round', 2: 'Sweet 16', 3: 'Elite Eight', 4: 'Final Four', 5: 'Runner-up' };
      post = w.post.champion === id ? 'National champion' : lost ? names[lost.round] : 'NCAA tournament';
    }
  } else if (w.sport === 'base' && w.post.field) {
    if (w.post.champion === id) post = 'National champion';
    else if (w.post.runnerUp === id) post = 'CWS runner-up';
    else if (w.post.final4?.includes(id)) post = "Men's College World Series";
    else if (w.post.supers?.some((s) => s.a === id || s.b === id)) post = 'Super regional';
    else if (w.post.field.seeds.some((s) => s.id === id)) post = 'Regional';
  }
  return { w: t.w, l: t.l, cw: t.cw, cl: t.cl, post };
}
function postLevel(post?: string) { return !post ? 0 : /champion/.test(post) && !/runner/i.test(post) ? 7 : /Runner|runner/.test(post) ? 6 : /Final Four|College World/.test(post) ? 5 : /Elite|Super/.test(post) ? 4 : /Sweet/.test(post) ? 3.5 : /Second/.test(post) ? 3 : 2; }

export function startNextSeason(w: SportWorld): string[] {
  const rng = rngOf(w), notes: string[] = [];
  const me = w.user.schoolId;
  // archive
  const mine = seasonSummary(w, me);
  w.archive.push({ season: w.season, champion: w.post.champion ?? null, runnerUp: w.post.runnerUp ?? null, final4: w.post.final4 ?? [], user: { w: mine.w, l: mine.l, post: mine.post }, top25: [...w.rankings.top25] });
  for (const pr of Object.values(w.programs)) {
    const s = seasonSummary(w, pr.id);
    pr.history.push({ season: w.season, w: s.w, l: s.l, cw: s.cw, cl: s.cl, post: s.post, rank: rank(w, pr.id) ?? undefined });
    // prestige drift toward results
    const target = clamp((s.w / Math.max(1, s.w + s.l)) * 80 + postLevel(s.post) * 5, 5, 99);
    pr.prestige = clamp(Math.round(pr.prestige * 0.9 + target * 0.1), 5, 99);
    w.schools[pr.id].prestige = pr.prestige;
  }
  // board review
  const exp = expectation(w);
  const pct = mine.w / Math.max(1, mine.w + mine.l);
  const met = exp.level === 3 ? postLevel(mine.post) >= 3.5 : exp.level === 2 ? !!mine.post : exp.level === 1 ? pct > 0.5 : pct >= 0.4;
  w.user.security = clamp(w.user.security + (met ? 15 : -25) + (postLevel(mine.post) >= 5 ? 15 : 0), 0, 100);
  notes.push(met ? `The board is pleased: you met the goal (${exp.goal}).` : `You missed the board's goal (${exp.goal}). Job security: ${w.user.security}.`);
  const coach = w.coaches[w.user.coachId];
  coach.history.push(`${w.season}: ${w.schools[me].name} ${mine.w}-${mine.l}${mine.post ? `, ${mine.post}` : ''}`);
  // offers for a coach who won (or a soft landing after a firing)
  w.user.offers = [];
  const fired = w.user.security <= 0;
  if (fired) notes.push(`${w.schools[me].name} has fired you. Pick one of the offers to keep coaching.`);
  if (met || fired) {
    const myP = w.programs[me].prestige;
    const pool = Object.values(w.programs).filter((p) => p.id !== me && (fired ? p.prestige < myP && p.prestige > myP - 30 : p.prestige > myP + 3 && p.prestige < myP + 25 + postLevel(mine.post) * 3));
    const picks = rng.shuffle(pool).slice(0, fired ? 3 : postLevel(mine.post) >= 3 ? 2 : 1);
    if (fired && !picks.length) picks.push(...Object.values(w.programs).filter((p) => p.id !== me).sort((a, b) => a.prestige - b.prestige).slice(0, 3));
    for (const p of picks) w.user.offers.push({ schoolId: p.id, until: 0, salary: Math.round(300 + p.prestige * 30) * 1000 });
    if (w.user.offers.length && !fired) notes.push(`Job offers: ${w.user.offers.map((o) => w.schools[o.schoolId].name).join(', ')}.`);
  }
  // departures, development, classes
  for (const pr of Object.values(w.programs)) {
    const devC = w.coaches[pr.coachId]?.development ?? 55;
    const keep: string[] = [];
    for (const pid of pr.roster) {
      const p = w.players[pid]; if (!p) continue;
      const o = ovrOf(w.sport, p);
      const pro = w.sport === 'hoops' ? o >= 76 && p.year >= 1 && rng.chance(0.25 + (o - 76) * 0.08) : o >= 72 && p.year === 3 && rng.chance(0.35 + (o - 72) * 0.06);
      if (p.year >= 4 || pro) {
        p.career.push({ season: w.season, schoolId: pr.id, stats: p.stats });
        if (pr.id === me) notes.push(`${p.first} ${p.last} (${p.pos}) ${p.year >= 4 && !pro ? 'graduates' : w.sport === 'hoops' ? 'declares for the NBA draft' : 'signs after the MLB draft'}.`);
        delete w.players[pid]; continue;
      }
      p.career.push({ season: w.season, schoolId: pr.id, stats: p.stats });
      p.stats = {};
      develop(w, p, devC, rng);
      p.year++;
      keep.push(pid);
    }
    pr.roster = keep;
  }
  // signing: committed pool recruits join; everyone else in the pool goes to AI programs
  const progByPrestige = Object.values(w.programs).sort((a, b) => b.prestige - a.prestige);
  for (const r of Object.values(w.recruits).sort((a, b) => b.stars - a.stars || b.pot - a.pot)) {
    let to = r.committed;
    if (!to || !w.programs[to] || (to !== me && w.programs[to].roster.length >= ROSTER_SIZE(w.sport))) {
      to = progByPrestige.find((p) => p.id !== me && p.roster.length < ROSTER_SIZE(w.sport) && Math.abs(p.prestige - (r.stars * 18 - 5)) < 25 + rng.int(0, 20))?.id ?? null;
    }
    if (!to) continue;
    const p: SPlayer = { id: newId('p', rng), first: r.first, last: r.last, pos: r.pos, year: 1, r: r.r, pot: r.pot, schoolId: to, stars: r.stars, state: r.state, stats: {}, career: [], history: [`Signed with ${w.schools[to].name} (${r.stars}-star)`], bats: r.bats, throws: r.throws, height: r.height };
    w.players[p.id] = p; w.programs[to].roster.push(p.id);
  }
  // walk-ons and lower-rated signees fill every roster
  for (const pr of Object.values(w.programs)) {
    pr.commits = [];
    const tpl = w.sport === 'hoops' ? HOOPS_TEMPLATE : BASE_TEMPLATE;
    const have: Record<string, number> = {};
    for (const p of rosterOf(w, pr.id)) have[p.pos] = (have[p.pos] ?? 0) + 1;
    const need: Record<string, number> = {};
    for (const pos of tpl) need[pos] = (need[pos] ?? 0) + 1;
    for (const pos of tpl) {
      if (pr.roster.length >= tpl.length) break;
      if ((have[pos] ?? 0) >= need[pos]) continue;
      const p = genPlayer(w.sport, pos, Math.max(5, pr.prestige - 12), 1, pr.id, rng);
      w.players[p.id] = p; pr.roster.push(p.id); have[pos] = (have[pos] ?? 0) + 1;
    }
    // lineups: drop departed ids
    if (pr.hoops) { pr.hoops.starters = pr.hoops.starters.filter((x) => pr.roster.includes(x)); pr.hoops.rotation = pr.hoops.rotation.filter((x) => pr.roster.includes(x)); }
    if (pr.base) { const ok = (x: string) => pr.roster.includes(x); pr.base.order = pr.base.order.filter(ok); pr.base.rotation = pr.base.rotation.filter(ok); pr.base.bullpen = pr.base.bullpen.filter(ok); if (pr.base.closer && !ok(pr.base.closer)) pr.base.closer = null; for (const [k, v] of Object.entries(pr.base.field)) if (!ok(v)) delete pr.base.field[k]; }
  }
  // new season
  w.season++;
  const cal = calendar(w.sport, w.season);
  w.day = cal.preseason; w.phase = 'preseason';
  w.post = { confChamps: {}, ctourn: {} }; w.processed = {}; w.user.board = [];
  for (const k of Object.keys(w.counters)) if (k.startsWith('mw-') || k.startsWith('ps-')) delete w.counters[k];
  // drop last season's games and boxes except the user's (kept for history)
  for (const [id, g] of Object.entries(w.games)) if (g.season < w.season && g.homeId !== me && g.awayId !== me) delete w.games[id];
  for (const p of Object.values(w.programs)) p.elo = 1500 + (p.elo - 1500) * 0.55 + (p.prestige - 50) * 3;
  w.rng = rng.state;
  buildSchedule(w);
  refreshPoll(w, true);
  newRecruitPool(w);
  inbox(w, 'Athletic Director', `${w.season} season preview`, `${notes.join(' ')} ${expectationText(w)}`);
  return notes;
}
function develop(w: SportWorld, p: SPlayer, devC: number, rng: Rng) {
  const o = ovrOf(w.sport, p), gap = Math.max(0, p.pot - o);
  const gain = gap * clamp(0.35 + (devC - 55) / 150 + rng.normal(0, 0.12), 0.1, 0.8);
  for (const k of Object.keys(p.r)) { if (p.r[k] > 0) p.r[k] = clamp(Math.round(p.r[k] + gain * rng.float(0.6, 1.4)), 15, 99); }
  p.history.push(`${w.season}: ${o} → ${ovrOf(w.sport, p)}`);
}
export function acceptOffer(w: SportWorld, schoolId: string) {
  const old = w.user.schoolId; if (!w.programs[schoolId]) return;
  const me = w.coaches[w.user.coachId];
  const other = w.coaches[w.programs[schoolId].coachId];
  if (other) { other.schoolId = old; w.programs[old].coachId = other.id; }
  w.programs[schoolId].coachId = me.id; me.schoolId = schoolId; w.user.schoolId = schoolId;
  w.user.security = 60; w.user.offers = []; w.user.board = [];
  for (const r of Object.values(w.recruits)) if (r.committed === old) r.committed = null;
  news(w, `${me.first} ${me.last} takes the ${w.schools[schoolId].name} job.`, [schoolId, old]);
  inbox(w, 'Athletic Director', `Welcome to ${w.schools[schoolId].name}`, expectationText(w));
}

// ---------------------------------------------------------------- views
export function standingsFor(w: SportWorld, conf: string) { return confStandings(w, conf).map((id) => ({ id, ...w.table[id] })); }
export function userSchedule(w: SportWorld) { return Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === w.user.schoolId || g.awayId === w.user.schoolId)).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id)); }
export function nextUserGame(w: SportWorld) { return userSchedule(w).find((g) => g.status === 'scheduled'); }
export function leaders(w: SportWorld, stat: (p: SPlayer) => number, filter: (p: SPlayer) => boolean = () => true, n = 10) {
  return Object.values(w.players).filter((p) => p.schoolId && filter(p)).map((p) => ({ p, v: stat(p) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => b.v - a.v).slice(0, n);
}
export function teamOvr(w: SportWorld, id: string) {
  const ps = rosterOf(w, id).map((p) => ovrOf(w.sport, p)).sort((a, b) => b - a);
  const top = ps.slice(0, w.sport === 'hoops' ? 8 : 18);
  return Math.round(top.reduce((a, x) => a + x, 0) / Math.max(1, top.length));
}
export function isSportWorld(x: any): x is SportWorld { return !!x && x.kind === 'sport'; }
export type { SProgram };
