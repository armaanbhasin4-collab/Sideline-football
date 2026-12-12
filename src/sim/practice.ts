// Practice resolves once per scheduled session (idempotent key). Effects: opponent prep, scheme
// familiarity/installation, fatigue, injury exposure and player development.
import type { Player, PracticePlan, RatingKey, WorldState, Pos } from './types';
import { Rng, clamp } from './rng';
import { POS_WEIGHTS, ovr, fullName } from './players';
import { OFF_SCHEMES, DEF_SCHEMES } from './engine/playbook';
import { OFF_POS, DEF_POS } from './types';
import { STARTERS } from './engine/context';
import { skill } from './skills';

export const EMPHASES: Record<'offense' | 'defense', { id: string; name: string; desc: string }[]> = {
  offense: [
    { id: 'ball_security', name: 'Ball security', desc: 'Fewer fumbles; develops carrying' },
    { id: 'pass_protection', name: 'Pass protection', desc: 'Better protection; develops OL pass blocking' },
    { id: 'run_blocking', name: 'Run blocking', desc: 'Stronger run game; develops run blocking' },
    { id: 'red_zone', name: 'Red-zone execution', desc: 'Better separation inside the 20' },
    { id: 'third_down', name: 'Third downs', desc: 'Better execution on 3rd down' },
    { id: 'two_minute', name: 'Two-minute', desc: 'Better hurry-up execution late in halves' },
    { id: 'crowd_noise', name: 'Crowd noise', desc: 'Fewer false starts on the road' },
  ],
  defense: [
    { id: 'tackling', name: 'Tackling', desc: 'Better run fits; develops tackling' },
    { id: 'pursuit', name: 'Pursuit angles', desc: 'Limits outside runs' },
    { id: 'coverage_communication', name: 'Coverage communication', desc: 'Fewer busts; develops coverage' },
    { id: 'pass_rush', name: 'Pass rush', desc: 'More pressure; develops rush moves' },
    { id: 'option_defense', name: 'Option defense', desc: 'Assignment football vs option teams' },
    { id: 'third_down', name: 'Third downs', desc: 'Get off the field on 3rd down' },
  ],
};
const EMPH_DEV: Record<string, RatingKey> = { ball_security: 'car', pass_protection: 'pbk', run_blocking: 'rbk', tackling: 'tak', coverage_communication: 'cov', pass_rush: 'prs' };

export function normalizeAlloc(a: PracticePlan['alloc']): PracticePlan['alloc'] {
  const keys = Object.keys(a) as (keyof PracticePlan['alloc'])[];
  const t = keys.reduce((s, k) => s + Math.max(0, a[k]), 0) || 1;
  const o = { ...a };
  for (const k of keys) o[k] = Math.round((Math.max(0, a[k]) / t) * 100);
  return o;
}

export function unitPlayers(w: WorldState, schoolId: string, unit: 'offense' | 'defense'): Player[] {
  const ps = unit === 'offense' ? OFF_POS : DEF_POS;
  return w.programs[schoolId].roster.map((id) => w.players[id]).filter((p) => p && ps.includes(p.pos));
}

function addRating(p: Player, k: RatingKey, amt: number, rng: Rng) {
  // probabilistic rounding keeps integers without universal boosts
  const whole = Math.floor(amt), frac = amt - whole;
  const inc = whole + (rng.chance(frac) ? 1 : 0);
  if (inc) p.r[k] = clamp(p.r[k] + inc, 1, 99);
  return inc;
}

export function aiPlan(w: WorldState, schoolId: string, unit: 'offense' | 'defense', rng: Rng): PracticePlan {
  const pr = w.programs[schoolId];
  const prep = pr.prep[unit];
  const install = prep.familiarity < 55 ? 30 : 18;
  const tired = unitPlayers(w, schoolId, unit).reduce((a, p) => a + p.fatigue, 0) / 40;
  const emph = rng.shuffle([...EMPHASES[unit].map((e) => e.id)]).slice(0, 2);
  return {
    intensity: tired > 1 ? 2 : 3,
    alloc: normalizeAlloc({ install, position: 25, conditioning: 14, film: 15, situational: 14, recovery: tired > 1 ? 18 : 10 }),
    emphasis: unit === 'offense' ? ['ball_security', emph[0]] : ['tackling', emph[0]],
  };
}

export interface PracticeResult { reports: string[]; improvers: { id: string; delta: number }[]; injuries: string[] }

export function resolvePractice(w: WorldState, schoolId: string, unit: 'offense' | 'defense', key: string, rng: Rng, opts: { offseason?: boolean } = {}): PracticeResult | null {
  const pk = `practice:${schoolId}:${unit}:${key}`;
  if (w.processed[pk]) return null;
  w.processed[pk] = true;
  const pr = w.programs[schoolId];
  const plan = pr.practice[unit];
  const a = normalizeAlloc(plan.alloc);
  const coachId = unit === 'offense' ? pr.staff.OC ?? pr.staff.HC : pr.staff.DC ?? pr.staff.HC;
  const coach = coachId ? w.coaches[coachId] : null;
  const teaching = coach?.attrs.teaching ?? 50, scouting = coach?.attrs.scouting ?? 50;
  const assistants = pr.staff.assistants.map((id) => w.coaches[id]?.attrs.teaching ?? 45);
  const staffTeach = teaching * 0.6 + (assistants.reduce((x, y) => x + y, 0) / Math.max(1, assistants.length)) * 0.4;
  const prep = pr.prep[unit];
  const I = clamp(plan.intensity, 1, 5);
  const sch = unit === 'offense' ? OFF_SCHEMES[pr.offScheme] : DEF_SCHEMES[pr.defScheme];
  const schemeSize = unit === 'offense' ? (sch as any)?.concepts?.length ?? 15 : ((sch as any)?.fronts?.length ?? 3) * ((sch as any)?.coverages?.length ?? 4);
  const reports: string[] = [];
  // opponent preparation (only in season)
  if (!opts.offseason) prep.prep = Math.round(clamp(25 + a.film * 1.1 + a.situational * 0.9 + scouting / 5 + I * 3 + (plan.emphasis.length ? 4 : 0), 0, 100));
  // installation and familiarity
  const capacity = 8 + prep.familiarity / 5 + staffTeach / 12;
  prep.installed = clamp(prep.installed + a.install / 12, 0, schemeSize * 1.4);
  const famGain = (a.install * 0.09 * (staffTeach / 65) + a.film * 0.04 + I * 0.4) * (1 + 0.07 * skill(coach, 'scheme'));
  let dilution = 0;
  if (prep.installed > capacity) { dilution = (prep.installed - capacity) * 0.7; reports.push(`Installing ${Math.round(prep.installed)} concepts outpaces what the unit can absorb (~${Math.round(capacity)}); familiarity is being diluted.`); }
  prep.familiarity = Math.round(clamp(prep.familiarity + famGain - dilution - 1.2, 5, 99));
  // players
  const players = unitPlayers(w, schoolId, unit);
  const depthStarters = new Set<string>();
  for (const pos of (unit === 'offense' ? OFF_POS : DEF_POS) as Pos[]) for (const id of (pr.depth[pos] ?? []).slice(0, STARTERS[pos])) depthStarters.add(id);
  const facil = 0.85 + pr.facilities / 330;
  const improvers: { id: string; delta: number }[] = [];
  const injuries: string[] = [];
  for (const p of players) {
    if (p.injury) { p.fatigue = Math.max(0, p.fatigue - 15); continue; }
    p.familiarity = clamp(p.familiarity + a.install * 0.05 + a.film * 0.03 - (prep.installed > capacity ? 0.5 : 0), 0, 99);
    // fatigue & injury exposure
    p.fatigue = Math.round(clamp(p.fatigue * 0.45 + I * 5 + (25 - a.recovery) * 0.4 - a.conditioning * 0.15, 0, 100));
    const injP = 0.0016 * Math.pow(I, 1.6) * ((105 - p.durability) / 35) * (1 - a.recovery / 120) * (1 - 0.07 * skill(w.coaches[pr.staff.HC ?? ''], 'physical'));
    if (rng.chance(injP)) {
      const weeks = rng.weighted([1, 2, 3, 5, 8], [40, 25, 18, 10, 7]);
      p.injury = { weeks, desc: rng.pick(['hamstring strain', 'ankle sprain', 'knee sprain', 'shoulder', 'concussion protocol', 'hand injury']) };
      injuries.push(p.id);
      reports.push(`${fullName(p)} (${p.pos}) injured in practice: ${p.injury.desc}, ~${weeks} wk.`);
      continue;
    }
    // development
    const before = ovr(p);
    const gap = Math.max(0, p.pot - before) / 18;
    const play = depthStarters.has(p.id) ? 1.25 : 1;
    const rate = (opts.offseason ? 0.55 : 0.09) * (a.position / 25) * (staffTeach / 65) * (p.work / 70) * Math.sqrt(I / 3) * facil * play * gap * (1 + 0.06 * skill(coach, unit));
    const w8 = POS_WEIGHTS[p.pos];
    const keys = Object.keys(w8) as RatingKey[];
    for (let i = 0; i < 2; i++) { const k = i === 0 && p.devFocus && w8[p.devFocus] !== undefined ? p.devFocus : rng.weighted(keys, keys.map((x) => w8[x]!)); addRating(p, k, rate * rng.float(0.5, 1.5), rng); }
    for (const e of plan.emphasis) { const k = EMPH_DEV[e]; if (k && w8[k] !== undefined) addRating(p, k, rate * 0.35, rng); }
    const d = ovr(p) - before;
    if (d > 0) improvers.push({ id: p.id, delta: d });
  }
  improvers.sort((x, y) => y.delta - x.delta);
  for (const imp of improvers.slice(0, 3)) { const p = w.players[imp.id]; reports.push(`${fullName(p)} (${p.pos}) is improving (+${imp.delta} OVR this session).`); }
  // position battles
  for (const pos of (unit === 'offense' ? OFF_POS : DEF_POS) as Pos[]) {
    const ids = (pr.depth[pos] ?? []).filter((id) => w.players[id] && !w.players[id].injury);
    const n = STARTERS[pos];
    if (ids.length > n) {
      const last = w.players[ids[n - 1]], next = w.players[ids[n]];
      if (Math.abs(ovr(last) - ovr(next)) <= 1) reports.push(`Battle at ${pos}: ${fullName(last)} vs ${fullName(next)} is too close to call.`);
    }
  }
  const avgFat = players.reduce((s, p) => s + p.fatigue, 0) / Math.max(1, players.length);
  if (avgFat > 30) reports.push(`Unit fatigue is high (${avgFat.toFixed(0)}). Expect slower legs late in games; consider more recovery.`);
  if (prep.familiarity < 50) reports.push(`Scheme familiarity only ${prep.familiarity}: expect busted assignments.`);
  prep.reports = reports.slice(0, 8);
  prep.lastPracticeKey = key;
  return { reports, improvers, injuries };
}

/** Changing schemes costs familiarity and installation. */
export function changeScheme(w: WorldState, schoolId: string, unit: 'offense' | 'defense', scheme: string) {
  const pr = w.programs[schoolId];
  if (unit === 'offense') { if (pr.offScheme === scheme) return; pr.offScheme = scheme; }
  else { if (pr.defScheme === scheme) return; pr.defScheme = scheme; }
  pr.prep[unit].familiarity = Math.round(pr.prep[unit].familiarity * 0.35);
  pr.prep[unit].installed = 4;
  for (const p of unitPlayers(w, schoolId, unit)) { p.familiarity = Math.round(p.familiarity * 0.4); p.morale = clamp(p.morale - 3, 0, 100); }
}
