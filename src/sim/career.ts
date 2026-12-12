// Evaluations, job security, vacancies, searches, offers and the coaching carousel.
import type { Coach, Evaluation, JobOffer, Role, WorldState } from './types';
import { Rng, clamp } from './rng';
import { authorityFor, hire, makeCoach, nextId, placeUser, releaseCoach, salaryFor, tierOf, userCoach, userSchool } from './world';
import { addNews, sendInbox } from './news';
import { allRecords, rankOf, rulesetFor, withRng } from './season';
import { applyPackage, applyRetention } from './negotiate';
import { ovr } from './players';
import { OFF_POS, DEF_POS } from './types';
import { userRunsStaff, staffPool, seedSearch } from './staff';

// ------------------------------------------------------------- unit metrics
export interface UnitMetric { ypp: number; ppg: number; oppAdj: number; games: number; talent: number }
/** Yards per play is the primary unit metric: it is not distorted by short fields created by the other unit's turnovers. */
export function unitMetrics(w: WorldState, season = w.season): Record<string, { off: UnitMetric; def: UnitMetric }> {
  const acc: Record<string, { op: number; oy: number; opts: number; dp: number; dy: number; dpts: number; g: number; opps: string[] }> = {};
  for (const id of Object.keys(w.schools)) acc[id] = { op: 0, oy: 0, opts: 0, dp: 0, dy: 0, dpts: 0, g: 0, opps: [] };
  const games = Object.values(w.games).filter((g) => g.season === season && g.status === 'final' && g.result);
  for (const g of games) {
    const b = w.boxes[g.result!.boxId]; if (!b) continue;
    for (const [me, op, mine, theirs] of [[g.homeId, g.awayId, b.team.home, b.team.away], [g.awayId, g.homeId, b.team.away, b.team.home]] as const) {
      const a = acc[me];
      a.op += mine.plays; a.oy += mine.yds; a.opts += mine.pts; a.dp += theirs.plays; a.dy += theirs.yds; a.dpts += theirs.pts; a.g++; a.opps.push(op);
    }
  }
  const raw: Record<string, { offYpp: number; defYpp: number }> = {};
  for (const [id, a] of Object.entries(acc)) raw[id] = { offYpp: a.op ? a.oy / a.op : 5.5, defYpp: a.dp ? a.dy / a.dp : 5.5 };
  const talent = (id: string, unit: 'offense' | 'defense') => {
    const pr = w.programs[id];
    const ps = (unit === 'offense' ? OFF_POS : DEF_POS).flatMap((pos) => (pr.depth[pos] ?? []).slice(0, pos === 'OL' ? 5 : pos === 'WR' || pos === 'DL' ? 3 : 2));
    const vals = ps.map((pid) => w.players[pid]).filter(Boolean).map(ovr);
    return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 50;
  };
  const out: Record<string, { off: UnitMetric; def: UnitMetric }> = {};
  for (const [id, a] of Object.entries(acc)) {
    const oppDefAvg = a.opps.length ? a.opps.reduce((s, o) => s + raw[o].defYpp, 0) / a.opps.length : 5.5;
    const oppOffAvg = a.opps.length ? a.opps.reduce((s, o) => s + raw[o].offYpp, 0) / a.opps.length : 5.5;
    out[id] = {
      off: { ypp: raw[id].offYpp, ppg: a.g ? a.opts / a.g : 0, oppAdj: raw[id].offYpp - oppDefAvg, games: a.g, talent: talent(id, 'offense') },
      def: { ypp: raw[id].defYpp, ppg: a.g ? a.dpts / a.g : 0, oppAdj: oppOffAvg - raw[id].defYpp, games: a.g, talent: talent(id, 'defense') },
    };
  }
  return out;
}

function percentile(values: number[], v: number) { const below = values.filter((x) => x < v).length; return values.length ? below / values.length : 0.5; }

export function expectedWinPct(w: WorldState, schoolId: string) {
  const pr = w.programs[schoolId];
  return clamp(0.2 + pr.expectations / 130, 0.15, 0.9);
}

export function evaluateCoach(w: WorldState, c: Coach, metrics = unitMetrics(w)): Evaluation | null {
  if (!c.job) return null;
  const sid = c.job.schoolId, s = w.schools[sid];
  const rec = allRecords(w)[sid];
  const wp = rec.w + rec.l ? rec.w / (rec.w + rec.l) : 0.5;
  const exp = expectedWinPct(w, sid);
  const notes: string[] = [];
  const subIds = Object.values(w.schools).filter((x) => x.subdivision === s.subdivision).map((x) => x.id);
  const teamComponent = clamp(50 + (wp - exp) * 120, 0, 100);
  if (c.job.role === 'OC' || c.job.role === 'DC') {
    const unit = c.job.role === 'OC' ? 'off' : 'def';
    const m = metrics[sid][unit];
    const adjVals = subIds.map((id) => metrics[id][unit].oppAdj);
    const talVals = subIds.map((id) => metrics[id][unit].talent);
    const perf = percentile(adjVals, m.oppAdj), tal = percentile(talVals, m.talent);
    const over = perf - tal;
    const score = clamp(perf * 70 + over * 40 + teamComponent * 0.12 + 5, 0, 100);
    const label = unit === 'off' ? 'offense' : 'defense';
    notes.push(`${unit === 'off' ? 'Offense' : 'Defense'}: ${m.ypp.toFixed(2)} yds/play ${unit === 'off' ? 'gained' : 'allowed'} (${m.oppAdj >= 0 ? '+' : ''}${m.oppAdj.toFixed(2)} vs opponents' norms) — ${Math.round(perf * 100)}th percentile in ${s.subdivision}.`);
    notes.push(`Unit talent ranks ${Math.round(tal * 100)}th percentile; ${over > 0.1 ? 'clearly outperforming its talent' : over < -0.1 ? 'underperforming its talent' : 'roughly in line with its talent'}.`);
    notes.push(`Points per game ${unit === 'off' ? 'scored' : 'allowed'}: ${m.ppg.toFixed(1)} (shown for context; yards per play is not inflated by short fields from the other unit's turnovers).`);
    notes.push(`Team record ${rec.w}-${rec.l} vs expected ~${Math.round(exp * 100)}% wins: team results count for ${teamComponent > 55 ? 'a little extra credit' : teamComponent < 45 ? 'a small deduction' : 'little either way'}.`);
    void label;
    return { season: w.season, role: c.job.role, score: Math.round(score), unitRankPct: Math.round(perf * 100), teamComponent: Math.round(teamComponent), notes };
  }
  if (c.job.role === 'HC') {
    const score = clamp(teamComponent * 0.75 + (w.programs[sid].momentum - 50) * 0.2 + 12, 0, 100);
    notes.push(`Record ${rec.w}-${rec.l} (${Math.round(wp * 100)}%) against an expectation of ~${Math.round(exp * 100)}% for ${s.name}.`);
    notes.push(`Final ranking position: #${rankOf(w, sid)} in ${s.subdivision}.`);
    return { season: w.season, role: 'HC', score: Math.round(score), teamComponent: Math.round(teamComponent), notes };
  }
  return { season: w.season, role: c.job.role, score: 50, teamComponent: Math.round(teamComponent), notes: ['Position coach evaluation not modeled in detail.'] };
}

const diffMult = (w: WorldState) => (w.user.difficulty === 'relaxed' ? 0.6 : w.user.difficulty === 'hot-seat' ? 1.4 : 1);

/** Security change with explanation. HCs judged on wins vs expectation; coordinators on their unit. */
function updateSecurity(w: WorldState, c: Coach, ev: Evaluation) {
  const pr = w.programs[c.job!.schoolId];
  const patience = pr.patience / 100;
  const mult = c.isUser ? diffMult(w) : 1;
  const tenure = w.season - c.job!.startSeason;
  const delta = ((ev.score - 50) * 0.8 * (1 - patience * 0.5) + (tenure === 0 ? 8 : 0)) * (ev.score < 50 ? mult : 1);
  c.security = Math.round(clamp(c.security + delta, 0, 100));
  c.securityNotes = [`${w.season}: evaluation ${ev.score}/100 → security ${delta >= 0 ? '+' : ''}${Math.round(delta)} (school patience ${pr.patience}).`, ...ev.notes];
}

export function endRegularSeasonCareer(w: WorldState, rng: Rng) {
  const key = `career-eval:${w.season}`;
  if (w.processed[key]) return; w.processed[key] = true;
  const metrics = unitMetrics(w);
  for (const c of Object.values(w.coaches)) {
    if (!c.job || c.job.role === 'POS' || c.job.role === 'ST') continue;
    const ev = evaluateCoach(w, c, metrics); if (!ev) continue;
    c.lastEval = ev; updateSecurity(w, c, ev);
    c.reputation = Math.round(clamp(c.reputation + (ev.score - 50) / 7, 5, 99));
    if (c.isUser) sendInbox(w, 'Athletic Director', `${w.season} evaluation: ${ev.score}/100`, [...ev.notes, '', `Job security now ${c.security}/100.`, ...c.securityNotes.slice(0, 1)].join('\n'), 'evaluation');
  }
  // firings: head coaches first, then coordinators under retained HCs
  for (const c of Object.values(w.coaches)) {
    if (!c.job || c.job.role !== 'HC') continue;
    const tenure = w.season - c.job.startSeason;
    const threshold = c.isUser ? 18 : 22;
    if (c.security < threshold && tenure >= 1 && rng.chance(c.isUser ? 0.8 : 0.75)) fire(w, c, 'Fired after the regular season');
  }
  for (const c of Object.values(w.coaches)) {
    if (!c.job || (c.job.role !== 'OC' && c.job.role !== 'DC')) continue;
    const ev = c.lastEval!;
    const hcId = w.programs[c.job.schoolId].staff.HC;
    if (!hcId) continue; // HC search pending; the new HC decides
    if (w.coaches[hcId]?.isUser && w.coaches[hcId].job?.authority.staffHiring) {
      if (ev.score < 40) sendInbox(w, 'Staff review', `${c.job.role} ${c.first} ${c.last}: ${ev.score}/100`, `Your ${c.job.role === 'OC' ? 'offensive' : 'defensive'} coordinator graded ${ev.score}/100 this season. Staff decisions are yours: keep him, or replace him from Staff & career → Staff.`, 'career');
      continue;
    }
    if (ev.score < 28 && c.security < 35 && rng.chance(c.isUser ? 0.5 * diffMult(w) : 0.6)) fire(w, c, `Dismissed by head coach after a poor ${c.job.role === 'OC' ? 'offensive' : 'defensive'} season`);
  }
  // AI coaches with strong evaluations draw interest
  for (const c of Object.values(w.coaches)) {
    if (c.isUser || !c.job || !c.lastEval) continue;
    if (c.lastEval.score > 86 && w.schools[c.job.schoolId].subdivision === 'FBS') addNews(w, 'carousel', `${c.first} ${c.last} (${c.job.role}, ${w.schools[c.job.schoolId].name}) is drawing interest after an excellent season.`, [c.job.schoolId], [c.id]);
  }
}

export function fire(w: WorldState, c: Coach, note: string) {
  if (!c.job) return;
  const sid = c.job.schoolId, role = c.job.role;
  const name = `${c.first} ${c.last}`;
  c.history.push(entryFor(w, c, note));
  releaseCoach(w, c.id, note);
  addNews(w, 'carousel', `${w.schools[sid].name} parts ways with ${role} ${name}.`, [sid], [c.id]);
  vacate(w, sid, role);
  if (c.isUser) sendInbox(w, 'Athletic Director', 'You have been relieved of your duties', `${note}. Your contract buyout will be honored. Other programs can still hire you — watch your inbox and the job board.`, 'career');
  // assistants of a fired head coach: the user (if coordinator there) is now under uncertainty
  if (role === 'HC') {
    const u = userCoach(w);
    if (u.job?.schoolId === sid) sendInbox(w, 'Staff', 'Head coach fired — your status is uncertain', `${name} was fired. The incoming head coach will decide whether to retain you. Strong evaluations and scheme compatibility improve your chances.`, 'career');
  }
}

function entryFor(w: WorldState, c: Coach, note?: string) {
  const sid = c.job!.schoolId; const rec = allRecords(w)[sid];
  return { season: w.season, schoolId: sid, role: c.job!.role, w: rec.w, l: rec.l, unitRank: c.lastEval?.unitRankPct, unitScore: c.lastEval?.score, note };
}

export function vacate(w: WorldState, schoolId: string, role: Role) {
  const pr = w.programs[schoolId];
  if (role === 'POS') return;
  if (pr.vacancy.some((v) => v.role === role)) return;
  pr.vacancy.push({ role, since: w.day, candidates: [] });
  // interim for HC during the season
  if (role === 'HC' && (w.phase === 'regular' || w.phase === 'postseason')) {
    const interim = pr.staff.DC ?? pr.staff.OC;
    if (interim) { pr.vacancy[pr.vacancy.length - 1].interim = interim; }
  }
}

// ------------------------------------------------------------- candidates & searches
export function attractiveness(w: WorldState, schoolId: string, role: Role) {
  const pr = w.programs[schoolId], s = w.schools[schoolId];
  const tier = tierOf(s) === 'power' ? 30 : tierOf(s) === 'g5' ? 15 : 0;
  return pr.prestige + tier + (role === 'HC' ? 25 : role === 'OC' || role === 'DC' ? 8 : 0);
}

// ------------------------------------------------------------- the coaching ladder
/** Rung of a job: FCS coordinator 1, FCS HC 2, G5 coordinator 2.5, G5 HC and Power coordinator 4,
 *  blue-blood coordinator 5, Power HC 6, blue-blood HC 7. */
export function jobLevel(w: WorldState, schoolId: string, role: Role): number {
  const s = w.schools[schoolId]; if (!s) return 0;
  const t = tierOf(s), elite = t === 'power' && (w.programs[schoolId]?.prestige ?? s.prestige) >= 78;
  if (role === 'HC') return t === 'fcs' ? 2 : t === 'g5' ? 4 : elite ? 7 : 6;
  if (role === 'OC' || role === 'DC') return t === 'fcs' ? 1 : t === 'g5' ? 2.5 : elite ? 5 : 4;
  return t === 'fcs' ? 0 : t === 'g5' ? 1 : 2;
}
/** Highest rung a coach has held; coaches without a record are placed by reputation. */
export function careerLevel(w: WorldState, c: Coach): number {
  let best = c.job ? jobLevel(w, c.job.schoolId, c.job.role) : 0;
  for (const h of c.history) best = Math.max(best, jobLevel(w, h.schoolId, h.role));
  if (!c.job && !c.history.length) best = c.reputation >= 75 ? 5 : c.reputation >= 60 ? 4 : c.reputation >= 45 ? 2.5 : 1;
  return best;
}
const LADDER_WHY: Record<number, string> = {
  7: 'Blue-blood programs hire proven Power-conference head coaches or top coordinators from elite programs.',
  6: 'Power-conference programs hire Group of Five head coaches or Power-conference coordinators.',
  5: 'Coordinator jobs at elite programs go to proven FBS coordinators.',
  4: 'These jobs go to FBS coordinators or winning FCS head coaches.',
  2.5: 'FBS coordinator jobs go to FCS head coaches or coordinators with a track record.',
};
/** Why a coach is too many rungs below a job, or null if the jump is plausible. Reputation 80+ allows one extra rung. */
export function ladderBlock(w: WorldState, c: Coach, schoolId: string, role: Role): string | null {
  const target = jobLevel(w, schoolId, role), have = careerLevel(w, c);
  const reach = 2 + (c.reputation >= 80 ? 1 : 0);
  if (target - have <= reach) return null;
  return LADDER_WHY[target] ?? 'Build your résumé one rung at a time.';
}

function qualifies(w: WorldState, c: Coach, schoolId: string, role: Role): boolean {
  const s = w.schools[schoolId], t = tierOf(s);
  if (ladderBlock(w, c, schoolId, role)) return false;
  const need = role === 'HC' ? (t === 'power' ? 68 : t === 'g5' ? 52 : 38) : (t === 'power' ? 52 : t === 'g5' ? 40 : 22);
  if (c.reputation < need) return false;
  if (role === 'OC' && c.offScheme === 'option' && w.programs[schoolId].offScheme !== 'option' && !c.isUser) return false;
  return true;
}

function candidateScore(w: WorldState, c: Coach, schoolId: string, role: Role, rng: Rng) {
  const s = w.schools[schoolId];
  let sc = c.reputation + (c.lastEval?.score ?? 50) * 0.5 + (c.homeState === s.state ? 6 : 0) + rng.next() * 8;
  if (role === 'OC') sc += c.attrs.tactics * 0.2 + (c.job?.role === 'OC' ? 8 : c.job?.role === 'DC' ? -15 : 0);
  if (role === 'DC') sc += c.attrs.tactics * 0.2 + (c.job?.role === 'DC' ? 8 : c.job?.role === 'OC' ? -15 : 0);
  if (role === 'HC') sc += c.attrs.leadership * 0.2 + c.attrs.recruiting * 0.15 + (c.job?.role === 'HC' ? 6 : 0);
  if (c.isUser && w.user.offers.some((o) => o.schoolId === schoolId && o.status === 'declined')) sc -= 100;
  if (c.isUser && (w.counters[`interest:${schoolId}`] ?? 0) > 0) sc += 8;
  return sc;
}

function buildShortlist(w: WorldState, schoolId: string, role: Role, rng: Rng): string[] {
  const myAttr = attractiveness(w, schoolId, role);
  const pool = Object.values(w.coaches).filter((c) => {
    if (c.retired || c.age > 68) return false;
    if (c.job?.schoolId === schoolId && !(role === 'HC' && (c.job.role === 'OC' || c.job.role === 'DC'))) return false;
    if (!qualifies(w, c, schoolId, role)) return false;
    if (c.job) {
      const cur = attractiveness(w, c.job.schoolId, c.job.role);
      if (cur >= myAttr + 5) return false; // would not move down
      if (c.job.role === 'HC' && role !== 'HC' && !c.isUser) return false;
    }
    return true;
  });
  const scored = pool.map((c) => ({ c, sc: candidateScore(w, c, schoolId, role, rng) })).sort((a, b) => b.sc - a.sc);
  return scored.slice(0, 6).map((x) => x.c.id);
}

/** True once the program's season is over (no scheduled games left this season). */
function seasonDone(w: WorldState, schoolId: string) {
  return !Object.values(w.games).some((g) => g.season === w.season && g.status !== 'final' && (g.homeId === schoolId || g.awayId === schoolId));
}
function lastGameDay(w: WorldState, schoolId: string) {
  const gs = Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === schoolId || g.awayId === schoolId));
  return Math.max(w.day, ...gs.map((g) => g.day));
}

export function processSearches(w: WorldState, rng: Rng) {
  // searches run after the regular season and through the offseason; in-season vacancies keep an interim
  const inSeason = w.phase === 'regular' || w.phase === 'preseason';
  for (const o of w.user.offers) if (o.status === 'open' && w.day > o.deadline) {
    o.status = 'expired';
    sendInbox(w, `${w.schools[o.schoolId].name} Athletics`, 'Offer expired', `Our ${o.role} offer has expired; we are moving on with our search.`, 'career');
  }
  for (const pr of Object.values(w.programs)) {
    for (const v of [...pr.vacancy]) {
      if (inSeason && v.role === 'HC' && v.interim) continue;
      if (v.role !== 'HC' && userRunsStaff(w, pr.id)) {
        seedSearch(w, pr.id, v.role);
        const wk = `staff-warn:${pr.id}:${v.role}:${v.since}`;
        if (w.day - v.since >= 21 && !w.processed[wk]) { w.processed[wk] = true; sendInbox(w, 'Athletic Director', `${v.role} job still open`, `Your ${v.role} job has been open three weeks. If it is still empty in two weeks I will hire someone.`, 'career'); }
        if (w.day - v.since < 35) continue;
        const best = staffPool(w, pr.id, v.role).find((x) => x.free) ?? null;
        const s = w.schools[pr.id];
        const id = best?.id ?? makeCoach(w, rng, { level: tierOf(s) === 'power' ? 58 : tierOf(s) === 'g5' ? 50 : 42, homeState: s.state }).id;
        completeHire(w, id, pr.id, v.role, rng);
        sendInbox(w, 'Athletic Director', `${v.role} hired for you`, `The ${v.role} job sat open for five weeks, so I hired ${w.coaches[id].first} ${w.coaches[id].last}.`, 'career');
        continue;
      }
      if (w.user.offers.some((o) => o.schoolId === pr.id && o.role === v.role && o.status === 'open')) continue; // waiting for the user
      if (!v.candidates.length && w.day - v.since <= 21) {
        if (w.day - v.since < 2) continue;
        v.candidates = buildShortlist(w, pr.id, v.role, rng);
        if (v.candidates.length && v.role === 'HC') addNews(w, 'carousel', `${w.schools[pr.id].name} ${v.role} search: shortlist includes ${v.candidates.slice(0, 3).map((id) => w.coaches[id].last).join(', ')}.`, [pr.id], v.candidates.slice(0, 3));
      }
      const next = v.candidates.shift();
      if (!next) {
        if (w.day - v.since > 10 || !inSeason) { // shortlist exhausted (or 3+ weeks): promote/hire a fresh coach so vacancies never stall
          const s = w.schools[pr.id];
          const c = makeCoach(w, rng, { level: tierOf(s) === 'power' ? 60 : tierOf(s) === 'g5' ? 52 : 44, homeState: s.state });
          completeHire(w, c.id, pr.id, v.role, rng);
        }
        continue;
      }
      const cand = w.coaches[next];
      if (!cand || cand.retired) continue;
      if (cand.isUser) { makeUserOffer(w, pr.id, v.role, rng); continue; }
      const cur = cand.job ? attractiveness(w, cand.job.schoolId, cand.job.role) : 0;
      const gain = attractiveness(w, pr.id, v.role) - cur;
      const accept = !cand.job || (gain > 0 && rng.chance(clamp(0.35 + gain / 40 - cand.loyalty / 300, 0.05, 0.95)));
      if (accept) {
        // a coach in season stays through his team's final game: announcement now, effective later
        completeHire(w, cand.id, pr.id, v.role, rng);
      } else addNews(w, 'carousel', `${cand.first} ${cand.last} turns down ${w.schools[pr.id].name}.`, [pr.id], [cand.id]);
    }
  }
}

export function completeHire(w: WorldState, coachId: string, schoolId: string, role: Role, rng: Rng) {
  const c = w.coaches[coachId], pr = w.programs[schoolId];
  const from = c.job ? { sid: c.job.schoolId, role: c.job.role } : null;
  if (c.job) { c.history.push(entryFor(w, c, `Left for ${w.schools[schoolId].name}`)); releaseCoach(w, c.id, `Hired by ${w.schools[schoolId].name}`); }
  if (from && from.role !== 'POS') vacate(w, from.sid, from.role);
  pr.vacancy = pr.vacancy.filter((v) => v.role !== role);
  const prevHolder = pr.staff[role as 'HC'];
  if (prevHolder && prevHolder !== coachId) releaseCoach(w, prevHolder, 'Replaced');
  hire(w, coachId, schoolId, role, role === 'HC' ? rng.int(4, 6) : rng.int(2, 3));
  addNews(w, 'carousel', `${w.schools[schoolId].name} hires ${c.first} ${c.last} as ${role}${from ? ` (from ${w.schools[from.sid].name})` : ''}.`, [schoolId, ...(from ? [from.sid] : [])], [coachId]);
  if (role === 'OC') { pr.offScheme = c.offScheme; pr.prep.offense.familiarity = Math.round(pr.prep.offense.familiarity * 0.6); }
  if (role === 'DC') { pr.defScheme = c.defScheme; pr.prep.defense.familiarity = Math.round(pr.prep.defense.familiarity * 0.6); }
  if (role === 'HC') newHeadCoachStaffDecisions(w, schoolId, rng);
  // players react to staff changes
  for (const id of pr.roster) { const p = w.players[id]; if (p) p.dissatisfaction = clamp(p.dissatisfaction + (role === 'HC' ? 12 : 5), 0, 100); }
}

function newHeadCoachStaffDecisions(w: WorldState, schoolId: string, rng: Rng) {
  const pr = w.programs[schoolId];
  const hc = w.coaches[pr.staff.HC!];
  if (hc.isUser && hc.job?.authority.staffHiring) {
    const names = (['OC', 'DC', 'ST'] as const).map((r) => { const c = pr.staff[r] ? w.coaches[pr.staff[r]!] : null; return `${r}: ${c ? `${c.first} ${c.last} (rep ${Math.round(c.reputation)}, ${r === 'DC' ? c.defScheme : c.offScheme})` : 'vacant'}`; });
    for (const r of ['OC', 'DC', 'ST'] as const) if (!pr.staff[r]) { vacate(w, schoolId, r); seedSearch(w, schoolId, r); }
    sendInbox(w, 'Athletic Director', 'Your staff, your call', `You inherit this staff:\n${names.join('\n')}\n\nKeep anyone you like or replace them in Staff & career → Staff. Open jobs stay open until you hire; if a coordinator job is still empty after five weeks, I will fill it for you.`, 'career');
    return;
  }
  for (const role of ['OC', 'DC'] as const) {
    const id = pr.staff[role];
    if (!id) { vacate(w, schoolId, role); continue; }
    const c = w.coaches[id];
    const score = c.lastEval?.score ?? 50;
    const fit = role === 'OC' ? (c.offScheme === hc.offScheme ? 0.15 : 0) : (c.defScheme === hc.defScheme ? 0.15 : 0);
    const keepP = clamp(0.25 + score / 150 + fit, 0.1, 0.92);
    if (rng.chance(keepP)) {
      if (c.isUser) sendInbox(w, `${hc.first} ${hc.last} (new head coach)`, 'You have been retained', `The new head coach is keeping you as ${role}. Evaluation score ${score}/100 ${fit ? 'and scheme compatibility' : ''} helped.`, 'career');
    } else {
      c.history.push(entryFor(w, c, `Not retained by new HC ${hc.last}`));
      releaseCoach(w, id, `Not retained by new head coach ${hc.first} ${hc.last}`);
      vacate(w, schoolId, role);
      addNews(w, 'carousel', `New ${w.schools[schoolId].name} coach ${hc.last} will not retain ${role} ${c.first} ${c.last}.`, [schoolId], [id]);
      if (c.isUser) sendInbox(w, 'Athletic Director', 'You were not retained', `New head coach ${hc.first} ${hc.last} is hiring his own ${role}. You are now a free agent; programs with vacancies can still contact you.`, 'career');
    }
  }
}

// ------------------------------------------------------------- user offers
function makeUserOffer(w: WorldState, schoolId: string, role: Role, rng: Rng) {
  const u = userCoach(w), s = w.schools[schoolId], pr = w.programs[schoolId];
  if (w.user.offers.some((o) => o.schoolId === schoolId && o.status === 'open')) return;
  const salary = Math.round(salaryFor(role, s, pr.prestige, u.reputation) * rng.float(0.95, 1.12) / 5000) * 5000;
  const years = role === 'HC' ? 5 : 3;
  const curSid = userSchool(w);
  const effectiveDay = curSid && !seasonDone(w, curSid) ? lastGameDay(w, curSid) + 1 : w.day + 2;
  const hcId = role === 'HC' ? null : pr.staff.HC;
  const offer: JobOffer = {
    id: nextId(w, 'o'), schoolId, role, salary, years, buyout: Math.round(salary * Math.min(3, years) * 0.4), authority: authorityFor(role, s.subdivision),
    hcId, made: w.day, deadline: w.day + 6, effectiveDay, status: 'open', notes: [],
  };
  const rec = allRecords(w)[schoolId];
  const unitTalent = unitMetrics(w)[schoolId];
  offer.notes.push(`${s.name} (${s.subdivision}, ${w.conferences[s.conference].short}) — prestige ${pr.prestige}, facilities ${pr.facilities}.`);
  offer.notes.push(`Current record ${rec.w}-${rec.l}. Expectations: ~${Math.round(expectedWinPct(w, schoolId) * 100)}% wins; patience ${pr.patience}.`);
  offer.notes.push(`Roster: offense talent ${unitTalent.off.talent.toFixed(0)}, defense talent ${unitTalent.def.talent.toFixed(0)} (avg starter OVR).`);
  offer.notes.push(pr.finances.participatesRevShare ? `Participates in revenue sharing: ~$${(pr.finances.athleteCompPool * pr.finances.footballShare / 1e6).toFixed(1)}M football allocation (estimate).` : `${s.aid === 'need-based' ? 'Need-based aid only (Ivy rules)' : 'No institutional athlete revenue sharing'}.`);
  offer.notes.push(hcId ? `Reports to head coach ${w.coaches[hcId].first} ${w.coaches[hcId].last}.` : 'Reports to the athletic director.');
  offer.notes.push(`Takes effect ${effectiveDay > w.day + 2 ? 'after your current team’s final game' : 'immediately'}.`);
  w.user.offers.push(offer);
  sendInbox(w, `${s.name} Athletics`, `Job offer: ${role} at ${s.name}`, offer.notes.join('\n') + `\n\nSalary $${salary.toLocaleString()} × ${years} yrs. Respond by day ${offer.deadline - w.day} from now.`, 'offer', { type: 'job-offer', ref: offer.id, deadline: offer.deadline });
  addNews(w, 'carousel', `${s.name} has reportedly contacted ${u.first} ${u.last} about its ${role} opening.`, [schoolId], [u.id]);
  // current employer may try to retain
  if (curSid && u.lastEval && u.lastEval.score >= 60 && u.job) {
    const raise = Math.round(u.job.salary * 0.15 / 5000) * 5000;
    offer.counter = raise;
    sendInbox(w, `${w.schools[curSid].name} Athletics`, 'We want you to stay', `We will add $${raise.toLocaleString()} per year if you stay. (Applied automatically if you decline the ${s.name} offer.)`, 'career');
  }
}

export function respondToOffer(w: WorldState, offerId: string, accept: boolean): string {
  const o = w.user.offers.find((x) => x.id === offerId);
  if (!o || o.status !== 'open') return 'Offer is no longer open.';
  if (w.day > o.deadline) { o.status = 'expired'; return 'Offer expired.'; }
  const s = w.schools[o.schoolId];
  if (!accept) {
    o.status = 'declined';
    const pr = w.programs[o.schoolId];
    const v = pr.vacancy.find((x) => x.role === o.role);
    if (v) v.candidates = v.candidates.filter((id) => id !== w.user.coachId);
    const u = userCoach(w);
    if (o.counter && u.job) { u.job.salary += o.counter; u.relationships[u.job.schoolId] = (u.relationships[u.job.schoolId] ?? 0) + 10; }
    if (u.job) applyRetention(w, o);
    addNews(w, 'carousel', `${u.first} ${u.last} turns down ${s.name}.`, [o.schoolId], [u.id]);
    return `Declined ${s.name}.`;
  }
  o.status = 'accepted';
  for (const other of w.user.offers) if (other.status === 'open' && other.id !== o.id) other.status = 'withdrawn';
  w.user.pendingMove = { offerId: o.id, effectiveDay: o.effectiveDay };
  const u = userCoach(w);
  addNews(w, 'carousel', `${s.name} announces ${u.first} ${u.last} as its next ${o.role} (effective ${o.effectiveDay <= w.day + 2 ? 'immediately' : 'after the season'}).`, [o.schoolId], [u.id]);
  // the new school stops searching
  w.programs[o.schoolId].vacancy = w.programs[o.schoolId].vacancy.filter((v) => v.role !== o.role);
  applyPendingMove(w);
  return `Accepted ${o.role} at ${s.name}.`;
}

/** Employer switches only on the effective date and never during a live game. */
export function applyPendingMove(w: WorldState) {
  const pm = w.user.pendingMove;
  if (!pm || w.live || w.day < pm.effectiveDay) return;
  const o = w.user.offers.find((x) => x.id === pm.offerId)!;
  const u = userCoach(w);
  const old = u.job ? { sid: u.job.schoolId, role: u.job.role } : null;
  if (u.job) u.history.push(entryFor(w, u, `Left for ${w.schools[o.schoolId].name}`));
  const pr = w.programs[o.schoolId];
  const displaced = pr.staff[o.role as 'HC'];
  placeUser(w, o.schoolId, o.role as 'HC' | 'OC' | 'DC');
  const uj = u.job!;
  uj.salary = o.salary; uj.years = o.years; uj.buyout = o.buyout; uj.authority = o.authority;
  applyPackage(w, o);
  if (displaced && displaced !== u.id) vacate(w, o.schoolId, 'POS');
  if (old) vacate(w, old.sid, old.role);
  w.user.pendingMove = undefined;
  w.user.board = [];
  sendInbox(w, `${w.schools[o.schoolId].name} Athletics`, `Welcome to ${w.schools[o.schoolId].name}`, `You are now ${o.role}. Your permissions changed today: ${describeAuthority(o.authority)}.${old ? ` ${w.schools[old.sid].name} continues without you and is searching for a replacement.` : ''}`, 'career');
  if (o.role === 'HC') withRng(w, (rng) => newHeadCoachStaffDecisions(w, o.schoolId, rng));
}

export function describeAuthority(a: JobOffer['authority']) {
  const parts: string[] = [];
  if (a.callOffense) parts.push('offensive calls'); if (a.callDefense) parts.push('defensive calls');
  if (a.offenseRecruit) parts.push('offensive recruiting'); if (a.defenseRecruit) parts.push('defensive recruiting');
  if (a.gameManagement) parts.push('game management (4th downs, timeouts, kicks)'); if (a.budget) parts.push('program budget');
  if (a.staffHiring) parts.push('staff hiring');
  parts.push(`${Math.round(a.unitAllocation * 100)}% of football athlete-compensation allocation`);
  return parts.join(', ');
}

export function seasonEndCareer(w: WorldState, rng: Rng) {
  const u = userCoach(w);
  // record history line for everyone still employed
  for (const c of Object.values(w.coaches)) if (c.job && (c.job.role !== 'POS') && !c.history.some((h) => h.season === w.season && h.schoolId === c.job!.schoolId)) c.history.push(entryFor(w, c));
  for (const o of w.user.offers) if (o.status === 'open' && w.day > o.deadline) o.status = 'expired';
  if (!u.job) sendInbox(w, 'Agent', 'You are unemployed', 'Use the Career screen job board to express interest in open positions. Searches across the country continue as you advance.', 'career');
  void rng;
}

export function midseasonCheck(w: WorldState, rng: Rng) {
  const r = rulesetFor(w);
  const week = Math.floor((w.day - r.calendar.week1Day) / 7) + 1;
  if (week < 7) return;
  const recs = allRecords(w);
  for (const pr of Object.values(w.programs)) {
    const hcId = pr.staff.HC; if (!hcId) continue;
    const c = w.coaches[hcId];
    if (c.isUser && w.user.difficulty === 'relaxed') continue;
    const rec = recs[pr.id];
    const exp = expectedWinPct(w, pr.id);
    const wp = rec.w / Math.max(1, rec.w + rec.l);
    if (rec.l >= 5 && wp < exp - 0.4 && w.season > c.job!.startSeason && rng.chance(0.15)) {
      const key = `midfire:${w.season}:${pr.id}`;
      if (w.processed[key]) continue; w.processed[key] = true;
      fire(w, c, `Fired midseason after a ${rec.w}-${rec.l} start`);
      const v = pr.vacancy.find((x) => x.role === 'HC');
      if (v?.interim) addNews(w, 'carousel', `${w.coaches[v.interim].first} ${w.coaches[v.interim].last} named interim head coach at ${w.schools[pr.id].name}.`, [pr.id], [v.interim]);
    }
  }
}

/** Mid-season: tell the user when their unit's performance is drawing attention (no offer guaranteed). */
export function updateUserInterest(w: WorldState) {
  const u = userCoach(w);
  if (!u.job || (u.job.role !== 'OC' && u.job.role !== 'DC')) return;
  const key = `interest-note:${w.season}:${Math.floor(w.day / 21)}`;
  if (w.processed[key]) return;
  const ev = evaluateCoach(w, u);
  if (ev && ev.unitRankPct !== undefined && ev.unitRankPct >= 80) {
    w.processed[key] = true;
    u.lastEval = ev;
    sendInbox(w, 'Agent', 'Your unit is getting noticed', `Your ${u.job.role === 'DC' ? 'defense' : 'offense'} ranks in the ${ev.unitRankPct}th percentile (opponent-adjusted). Programs keep lists of rising coordinators; interest is likely, offers are not guaranteed.`, 'career');
  }
}

export function expressInterest(w: WorldState, schoolId: string) {
  w.counters[`interest:${schoolId}`] = (w.counters[`interest:${schoolId}`] ?? 0) + 1;
  const pr = w.programs[schoolId];
  for (const v of pr.vacancy) if (!v.candidates.includes(w.user.coachId) && qualifies(w, userCoach(w), schoolId, v.role)) v.candidates.unshift(w.user.coachId);
}
export { qualifies, makeUserOffer };
