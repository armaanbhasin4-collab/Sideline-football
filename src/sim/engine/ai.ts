// AI coaching decisions. AI only sees: game situation, its own personnel, the opponent's visible
// personnel, scouting tendencies and plays it has already observed this game. Never the pending call.
import type { DefCall, LiveGameState, OffCall, OffCategory } from '../types';
import type { Rng } from '../rng';
import type { Ruleset } from '../../data/ruleset2026';
import { CONCEPTS, COVERAGES, DEF_SCHEMES, OFF_SCHEMES, conceptFor, formationFor } from './playbook';
import { aggregate, type GameTeamCtx } from './context';
import { fgProbability } from './game';

const otherT = (g: LiveGameState, t: string) => (t === g.homeId ? g.awayId : g.homeId);
const ctx = (g: LiveGameState, t: string): GameTeamCtx => (t === g.homeId ? g.ctx.home : g.ctx.away);
const margin = (g: LiveGameState, t: string) => (t === g.homeId ? g.score.home - g.score.away : g.score.away - g.score.home);
const secondsLeftHalf = (g: LiveGameState) => (g.quarter === 1 || g.quarter === 3 ? g.clock + 900 : g.clock);
const lateGame = (g: LiveGameState) => g.quarter === 4;

export function situationBucket(g: LiveGameState): string {
  if (g.ballOn >= 80) return 'redzone';
  if ((g.quarter === 2 || g.quarter === 4) && g.clock < 150) return 'twomin';
  if (g.down === 1) return 'first';
  if (g.distance <= 3) return 'short';
  if (g.distance >= 7) return 'long';
  return 'medium';
}

function tempoFor(g: LiveGameState, team: string, schemeTempo: number): OffCall['tempo'] {
  const m = margin(g, team);
  if ((lateGame(g) && m < 0 && g.clock < 360) || (g.quarter === 2 && g.clock < 130)) return 'hurry';
  if (lateGame(g) && m > 0 && g.clock < 600) return 'milk';
  if (lateGame(g) && m < -8 && g.clock < 600) return 'hurry';
  return schemeTempo > 0.6 ? 'hurry' : 'normal';
}

export function shouldKneel(g: LiveGameState, team: string): boolean {
  const m = margin(g, team);
  if (g.ot.period > 0) return false;
  const oppTo = team === g.homeId ? g.timeouts.away : g.timeouts.home;
  const kneels = 4 - g.down + (g.down === 1 ? 0 : 0);
  if (g.quarter === 4 && m > 0) {
    const drain = kneels * 42 - oppTo * 40;
    if (drain >= g.clock) return true;
  }
  if (g.quarter === 2 && g.clock <= 25 && g.ballOn < 40 && m >= 0) return true;
  return false;
}

export function aiOffCall(g: LiveGameState, team: string, rng: Rng, _rules: Ruleset): OffCall {
  const c = ctx(g, team), opp = ctx(g, otherT(g, team));
  const scheme = OFF_SCHEMES[c.offScheme] ?? OFF_SCHEMES.multiple;
  if (g.phase === 'scrimmage' && shouldKneel(g, team)) return { concept: 'inside_zone', formation: 'single12', tempo: 'milk', special: 'kneel' };
  const m = margin(g, team);
  const myTo = team === g.homeId ? g.timeouts.home : g.timeouts.away;
  if (g.clockRunning && myTo === 0 && m <= 0 && (g.quarter === 4 || g.quarter === 2) && g.clock < 30 && g.clock > 3 && g.down < 4) {
    return { concept: 'slant_flat', formation: 'gun11', tempo: 'hurry', special: 'spike' };
  }
  const w = { ...scheme.weights } as Record<OffCategory, number>;
  const mul = (cats: OffCategory[], f: number) => { for (const k of cats) w[k] *= f; };
  const runs: OffCategory[] = ['inside_run', 'outside_run', 'option'];
  const passes: OffCategory[] = ['quick_pass', 'mid_pass', 'deep_pass', 'screen', 'play_action'];
  // scheme weights describe the menu; real FBS play-calling runs about 52% of the time
  mul(runs, 1.6);
  if (g.down >= 3 && g.distance >= 7) { mul(runs, 0.25); mul(['mid_pass', 'deep_pass'], 1.8); mul(['play_action'], 0.6); }
  else if (g.distance <= 2) { mul(['inside_run', 'option'], 1.9); mul(['deep_pass'], 0.5); mul(['play_action'], 1.3); }
  if (g.down === 2 && g.distance <= 3) mul(['play_action', 'deep_pass'], 1.5);
  if (g.ballOn >= 80) { mul(['deep_pass'], 0.25); mul(['screen'], 0.6); }
  if (g.ballOn >= 95) { mul(['inside_run'], 2); mul(['quick_pass', 'play_action'], 1.2); mul(['mid_pass'], 0.5); }
  if (g.ballOn <= 5) { mul(['deep_pass', 'play_action'], 0.4); mul(['inside_run'], 1.5); }
  const tempo = tempoFor(g, team, scheme.tempo);
  if (tempo === 'hurry' && m <= 0 && (lateGame(g) || g.quarter === 2)) { mul(runs, 0.3); mul(['quick_pass', 'mid_pass'], 1.6); }
  if (tempo === 'milk') { mul(runs, 2.2); mul(['deep_pass'], 0.3); }
  if (lateGame(g) && m < -14) { mul(['deep_pass'], 1.8); mul(runs, 0.5); }
  if (g.quarter >= 3 && m >= 10) mul(runs, 1.2 + Math.min(0.8, (m - 10) / 20)); // protect a lead: run and shorten the game
  // talent comparison (visible personnel)
  const A = aggregate(c), B = aggregate(opp);
  const runEdge = (A.ol.rbk * 0.6 + A.rb.car * 0.4) - (B.dl.rsd * 0.55 + B.lb.rsd * 0.45);
  const passEdge = (A.qb.tha * 0.4 + A.wr.rte * 0.3 + A.ol.pbk * 0.3) - (B.cb.cov * 0.5 + B.s.cov * 0.25 + B.dl.prs * 0.25);
  mul(runs, Math.exp(runEdge / 25)); mul(passes, Math.exp(passEdge / 25));
  if (c.plan) { mul(runs, Math.exp(0.45 * c.plan.run)); mul(['deep_pass', 'play_action'], Math.exp(0.35 * c.plan.aggr)); }
  // learn from this game
  const memo = g.memory[team] ?? {};
  for (const k of Object.keys(w) as OffCategory[]) {
    const r = memo[k];
    // judged against what that kind of play usually gains, so passing's higher yards per play does not snowball
    const par = runs.includes(k) ? 4.4 : 6.6;
    if (r && r.n >= 2) w[k] *= 1 + Math.max(-0.45, Math.min(0.55, (r.y / r.n - par) / 9));
  }
  // opponent defensive tendency this game: PA vs run-heavy calls
  const dt = g.tendencies[otherT(g, team)] ?? {};
  const runCalls = dt['def:run'] ?? 0, total = (dt['def:run'] ?? 0) + (dt['def:pass'] ?? 0) + (dt['def:balanced'] ?? 0);
  if (total >= 6 && runCalls / total > 0.45) mul(['play_action'], 1.5);
  // decision quality: weaker playcallers drift toward uniform choices
  const noise = Math.max(0.05, (100 - c.tacticsO) / 220);
  const cats = Object.keys(w).filter((k) => w[k as OffCategory] > 0) as OffCategory[];
  const total2 = cats.reduce((a, k) => a + w[k], 0);
  // the drift is split evenly between runs and passes (there are more pass categories than run ones)
  const nRun = cats.filter((k) => runs.includes(k)).length, nPass = cats.length - nRun;
  const weights = cats.map((k) => (w[k] / total2) * (1 - noise) + noise * (nRun && nPass ? 0.5 / (runs.includes(k) ? nRun : nPass) : 1 / cats.length));
  const cat = rng.weighted(cats, weights);
  const concept = conceptFor(c.offScheme, cat, (a) => rng.pick(a));
  return { concept, formation: formationFor(c.offScheme, concept, (a) => rng.pick(a)), tempo };
}

/** Predicted run probability for the offense from what the defense can know. */
export function predictRun(g: LiveGameState, defTeam: string): number {
  const off = otherT(g, defTeam);
  const b = situationBucket(g);
  const prior: Record<string, number> = { first: 0.52, short: 0.66, medium: 0.48, long: 0.25, redzone: 0.55, twomin: 0.18 };
  let p = prior[b] ?? 0.5;
  const m = margin(g, off);
  if (lateGame(g) && m > 0) p += 0.18;
  if (lateGame(g) && m < -7) p -= 0.18;
  // live tendencies
  const t = g.tendencies[off] ?? {};
  const r = t[`${b}:run`] ?? 0, pa = t[`${b}:pass`] ?? 0;
  if (r + pa > 0) p = (p * 5 + r) / (5 + r + pa);
  // season scouting, weighted by defensive preparation
  const oc = ctx(g, off), dc = ctx(g, defTeam);
  const st = oc.tendencies ?? {};
  const sr = (st.inside_run ?? 0) + (st.outside_run ?? 0) + (st.option ?? 0);
  const sp = (st.quick_pass ?? 0) + (st.mid_pass ?? 0) + (st.deep_pass ?? 0) + (st.screen ?? 0) + (st.play_action ?? 0);
  if (sr + sp > 20) { const seasonRun = sr / (sr + sp); const wgt = (dc.prepD / 100) * 0.35; p = p * (1 - wgt) + seasonRun * wgt; }
  return Math.max(0.05, Math.min(0.95, p));
}

export function aiDefCall(g: LiveGameState, team: string, rng: Rng, _rules: Ruleset): DefCall {
  const c = ctx(g, team);
  const scheme = DEF_SCHEMES[c.defScheme] ?? DEF_SCHEMES['43'];
  const off = otherT(g, team);
  const noise = Math.max(0.05, (100 - c.tacticsD) / 200);
  let pRun = predictRun(g, team);
  pRun = pRun * (1 - noise) + rng.next() * noise;
  const m = margin(g, team);
  const ot = g.tendencies[off] ?? {};
  const edgeHeavy = ((ot['cat:outside_run'] ?? 0) + (ot['cat:option'] ?? 0)) >= 4;
  const deepHeavy = (ot['cat:deep_pass'] ?? 0) + (ot['cat:play_action'] ?? 0) >= 4;
  const screenHeavy = (ot['cat:screen'] ?? 0) >= 3;
  if (g.ballOn >= 96 && g.distance <= 4) return { front: 'goal', coverage: 'c0', pressure: rng.chance(0.4) ? 'lb' : 'none', emphasis: pRun > 0.5 ? 'run' : 'balanced', contain: false };
  if (lateGame(g) && m > 0 && m <= 16 && g.clock < 120 && g.distance > 5) return { front: 'dime', coverage: 'c4', pressure: 'none', emphasis: 'pass', contain: true };
  const emphasis: DefCall['emphasis'] = pRun > 0.6 ? 'run' : pRun < 0.36 ? 'pass' : 'balanced';
  const front = emphasis === 'pass' ? (scheme.fronts.includes('dime') && g.distance >= 10 ? 'dime' : scheme.fronts.includes('nickel') ? 'nickel' : 'base') : 'base';
  let blitzP = scheme.blitzRate * (g.down === 3 && g.distance >= 6 ? 1.5 : 1) * (screenHeavy ? 0.6 : 1);
  if (lateGame(g) && m > 7) blitzP *= 0.6;
  if (c.plan) blitzP = Math.min(0.85, blitzP * Math.exp(0.5 * c.plan.blitz));
  const pressure: DefCall['pressure'] = rng.chance(blitzP) ? (rng.chance(0.12) ? 'zero' : rng.chance(0.35) ? 'db' : 'lb') : 'none';
  let covs = [...scheme.coverages];
  if (pressure === 'zero') covs = ['c0'];
  else if (pressure !== 'none') covs = covs.filter((x) => COVERAGES[x].man || x === 'c3').length ? covs.filter((x) => COVERAGES[x].man || x === 'c3') : covs;
  const covW = covs.map((x) => (deepHeavy && COVERAGES[x].deep >= 2 ? 2 : 1) * (emphasis === 'run' && COVERAGES[x].deep <= 1 ? 1.5 : 1) * (c.avoidCov === x && covs.length > 1 ? 0.3 : 1));
  const coverage = rng.weighted(covs, covW);
  return { front, coverage, pressure, emphasis, contain: edgeHeavy || (emphasis === 'run' && rng.chance(0.3)) };
}

export function aiFourth(g: LiveGameState, team: string): 'go' | 'punt' | 'fg' {
  const c = ctx(g, team);
  const k = aggregate(c).k;
  const dist = 117 - g.ballOn;
  const fgP = fgProbability(dist, k.kpw, k.kac, g.weather.wind);
  const m = margin(g, team);
  const late = g.quarter >= 4;
  const tLeft = g.quarter >= 4 ? g.clock : 9999;
  if (g.ot.period > 0) {
    if (g.ot.possCount === 1 && m < 0 && m >= -3 && fgP > 0.35 && m === -3) return 'fg';
    if (g.ot.possCount === 1 && m < -3) return 'go';
    return fgP > 0.45 && g.distance > 2 ? 'fg' : 'go';
  }
  if (late && m < 0 && tLeft < 120) { if (m >= -3 && fgP > 0.3) return 'fg'; return 'go'; }
  if (late && m < -8 && tLeft < 360) return g.ballOn > 20 || g.distance <= 4 ? 'go' : 'punt';
  if (g.quarter === 2 && g.clock < 8 && fgP > 0.25) return 'fg';
  const agg = c.aggressiveness;
  if (g.distance <= 1 && g.ballOn >= 35 + (1 - agg) * 15) return 'go';
  if (fgP >= 0.55) return g.distance <= 2 && g.ballOn >= 90 && agg > 0.4 ? 'go' : 'fg';
  if (g.ballOn >= 55 && g.distance <= 3 + Math.round(agg * 2)) return 'go';
  if (g.ballOn >= 62 && fgP > 0.35) return 'fg';
  if (late && m > 0 && tLeft < 200) return 'punt';
  return 'punt';
}

export function aiPat(g: LiveGameState, team: string): 'kick' | 'two' {
  const m = margin(g, team); // already includes the 6 points
  if (g.quarter === 4 && g.clock < 600) { if ([-2, 1, 5, -5, -9, -10, 12].includes(m)) return 'two'; }
  if (g.quarter === 4 && g.clock < 900 && [-2, 1, 5].includes(m)) return 'two';
  return 'kick';
}

export function aiTimeout(g: LiveGameState, team: string, role: 'offense' | 'defense'): boolean {
  if (!g.clockRunning || g.ot.period > 0) return false;
  const to = team === g.homeId ? g.timeouts.home : g.timeouts.away;
  if (to <= 0) return false;
  const m = margin(g, team);
  if (role === 'defense') {
    // stop the clock to get the ball back
    if (g.quarter === 4 && m <= 0 && m >= -16 && g.clock < 170) return true;
    if (g.quarter === 2 && g.clock < 60 && g.ballOn < 30 && g.down >= 2) return true;
    return false;
  }
  if ((g.quarter === 4 && m <= 0 && g.clock < 130) || (g.quarter === 2 && g.clock < 50 && g.ballOn >= 45)) return g.clock > 4;
  return false;
}

/** Simple situational recommendation for the user call sheet (staff advice, visible reasoning). */
export function recommendOffense(g: LiveGameState, team: string): { cat: OffCategory; why: string } {
  const b = situationBucket(g);
  const opp = otherT(g, team);
  const dt = g.tendencies[opp] ?? {};
  const runHeavy = (dt['def:run'] ?? 0) > (dt['def:pass'] ?? 0) + 2;
  if (b === 'long') return { cat: runHeavy ? 'play_action' : 'mid_pass', why: `${g.down === 3 ? 'Third' : 'Second'} and long: intermediate concepts beat sticks${runHeavy ? '; they keep loading the box' : ''}.` };
  if (b === 'short') return { cat: 'inside_run', why: 'Short yardage: downhill run, or play action if they sell out.' };
  if (b === 'redzone') return { cat: 'quick_pass', why: 'Compressed field: quick game and inside runs; avoid deep shots.' };
  if (b === 'twomin') return { cat: 'quick_pass', why: 'Two-minute: get out of bounds, keep the clock in mind.' };
  return { cat: runHeavy ? 'play_action' : 'inside_run', why: runHeavy ? 'Defense keeps calling run emphasis: play action should be open.' : 'Stay on schedule on early downs.' };
}
export function recommendDefense(g: LiveGameState, team: string): { preset: string; why: string } {
  const p = predictRun(g, team);
  if (g.ballOn >= 96) return { preset: 'goal', why: 'Goal line: heavy front.' };
  if (p > 0.6) return { preset: 'runstop', why: `Staff projects ${(p * 100).toFixed(0)}% run in this situation from tendencies.` };
  if (p < 0.33) return { preset: g.distance >= 8 ? 'quarters' : 'manblitz', why: `Staff projects ${((1 - p) * 100).toFixed(0)}% pass here.` };
  return { preset: 'base', why: 'Balanced situation — stay sound.' };
}
export { CONCEPTS };

// ---------------------------------------------------------------- special teams plans
import type { STPlan } from '../types';
/**
 * AI staffs pick a special teams plan for each game from their own personnel, the opponent's
 * returners and kicker, the weather and the head coach's aggressiveness. Seeded per game and team,
 * so it is reproducible and never consumes the world RNG.
 */
export function aiSTPlan(self: GameTeamCtx, opp: GameTeamCtx, weather: { wind: number; rain: boolean }, rng: Rng): STPlan & { why: string[] } {
  const why: string[] = [];
  const pr = (c: GameTeamCtx, id: string | undefined) => (id ? c.pl[id]?.r : undefined);
  const oppReturner = pr(opp, opp.depth.RB[1] ?? opp.depth.WR[2] ?? opp.depth.RB[0]);
  const retThreat = oppReturner ? (oppReturner.spd * 0.6 + oppReturner.agi * 0.4) : 56; // ~46..72 (10th-90th pct)
  const myK = aggregate(self).k, myP = aggregate(self).p, oppP = aggregate(opp).p;
  const aggr = self.aggressiveness; // ~0.2..0.5
  const myRet = pr(self, self.depth.RB[1] ?? self.depth.WR[2] ?? self.depth.RB[0]);
  const myRetQ = myRet ? myRet.spd * 0.6 + myRet.agi * 0.4 : 56;
  const noise = () => rng.normal(0, 0.12);

  // kickoff: squib against dangerous returners or with a weak leg
  const squibScore = (retThreat - 66) / 14 + (52 - myK.kpw) / 22 + noise();
  const kick: STPlan['kick'] = squibScore > 0.25 ? 'squib' : 'deep';
  if (kick === 'squib') why.push(retThreat > 66 ? 'squibbing away from a dangerous returner' : 'squibbing with a short-legged kicker');

  // punt: rugby in wind or with a weak punter, directional against good returners
  const rugbyScore = (weather.wind - 10) / 10 + (61 - myP.kpw) / 9 + noise();
  const dirScore = (retThreat - 67) / 12 + (myP.kac - 62) / 50 + noise();
  const punt: STPlan['punt'] = rugbyScore > 0.3 && rugbyScore >= dirScore - 0.2 ? 'rugby' : dirScore > 0.45 ? 'directional' : 'normal';
  if (punt !== 'normal') why.push(punt === 'rugby' ? 'rugby punts for wind or a weaker punter' : 'directional punts to limit returns');

  // kick return: play it safe with a weak returner or in rain
  const kr: STPlan['kr'] = (myRetQ < 50 ? 0.35 : 0) + (weather.rain ? 0.3 : 0) - aggr * 0.4 + noise() > 0.0 ? 'safe' : 'return';
  // punt return: aggressive staffs rush weak or slow punt units; cautious ones fair-catch in bad weather
  const blockScore = (aggr - 0.35) * 3 + (58 - oppP.kpw) / 30 + noise();
  const fairScore = (weather.rain ? 0.35 : 0) + (weather.wind > 15 ? 0.25 : 0) + (myRetQ < 48 ? 0.3 : 0) + noise();
  const prc: STPlan['pr'] = blockScore > 0.3 ? 'block' : fairScore > 0.35 ? 'fair' : 'return';
  if (prc === 'block') why.push('rushing punts for blocks');
  return { kick, punt, kr, pr: prc, why };
}
