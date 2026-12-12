// World creation: bundled real-school dataset + generated rosters and staffs (flagged generated).
import data from '../data/schools2026.json';
import { RULESET_2026, dayOf } from '../data/ruleset2026';
import type { Authority, Coach, Conference, PracticePlan, Pos, Program, Role, SchoolInfo, WorldState, Player } from './types';
import { Rng, clamp, seedRng } from './rng';
import { makePlayer, ovr, getPidCounter, setPidCounter } from './players';
import { firstName, lastName } from './names';
import { OFF_SCHEMES, DEF_SCHEMES } from './engine/playbook';

export const DATA = data as unknown as { manifest: any; conferences: Conference[]; schools: SchoolInfo[] };
export const SAVE_VERSION = 3;
export const POWER = ['sec', 'b1g', 'big12', 'acc'];

export const ROSTER_TEMPLATE: Record<Pos, number> = { QB: 5, RB: 6, WR: 12, TE: 5, OL: 17, DL: 14, LB: 10, CB: 10, S: 8, K: 2, P: 2 };
export const rosterTarget = (s: SchoolInfo) => (s.subdivision === 'FBS' ? 91 : s.aid === 'scholarship' ? 88 : 84);

export function nextId(w: WorldState, prefix: string) { w.counters[prefix] = (w.counters[prefix] ?? 0) + 1; return `${prefix}${w.counters[prefix].toString(36)}`; }

export function tierOf(s: SchoolInfo): 'power' | 'g5' | 'fcs' {
  if (s.subdivision === 'FCS') return 'fcs';
  return POWER.includes(s.conference) || s.id === 'notre-dame' ? 'power' : 'g5';
}

/** School talent baseline (center of roster rating distribution). Simulation estimate. */
export function talentBase(s: SchoolInfo, prestige = s.prestige) {
  const t = tierOf(s);
  if (t === 'power') return 52 + prestige * 0.2;
  if (t === 'g5') return 47 + prestige * 0.2;
  return 39 + prestige * 0.25;
}

export const defaultPlan = (unit: 'offense' | 'defense'): PracticePlan => ({
  intensity: 3, alloc: { install: 20, position: 25, conditioning: 15, film: 15, situational: 15, recovery: 10 },
  emphasis: unit === 'offense' ? ['ball_security'] : ['tackling'],
});

export function authorityFor(role: Role, sub: 'FBS' | 'FCS'): Authority {
  const base: Authority = { callOffense: false, callDefense: false, offenseRecruit: false, defenseRecruit: false, specialTeams: false, gameManagement: false, budget: false, staffHiring: false, unitAllocation: 0 };
  if (role === 'HC') return { ...base, callOffense: true, callDefense: true, offenseRecruit: true, defenseRecruit: true, specialTeams: true, gameManagement: true, budget: true, staffHiring: true, unitAllocation: 1 };
  if (role === 'OC') return { ...base, callOffense: true, offenseRecruit: true, unitAllocation: sub === 'FBS' ? 0.4 : 0.45 };
  if (role === 'DC') return { ...base, callDefense: true, defenseRecruit: true, unitAllocation: sub === 'FBS' ? 0.35 : 0.4 };
  if (role === 'ST') return { ...base, specialTeams: true, unitAllocation: 0.03 };
  return base;
}

export function salaryFor(role: Role, s: SchoolInfo, prestige: number, rep = 50): number {
  const t = tierOf(s);
  const hcBase = t === 'power' ? 3_500_000 + prestige * 70_000 : t === 'g5' ? 700_000 + prestige * 12_000 : s.aid === 'scholarship' ? 180_000 + prestige * 3_500 : 160_000 + prestige * 3_000;
  const mult = role === 'HC' ? 1 : role === 'OC' || role === 'DC' ? (t === 'power' ? 0.22 : 0.3) : role === 'ST' ? 0.12 : 0.08;
  return Math.round((hcBase * mult * (0.85 + rep / 330)) / 5000) * 5000;
}

export function makeCoach(w: WorldState, rng: Rng, opts: { level: number; homeState: string; offScheme?: string; defScheme?: string; age?: number }): Coach {
  const L = opts.level;
  const a = () => Math.round(clamp(rng.normal(L, 9), 20, 99));
  const offKeys = Object.keys(OFF_SCHEMES), defKeys = Object.keys(DEF_SCHEMES);
  const c: Coach = {
    id: nextId(w, 'c'), first: firstName(rng), last: lastName(rng), age: opts.age ?? rng.int(32, 64), generated: true,
    homeState: opts.homeState,
    offScheme: opts.offScheme ?? rng.weighted(offKeys, offKeys.map((k) => ({ spread: 30, pro: 18, airraid: 10, power: 12, option: 2, multiple: 22 } as any)[k])),
    defScheme: opts.defScheme ?? rng.weighted(defKeys, defKeys.map((k) => ({ '43': 22, '34': 18, '425': 30, '335': 10, multiple: 20 } as any)[k])),
    attrs: { tactics: a(), teaching: a(), scouting: a(), recruiting: a(), leadership: a(), adaptability: a(), staffMgmt: a() },
    reputation: Math.round(clamp(L + rng.normal(0, 8), 10, 99)), ambition: rng.int(20, 95), loyalty: rng.int(20, 90),
    job: null, history: [], awards: [], security: 70, securityNotes: [], relationships: {},
  };
  w.coaches[c.id] = c;
  return c;
}

export function hire(w: WorldState, coachId: string, schoolId: string, role: Role, years = 4) {
  const c = w.coaches[coachId], s = w.schools[schoolId], pr = w.programs[schoolId];
  c.job = { schoolId, role, salary: salaryFor(role, s, pr.prestige, c.reputation), years, startSeason: w.season, buyout: 0, authority: authorityFor(role, s.subdivision) };
  c.job.buyout = Math.round(c.job.salary * Math.min(years, 3) * (role === 'HC' ? 0.6 : 0.3));
  c.security = 70; c.securityNotes = [`Hired as ${role} in ${w.season}.`];
  if (role === 'HC') pr.staff.HC = coachId;
  else if (role === 'OC') { pr.staff.OC = coachId; }
  else if (role === 'DC') { pr.staff.DC = coachId; }
  else if (role === 'ST') pr.staff.ST = coachId;
  else pr.staff.assistants.push(coachId);
}

export function releaseCoach(w: WorldState, coachId: string, note: string) {
  const c = w.coaches[coachId];
  if (!c?.job) return;
  const pr = w.programs[c.job.schoolId];
  const r = c.job.role;
  if (r === 'HC' && pr.staff.HC === coachId) pr.staff.HC = null;
  if (r === 'OC' && pr.staff.OC === coachId) pr.staff.OC = null;
  if (r === 'DC' && pr.staff.DC === coachId) pr.staff.DC = null;
  if (r === 'ST' && pr.staff.ST === coachId) pr.staff.ST = null;
  pr.staff.assistants = pr.staff.assistants.filter((x) => x !== coachId);
  c.securityNotes = [note];
  c.job = null;
}

export function autoDepth(w: WorldState, schoolId: string, onlyUnits?: ('offense' | 'defense' | 'special')[]) {
  const pr = w.programs[schoolId];
  const byPos: Partial<Record<Pos, Player[]>> = {};
  for (const id of pr.roster) { const p = w.players[id]; if (!p) continue; (byPos[p.pos] ??= []).push(p); }
  for (const pos of Object.keys(ROSTER_TEMPLATE) as Pos[]) {
    const unit = ['QB', 'RB', 'WR', 'TE', 'OL'].includes(pos) ? 'offense' : ['DL', 'LB', 'CB', 'S'].includes(pos) ? 'defense' : 'special';
    if (onlyUnits && !onlyUnits.includes(unit as any)) {
      // keep existing order but drop departed players and append newcomers
      const cur = (pr.depth[pos] ?? []).filter((id) => w.players[id]?.schoolId === schoolId);
      const add = (byPos[pos] ?? []).filter((p) => !cur.includes(p.id)).sort((a, b) => ovr(b) - ovr(a)).map((p) => p.id);
      pr.depth[pos] = [...cur, ...add];
      continue;
    }
    pr.depth[pos] = (byPos[pos] ?? []).sort((a, b) => ovr(b) - ovr(a) || b.eligUsed - a.eligUsed).map((p) => p.id);
  }
}

export interface NewCareerOpts {
  seed: string; mode: 'open' | 'earned'; difficulty: 'relaxed' | 'normal' | 'hot-seat';
  coach: { first: string; last: string; age: number; homeState: string; offScheme: string; defScheme: string; background: 'offense' | 'defense' | 'recruiter' | 'teacher'; };
  schoolId: string; role: 'HC' | 'OC' | 'DC';
}

export function createWorld(opts: NewCareerOpts): WorldState {
  const rng = new Rng(seedRng(opts.seed));
  setPidCounter(0);
  const w: WorldState = {
    version: SAVE_VERSION, rulesetId: RULESET_2026.id, dataVersion: DATA.manifest.dataVersion, seed: opts.seed, rng: rng.state,
    season: 2026, day: dayOf(2026, 8, 1), phase: 'preseason',
    schools: {}, conferences: {}, programs: {}, players: {}, coaches: {}, prospects: {}, promises: {}, games: {}, boxes: {},
    calendar: [], news: [], inbox: [],
    user: { coachId: '', mode: opts.mode, difficulty: opts.difficulty, callOffense: true, callDefense: true, autoPractice: false, detail: 'basic', board: [], recruitHours: 0, offers: [], supportRequests: 0, weeklyHoursUsed: 0, lastHoursReset: 0, recommendations: [] },
    rankings: { fbs: [], fcs: [], week: 0 }, archive: { seasons: [], departedPlayers: {} }, live: null,
    counters: {}, processed: {}, postseason: { bowls: [], confChamps: {} },
  };
  for (const c of DATA.conferences) w.conferences[c.id] = c;
  for (const s of DATA.schools) w.schools[s.id] = s;
  for (const s of DATA.schools) w.programs[s.id] = initProgram(w, rng, s);
  // user coach
  const bg = opts.coach.background;
  const uc = makeCoach(w, rng, { level: 55, homeState: opts.coach.homeState, offScheme: opts.coach.offScheme, defScheme: opts.coach.defScheme, age: opts.coach.age });
  Object.assign(uc, { first: opts.coach.first, last: opts.coach.last, generated: false, isUser: true, reputation: opts.role === 'HC' ? 45 : 38, ambition: 80, loyalty: 60 });
  uc.attrs = { tactics: 55, teaching: 55, scouting: 50, recruiting: 52, leadership: 52, adaptability: 52, staffMgmt: 48 };
  if (bg === 'offense' || bg === 'defense') uc.attrs.tactics += 10;
  if (bg === 'recruiter') { uc.attrs.recruiting += 12; uc.attrs.tactics -= 3; }
  if (bg === 'teacher') { uc.attrs.teaching += 12; uc.attrs.recruiting -= 3; }
  w.user.coachId = uc.id;
  placeUser(w, opts.schoolId, opts.role);
  w.rng = rng.state;
  w.counters.pid = getPidCounter();
  return w;
}

/** Put the user into a job, displacing the incumbent into the coaching pool. */
export function placeUser(w: WorldState, schoolId: string, role: 'HC' | 'OC' | 'DC') {
  const pr = w.programs[schoolId];
  const inc = pr.staff[role];
  if (inc) { releaseCoach(w, inc, 'Replaced'); }
  const uc = w.coaches[w.user.coachId];
  if (uc.job) releaseCoach(w, uc.id, 'Left for a new job');
  hire(w, uc.id, schoolId, role, role === 'HC' ? 5 : 3);
  if (role === 'OC') pr.offScheme = uc.offScheme;
  if (role === 'DC') pr.defScheme = uc.defScheme;
  if (role === 'HC') { pr.offScheme = pr.staff.OC ? w.coaches[pr.staff.OC].offScheme : uc.offScheme; pr.defScheme = pr.staff.DC ? w.coaches[pr.staff.DC].defScheme : uc.defScheme; }
  w.user.callOffense = role !== 'DC'; w.user.callDefense = role !== 'OC';
  if (role === 'HC') { w.user.callOffense = true; w.user.callDefense = false; }
  w.user.recruitHours = role === 'HC' ? 20 : 12;
  w.user.board = w.user.board.filter((id) => w.prospects[id]);
}

export function initProgram(w: WorldState, rng: Rng, s: SchoolInfo): Program {
  const tier = tierOf(s);
  const prestige = s.prestige;
  const cap = RULESET_2026.finance.revShareCapPerInstitution;
  const revShare = tier === 'power' ? 1 : tier === 'g5' ? clamp(0.25 + prestige / 200, 0.25, 0.7) : 0;
  const participates = revShare > 0 && s.aid === 'scholarship';
  const pr: Program = {
    id: s.id, roster: [], depth: {}, staff: { HC: null, OC: null, DC: null, ST: null, assistants: [] },
    offScheme: 'spread', defScheme: '425', prestige, momentum: 50,
    facilities: Math.round(clamp(prestige * 0.8 + rng.normal(10, 8), 10, 99)), fanSupport: Math.round(clamp(prestige * 0.7 + rng.normal(15, 10), 10, 99)), academics: s.academic,
    expectations: Math.round(clamp(prestige * 0.85 + 5, 20, 95)), patience: Math.round(clamp(70 - prestige * 0.3 + rng.normal(0, 10), 20, 90)),
    practice: { offense: defaultPlan('offense'), defense: defaultPlan('defense') },
    prep: { offense: { prep: 50, familiarity: 70, installed: 18, reports: [] }, defense: { prep: 50, familiarity: 70, installed: 18, reports: [] } },
    finances: {
      athleteCompPool: participates ? Math.round(cap * revShare) : 0, footballShare: participates ? (tier === 'power' ? 0.75 : 0.7) : 0,
      operating: tier === 'power' ? 30_000_000 + prestige * 300_000 : tier === 'g5' ? 8_000_000 + prestige * 80_000 : 2_000_000 + prestige * 30_000,
      recruitingBudget: tier === 'power' ? 2_000_000 + prestige * 25_000 : tier === 'g5' ? 400_000 + prestige * 5_000 : 80_000 + prestige * 2_000,
      staffPool: 0, donorEnthusiasm: Math.round(clamp(prestige * 0.6 + rng.normal(25, 10), 10, 95)),
      nilMarket: Math.round(clamp(prestige * 0.9 + rng.normal(0, 8), 5, 99)), commitments: [], participatesRevShare: participates,
    },
    elo: 1500, needs: {}, history: [], vacancy: [], tendencies: {}, rotation: { DL: 0.4 }, board: [], classCommits: 0,
  };
  w.programs[s.id] = pr;
  // staff
  const level = tier === 'power' ? 58 + prestige * 0.25 : tier === 'g5' ? 50 + prestige * 0.2 : 42 + prestige * 0.22;
  const academies = ['army', 'navy', 'air-force'];
  const hc = makeCoach(w, rng, { level: level + 3, homeState: s.state, age: rng.int(40, 66), offScheme: academies.includes(s.id) ? 'option' : undefined });
  const oc = makeCoach(w, rng, { level, homeState: s.state, offScheme: academies.includes(s.id) ? 'option' : rng.chance(0.6) ? hc.offScheme : undefined, age: rng.int(30, 58) });
  const dc = makeCoach(w, rng, { level, homeState: s.state, defScheme: rng.chance(0.5) ? hc.defScheme : undefined, age: rng.int(30, 58) });
  const st = makeCoach(w, rng, { level: level - 5, homeState: s.state, age: rng.int(28, 55) });
  hire(w, hc.id, s.id, 'HC', rng.int(2, 6)); hire(w, oc.id, s.id, 'OC', rng.int(1, 3)); hire(w, dc.id, s.id, 'DC', rng.int(1, 3)); hire(w, st.id, s.id, 'ST', 2);
  for (let i = 0; i < 4; i++) { const a = makeCoach(w, rng, { level: level - 6, homeState: s.state, age: rng.int(25, 50) }); hire(w, a.id, s.id, 'POS', 2); }
  // generated staffs arrive with varied tenure and security (pre-2026 records are not modeled)
  for (const c of [hc, oc, dc]) { c.job!.startSeason = 2026 - rng.int(0, c === hc ? 7 : 4); c.security = rng.int(30, 85); }
  hc.history.push({ season: 2025, schoolId: s.id, role: 'HC', w: 0, l: 0, note: 'Pre-2026 record not modeled (generated coach)' });
  pr.offScheme = oc.offScheme; pr.defScheme = dc.defScheme;
  pr.finances.staffPool = [hc, oc, dc, st].reduce((a, c) => a + (c.job?.salary ?? 0), 0) * 1.25;
  // roster
  const base = talentBase(s);
  const target = rosterTarget(s);
  const scale = target / Object.values(ROSTER_TEMPLATE).reduce((a, b) => a + b, 0);
  const homeStates = [s.state, s.state, s.state, 'TX', 'FL', 'GA', 'CA', 'OH', 'PA'];
  for (const pos of Object.keys(ROSTER_TEMPLATE) as Pos[]) {
    const n = Math.max(pos === 'K' || pos === 'P' ? 2 : 2, Math.round(ROSTER_TEMPLATE[pos] * scale));
    for (let i = 0; i < n; i++) {
      const year = rng.weighted([1, 2, 3, 4, 5], [26, 24, 22, 19, 9]);
      const lvl = base + (year - 2.5) * 3.2 + rng.normal(0, 7) - (i > n * 0.7 ? 4 : 0);
      const p = makePlayer(rng, pos, Math.round(clamp(lvl, 25, 92)), year, s.id, rng.pick(homeStates));
      p.familiarity = Math.round(clamp(25 + p.eligUsed * 18 + rng.normal(0, 8), 10, 95));
      w.players[p.id] = p; pr.roster.push(p.id);
    }
  }
  autoDepth(w, s.id);
  return pr;
}

export const userCoach = (w: WorldState) => w.coaches[w.user.coachId];
export const userSchool = (w: WorldState) => userCoach(w).job?.schoolId ?? null;
export const userRole = (w: WorldState) => userCoach(w).job?.role ?? null;

/** Plausible starting jobs for Earned mode, from background and reputation (no HC at FBS level). */
export function earnedStartOptions(seed: string, background: string): { schoolId: string; role: 'HC' | 'OC' | 'DC'; why: string }[] {
  const rng = new Rng(seedRng(seed + ':earned'));
  const fcs = DATA.schools.filter((s) => s.subdivision === 'FCS');
  const lowFbs = DATA.schools.filter((s) => s.subdivision === 'FBS' && s.prestige < 40);
  const side: 'OC' | 'DC' = background === 'defense' ? 'DC' : background === 'offense' ? 'OC' : rng.chance(0.5) ? 'OC' : 'DC';
  const other: 'OC' | 'DC' = side === 'OC' ? 'DC' : 'OC';
  const pick = (arr: SchoolInfo[]) => arr[Math.floor(rng.next() * arr.length)];
  const ivy = DATA.schools.filter((s) => s.conference === 'ivy');
  return [
    { schoolId: pick(fcs.filter((s) => s.prestige < 35)).id, role: 'HC', why: 'A small FCS program willing to give a first-time head coach a chance.' },
    { schoolId: pick(ivy).id, role: side, why: `Ivy League ${side} opening — strong academics, need-based aid only.` },
    { schoolId: pick(fcs.filter((s) => s.prestige >= 35)).id, role: side, why: `Established FCS program needs a ${side}.` },
    { schoolId: pick(lowFbs).id, role: other, why: `Group of Five ${other} — a stretch outside your specialty, but FBS exposure.` },
  ];
}
