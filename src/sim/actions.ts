// The single entry point for user actions. Every action is permission-checked HERE (engine side),
// not just hidden in the UI, and uses the same rules/resources as the AI.
import type { DefCall, OffCall, PracticePlan, Pos, WorldState, Unit, Promise_, STPlan, LiveGameState } from './types';
import { unitOfPos, DEFAULT_ST_PLAN } from './types';
import { userCoach, userSchool, autoDepth } from './world';
import { changeScheme, normalizeAlloc } from './practice';
import { OFF_SCHEMES, DEF_SCHEMES, CONCEPTS, FORMATIONS } from './engine/playbook';
import { currentNeed, step, other, simulateToEnd, type MgmtInput, type StepInput } from './engine/game';
import { aiFourth } from './engine/ai';
import { applyGameResult, createLive, resolveGameDay, rulesetFor, userGameToday, withRng } from './season';
import { makeOffer, scoutEst, userControls, commitsTo, classLimit, rebuildBoards } from './recruiting';
import { pitchCall, canCall, runVisit, runHomeVisit, visited, nextHomeGame, ACTIVITIES, VISIT_BASE_HOURS, VISIT_MAX_ACTS, type Cat, type PitchLine } from './pitch';
import { canCommit, commit, requestSupport } from './finance';
import { retentionTalk, portalTotal, portalFit } from './portal';
import { respondToOffer, expressInterest } from './career';
import { clamp } from './rng';
import { addNews, sendInbox } from './news';
import { seniorDay } from './trophies';
import { applyMotivation } from './media';
import type { PlayEvent } from './types';

export interface Result { ok: boolean; msg: string; event?: PlayEvent | null }
const ok = (msg = 'Done.'): Result => ({ ok: true, msg });
const no = (msg: string): Result => ({ ok: false, msg });

export function unitAuthority(w: WorldState, unit: Unit): boolean {
  const c = userCoach(w);
  if (!c.job) return false;
  const a = c.job.authority;
  if (unit === 'offense') return a.callOffense;
  if (unit === 'defense') return a.callDefense;
  return a.specialTeams;
}
const roleName = (u: Unit) => (u === 'offense' ? 'offensive coordinator' : u === 'defense' ? 'defensive coordinator' : 'head coach / special teams coordinator');

export function setDepth(w: WorldState, pos: Pos, order: string[]): Result {
  const unit = unitOfPos(pos);
  if (!unitAuthority(w, unit)) return no(`Unauthorized: the ${pos} depth chart belongs to the ${roleName(unit)}.`);
  const sid = userSchool(w)!;
  const pr = w.programs[sid];
  const valid = new Set((pr.depth[pos] ?? []));
  if (order.length !== valid.size || !order.every((id) => valid.has(id))) return no('Depth chart must contain exactly the current players at that position.');
  pr.depth[pos] = order;
  return ok(`${pos} depth chart updated.`);
}

export function setRotation(w: WorldState, pos: Pos, value: number): Result {
  const unit = unitOfPos(pos);
  if (!unitAuthority(w, unit)) return no(`Unauthorized: ${pos} rotation belongs to the ${roleName(unit)}.`);
  w.programs[userSchool(w)!].rotation[pos] = clamp(value, 0, 1);
  return ok(`${pos} rotation set to ${Math.round(value * 100)}%.`);
}

export function setPractice(w: WorldState, unit: 'offense' | 'defense', plan: PracticePlan): Result {
  if (!unitAuthority(w, unit)) return no(`Unauthorized: ${unit} practice is run by the ${roleName(unit)}.`);
  const p = { intensity: clamp(Math.round(plan.intensity), 1, 5), alloc: normalizeAlloc(plan.alloc), emphasis: plan.emphasis.slice(0, 3) };
  w.programs[userSchool(w)!].practice[unit] = p;
  return ok(`${unit} practice plan saved. It takes effect at the next scheduled session (Thursday) and resolves once.`);
}

export function setScheme(w: WorldState, unit: 'offense' | 'defense', scheme: string): Result {
  if (!unitAuthority(w, unit)) return no(`Unauthorized: the ${unit} scheme belongs to the ${roleName(unit)}.`);
  if (unit === 'offense' && !OFF_SCHEMES[scheme]) return no('Unknown scheme.');
  if (unit === 'defense' && !DEF_SCHEMES[scheme]) return no('Unknown scheme.');
  if (w.live) return no('Cannot change schemes during a game.');
  changeScheme(w, userSchool(w)!, unit, scheme);
  return ok(`Switched ${unit} to ${unit === 'offense' ? OFF_SCHEMES[scheme].name : DEF_SCHEMES[scheme].name}. Familiarity dropped; installation restarts.`);
}

export function setPlaycalling(w: WorldState, offense: boolean, defense: boolean): Result {
  const c = userCoach(w);
  if (c.job?.role !== 'HC') return no('Only the head coach decides who calls plays.');
  w.user.callOffense = offense; w.user.callDefense = defense;
  return ok(`You will call: ${[offense && 'offense', defense && 'defense'].filter(Boolean).join(' & ') || 'neither (fully delegated)'}.`);
}

// ---------------------------------------------------------------- recruiting
function spendHours(w: WorldState, h: number): string | null {
  if (w.user.weeklyHoursUsed + h > w.user.recruitHours) return `Not enough recruiting hours this week (${w.user.recruitHours - w.user.weeklyHoursUsed} left; resets Monday).`;
  w.user.weeklyHoursUsed += h; return null;
}
function recruitGuard(w: WorldState, pid: string): string | null {
  const p = w.prospects[pid];
  if (!p) return 'Prospect not found.';
  if (!userSchool(w)) return 'You are not employed.';
  if (!userControls(w, p.pos)) return `Unauthorized: recruiting ${p.pos}s is handled by the ${unitOfPos(p.pos) === 'offense' ? 'offensive' : 'defensive'} staff.`;
  if (p.status === 'signed' || p.status === 'enrolled') return `${p.first} ${p.last} has already signed with ${w.schools[p.signedWith!]?.name}.`;
  if (w.day > rulesetFor(w).recruiting.nationalSigningDay) return 'The recruiting cycle is over.';
  const sid = userSchool(w)!;
  if (p.list && !p.list.includes(sid) && p.committedTo !== sid) return `${p.first} ${p.last} cut you from his Top ${p.listSize}.`;
  return null;
}
export function boardAdd(w: WorldState, pid: string): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  if (w.user.board.includes(pid)) return no('Already on your board.');
  if (w.user.board.length >= 40) return no('Board is full (40).');
  w.user.board.push(pid);
  const sid = userSchool(w)!;
  if (!w.programs[sid].board.includes(pid)) w.programs[sid].board.push(pid);
  return ok('Added to board.');
}
export function boardRemove(w: WorldState, pid: string): Result { w.user.board = w.user.board.filter((x) => x !== pid); return ok('Removed.'); }
export function scout(w: WorldState, pid: string): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  const e = spendHours(w, 2); if (e) return no(e);
  const sid = userSchool(w)!, p = w.prospects[pid];
  const sc = (p.scout[sid] ??= { acc: 15 + p.stars * 5, est: 0 });
  sc.acc = clamp(sc.acc + 12 + userCoach(w).attrs.scouting / 6, 0, 97);
  return ok(`Film study: evaluation confidence now ${Math.round(sc.acc)}%. Estimated OVR ${scoutEst(w, p, sid).est}.`);
}
/** Phone call (1h, once a week per prospect): pitch up to two topics from your school's report card. */
export function contact(w: WorldState, pid: string, topics: Cat[] = []): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  if (!canCall(w, pid)) return no('You already called him this week. Compliance allows one call a week.');
  const e = spendHours(w, 1); if (e) return no(e);
  const p = w.prospects[pid];
  const r = pitchCall(w, p, topics.length ? topics : (['pt'] as Cat[]));
  logPitch(w, pid, 'Phone call', r);
  return ok(`Call: ${r.total >= 0 ? '+' : ''}${r.total} interest. ${r.lines.map((l) => l.text).join(' ')} ${r.tip}`.trim());
}
function logPitch(w: WorldState, pid: string, kind: string, r: { lines: PitchLine[]; tip: string; total: number }) {
  ((w.user.pitchLog ??= {})[pid] ??= []).push({ day: w.day, kind, total: r.total, lines: [...r.lines.map((l) => `${l.gain >= 0 ? '+' : ''}${l.gain} · ${l.text}`), ...(r.tip ? [r.tip] : [])] });
}
/** In-home visit (4h, once per prospect). */
export function homeVisit(w: WorldState, pid: string, guest: string, focus: Cat[]): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  if (visited(w, pid)?.home) return no('You have already been in his home.');
  if (guest === 'hc' && userCoach(w).job?.role === 'HC') return no('You are the head coach.');
  if (!focus.length) return no('Pick what you will talk about at the kitchen table.');
  const e = spendHours(w, 4); if (e) return no(e);
  const r = runHomeVisit(w, w.prospects[pid], guest, focus);
  logPitch(w, pid, 'Home visit', r);
  return ok(`Home visit: ${r.total >= 0 ? '+' : ''}${r.total} interest. ${r.tip}`);
}
export function offer(w: WorldState, pid: string): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  const sid = userSchool(w)!, p = w.prospects[pid];
  if (p.offers.includes(sid)) return no('Already offered.');
  const outstanding = Object.values(w.prospects).filter((x) => x.offers.includes(sid) && x.status !== 'signed').length;
  if (outstanding >= classLimit(w, sid) * 2.5) return no('Too many outstanding offers for the class size.');
  makeOffer(w, p, sid);
  const s = w.schools[sid];
  return ok(s.aid === 'need-based' ? 'Admissions support extended (Ivy: no athletic scholarship; admission and need-based aid are decided by the school).' : s.aid === 'non-scholarship' ? 'Roster-spot offer extended (non-scholarship program).' : 'Scholarship offer extended.');
}
/** Official visit: build the weekend from the itinerary (2h plus each stop's hours). */
export function scheduleVisit(w: WorldState, pid: string, acts: string[] = ['stadium', 'facilities', 'depth']): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  const sid = userSchool(w)!, p = w.prospects[pid];
  if (p.visits.some((v) => v.schoolId === sid)) return no('He has already taken his official visit to you.');
  if (p.visits.length >= rulesetFor(w).recruiting.officialVisitsPerProspect) return no('Prospect has used all official visits.');
  const chosen = ACTIVITIES.filter((a) => acts.includes(a.key));
  if (!chosen.length) return no('Plan at least one stop.');
  if (chosen.length > VISIT_MAX_ACTS) return no(`Pick up to ${VISIT_MAX_ACTS} stops; it's one weekend.`);
  const hg = nextHomeGame(w);
  if (chosen.some((a) => a.needsHomeGame) && !hg) return no('No home game this week for a game-day visit.');
  const e = spendHours(w, VISIT_BASE_HOURS + chosen.reduce((a, x) => a + x.hours, 0)); if (e) return no(e);
  p.visits.push({ schoolId: sid, day: hg && chosen.some((a) => a.needsHomeGame) ? hg.day : w.day + 5, done: true });
  const r = runVisit(w, p, acts);
  (visited(w, pid) as any).visit = acts;
  logPitch(w, pid, 'Official visit', r);
  return ok(`Official visit: ${r.total >= 0 ? '+' : ''}${r.total} interest.`);
}
export function promise(w: WorldState, pid: string, kind: 'starter' | 'playing-time'): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  const sid = userSchool(w)!, p = w.prospects[pid];
  if (p.promises.some((x) => x.schoolId === sid)) return no('You already made him a promise.');
  if (kind === 'starter') {
    const open = Object.values(w.promises).filter((x) => x.schoolId === sid && x.kind === 'starter' && x.status === 'open' && x.season === w.season + 1 && (w.prospects[x.playerId]?.pos ?? w.players[x.playerId]?.pos) === p.pos).length;
    if (open >= 1) return no(`You already promised a starting ${p.pos} job to someone in this class — a second promise would not be credible.`);
  }
  const id = `pr${Object.keys(w.promises).length + 1}`;
  const pm: Promise_ = { id, schoolId: sid, coachId: userCoach(w).id, playerId: pid, kind, season: w.season + 1, made: w.day, status: 'open', text: kind === 'starter' ? `Start as a freshman in ${w.season + 1}` : `Meaningful playing time in ${w.season + 1}` };
  w.promises[id] = pm; p.promises.push({ schoolId: sid, promiseId: id });
  p.interest[sid] = clamp((p.interest[sid] ?? 0) + (kind === 'starter' ? 12 : 6), 0, 100);
  return ok(`Promise made and recorded: "${pm.text}". Breaking it will hurt trust and retention.`);
}
export function compOffer(w: WorldState, pid: string, annual: number, years: number): Result {
  const g = recruitGuard(w, pid); if (g) return no(g);
  const sid = userSchool(w)!, p = w.prospects[pid];
  const err = canCommit(w, sid, { playerId: pid, annual, years, kind: 'recruit', note: '', byCoachId: userCoach(w).id });
  if (err) return no(err);
  commit(w, sid, { playerId: pid, annual, years, kind: 'recruit', note: `Institutional agreement for ${p.first} ${p.last} (void if he signs elsewhere)`, byCoachId: userCoach(w).id });
  const ratio = annual / Math.max(10_000, p.nilAsk || 20_000);
  p.interest[sid] = clamp((p.interest[sid] ?? 0) + Math.min(20, 8 * ratio * (0.5 + p.prefs.money)), 0, 100);
  return ok(`Committed $${annual.toLocaleString()}/yr × ${years} from your allocation (binding if he signs).`);
}

// ---------------------------------------------------------------- retention & finance
export function talk(w: WorldState, playerId: string, plan: 'development' | 'depth' | 'starter'): Result {
  const msg = withRng(w, (rng) => retentionTalk(w, playerId, plan, rng));
  return { ok: !msg.startsWith('Unknown') && !msg.includes('outside your authority') && !msg.includes('not be credible'), msg };
}
export function retentionComp(w: WorldState, playerId: string, annual: number, years: number): Result {
  const sid = userSchool(w); if (!sid) return no('You are not employed.');
  const p = w.players[playerId];
  if (!p || p.schoolId !== sid) return no('Not on your roster.');
  const err = canCommit(w, sid, { playerId, annual, years, kind: 'retention', note: '', byCoachId: userCoach(w).id });
  if (err) return no(err);
  commit(w, sid, { playerId, annual, years, kind: 'retention', note: `Retention agreement for ${p.first} ${p.last}`, byCoachId: userCoach(w).id });
  p.dissatisfaction = clamp(p.dissatisfaction - 35, 0, 100);
  if (p.portal === 'considering' && p.dissatisfaction < 50) p.portal = 'none';
  return ok(`Retention agreement: $${annual.toLocaleString()}/yr × ${years}. Recorded as a financial obligation.`);
}
export function askSupport(w: WorldState): Result { const m = withRng(w, (rng) => requestSupport(w, rng)); return { ok: m.startsWith('Head coach approved'), msg: m }; }
export function respondJob(w: WorldState, offerId: string, accept: boolean): Result { if (w.live) return no('Finish the game first.'); const m = respondToOffer(w, offerId, accept); return { ok: !m.includes('no longer') && !m.includes('expired'), msg: m }; }
export function interest(w: WorldState, schoolId: string): Result { expressInterest(w, schoolId); return ok(`Your agent let ${w.schools[schoolId].name} know you are interested.`); }

// ---------------------------------------------------------------- live game
export function startUserGame(w: WorldState): Result {
  if (w.live) return ok('Game already in progress.');
  const g = userGameToday(w);
  if (!g) return no('No game today.');
  const live = createLive(w, g.id);
  const c = userCoach(w);
  const sid = userSchool(w)!;
  live.userTeam = sid;
  live.userControls = {
    offense: !!c.job?.authority.callOffense && w.user.callOffense,
    defense: !!c.job?.authority.callDefense && w.user.callDefense,
    gameMgmt: !!c.job?.authority.gameManagement,
    special: !!c.job?.authority.specialTeams,
  };
  if (live.userControls.special) (live.stPlan ??= {})[sid] = { ...DEFAULT_ST_PLAN, ...(w.user.stPlan ?? {}) };
  g.status = 'live';
  w.live = live;
  applyMotivation(w, live);
  const seniors = seniorDay(w, g.id);
  if (seniors) {
    // the home crowd and the last walk out of the tunnel: a small lift for the home side
    live.ctx.home.form = (live.ctx.home.form ?? 0) + 0.25;
    if (g.homeId === sid && !w.processed[`senior:${g.id}`]) {
      w.processed[`senior:${g.id}`] = true;
      for (const p of seniors) { p.morale = Math.min(100, p.morale + 4); p.history.push(`${w.season}: honored on Senior Day`); }
      addNews(w, 'season', `Senior Day at ${w.schools[g.homeId].name}: ${seniors.length} seniors honored before kickoff.`, [g.homeId], seniors.slice(0, 3).map((p) => p.id));
    }
  }
  return ok('Kickoff!');
}

export type UserNeed = { kind: 'offense' | 'defense'; fourth: boolean; pat: boolean } | { kind: 'mgmt-fourth' } | { kind: 'special-kickoff'; onsideAllowed: boolean } | { kind: 'mgmt-pat' } | { kind: 'auto' } | { kind: 'final' };
export function userNeed(w: WorldState): UserNeed {
  const g = w.live; if (!g) return { kind: 'final' };
  const n = currentNeed(g, rulesetFor(w));
  const uc = g.userControls!;
  if (n.kind === 'final') return { kind: 'final' };
  if (g.userQuarters && !g.userQuarters.includes(Math.min(g.quarter, 5))) return { kind: 'auto' }; // the staff has this quarter
  if (n.kind === 'kickoff') return n.kicking === g.userTeam && uc.special ? { kind: 'special-kickoff', onsideAllowed: uc.gameMgmt } : { kind: 'auto' };
  if (n.kind === 'pat') {
    if (n.team === g.userTeam && uc.gameMgmt && !n.mustGoForTwo) return { kind: 'mgmt-pat' };
    return { kind: 'auto' };
  }
  const userOff = n.offense === g.userTeam, userDef = n.defense === g.userTeam;
  if (n.fourthDown && userOff && uc.gameMgmt) return { kind: 'mgmt-fourth' };
  if (userOff && uc.offense) return { kind: 'offense', fourth: n.fourthDown, pat: false };
  if (userDef && uc.defense) return { kind: 'defense', fourth: n.fourthDown, pat: false };
  return { kind: 'auto' };
}

export interface SnapRequest { off?: OffCall; def?: DefCall; mgmt?: MgmtInput; recommendFourth?: 'go' | 'punt' | 'fg' }
/** One snap with user inputs. Inputs for units the user does not control are rejected. */
export function userSnap(w: WorldState, req: SnapRequest, expectN: number): Result {
  const g = w.live; if (!g) return no('No live game.');
  if (g.events.length !== expectN) return { ok: true, msg: 'Already resolved.', event: null }; // idempotent (double-click/replay)
  const n = currentNeed(g, rulesetFor(w));
  const uc = g.userControls!;
  if (n.kind === 'final') return no('Game over.');
  const userTeam = g.userTeam!;
  if (req.off) {
    if (!(n.kind === 'scrimmage' || n.kind === 'pat') || (n.kind === 'scrimmage' ? n.offense : n.team) !== userTeam) return no('Your team is not on offense.');
    if (!uc.offense) return no('Unauthorized: offensive playcalling belongs to the offensive coordinator.');
    if (!CONCEPTS[req.off.concept] || !FORMATIONS[req.off.formation]) return no('Unknown play.');
  }
  if (req.def) {
    if (n.kind !== 'scrimmage' && n.kind !== 'pat') return no('Not a scrimmage down.');
    const defTeam = n.kind === 'scrimmage' ? n.defense : other(g, n.team);
    if (defTeam !== userTeam) return no('Your team is not on defense.');
    if (!uc.defense) return no('Unauthorized: defensive playcalling belongs to the defensive coordinator.');
  }
  if (req.mgmt && (req.mgmt.fourth || req.mgmt.pat || (req.mgmt.timeout && req.mgmt.timeout !== 'none') || req.mgmt.onside !== undefined) && !uc.gameMgmt) return no('Unauthorized: fourth downs, timeouts and kicking decisions belong to the head coach. Use a recommendation instead.');
  if (req.mgmt?.kick) {
    if (n.kind !== 'kickoff' || n.kicking !== userTeam) return no('Your team is not kicking off.');
    if (!uc.special) return no('Unauthorized: kickoff calls belong to the special teams coordinator or head coach.');
    if (req.mgmt.kick === 'onside' && !uc.gameMgmt) return no('Unauthorized: an onside kick is the head coach\'s decision.');
  }
  if (req.mgmt?.punt) {
    if (!(n.kind === 'scrimmage' && n.fourthDown && n.offense === userTeam)) return no('Not your punt.');
    if (!uc.special && !uc.gameMgmt) return no('Unauthorized: punt calls belong to the special teams coordinator or head coach.');
  }
  if (req.mgmt?.fake) {
    if (!(n.kind === 'scrimmage' && n.fourthDown && n.offense === userTeam)) return no('A fake can only be called on your own fourth down.');
    if (!uc.gameMgmt) return no('Unauthorized: fakes are the head coach\'s decision.');
    if (req.mgmt.fourth !== 'punt' && req.mgmt.fourth !== 'fg') return no('A fake needs a punt or field-goal formation.');
  }
  let mgmt = req.mgmt;
  if (req.recommendFourth && !uc.gameMgmt && n.kind === 'scrimmage' && n.fourthDown && n.offense === userTeam) {
    // AI head coach weighs the coordinator's recommendation
    const ai = aiFourth(g, userTeam);
    const c = userCoach(w), hc = w.programs[userTeam].staff.HC;
    const trust = clamp(0.45 + (c.relationships[hc ?? ''] ?? 0) / 200 + ((c.lastEval?.score ?? 50) - 50) / 200, 0.1, 0.9);
    const followed = ai === req.recommendFourth || withRng(w, (r) => r.chance(trust));
    mgmt = { ...(mgmt ?? {}), fourth: followed ? req.recommendFourth : ai };
    w.user.recommendations.push({ day: w.day, text: `Recommended ${req.recommendFourth} on 4th down; head coach ${followed ? 'agreed' : `chose ${ai}`}.` });
  }
  // the opponent's pre-chosen call (from prepareSnap) is used if it exists for this snap
  let off = req.off, def = req.def;
  if (g.pending && g.pending.n === g.events.length) { off = off ?? g.pending.off; def = def ?? g.pending.def; }
  const ev = snapStep(g, { off, def, mgmt, offCaller: req.off ? 'user' : undefined, defCaller: req.def ? 'user' : undefined }, rulesetFor(w));
  return { ok: true, msg: ev?.result ?? '', event: ev };
}

// ---------- replay challenges and declined penalties ----------
// The state just before the last snap is kept in memory (not in saves) so a challenge or a declined
// penalty can re-resolve that same snap with the same random draws, changing only the disputed part.
const SNAPS = new WeakMap<LiveGameState, { n: number; json: string; input: StepInput }>();
function snapStep(g: LiveGameState, input: StepInput, r: ReturnType<typeof rulesetFor>) {
  const { ctx: _c, events: _e, ...rest } = g;
  SNAPS.set(g, { n: g.events.length, json: JSON.stringify(rest), input });
  return step(g, input, g.events.length, r);
}
function restoreSnap(g: LiveGameState, snap: { n: number; json: string }) {
  const saved = JSON.parse(snap.json);
  for (const k of Object.keys(g)) if (k !== 'ctx' && k !== 'events' && !(k in saved)) delete (g as any)[k];
  Object.assign(g, saved);
  g.events.length = snap.n;
}
/** The last play, if it can still be reviewed (nothing but an end-of-quarter marker since). */
export function reviewable(w: WorldState): { ev: PlayEvent; canChallenge: boolean; canDecline: boolean; why?: string } | null {
  const g = w.live; if (!g || !g.userTeam) return null;
  const snap = SNAPS.get(g); if (!snap) return null;
  const ev = g.events[snap.n];
  if (!ev || g.events.slice(snap.n + 1).some((e) => e.kind !== 'end')) return null;
  if (ev.review?.outcome || ev.penalty?.declined) return null;
  const us = g.userTeam === g.homeId ? 'home' : 'away';
  const left = (g.challenges ?? { home: 1, away: 1 })[us];
  const canChallenge = !!ev.review && ev.review.benefits === g.userTeam && left > 0 && g.timeouts[us] > 0 && !g.watchMode;
  const canDecline = !!ev.penalty?.live && ev.penalty.on !== g.userTeam && !g.watchMode;
  const why = ev.review && ev.review.benefits === g.userTeam && !canChallenge ? (left <= 0 ? 'No challenges left.' : g.timeouts[us] <= 0 ? 'A challenge needs a timeout in reserve.' : undefined) : undefined;
  if (!canChallenge && !canDecline && !why) return null;
  return { ev, canChallenge, canDecline, why };
}
/** Throw the challenge flag on the last play. Head coaches decide; coordinators can ask. */
export function challengePlay(w: WorldState): Result {
  const g = w.live; if (!g) return no('No live game.');
  const rv = reviewable(w); if (!rv || !rv.canChallenge) return no(rv?.why ?? 'There is nothing to challenge.');
  const snap = SNAPS.get(g)!;
  const us = g.userTeam === g.homeId ? 'home' : 'away';
  if (!g.userControls!.gameMgmt) {
    const c = userCoach(w), hc = w.programs[g.userTeam!].staff.HC;
    const trust = clamp(0.45 + (c.relationships[hc ?? ''] ?? 0) / 200 + ((c.lastEval?.score ?? 50) - 50) / 200, 0.15, 0.9);
    const agreed = withRng(w, (r) => r.chance(trust));
    w.user.recommendations.push({ day: w.day, text: `Asked the head coach to challenge "${rv.ev.review!.label}"; ${agreed ? 'the flag came out' : 'the flag stayed in the pocket'}.` });
    if (!agreed) return no('The head coach waved you off and kept the challenge flag in his pocket.');
  }
  const label = rv.ev.review!.label;
  if (rv.ev.review!.wrong) {
    const old = rv.ev.review!;
    restoreSnap(g, snap);
    const nev = step(g, { ...snap.input, force: old.force }, snap.n, rulesetFor(w));
    if (nev) { nev.review = { ...old, outcome: 'overturned' }; nev.result = `CHALLENGE WON — the ruling is overturned. ${nev.result}`; }
    return { ok: true, msg: `Overturned! (${label})`, event: nev };
  }
  const ch = (g.challenges ??= { home: 1, away: 1 });
  ch[us]--; g.timeouts[us]--;
  rv.ev.review!.outcome = 'upheld';
  rv.ev.result += ` [Challenged — the ruling stands; ${w.schools[g.userTeam!].abbr} loses a timeout.]`;
  return { ok: false, msg: 'The ruling on the field stands. You lose the challenge and a timeout.' };
}
/** What the play would have been without the flag (for the accept/decline choice). */
export function declinePreview(w: WorldState): string | null {
  const g = w.live; if (!g) return null;
  const snap = SNAPS.get(g); const rv = reviewable(w); if (!snap || !rv?.canDecline) return null;
  const tmp = { ...JSON.parse(snap.json), ctx: { ...g.ctx }, events: g.events.slice(0, snap.n) } as LiveGameState;
  const ev = step(tmp, { ...snap.input, force: 'no-flag' }, snap.n, rulesetFor(w));
  if (!ev) return null;
  const down = tmp.phase === 'scrimmage' ? `${tmp.down}${['', 'st', 'nd', 'rd', 'th'][tmp.down] ?? 'th'} & ${tmp.distance}` : '';
  return `${ev.result}${down && tmp.possession === g.events[snap.n].offense ? ` → ${down}` : tmp.possession !== g.events[snap.n].offense ? ' → change of possession' : ''}`;
}
export function declinePenalty(w: WorldState): Result {
  const g = w.live; if (!g) return no('No live game.');
  const rv = reviewable(w); if (!rv?.canDecline) return no('There is no penalty to decline.');
  const snap = SNAPS.get(g)!;
  const pen = rv.ev.penalty!;
  restoreSnap(g, snap);
  const nev = step(g, { ...snap.input, force: 'no-flag' }, snap.n, rulesetFor(w));
  if (nev) { nev.penalty = { ...pen, declined: true }; nev.result = `${pen.name} on ${w.schools[pen.on].abbr} — DECLINED. ${nev.result}`; delete nev.review; }
  return { ok: true, msg: 'Penalty declined.', event: nev };
}

export type SimUntil = 'snap' | 'possession' | 'quarter' | 'half' | 'two-min' | 'game' | 'my-unit';
/** Which quarters the user calls (1-4, 5 = overtime); the staff calls the rest. Empty/all = every quarter. */
export function setQuarterPlan(w: WorldState, quarters: number[]): Result {
  const g = w.live; if (!g) return no('No live game.');
  const q = [...new Set(quarters.filter((x) => x >= 1 && x <= 5))].sort();
  if (q.length === 5) delete g.userQuarters; else g.userQuarters = q;
  return ok(q.length === 5 ? 'You are calling every quarter.' : q.length === 0 ? 'Your staff will call the rest of the game.' : `You call ${q.map((x) => (x === 5 ? 'OT' : `Q${x}`)).join(', ')}; the staff calls the rest.`);
}

/** Standing special-teams plan (kickoff style, punt style, kick/punt return strategy). */
export function setSTPlan(w: WorldState, patch: Partial<STPlan>): Result {
  const c = userCoach(w);
  if (!c.job?.authority.specialTeams) return no('Unauthorized: the special teams plan belongs to the special teams coordinator or head coach.');
  const plan: STPlan = { ...DEFAULT_ST_PLAN, ...(w.user.stPlan ?? {}), ...patch };
  if (!['deep', 'squib'].includes(plan.kick) || !['normal', 'directional', 'rugby'].includes(plan.punt) || !['return', 'safe'].includes(plan.kr) || !['return', 'fair', 'block'].includes(plan.pr)) return no('Unknown special teams option.');
  w.user.stPlan = plan;
  const sid = userSchool(w);
  if (w.live && sid && w.live.userTeam === sid) (w.live.stPlan ??= {})[sid] = { ...plan };
  return ok('Special teams plan updated.');
}

/** Delegated simulation using the same engine: AI fills every call (including the user's units). */
export function simLive(w: WorldState, until: SimUntil): Result {
  const g = w.live; if (!g) return no('No live game.');
  const r = rulesetFor(w);
  const startPoss = g.possession, startQ = g.quarter;
  const twoMin = () => (g.quarter === 2 || g.quarter === 4) && g.clock <= 120 && g.phase === 'scrimmage';
  if (until === 'two-min' && twoMin()) return no('Already inside two minutes.');
  let guard = 0;
  while (g.phase !== 'final' && guard++ < 700) {
    if (until === 'my-unit' && guard > 1) { const need = userNeed(w); if (need.kind !== 'auto') break; }
    if (until === 'two-min' && guard > 1 && twoMin()) break;
    if (until === 'snap' || until === 'my-unit') snapStep(g, {}, r); else step(g, {}, g.events.length, r);
    if (until === 'snap') break;
    if (until === 'possession' && (g.possession !== startPoss)) break;
    if (until === 'quarter' && g.quarter !== startQ) break;
    if (until === 'half' && g.quarter !== startQ && (g.quarter === 3 || g.quarter >= 5)) break;
  }
  return ok('Simulated.');
}

export function finishUserGame(w: WorldState): Result {
  const g = w.live; if (!g) return no('No live game.');
  if (g.phase !== 'final') return no('Game is not over.');
  applyGameResult(w, g);
  w.live = null;
  resolveGameDay(w, true); // other games on the same day (synchronized kickoff window); brackets advance even if ours was the only game
  return ok('Final recorded.');
}

/** Watch the sim of the user's game: the staff call everything, snap by snap, until the user takes over. */
export function watchUserGame(w: WorldState): Result {
  const s = startUserGame(w); if (!s.ok) return s;
  const live = w.live!;
  live.watchMode = true;
  live.userControls = { offense: false, defense: false, gameMgmt: false, special: false };
  return ok('Kickoff! Your staff has the call; take over any time.');
}
/** Leave watch mode and take back the calls your job allows. */
export function takeControl(w: WorldState): Result {
  const g = w.live; if (!g || !g.watchMode) return no('Not watching a game.');
  const c = userCoach(w);
  g.watchMode = false;
  g.userControls = { offense: !!c.job?.authority.callOffense && w.user.callOffense, defense: !!c.job?.authority.callDefense && w.user.callDefense, gameMgmt: !!c.job?.authority.gameManagement, special: !!c.job?.authority.specialTeams };
  if (g.userControls.special) (g.stPlan ??= {})[g.userTeam!] = { ...DEFAULT_ST_PLAN, ...(w.user.stPlan ?? {}) };
  return ok('You have the headset.');
}
/** Mark or unmark a scheduled game to watch; advancing stops on its day. */
export function toggleWatch(w: WorldState, gameId: string): Result {
  const g = w.games[gameId];
  if (!g || g.status !== 'scheduled') return no('That game is not scheduled.');
  const list = (w.user.watch ??= []);
  const i = list.indexOf(gameId);
  if (i >= 0) { list.splice(i, 1); return ok('Removed from your watch list.'); }
  list.push(gameId);
  return ok(`Added to your watch list: advancing stops on ${w.schools[g.awayId].abbr} at ${w.schools[g.homeId].abbr} day.`);
}
/** Spectate any game that kicks off today (not the user's). The UI steps the returned live game, then calls finishWatched. */
export function spectate(w: WorldState, gameId: string): { ok: boolean; msg: string; live?: LiveGameState } {
  const g = w.games[gameId];
  if (!g || g.status !== 'scheduled') return no('That game is not available.');
  if (g.day !== w.day) return no('You can only watch games that kick off today.');
  const sid = userSchool(w);
  if (sid && (g.homeId === sid || g.awayId === sid)) return no('Use Game Day for your own game.');
  return { ok: true, msg: 'Kickoff!', live: createLive(w, gameId) };
}
export function finishWatched(w: WorldState, live: LiveGameState): Result {
  if (live.phase !== 'final') simulateToEnd(live, rulesetFor(w));
  applyGameResult(w, live);
  w.user.watch = (w.user.watch ?? []).filter((id) => id !== live.gameId);
  return ok('Final recorded.');
}

/** Sim the user's game without watching (same engine). */
export function simUserGame(w: WorldState): Result {
  const s = startUserGame(w); if (!s.ok) return s;
  simLive(w, 'game');
  return finishUserGame(w);
}

export function resolvePromises(w: WorldState) {
  for (const pm of Object.values(w.promises)) {
    if (pm.status !== 'open' || pm.season !== w.season) continue;
    const p = w.players[pm.playerId];
    if (!p) { pm.status = 'broken'; continue; }
    if (p.schoolId !== pm.schoolId) { pm.status = 'broken'; continue; }
    const d = w.programs[p.schoolId].depth[p.pos] ?? [];
    const i = d.indexOf(p.id);
    const kept = pm.kind === 'starter' ? i >= 0 && i < ({ QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 } as any)[p.pos] : p.stats.gp >= 3;
    pm.status = kept ? 'kept' : 'broken';
    if (!kept) { p.morale = clamp(p.morale - 25, 0, 100); p.dissatisfaction = clamp(p.dissatisfaction + 30, 0, 100); if (pm.coachId === w.user.coachId) sendInbox(w, 'Player relations', `Broken promise: ${p.first} ${p.last}`, `"${pm.text}" was not kept. His trust in the staff has dropped sharply.`, 'retention'); }
  }
}
export { autoDepth, commitsTo };

// ---------------------------------------------------------------- pre-snap read
import { aiDefCall, aiOffCall, recommendOffense, recommendDefense } from './engine/ai';
import { Rng } from './rng';
import { COVERAGES, FRONTS, resolveFront } from './engine/playbook';
import { ctxOf } from './engine/game';

/**
 * Pre-choose the opponent's call for the coming snap (the AI never sees the user's choice) and
 * return what is visible before the snap: personnel/alignment with realistic uncertainty.
 */
export function prepareSnap(w: WorldState): { look: string[]; recommendation: string } | null {
  const g = w.live; if (!g) return null;
  const need = userNeed(w);
  if (need.kind !== 'offense' && need.kind !== 'defense') return null;
  const r = rulesetFor(w);
  const rng = new Rng(g.rng);
  const userTeam = g.userTeam!;
  const opp = other(g, userTeam);
  if (!g.pending || g.pending.n !== g.events.length) {
    g.pending = need.kind === 'offense' ? { n: g.events.length, def: aiDefCall(g, opp, rng, r) } : { n: g.events.length, off: aiOffCall(g, opp, rng, r) };
    g.rng = rng.state;
  }
  const look: string[] = [];
  const lr = new Rng([g.rng[0] ^ 0x9e37, g.rng[1], g.rng[2], g.events.length] as any); // display-only noise
  if (g.pending.def) {
    const d = g.pending.def;
    const front = FRONTS[resolveFront(ctxOf(g, opp).defScheme, d.front)];
    const box = front.box + (d.emphasis === 'run' ? 1 : d.emphasis === 'pass' ? -1 : 0) + (lr.chance(0.25) ? (lr.chance(0.5) ? 1 : -1) : 0);
    const twoHigh = COVERAGES[d.coverage].deep >= 2;
    const shownTwo = lr.chance(0.78) ? twoHigh : !twoHigh; // disguise
    look.push(`${front.name} personnel, ${box} in the box`);
    look.push(shownTwo ? 'Two-high safety shell' : 'Single-high safety');
    if ((d.pressure !== 'none' && lr.chance(0.6)) || (d.pressure === 'none' && lr.chance(0.12))) look.push('Linebackers creeping toward the line (possible pressure)');
    if (COVERAGES[d.coverage].man && lr.chance(0.6)) look.push('Corners in press alignment');
    const rec = recommendOffense(g, userTeam);
    return { look, recommendation: `${rec.cat.replace('_', ' ')} — ${rec.why}` };
  }
  const o = g.pending.off!;
  const f = FORMATIONS[o.formation];
  look.push(`${f?.name ?? o.formation}: ${f?.rb ?? 1} RB, ${f?.te ?? 1} TE, ${f?.wr ?? 3} WR`);
  look.push(o.tempo === 'hurry' ? 'Hurrying to the line' : o.tempo === 'milk' ? 'Milking the play clock' : 'Normal tempo');
  if (o.special === 'kneel') look.push('Victory formation');
  const rec = recommendDefense(g, userTeam);
  return { look, recommendation: `${rec.preset} — ${rec.why}` };
}
export { ctxOf };

/** Hand recruiting at your positions to your assistants (or take it back). They use the same weekly
 *  points, scouting and offer rules as every AI program; your own board and actions still work. */
export function setAutoRecruit(w: WorldState, on: boolean): Result {
  const sid = userSchool(w);
  if (!sid) return no('You are not employed.');
  w.user.autoRecruit = on;
  if (on) withRng(w, (rng) => rebuildBoards(w, rng, sid, { offense: false, defense: false }, sid));
  return ok(on ? 'Your assistants now run recruiting: they build the board, make calls and offer scholarships each week.' : 'You are running recruiting again. The staff keep the targets they already have.');
}

/** Coordinators start from the head coach's target list: fill the user's board with the staff's
 *  best targets at the positions the user recruits. */
export function seedBoard(w: WorldState, n = 15): Result {
  const sid = userSchool(w); if (!sid) return no('You are not employed.');
  if (w.day > rulesetFor(w).recruiting.nationalSigningDay) return no('The recruiting cycle is over.');
  withRng(w, (rng) => rebuildBoards(w, rng, sid, { offense: false, defense: false }, sid));
  const cands = w.programs[sid].board.map((id) => w.prospects[id]).filter((p) => p && p.status === 'open' && userControls(w, p.pos) && !w.user.board.includes(p.id))
    .sort((a, b) => b.stars - a.stars || scoutEst(w, b, sid).est - scoutEst(w, a, sid).est);
  const add = cands.slice(0, Math.max(0, Math.min(n, 40 - w.user.board.length)));
  for (const p of add) w.user.board.push(p.id);
  return add.length ? ok(`Added ${add.length} targets from the head coach's list.`) : no('No open targets at your positions right now.');
}

// ---------------------------------------------------------------- transfer portal recruiting
function portalGuard(w: WorldState, pid: string): string | null {
  const p = w.players[pid]; const sid = userSchool(w);
  if (!p || !sid) return 'Not available.';
  if (p.portal !== 'entered' || !p.portalList) return `${p.first} ${p.last} is not in the portal right now.`;
  if (!userControls(w, p.pos)) return `Recruiting ${p.pos}s belongs to the ${unitOfPos(p.pos)} staff.`;
  if (p.portalList.length <= 3 && !p.portalList.includes(sid)) return `He's down to his final three and you're not on it.`;
  return null;
}
/** Call a portal player and pitch two topics (1h, weekly). */
export function portalPitch(w: WorldState, pid: string, topics: Cat[]): Result {
  const g = portalGuard(w, pid); if (g) return no(g);
  if (!canCall(w, pid)) return no('You already called him this week.');
  const e = spendHours(w, 1); if (e) return no(e);
  const p = w.players[pid];
  const r = pitchCall(w, { id: p.id, pos: p.pos, state: p.state, r: p.r, stars: p.stars }, topics.length ? topics : (['pt'] as Cat[]));
  logPitch(w, pid, 'Portal call', r);
  return ok(`Call: ${r.total >= 0 ? '+' : ''}${r.total}. ${r.lines.map((l) => l.text).join(' ')} ${r.tip}`.trim());
}
/** Offer a portal player a spot; you get onto his list if you can use him and he likes you more than his weakest suitor. */
export function portalOffer(w: WorldState, pid: string): Result {
  const g = portalGuard(w, pid); if (g) return no(g);
  const sid = userSchool(w)!, p = w.players[pid];
  if (p.portalList!.includes(sid)) return no(`You're already on his list.`);
  const mine = portalTotal(w, p, sid);
  if (mine === null) return no(`He wouldn't start for you: your depth chart at ${p.pos} is already better.`);
  (p.portalScore ??= {})[sid] = portalFit(w, p, sid, null)!;
  if (p.portalList!.length < 5) { p.portalList!.push(sid); return ok(`Offer made. You're on his list.`); }
  const weakest = p.portalList!.map((s) => ({ s, v: portalTotal(w, p, s) ?? 0 })).sort((a, b) => a.v - b.v)[0];
  if (mine > weakest.v) { p.portalList = p.portalList!.map((s) => (s === weakest.s ? sid : s)); return ok(`Offer made. You bumped ${w.schools[weakest.s].name} off his Top ${p.portalList.length}.`); }
  return no(`He thanked you, but you're not in his top ${p.portalList!.length} yet. Pitch him first.`);
}

// ---------------------------------------------------------------- in-game substitutions
import { invalidateCtx } from './engine/context';
/** Start or bench a player for the rest of this game only (the season depth chart is unchanged). */
export function liveSub(w: WorldState, pos: Pos, playerId: string, to: 'start' | 'bench'): Result {
  const g = w.live, sid = userSchool(w);
  if (!g || !sid || g.userTeam !== sid) return no('No game in progress.');
  const unit = unitOfPos(pos);
  if (!unitAuthority(w, unit)) return no(`The ${roleName(unit)} makes ${pos} substitutions.`);
  const ctx = g.homeId === sid ? g.ctx.home : g.ctx.away;
  const list: string[] = ctx.depth[pos] ?? [];
  if (!list.includes(playerId)) return no('That player is not available at this position.');
  const rest = list.filter((x: string) => x !== playerId);
  ctx.depth[pos] = to === 'start' ? [playerId, ...rest] : [...rest, playerId];
  invalidateCtx(ctx);
  const p = w.players[playerId];
  if (to === 'bench' && p) p.morale = clamp(p.morale - 2, 0, 100);
  return ok(`${p ? `${p.first} ${p.last}` : 'Player'} ${to === 'start' ? 'goes in' : 'heads to the bench'} at ${pos}.`);
}
