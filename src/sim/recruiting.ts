// One national prospect pool shared by every program. AI and user act through the same functions
// and the same constraints (offers, visits, class limits, admissions, compensation authority).
import type { Pos, Prospect, WorldState, SchoolInfo } from './types';
import { Rng, clamp } from './rng';
import { genRatings, overall } from './players';
import { firstName, lastName, hometownFor, STATE_TALENT, HS_SUFFIX } from './names';
import { nextId, ROSTER_TEMPLATE, rosterTarget, tierOf, DATA } from './world';
import { STARTERS } from './engine/context';
import { OFF_POS, unitOfPos } from './types';
import { addNews, sendInbox } from './news';
import { rulesetFor } from './season';

const POS_LIST = Object.keys(ROSTER_TEMPLATE) as Pos[];
export const STATE_LL: Record<string, [number, number]> = {};
for (const s of DATA.schools) if (!STATE_LL[s.state]) STATE_LL[s.state] = [s.lat, s.lon];

export function milesBetween(a: [number, number], b: [number, number]) {
  const dx = (a[0] - b[0]) * 69, dy = (a[1] - b[1]) * 54;
  return Math.sqrt(dx * dx + dy * dy);
}
export const trueOvr = (p: Prospect) => overall(p.r, p.pos);

export function generateClass(w: WorldState, classYear: number, rng: Rng) {
  const schools = Object.values(w.schools);
  const total = Math.round(schools.reduce((a, s) => a + (s.subdivision === 'FBS' ? 23 : 21), 0) * 1.3);
  const states = Object.keys(STATE_TALENT), wts = states.map((s) => STATE_TALENT[s]);
  const tmplTotal = Object.values(ROSTER_TEMPLATE).reduce((a, b) => a + b, 0);
  const list: Prospect[] = [];
  for (let i = 0; i < total; i++) {
    const pos = rng.weighted(POS_LIST, POS_LIST.map((p) => ROSTER_TEMPLATE[p] / tmplTotal));
    const state = rng.weighted(states, wts);
    const juco = rng.chance(0.05);
    const base = clamp(rng.normal(45, 8) + (juco ? 6 : 0), 25, 78);
    const r = genRatings(rng, pos, Math.round(base));
    const pot = Math.round(clamp(base + rng.normal(juco ? 9 : 17, 8), 35, 99));
    const pr: Prospect = {
      id: nextId(w, 'r'), first: firstName(rng), last: lastName(rng), pos, state, hometown: hometownFor(rng, state),
      hs: juco ? `${rng.pick(['Iowa Western', 'Hutchinson', 'East Mississippi', 'Butler', 'Garden City', 'Snow', 'Coffeyville'])} CC` : `${lastName(rng)} ${rng.pick(HS_SUFFIX)}`,
      stars: 2, r, pot, academics: Math.round(clamp(rng.normal(66, 15), 25, 99)), classYear, kind: juco ? 'JUCO' : 'HS',
      scout: {}, interest: {}, offers: [], visits: [], status: 'open', decisionDay: 0,
      prefs: { proximity: rng.float(0.2, 1), prestige: rng.float(0.3, 1), playingTime: rng.float(0.2, 1), academics: rng.float(0.05, 1), money: rng.float(0.1, 1), scheme: rng.float(0.1, 0.8), development: rng.float(0.2, 0.9) },
      promises: [], nilAsk: 0, generated: true, flips: 0,
    };
    list.push(pr);
  }
  // star ratings come from perceived (noisy) evaluation, not the hidden truth
  const perceived = list.map((p) => ({ p, v: overall(p.r, p.pos) * 0.65 + p.pot * 0.35 + rng.normal(0, 3.5) }));
  perceived.sort((a, b) => b.v - a.v);
  perceived.forEach(({ p }, i) => {
    p.stars = i < 32 ? 5 : i < 380 ? 4 : i < 2600 ? 3 : 2;
    p.nilAsk = p.stars === 5 ? 900_000 : p.stars === 4 ? 250_000 : p.stars === 3 ? 40_000 : 0;
  });
  const r = rulesetFor(w);
  for (const p of list) {
    const start = w.day + 7, end = r.recruiting.nationalSigningDay;
    p.decisionDay = Math.round(start + (end - start) * clamp(rng.normal(p.stars >= 4 ? 0.6 : 0.45, 0.25), 0.05, 1));
    w.prospects[p.id] = p;
  }
}

// deterministic per (prospect, school) evaluation noise via a cheap integer hash (stable across saves)
function noiseFor(pid: string, sid: string) {
  let h = 2166136261;
  const s = pid + '|' + sid;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const u1 = ((h >>> 0) % 10007 + 1) / 10008, u2 = (((h >>> 8) ^ (h << 3)) >>> 0) % 9973 / 9973;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
export function scoutEst(w: WorldState, p: Prospect, schoolId: string): { est: number; acc: number } {
  const sc = p.scout[schoolId];
  const acc = sc?.acc ?? 15 + p.stars * 5;
  const est = Math.round(trueOvr(p) + noiseFor(p.id, schoolId) * (1 - acc / 100) * 11 + (p.stars - 3) * (1 - acc / 100) * 2);
  return { est, acc };
}

export function classLimit(w: WorldState, schoolId: string): number {
  const pr = w.programs[schoolId], s = w.schools[schoolId];
  const leaving = pr.roster.filter((id) => { const p = w.players[id]; return p && (p.eligUsed >= 3 || p.year >= 5); }).length;
  const space = rosterTarget(s) + 4 - (pr.roster.length - leaving);
  return clamp(space, 14, 32);
}

export function positionNeeds(w: WorldState, schoolId: string): Partial<Record<Pos, number>> {
  const pr = w.programs[schoolId];
  const s = w.schools[schoolId];
  const scale = rosterTarget(s) / Object.values(ROSTER_TEMPLATE).reduce((a, b) => a + b, 0);
  const needs: Partial<Record<Pos, number>> = {};
  for (const pos of POS_LIST) {
    const staying = pr.roster.filter((id) => { const p = w.players[id]; return p && p.pos === pos && p.eligUsed < 3 && p.year < 5; }).length;
    const want = Math.round(ROSTER_TEMPLATE[pos] * scale);
    needs[pos] = Math.max(0, want - staying);
  }
  return needs;
}

export function appeal(w: WorldState, p: Prospect, schoolId: string): number {
  const s = w.schools[schoolId], pr = w.programs[schoolId];
  const home = STATE_LL[p.state] ?? [38, -90];
  const miles = milesBetween(home, [s.lat, s.lon]);
  const prox = clamp(1 - miles / 1400, 0, 1);
  const prestige = clamp((pr.prestige * 0.75 + pr.momentum * 0.25) / 100, 0, 1);
  const est = trueOvr(p);
  const better = (pr.depth[p.pos] ?? []).slice(0, STARTERS[p.pos] + 1).filter((id) => { const q = w.players[id]; return q && overall(q.r, q.pos) > est + 8 && q.eligUsed < 3; }).length;
  const pt = clamp(1 - better / (STARTERS[p.pos] + 2), 0, 1);
  const acad = s.aid === 'need-based' ? (p.academics / 100) * (s.academic / 100) * 1.4 : 0.5 + (s.academic - 50) / 200;
  const dev = ((pr.facilities + (w.coaches[pr.staff.HC ?? '']?.attrs.teaching ?? 50)) / 2) / 100;
  const promise = p.promises.filter((x) => x.schoolId === schoolId).length * 0.15;
  const money = pr.finances.participatesRevShare ? clamp(pr.finances.athleteCompPool / 21_000_000, 0, 1) : 0;
  const v = p.prefs.proximity * prox + p.prefs.prestige * prestige * 1.5 + p.prefs.playingTime * pt + p.prefs.academics * acad + p.prefs.development * dev + p.prefs.money * money * (p.stars >= 4 ? 1.2 : 0.4) + promise;
  return clamp(v / 3.2, 0.05, 1.4);
}

/** Can this school realistically pursue the prospect? (talent tier filter — not a hard star lock) */
function inRange(w: WorldState, schoolId: string, p: Prospect): boolean {
  const s = w.schools[schoolId], pr = w.programs[schoolId];
  const t = tierOf(s);
  const level = t === 'power' ? pr.prestige : t === 'g5' ? pr.prestige * 0.6 : pr.prestige * 0.35;
  const need = { 5: 78, 4: 52, 3: 20, 2: 0 }[p.stars as 2 | 3 | 4 | 5];
  if (s.aid === 'need-based' && p.academics < 72) return false;
  return level + 18 >= need;
}

export function rebuildBoards(w: WorldState, rng: Rng, userSchool: string | null, userAuthority: { offense: boolean; defense: boolean }, only?: string) {
  const open = Object.values(w.prospects).filter((p) => p.status === 'open' || p.status === 'committed');
  const byPos = new Map<Pos, Prospect[]>();
  for (const p of open) { if (!byPos.has(p.pos)) byPos.set(p.pos, []); byPos.get(p.pos)!.push(p); }
  for (const pr of only ? [w.programs[only]] : Object.values(w.programs)) {
    const needs = positionNeeds(w, pr.id);
    pr.needs = needs;
    const keep = pr.board.filter((id) => { const p = w.prospects[id]; return p && (p.status === 'open' || (p.status === 'committed' && p.committedTo !== pr.id && rng.chance(0.3)) || p.committedTo === pr.id); });
    const board = new Set(keep);
    for (const pos of POS_LIST) {
      const n = needs[pos] ?? 0;
      if (!n) continue;
      if (pr.id === userSchool && ((unitOfPos(pos) === 'offense' && userAuthority.offense) || (unitOfPos(pos) === 'defense' && userAuthority.defense))) continue; // user's own board covers these
      const have = [...board].filter((id) => w.prospects[id]?.pos === pos).length;
      const wantN = n * 3 - have;
      if (wantN <= 0) continue;
      const cands = (byPos.get(pos) ?? []).filter((p) => p.status === 'open' && inRange(w, pr.id, p));
      // cheap pre-filter: nearest/most relevant ~60 before the full appeal evaluation
      const sl: [number, number] = [w.schools[pr.id].lat, w.schools[pr.id].lon];
      const keyed = cands.map((p) => ({ p, k: p.stars * 300 - milesBetween(STATE_LL[p.state] ?? sl, sl) + rng.next() * 150 }));
      keyed.sort((a, b) => b.k - a.k);
      const top = keyed.slice(0, 60).map((x) => x.p);
      const scored = top.map((p) => ({ p, sc: scoutEst(w, p, pr.id).est + appeal(w, p, pr.id) * 25 + rng.next() * 6 - (p.stars === 5 && pr.prestige < 80 ? 10 : 0) }));
      scored.sort((a, b) => b.sc - a.sc);
      for (const { p } of scored.slice(0, wantN)) board.add(p.id);
    }
    pr.board = [...board].slice(0, 110);
  }
}

export function recruitingWeek(w: WorldState, rng: Rng, userSchool: string | null) {
  const r = rulesetFor(w);
  const weekKey = `recruit:${w.season}:${w.day}`;
  if (w.processed[weekKey]) return;
  w.processed[weekKey] = true;
  recountCommits(w);
  for (const pr of Object.values(w.programs)) {
    const s = w.schools[pr.id];
    const staff = [pr.staff.HC, pr.staff.OC, pr.staff.DC, ...pr.staff.assistants].map((id) => (id ? w.coaches[id]?.attrs.recruiting ?? 45 : 40));
    const skill = staff.reduce((a, b) => a + b, 0) / staff.length;
    const budget = Math.log10(Math.max(10_000, pr.finances.recruitingBudget)) - 4; // ~0.9 .. 2.5
    const points = 30 + skill * 0.5 + budget * 12;
    const board = pr.board.map((id) => w.prospects[id]).filter((p) => p && p.status !== 'signed' && p.status !== 'enrolled');
    if (!board.length) continue;
    const per = points / Math.sqrt(board.length) / 2.2;
    const limit = classLimit(w, pr.id);
    const commits = pr.classCommits;
    for (const p of board) {
      if (p.status === 'committed' && p.committedTo !== pr.id && rng.chance(0.6)) continue;
      if (p.list && !p.list.includes(pr.id)) continue; // cut from his list
      const ap = appeal(w, p, pr.id);
      p.interest[pr.id] = clamp((p.interest[pr.id] ?? 0) + per * ap * rng.float(0.6, 1.4), 0, 100);
      // scouting improves with attention
      const sc = (p.scout[pr.id] ??= { acc: 15 + p.stars * 5, est: 0 });
      sc.acc = clamp(sc.acc + 1.5, 0, 95);
      // offers
      if (!p.offers.includes(pr.id) && p.interest[pr.id] > 22 && commits < limit) {
        const offered = pr.board.filter((id) => w.prospects[id]?.offers.includes(pr.id) && w.prospects[id].status !== 'signed').length;
        if (offered < limit * 2.2 && (pr.id !== userSchool || !userControls(w, p.pos) || w.user.autoRecruit)) makeOffer(w, p, pr.id);
      }
    }
    void s;
  }
  narrowLists(w, userSchool);
  // decisions
  for (const p of Object.values(w.prospects)) {
    if (p.status === 'open' && w.day >= p.decisionDay && p.offers.length) decide(w, p, rng);
    else if (p.status === 'committed' && p.committedTo) {
      // commitments soften unless the school keeps recruiting him (its weekly board points offset this)
      p.interest[p.committedTo] = clamp((p.interest[p.committedTo] ?? 0) - rng.float(1, 4), 0, 100);
      const cur = p.interest[p.committedTo];
      const rival = p.offers.filter((o) => o !== p.committedTo).sort((a, b) => (p.interest[b] ?? 0) - (p.interest[a] ?? 0))[0];
      if (rival && (p.interest[rival] ?? 0) > cur + 8 && rng.chance(0.15) && classLimit(w, rival) > commitsTo(w, rival)) {
        const from = p.committedTo;
        p.committedTo = rival; p.flips++; w.programs[from].classCommits--; w.programs[rival].classCommits++;
        addNews(w, 'recruiting', `${p.stars}★ ${p.pos} ${p.first} ${p.last} flips from ${w.schools[from].name} to ${w.schools[rival].name}.`, [from, rival], [p.id]);
      }
    }
  }
  void r;
}

export function userControls(w: WorldState, pos: Pos): boolean {
  const c = w.coaches[w.user.coachId];
  if (!c.job) return false;
  const u = unitOfPos(pos);
  return (u === 'offense' && c.job.authority.offenseRecruit) || (u === 'defense' && c.job.authority.defenseRecruit) || (u === 'special' && c.job.role === 'HC');
}

export const commitsTo = (w: WorldState, schoolId: string) => w.programs[schoolId].classCommits;
export function recountCommits(w: WorldState) {
  for (const pr of Object.values(w.programs)) pr.classCommits = 0;
  for (const p of Object.values(w.prospects)) {
    const sid = p.status === 'signed' ? p.signedWith : p.status === 'committed' ? p.committedTo : undefined;
    if (sid && w.programs[sid]) w.programs[sid].classCommits++;
  }
}

export function makeOffer(w: WorldState, p: Prospect, schoolId: string) {
  if (!p.offers.includes(schoolId)) p.offers.push(schoolId);
  p.interest[schoolId] = clamp((p.interest[schoolId] ?? 0) + 6, 0, 100);
}

function admitted(w: WorldState, p: Prospect, schoolId: string, rng: Rng): boolean {
  const s = w.schools[schoolId];
  if (s.aid !== 'need-based') return p.academics >= 35 || rng.chance(0.5);
  const pr = clamp((p.academics - 68) / 25, 0.03, 0.97);
  return rng.chance(pr);
}

/** As signing day nears, prospects narrow to a public Top 10, then Top 5, then Top 3. Schools that
 *  are cut stop gaining ground and fade; he only commits to a school on his list. */
export function narrowLists(w: WorldState, userSchool: string | null) {
  for (const p of Object.values(w.prospects)) {
    if (p.status !== 'open') continue;
    const left = p.decisionDay - w.day;
    const want = left <= 14 ? 3 : left <= 35 ? 5 : left <= 70 || p.offers.length >= 6 ? 10 : 0;
    if (!want || (p.listSize && p.listSize <= want)) continue;
    const pool = (p.list ?? Object.keys(p.interest)).filter((sid) => (p.interest[sid] ?? 0) > 4);
    if (pool.length <= want) continue;
    const score = (sid: string) => (p.interest[sid] ?? 0) + (p.offers.includes(sid) ? 12 : 0) + (p.visits.some((v) => v.schoolId === sid) ? 5 : 0);
    const list = pool.sort((a, b) => score(b) - score(a)).slice(0, want);
    const cut = (p.list ?? pool).filter((sid) => !list.includes(sid));
    p.list = list; p.listSize = want;
    for (const sid of cut) p.interest[sid] = (p.interest[sid] ?? 0) * 0.6;
    const names = list.map((sid) => w.schools[sid].abbr).join(', ');
    if (p.stars >= 4 || (userSchool && (list.includes(userSchool) || cut.includes(userSchool)) && w.user.board.includes(p.id)))
      addNews(w, 'recruiting', `${p.stars}★ ${p.pos} ${p.first} ${p.last} (${p.hometown}, ${p.state}) is down to a Top ${want}: ${names}.`, list, [p.id]);
    if (userSchool && cut.includes(userSchool) && w.user.board.includes(p.id))
      sendInbox(w, 'Recruiting staff', `${p.first} ${p.last} cut us`, `${p.stars}★ ${p.pos} ${p.first} ${p.last} released his Top ${want} (${names}) and we're not on it. Take him off the board and put the hours elsewhere.`, 'recruiting');
  }
}

function decide(w: WorldState, p: Prospect, rng: Rng) {
  const ranked = [...p.offers].filter((sid) => !p.list || p.list.includes(sid)).sort((a, b) => (p.interest[b] ?? 0) - (p.interest[a] ?? 0));
  for (const sid of ranked) {
    if (commitsTo(w, sid) >= classLimit(w, sid)) continue;
    const lead = (p.interest[sid] ?? 0) - (p.interest[ranked[1] ?? ''] ?? 0);
    if ((p.interest[sid] ?? 0) < 30 && w.day < rulesetFor(w).recruiting.nationalSigningDay - 3) { p.decisionDay = w.day + 7; return; }
    if (lead < 4 && rng.chance(0.5) && w.day < rulesetFor(w).recruiting.nationalSigningDay - 3) { p.decisionDay = w.day + 7; return; }
    if (!admitted(w, p, sid, rng)) {
      p.offers = p.offers.filter((o) => o !== sid);
      if (isUserSchool(w, sid) || p.stars >= 4) addNews(w, 'recruiting', `${p.first} ${p.last} (${p.pos}) was not admitted to ${w.schools[sid].name}; recruitment reopens.`, [sid], [p.id]);
      continue;
    }
    p.status = 'committed'; p.committedTo = sid; w.programs[sid].classCommits++;
    if (p.stars >= 4 || isUserSchool(w, sid)) addNews(w, 'recruiting', `${p.stars}★ ${p.pos} ${p.first} ${p.last} (${p.hometown}, ${p.state}) commits to ${w.schools[sid].name}.`, [sid], [p.id]);
    return;
  }
}
const isUserSchool = (w: WorldState, sid: string) => w.coaches[w.user.coachId]?.job?.schoolId === sid;

/** Signing day: committed prospects sign binding agreements. National day also resolves late decisions. */
export function signingDay(w: WorldState, rng: Rng, national: boolean) {
  const key = `signing:${w.season}:${national ? 'nsd' : 'early'}`;
  if (w.processed[key]) return;
  w.processed[key] = true;
  recountCommits(w);
  for (const p of Object.values(w.prospects)) {
    if (p.status === 'open' && national && p.offers.length) { p.decisionDay = w.day; decide(w, p, rng); if ((p.status as string) === 'open') { const any = p.offers.find((o) => commitsTo(w, o) < classLimit(w, o)); if (any) { p.status = 'committed'; p.committedTo = any; w.programs[any].classCommits++; } } }
    if (p.status === 'committed' && p.committedTo && (national || rng.chance(0.85))) {
      p.status = 'signed'; p.signedWith = p.committedTo;
      // compensation promised to a recruit becomes a commitment on signing (handled by finance)
    }
  }
  addNews(w, 'recruiting', `${national ? 'National' : 'Early'} signing day: ${Object.values(w.prospects).filter((p) => p.status === 'signed').length} prospects have signed nationwide.`, [], []);
}

export function classSummary(w: WorldState, schoolId: string) {
  const ps = Object.values(w.prospects).filter((p) => p.committedTo === schoolId || p.signedWith === schoolId);
  const pts = ps.reduce((a, p) => a + ({ 5: 100, 4: 60, 3: 25, 2: 8 } as any)[p.stars], 0);
  return { count: ps.length, points: pts, five: ps.filter((p) => p.stars === 5).length, four: ps.filter((p) => p.stars === 4).length, three: ps.filter((p) => p.stars === 3).length };
}
export function classRankings(w: WorldState): { id: string; points: number; count: number }[] {
  return Object.keys(w.schools).map((id) => ({ id, ...classSummary(w, id) })).sort((a, b) => b.points - a.points);
}
export { OFF_POS };
export type { SchoolInfo };
