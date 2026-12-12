// Game-day environment and the program's buildings:
// - crowd noise: how loud a home stadium gets, and what that does to a road offense (false starts,
//   busted assignments when the call isn't heard). Hand signals, wristbands and a silent count help, never fully.
// - facility projects paid for by booster gifts (a capital campaign) that raise the stadium and facilities
//   grades recruits see, and make the stadium louder.
// - rivalries: how heated a matchup is, the series record, and the upset factor it gives the underdog.
import type { GameRef, WorldState } from './types';
import { Rng, clamp, seedRng } from './rng';
import { userCoach, userSchool, tierOf } from './world';
import { addNews, sendInbox } from './news';
import { teamRecord, rankOf } from './season';
import { tvSlot } from './tv';

import { COMMS, type Comms } from './engine/noise';
export { COMMS, liveNoise, noiseRisk, type Comms } from './engine/noise';
export interface VenueState { stadium: number; crowd: number; built: Record<string, number>; active: { id: string; level: number; done: number; cost: number }[] }

declare module './types' {
  interface Program { venue?: VenueState; comms?: Comms }
  interface Finances { facilityFund?: number; campaignLog?: { season: number; day: number; text: string }[] }
}

export const venueOf = (pr: { venue?: VenueState }): VenueState => (pr.venue ??= { stadium: 0, crowd: 0, built: {}, active: [] });

// ---------------------------------------------------------------- crowd noise

/** How loud the home crowd is for this game, 0..1 (only matters for the visiting offense). */
export function crowdLevel(w: WorldState, g: GameRef): number {
  if (g.neutral) return 0;
  const s = w.schools[g.homeId], pr = w.programs[g.homeId], v = venueOf(pr);
  const ranked = (id: string) => { const r = rankOf(w, id); return r && r <= 25; };
  let x = Math.sqrt(s.capacity / 110000) * 0.6 + (pr.fanSupport / 100) * 0.3 + v.crowd;
  if (ranked(g.homeId)) x += 0.05;
  if (ranked(g.awayId)) x += 0.04;
  if (rivalry(w, g.homeId, g.awayId).on) x += 0.08;
  const slot = tvSlot(w, g.id)?.slot;
  if (slot === 'gotw' || slot === 'prime') x += 0.05; // night game under the lights
  if (g.kind !== 'regular') x += 0.04;
  return clamp(Math.round(x * 100) / 100, 0.05, 1);
}
export const crowdLabel = (x: number) => (x >= 0.9 ? 'Deafening' : x >= 0.75 ? 'Very loud' : x >= 0.55 ? 'Loud' : x >= 0.35 ? 'Lively' : 'Quiet');

/** AI staffs going on the road to a loud place: sharper head coaches switch to hand signals or a silent count. */
export function aiComms(noise: number, tactics: number, seed: string): Comms {
  if (noise < 0.55) return 'verbal';
  const r = new Rng(seedRng(seed)).next();
  const p = clamp(0.25 + (tactics - 55) / 60, 0.1, 0.85);
  return r < p ? (noise > 0.8 ? 'signals' : r < p / 2 ? 'silent' : 'wristband') : 'verbal';
}

// ---------------------------------------------------------------- facilities

export interface Project { id: string; label: string; cost: number; days: number; max: number; effect: string; stadium?: number; crowd?: number; facilities?: number; capacity?: number; fans?: number; morale?: number }
export const PROJECTS: Project[] = [
  { id: 'renovate', label: 'Stadium renovation', cost: 30, days: 150, max: 3, stadium: 12, crowd: 0.04, effect: 'Stadium grade +12, crowd a little louder' },
  { id: 'expand', label: 'Seating expansion', cost: 45, days: 240, max: 2, capacity: 0.12, effect: 'Capacity +12% (bigger, louder crowds)' },
  { id: 'canopy', label: 'Sound-trapping canopy', cost: 12, days: 60, max: 1, crowd: 0.12, stadium: 4, effect: 'Crowd much louder; stadium grade +4' },
  { id: 'board', label: 'Video board and lights', cost: 8, days: 45, max: 1, stadium: 6, fans: 3, effect: 'Stadium grade +6, fan support +3' },
  { id: 'training', label: 'Football training center', cost: 25, days: 150, max: 2, facilities: 7, effect: 'Facilities +7 (recruiting, development)' },
  { id: 'indoor', label: 'Indoor practice facility', cost: 18, days: 120, max: 1, facilities: 5, effect: 'Facilities +5' },
  { id: 'lockers', label: 'Locker room and player lounge', cost: 6, days: 30, max: 1, facilities: 3, morale: 3, effect: 'Facilities +3, team morale +3' },
  { id: 'recovery', label: 'Sports science and recovery center', cost: 10, days: 60, max: 1, facilities: 4, effect: 'Facilities +4' },
];
const TIER_MULT = { power: 1, g5: 0.3, fcs: 0.08 } as const;
export const projectCost = (w: WorldState, sid: string, p: Project, level: number) => Math.round(p.cost * 1e6 * TIER_MULT[tierOf(w.schools[sid])] * (1 + level * 0.25) / 50000) * 50000;
export const fmtMoney = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : `$${Math.round(n / 1000)}K`);

function hcGuard(w: WorldState): { sid: string } | { err: string } {
  const sid = userSchool(w), c = userCoach(w);
  if (!sid) return { err: 'You are not employed.' };
  if (c.job?.role !== 'HC') return { err: 'Only the head coach works with the AD and boosters on buildings.' };
  return { sid };
}

/** Capital campaign: ask boosters for facility gifts (once every four weeks). */
export function capitalCampaign(w: WorldState): { ok: boolean; msg: string } {
  const gd = hcGuard(w); if ('err' in gd) return { ok: false, msg: gd.err };
  const sid = gd.sid, pr = w.programs[sid], f = pr.finances;
  const key = `capcamp:${sid}:${Math.floor(w.day / 28)}`;
  if (w.processed[key]) return { ok: false, msg: 'You already made the rounds with donors this month.' };
  w.processed[key] = true;
  const rec = teamRecord(w, sid), wp = rec.w / Math.max(1, rec.w + rec.l);
  const rng = new Rng(seedRng(key + w.seed));
  const base = { power: 9e6, g5: 2.4e6, fcs: 0.5e6 }[tierOf(w.schools[sid])];
  const amt = Math.round(base * (0.45 + f.donorEnthusiasm / 100) * (0.7 + (rec.w + rec.l ? wp : 0.5) * 0.6) * rng.float(0.75, 1.25) / 50000) * 50000;
  f.facilityFund = (f.facilityFund ?? 0) + amt;
  f.donorEnthusiasm = clamp(f.donorEnthusiasm - 3, 10, 99);
  const text = `Capital campaign raised ${fmtMoney(amt)} for facilities.`;
  (f.campaignLog ??= []).push({ season: w.season, day: w.day, text });
  return { ok: true, msg: `${text} Donor enthusiasm dips a little (asked often).` };
}

/** Move money from the booster NIL reserve into the facilities fund. */
export function moveBoosterMoney(w: WorldState, amount: number): { ok: boolean; msg: string } {
  const gd = hcGuard(w); if ('err' in gd) return { ok: false, msg: gd.err };
  const f = w.programs[gd.sid].finances;
  const a = Math.min(Math.max(0, Math.round(amount)), f.boosterPool ?? 0);
  if (a <= 0) return { ok: false, msg: 'There is no booster reserve to move.' };
  f.boosterPool = (f.boosterPool ?? 0) - a; f.facilityFund = (f.facilityFund ?? 0) + a;
  return { ok: true, msg: `${fmtMoney(a)} moved from the NIL booster reserve to facilities.` };
}

export function canBuild(w: WorldState, sid: string, id: string) {
  const p = PROJECTS.find((x) => x.id === id)!, v = venueOf(w.programs[sid]);
  const level = (v.built[id] ?? 0) + v.active.filter((a) => a.id === id).length;
  return { p, level, maxed: level >= p.max, busy: v.active.length >= 2, cost: projectCost(w, sid, p, level) };
}

export function startProject(w: WorldState, id: string): { ok: boolean; msg: string } {
  const gd = hcGuard(w); if ('err' in gd) return { ok: false, msg: gd.err };
  const sid = gd.sid, pr = w.programs[sid], f = pr.finances, v = venueOf(pr);
  const b = canBuild(w, sid, id);
  if (b.maxed) return { ok: false, msg: `${b.p.label} is already fully built.` };
  if (b.busy) return { ok: false, msg: 'Two projects are already under construction.' };
  if ((f.facilityFund ?? 0) < b.cost) return { ok: false, msg: `Needs ${fmtMoney(b.cost)}; the facilities fund has ${fmtMoney(f.facilityFund ?? 0)}.` };
  f.facilityFund = (f.facilityFund ?? 0) - b.cost;
  v.active.push({ id, level: b.level + 1, done: w.day + b.p.days, cost: b.cost });
  addNews(w, 'program', `${w.schools[sid].name} breaks ground on a ${b.p.label.toLowerCase()} (${fmtMoney(b.cost)}).`, [sid], []);
  return { ok: true, msg: `Construction starts: ${b.p.label}. Ready in about ${Math.round(b.p.days / 7)} weeks.` };
}

/** Grades a recruit would see after a project, for the preview. */
export function applyProject(w: WorldState, sid: string, id: string) {
  const p = PROJECTS.find((x) => x.id === id)!, pr = w.programs[sid], v = venueOf(pr);
  if (p.stadium) v.stadium += p.stadium;
  if (p.crowd) v.crowd = Math.round((v.crowd + p.crowd) * 100) / 100;
  if (p.facilities) pr.facilities = Math.min(99, pr.facilities + p.facilities);
  if (p.fans) pr.fanSupport = Math.min(99, pr.fanSupport + p.fans);
  if (p.capacity) { const s = w.schools[sid]; w.schools[sid] = { ...s, capacity: Math.round(s.capacity * (1 + p.capacity) / 100) * 100 }; }
  if (p.morale) for (const pid of pr.roster) { const pl = w.players[pid]; if (pl) pl.morale = clamp(pl.morale + p.morale, 0, 100); }
  v.built[id] = (v.built[id] ?? 0) + 1;
}

/** Weekly: finish projects whose construction is done. */
export function venueWeekly(w: WorldState) {
  const sid = userSchool(w);
  for (const pr of Object.values(w.programs)) {
    const v = pr.venue; if (!v?.active.length) continue;
    for (const a of v.active.filter((x) => x.done <= w.day)) {
      applyProject(w, pr.id, a.id);
      const p = PROJECTS.find((x) => x.id === a.id)!;
      addNews(w, 'program', `${w.schools[pr.id].name} opens its new ${p.label.toLowerCase()}.`, [pr.id], []);
      if (pr.id === sid) sendInbox(w, 'Athletic Director', `${p.label} is open`, `${p.effect}. Recruits will see it on their next visit.`, 'career');
    }
    v.active = v.active.filter((x) => x.done > w.day);
  }
}

// ---------------------------------------------------------------- rivalries

export interface Rivalry { on: boolean; intensity: number; upset: number; series: { a: number; b: number; t: number }; streak?: { id: string; n: number }; label: string }

function seriesOf(w: WorldState, a: string, b: string) {
  const games = Object.values(w.games).filter((g) => g.status === 'final' && g.result && ((g.homeId === a && g.awayId === b) || (g.homeId === b && g.awayId === a))).sort((x, y) => x.day - y.day);
  const s = { a: 0, b: 0, t: 0 }; let streak: { id: string; n: number } | undefined;
  for (const g of games) {
    const r = g.result!; const win = r.home > r.away ? g.homeId : r.away > r.home ? g.awayId : null;
    if (!win) { s.t++; streak = undefined; continue; }
    if (win === a) s.a++; else s.b++;
    streak = streak?.id === win ? { id: win, n: streak.n + 1 } : { id: win, n: 1 };
  }
  return { s, streak, close: games.slice(-3).filter((g) => Math.abs(g.result!.home - g.result!.away) <= 8).length };
}

/** How heated a matchup is. Rivals are listed on either school (editable in the commissioner tools). */
export function rivalry(w: WorldState, a: string, b: string): Rivalry {
  const A = w.schools[a], B = w.schools[b];
  const one = !!(A?.rivals?.includes(b)), two = !!(B?.rivals?.includes(a));
  const { s, streak, close } = seriesOf(w, a, b);
  if (!one && !two) return { on: false, intensity: 0, upset: 0, series: s, streak, label: '' };
  let x = 0.6 + (one && two ? 0.15 : 0) + (A.conference === B.conference ? 0.08 : 0) + close * 0.04;
  if (streak && streak.n >= 4) x += 0.05; // the losing side is desperate to end it
  x = clamp(x, 0.4, 1);
  const label = x >= 0.9 ? 'Bitter rivalry' : x >= 0.75 ? 'Heated rivalry' : 'Rivalry';
  return { on: true, intensity: Math.round(x * 100) / 100, upset: Math.round(x * 0.45 * 100) / 100, series: s, streak, label };
}

/** Game-day form edge for the underdog in a rivalry ("throw out the records"). */
export function rivalryForm(w: WorldState, g: GameRef): { home: number; away: number; underdog?: string } {
  const r = rivalry(w, g.homeId, g.awayId);
  if (!r.on) return { home: 0, away: 0 };
  const gap = w.programs[g.homeId].elo + (g.neutral ? 0 : 55) - w.programs[g.awayId].elo;
  const k = r.upset * clamp(Math.abs(gap) / 220, 0.15, 1);
  return gap >= 0 ? { home: 0, away: k, underdog: g.awayId } : { home: k, away: 0, underdog: g.homeId };
}

/** Win probability shown in the pregame, with and without the rivalry factor. */
export function pregameOdds(w: WorldState, g: GameRef) {
  const gap = w.programs[g.homeId].elo + (g.neutral ? 0 : 55) - w.programs[g.awayId].elo;
  const base = 1 / (1 + Math.pow(10, -gap / 400));
  const r = rivalry(w, g.homeId, g.awayId);
  const adj = r.on ? 0.5 + (base - 0.5) * (1 - r.upset * 0.55) : base;
  return { base, adj, rivalry: r };
}

/** Add or remove a rival pairing (both schools list each other). Copy-on-write. */
export function setRival(w: WorldState, a: string, b: string, on: boolean): string | null {
  if (a === b || !w.schools[a] || !w.schools[b]) return 'Pick two different schools';
  for (const [x, y] of [[a, b], [b, a]] as const) {
    const s = w.schools[x];
    const list = on ? [...new Set([...s.rivals, y])] : s.rivals.filter((r) => r !== y);
    if (on && list.length > 6) return `${s.name} already has 6 rivals`;
    w.schools[x] = { ...s, rivals: list };
  }
  return null;
}

/** The user's offensive communication plan (a standing choice, also switchable mid-game). */
export function setComms(w: WorldState, c: Comms): { ok: boolean; msg: string } {
  const sid = userSchool(w); if (!sid) return { ok: false, msg: 'You are not employed.' };
  if (!w.user.callOffense && userCoach(w).job?.role === 'DC') return { ok: false, msg: 'The offensive staff decides how calls get in.' };
  w.programs[sid].comms = c;
  const L = w.live;
  if (L && L.userTeam === sid) { (L.homeId === sid ? L.ctx.home : L.ctx.away).comms = c; }
  return { ok: true, msg: `Offense will use ${COMMS[c].label.toLowerCase()}.` };
}

/** Offseason: other programs build too, so the user isn't the only one with new toys. */
export function aiOffseasonBuild(w: WorldState, rng: Rng) {
  const sid = userSchool(w);
  for (const pr of Object.values(w.programs)) {
    if (pr.id === sid || !rng.chance(0.08 + pr.prestige / 600 + pr.finances.donorEnthusiasm / 1200)) continue;
    const open = PROJECTS.filter((p) => (venueOf(pr).built[p.id] ?? 0) < p.max);
    if (!open.length) continue;
    const p = rng.pick(open);
    applyProject(w, pr.id, p.id);
    if (pr.prestige >= 60) addNews(w, 'program', `${w.schools[pr.id].name} unveils a new ${p.label.toLowerCase()}.`, [pr.id], []);
  }
}
