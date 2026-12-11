// Transfer portal: dissatisfaction → considering → entered (window only) → committed → enrolled.
import type { Player, WorldState } from './types';
import { Rng, clamp } from './rng';
import { ovr, fullName } from './players';
import { STARTERS } from './engine/context';
import { addNews, sendInbox } from './news';
import { userCoach, userSchool, tierOf } from './world';
import { unitOfPos } from './types';
import { endCommitmentsFor, canCommit, commit } from './finance';
import { departPlayer, rulesetFor } from './season';
import { nilStatus } from './nil';

export function depthRank(w: WorldState, p: Player): number {
  const d = w.programs[p.schoolId!]?.depth[p.pos] ?? [];
  const i = d.indexOf(p.id); return i < 0 ? 99 : i;
}

export function computeDissatisfaction(w: WorldState, p: Player): { value: number; reasons: string[] } {
  const reasons: string[] = [];
  let v = p.dissatisfaction * 0.5;
  const rank = depthRank(w, p), n = STARTERS[p.pos];
  if (rank >= n && ovr(p) >= 60 && p.eligUsed >= 1) { v += 25 + (rank - n) * 4; reasons.push(`buried on the depth chart (#${rank + 1} at ${p.pos})`); }
  if (p.morale < 50) { v += (50 - p.morale) * 0.6; reasons.push('low morale'); }
  const broken = p.promises.map((id) => w.promises[id]).filter((x) => x?.status === 'broken').length;
  if (broken) { v += broken * 25; reasons.push('a broken promise'); }
  if (p.familiarity < 35) { v += 8; reasons.push('poor fit in the current scheme'); }
  const pr = w.programs[p.schoolId!];
  if (pr && tierOf(w.schools[pr.id]) !== 'power' && ovr(p) >= 72) { v += 15; reasons.push('could move up to a bigger program'); }
  if (p.nilAnnual > 0) v -= 20;
  if (pr && p.schoolId === userSchool(w)) { const st = nilStatus(w, p); if (st.mood === 'underpaid' && st.value > 60_000) { v += 14; reasons.push(`underpaid in NIL (earns ${Math.round(st.total / 1000)}K, worth about ${Math.round(st.value / 1000)}K)`); } }
  return { value: Math.round(clamp(v, 0, 100)), reasons };
}

export function portalStage(w: WorldState, rng: Rng, stage: 'season-end' | 'open' | 'close') {
  const key = `portal:${w.season}:${stage}`;
  if (w.processed[key]) return; w.processed[key] = true;
  const sid = userSchool(w);
  if (stage === 'season-end') {
    for (const p of Object.values(w.players)) {
      if (!p.schoolId || p.eligUsed >= 3 && p.year >= 5) continue;
      const d = computeDissatisfaction(w, p);
      p.dissatisfaction = d.value;
      if (d.value >= 55) {
        p.portal = 'considering';
        if (p.schoolId === sid && userCanRetain(w, p)) sendInbox(w, 'Position coach', `${fullName(p)} may enter the portal`, `${p.pos} ${fullName(p)} is considering a transfer: ${d.reasons.join(', ')}. Talk to him (Portal & Retention screen) before the window opens.`, 'retention', { type: 'retention', ref: p.id, deadline: rulesetFor(w).portal.windows[0][0] });
      }
    }
    // AI programs try to retain their own (same rules as the user)
    for (const p of Object.values(w.players)) {
      if (p.portal !== 'considering' || p.schoolId === sid && userCanRetain(w, p)) continue;
      const pr = w.programs[p.schoolId!];
      if (ovr(p) >= 68 && pr.finances.participatesRevShare && rng.chance(0.5)) {
        const hc = pr.staff.HC; if (!hc) continue;
        const amt = Math.round((ovr(p) - 60) * 12_000);
        if (!canCommit(w, pr.id, { playerId: p.id, annual: amt, years: 1, kind: 'retention', note: 'AI retention', byCoachId: hc })) {
          commit(w, pr.id, { playerId: p.id, annual: amt, years: 1, kind: 'retention', note: 'Retention agreement', byCoachId: hc });
          p.portal = 'none'; p.dissatisfaction -= 30;
        }
      }
    }
  }
  if (stage === 'open') {
    let n = 0;
    for (const p of Object.values(w.players)) {
      if (p.portal !== 'considering') continue;
      if (rng.chance(clamp(p.dissatisfaction / 100, 0.2, 0.9))) {
        p.portal = 'entered'; n++;
        p.history.push(`Entered the transfer portal from ${w.schools[p.schoolId!].name} (${w.season})`);
        if (ovr(p) >= 70 || p.schoolId === sid) addNews(w, 'portal', `${w.schools[p.schoolId!].abbr} ${p.pos} ${fullName(p)} enters the transfer portal.`, [p.schoolId!], [p.id]);
      } else p.portal = 'none';
    }
    addNews(w, 'portal', `Transfer portal opens: ${n} players entered on day one.`, [], []);
    matchTransfers(w, rng);
  }
  if (stage === 'close') {
    matchTransfers(w, rng);
    for (const p of Object.values(w.players)) {
      if (p.portal !== 'entered') continue;
      if (rng.chance(0.5)) { p.portal = 'none'; p.history.push('Withdrew from the portal and returned'); }
      else departPlayer(w, p, 'Left the program via the portal (no destination)');
    }
  }
}

function userCanRetain(w: WorldState, p: Player) {
  const c = userCoach(w);
  if (!c.job || c.job.schoolId !== p.schoolId) return false;
  const u = unitOfPos(p.pos);
  return c.job.role === 'HC' || (u === 'offense' && c.job.authority.offenseRecruit) || (u === 'defense' && c.job.authority.defenseRecruit);
}

/** Schools evaluate portal players against real needs; the player chooses among offers. */
export function matchTransfers(w: WorldState, rng: Rng) {
  const entered = Object.values(w.players).filter((p) => p.portal === 'entered').sort((a, b) => ovr(b) - ovr(a));
  for (const p of entered) {
    const from = p.schoolId!;
    const offers: { sid: string; score: number }[] = [];
    for (const pr of Object.values(w.programs)) {
      if (pr.id === from) continue;
      const d = pr.depth[p.pos] ?? [];
      const n = STARTERS[p.pos];
      const worstStarter = d.slice(0, n).map((id) => w.players[id]).filter(Boolean).map(ovr);
      const bar = worstStarter.length < n ? 0 : Math.min(...worstStarter);
      if (ovr(p) < bar + 2) continue;
      if (w.schools[pr.id].aid === 'need-based' && p.academics < 75) continue;
      const s = w.schools[pr.id];
      const score = pr.prestige * 0.6 + (ovr(p) - bar) * 1.5 + (s.state === p.state ? 8 : 0) + (pr.finances.participatesRevShare ? 10 : 0) + rng.next() * 15;
      offers.push({ sid: pr.id, score });
    }
    if (!offers.length) continue;
    offers.sort((a, b) => b.score - a.score);
    const dest = offers[Math.min(offers.length - 1, rng.chance(0.7) ? 0 : 1)].sid;
    moveTransfer(w, p, dest);
  }
}

export function moveTransfer(w: WorldState, p: Player, dest: string) {
  const from = p.schoolId!;
  endCommitmentsFor(w, p.id, from, 'transferred');
  const src = w.programs[from];
  src.roster = src.roster.filter((x) => x !== p.id);
  for (const pos of Object.keys(src.depth)) src.depth[pos] = src.depth[pos].filter((x) => x !== p.id);
  const dst = w.programs[dest];
  dst.roster.push(p.id); (dst.depth[p.pos] ??= []).push(p.id);
  p.schoolId = dest; p.portal = 'none'; p.portalDest = undefined; p.nilAnnual = 0; p.familiarity = 20; p.dissatisfaction = 0; p.morale = 70;
  p.history.push(`Transferred from ${w.schools[from].name} to ${w.schools[dest].name} (${w.season})`);
  addNews(w, 'portal', `${p.pos} ${fullName(p)} transfers from ${w.schools[from].name} to ${w.schools[dest].name}.`, [from, dest], [p.id]);
}

/** Retention conversation. Promises are tracked; contradictory starter promises are rejected. */
export function retentionTalk(w: WorldState, playerId: string, plan: 'development' | 'depth' | 'starter', rng: Rng): string {
  const p = w.players[playerId];
  if (!p) return 'Unknown player.';
  if (!userCanRetain(w, p)) return 'That player is outside your authority.';
  const key = `talk:${w.season}:${playerId}`;
  if (w.processed[key]) return 'You already met with him this cycle.';
  w.processed[key] = true;
  const c = userCoach(w);
  let effect = 10 + c.attrs.leadership / 6;
  let text = 'You walked him through a development plan.';
  if (plan === 'depth') { effect += 8; text = 'You promised a real shot in the position competition.'; }
  if (plan === 'starter') {
    const promisedStarters = Object.values(w.promises).filter((x) => x.schoolId === p.schoolId && x.kind === 'starter' && x.status === 'open' && w.players[x.playerId]?.pos === p.pos && x.season === w.season + 1).length;
    if (promisedStarters >= STARTERS[p.pos]) return `You have already promised every ${p.pos} starting job for next season — that promise would not be credible.`;
    const id = `pr${Object.keys(w.promises).length + 1}`;
    w.promises[id] = { id, schoolId: p.schoolId!, coachId: c.id, playerId: p.id, kind: 'starter', season: w.season + 1, made: w.day, status: 'open', text: `Starting ${p.pos} in ${w.season + 1}` };
    p.promises.push(id);
    effect += 25; text = `You promised him the starting ${p.pos} job next season. That promise will be tracked.`;
  }
  p.dissatisfaction = clamp(p.dissatisfaction - effect * rng.float(0.6, 1.2), 0, 100);
  if (p.dissatisfaction < 50 && p.portal === 'considering') p.portal = 'none';
  return `${text} Dissatisfaction now ${Math.round(p.dissatisfaction)}${p.portal === 'none' ? ' — he plans to stay.' : ' — still considering a transfer.'}`;
}
