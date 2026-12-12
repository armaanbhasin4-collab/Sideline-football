// College baseball. Live games run pitch by pitch: the defense calls a pitch type and location (or lets the
// catcher call it), the offense can take, bunt, squeeze, hit-and-run or send runners, and close plays at
// the plate can wait for the third-base coach's call (send or hold). Background games run one plate
// appearance at a time with the same outcome model. Nine innings; extra innings as needed.
import { Rng, clamp } from '../../sim/rng';
import type { SPlayer } from '../types';

export const BAT_KEYS = ['con', 'pow', 'eye', 'spd', 'fld', 'arm'] as const;
export const PIT_KEYS = ['velo', 'ctl', 'stf', 'sta'] as const;
export const PITCHES = ['FB', 'SL', 'CB', 'CH', 'CT'] as const;
export type PitchType = typeof PITCHES[number];
export const PITCH_NAME: Record<PitchType, string> = { FB: 'Fastball', SL: 'Slider', CB: 'Curveball', CH: 'Changeup', CT: 'Cutter' };
export const BASE_LABEL: Record<string, string> = { con: 'Contact', pow: 'Power', eye: 'Eye', spd: 'Speed', fld: 'Field', arm: 'Arm', velo: 'Velo', ctl: 'Control', stf: 'Stuff', sta: 'Stamina', FB: 'FB', SL: 'SL', CB: 'CB', CH: 'CH', CT: 'CT' };
export const FIELD_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
export const LOCS = ['up-in', 'up-away', 'middle', 'down-in', 'down-away', 'chase'] as const;
export type Loc = typeof LOCS[number];
export const LOC_LABEL: Record<Loc, string> = { 'up-in': 'Up and in', 'up-away': 'Up and away', middle: 'Middle', 'down-in': 'Down and in', 'down-away': 'Down and away', chase: 'Bury it (chase)' };
const LOC_XY: Record<Loc, [number, number]> = { 'up-in': [-0.84, 0.84], 'up-away': [0.84, 0.84], middle: [0, 0.05], 'down-in': [-0.84, -0.84], 'down-away': [0.84, -0.84], chase: [0.55, -1.4] };
const hard = (t: PitchType) => t === 'FB' || t === 'CT';

const BW: Record<string, Partial<Record<string, number>>> = {
  C: { fld: 2.5, arm: 2, con: 1.5, pow: 1, eye: 1 }, '1B': { pow: 3, con: 2, eye: 1.5, fld: 0.7 }, '2B': { fld: 2.5, con: 2, spd: 1.5, eye: 1, arm: 1 },
  '3B': { fld: 1.5, arm: 2, pow: 2, con: 1.5 }, SS: { fld: 3, arm: 2, spd: 1.5, con: 1.5 }, LF: { pow: 2, con: 2, fld: 1, spd: 1 }, CF: { spd: 2.5, fld: 2.5, con: 1.5, arm: 1, pow: 1 }, RF: { arm: 2, pow: 2, con: 1.5, fld: 1 }, DH: { pow: 3, con: 2.5, eye: 1.5 },
};
export function baseOvr(pos: string, r: Record<string, number>) {
  if (pos === 'SP' || pos === 'RP') {
    const arsenal = PITCHES.map((t) => r[t] ?? 0).filter((x) => x > 0).sort((a, b) => b - a);
    const pitchQ = arsenal.slice(0, pos === 'SP' ? 3 : 2).reduce((a, x) => a + x, 0) / (pos === 'SP' ? 3 : 2);
    return Math.round((r.velo * 1.2 + r.ctl * 1.5 + r.stf * 1.5 + pitchQ * 1.5 + (pos === 'SP' ? r.sta : 40) * (pos === 'SP' ? 1 : 0.2)) / (pos === 'SP' ? 6.7 : 5.9));
  }
  const w = BW[pos] ?? BW.DH; let s = 0, t = 0;
  for (const [k, v] of Object.entries(w)) { s += (r[k] ?? 50) * v!; t += v!; }
  return Math.round(s / t);
}
export const mph = (t: PitchType, velo: number) => Math.round((t === 'FB' ? 83 : t === 'CT' ? 80 : t === 'SL' ? 76 : t === 'CH' ? 74 : 68) + velo * 0.15);

export interface BP { id: string; name: string; pos: string; r: Record<string, number>; bats: 'L' | 'R' | 'S'; throws: 'L' | 'R' }
export interface BTeam {
  id: string; abbr: string; color: string; home: boolean; pl: Record<string, BP>; order: string[]; idx: number; field: Record<string, string>;
  pitcher: string; pc: Record<string, number>; used: string[]; bullpen: string[]; closer: string | null; tactics: number; form: number;
  aggr: 'cons' | 'normal' | 'aggr'; runsAllowed: Record<string, number>;
}
export type OffCall = 'auto' | 'take' | 'swing' | 'bunt' | 'squeeze' | 'hitrun' | 'steal2' | 'steal3';
export const OFFCALL_LABEL: Record<OffCall, string> = { auto: 'Hitter decides', take: 'Take this pitch', swing: 'Swing away', bunt: 'Sacrifice bunt', squeeze: 'Squeeze', hitrun: 'Hit and run', steal2: 'Steal second', steal3: 'Steal third' };
export interface PitchCall { type: PitchType; loc: Loc }
export interface BEv {
  n: number; inning: number; half: 'top' | 'bot'; team: string; text: string; kind: 'pitch' | 'pa' | 'run' | 'change' | 'end' | 'steal' | 'sub' | 'decision';
  pitch?: { type: PitchType; loc: Loc; x: number; y: number; result: string; mph: number }; big?: string; score: { home: number; away: number }; outs: number; bases: (string | null)[]; count: { b: number; s: number };
}
export interface SendDecision { runner: string; from: 1 | 2; to: 'home' | '3B'; safeP: number; why: string }
export interface BaseLive {
  sport: 'base'; gameId: string; home: BTeam; away: BTeam; inning: number; half: 'top' | 'bot'; outs: number; bases: (string | null)[];
  count: { b: number; s: number }; score: { home: number; away: number }; line: { home: number[]; away: number[] }; hits: { home: number; away: number }; errors: { home: number; away: number };
  events: BEv[]; stats: Record<string, Record<string, number>>; final: boolean; quiet: boolean; rng: [number, number, number, number]; userTeam?: string;
  seq: PitchType[]; pending?: SendDecision; sendPrompts?: boolean; record: { home?: string; away?: string; lead: 'home' | 'away' | null; save?: Record<string, number> };
}

export function baseTeam(players: SPlayer[], o: { id: string; abbr: string; color: string; home: boolean; tactics: number; order?: string[]; field?: Record<string, string>; sp: string; bullpen?: string[]; closer?: string | null }): BTeam {
  const pl: Record<string, BP> = {};
  for (const p of players.filter((x) => !x.injury)) pl[p.id] = { id: p.id, name: `${p.first[0]}. ${p.last}`, pos: p.pos, r: p.r, bats: p.bats ?? 'R', throws: p.throws ?? 'R' };
  const hitters = players.filter((p) => !p.injury && p.pos !== 'SP' && p.pos !== 'RP');
  const field: Record<string, string> = {};
  const taken = new Set<string>();
  for (const pos of FIELD_POS) {
    const want = o.field?.[pos];
    if (want && pl[want] && !taken.has(want)) { field[pos] = want; taken.add(want); continue; }
    const c = hitters.filter((p) => !taken.has(p.id)).sort((a, b) => (baseOvr(pos, b.r) + (b.pos === pos ? 8 : 0)) - (baseOvr(pos, a.r) + (a.pos === pos ? 8 : 0)))[0];
    if (c) { field[pos] = c.id; taken.add(c.id); }
  }
  const dh = o.field?.DH && pl[o.field.DH] && !taken.has(o.field.DH) ? o.field.DH : hitters.filter((p) => !taken.has(p.id)).sort((a, b) => baseOvr('DH', b.r) - baseOvr('DH', a.r))[0]?.id;
  if (dh) { field.DH = dh; taken.add(dh); }
  const nine = Object.values(field);
  let order = (o.order ?? []).filter((id) => nine.includes(id));
  if (order.length !== nine.length) order = autoOrder(nine.map((id) => pl[id]));
  const pitchers = players.filter((p) => !p.injury && (p.pos === 'SP' || p.pos === 'RP'));
  const bullpen = (o.bullpen ?? pitchers.filter((p) => p.pos === 'RP').map((p) => p.id)).filter((id) => pl[id] && id !== o.sp);
  return { id: o.id, abbr: o.abbr, color: o.color, home: o.home, pl, order, idx: 0, field, pitcher: o.sp, pc: {}, used: [o.sp], bullpen, closer: o.closer && pl[o.closer] ? o.closer : null, tactics: o.tactics, form: 0, aggr: 'normal', runsAllowed: {} };
}
/** A sensible batting order: on-base at the top, power in the middle. */
export function autoOrder(ps: BP[] | { id: string; r: Record<string, number> }[]): string[] {
  const obp = (p: { r: Record<string, number> }) => p.r.con * 0.6 + p.r.eye * 0.4 + p.r.spd * 0.2;
  const slug = (p: { r: Record<string, number> }) => p.r.pow * 0.7 + p.r.con * 0.3;
  const left = [...ps];
  const take = (f: (p: any) => number) => { left.sort((a, b) => f(b) - f(a)); return left.shift()!; };
  const o: any[] = [];
  o[0] = take(obp); o[2] = take(slug); o[3] = take(slug); o[1] = take(obp); o[4] = take(slug);
  for (let i = 5; i < ps.length; i++) o[i] = take((p) => obp(p) + slug(p));
  return o.filter(Boolean).map((p) => p.id);
}

export function newBaseGame(gameId: string, home: BTeam, away: BTeam, seed: [number, number, number, number], quiet = false): BaseLive {
  const L: BaseLive = { sport: 'base', gameId, home, away, inning: 1, half: 'top', outs: 0, bases: [null, null, null], count: { b: 0, s: 0 }, score: { home: 0, away: 0 }, line: { home: [], away: [0] }, hits: { home: 0, away: 0 }, errors: { home: 0, away: 0 }, events: [], stats: {}, final: false, quiet, rng: seed, seq: [], record: { lead: null } };
  for (const t of [home, away]) st(L, t.pitcher, 'gs');
  return L;
}

const bat = (L: BaseLive) => (L.half === 'top' ? L.away : L.home);
const fieldT = (L: BaseLive) => (L.half === 'top' ? L.home : L.away);
const sideOf = (L: BaseLive, t: BTeam) => (t === L.home ? 'home' : 'away');
function st(L: BaseLive, id: string | null | undefined, k: string, v = 1) { if (!id) return; const s = (L.stats[id] ??= {}); s[k] = (s[k] ?? 0) + v; }
function log(L: BaseLive, kind: BEv['kind'], text: string, extra: Partial<BEv> = {}) {
  if (L.quiet && kind !== 'end') return;
  L.events.push({ n: L.events.length, inning: L.inning, half: L.half, team: bat(L).id, text, kind, score: { ...L.score }, outs: L.outs, bases: [...L.bases], count: { ...L.count }, ...extra });
  if (L.events.length > 900) L.events.splice(0, L.events.length - 900);
}
const batter = (L: BaseLive) => { const t = bat(L); return t.order[t.idx % t.order.length]; };
const P = (t: BTeam, id: string) => t.pl[id];
/** Pitcher effectiveness falls off past their stamina. */
function fatigue(t: BTeam) { const p = P(t, t.pitcher); const pc = t.pc[t.pitcher] ?? 0; const lim = p.pos === 'SP' ? 45 + p.r.sta * 0.75 : 15 + p.r.sta * 0.35; return clamp((pc - lim) / 35, 0, 1); }
export const pitcherFatigue = fatigue;
function defense(t: BTeam) { const ids = Object.entries(t.field).filter(([k]) => k !== 'DH').map(([, v]) => v); return ids.reduce((a, id) => a + (t.pl[id]?.r.fld ?? 50), 0) / Math.max(1, ids.length); }

// ---------------------------------------------------------------- AI pitch calling
export function arsenal(p: BP): PitchType[] { return PITCHES.filter((t) => (p.r[t] ?? 0) > 0); }
export function aiPitch(L: BaseLive, rng: Rng): PitchCall {
  const t = fieldT(L), p = P(t, t.pitcher), ars = arsenal(p);
  const { b, s } = L.count;
  const wts = ars.map((x) => (p.r[x] ?? 40) ** 2 * (x === 'FB' ? (b > s ? 2.2 : s === 2 ? 0.8 : 1.4) : s === 2 ? 1.5 : 1) * (L.seq.length && L.seq[L.seq.length - 1] === x ? 0.7 : 1));
  const type = rng.weighted(ars, wts);
  const loc: Loc = s === 2 && !hard(type) && rng.chance(0.45) ? 'chase' : b === 3 ? rng.pick(['middle', 'down-away', 'down-in'] as Loc[]) : rng.pick(['up-in', 'up-away', 'down-in', 'down-away', 'down-away', 'middle'] as Loc[]);
  return { type, loc };
}

// ---------------------------------------------------------------- one pitch (live)
export function basePitch(L: BaseLive, call?: PitchCall | null, off: OffCall = 'auto'): void {
  if (L.final || L.pending) return;
  const rng = new Rng(L.rng);
  const D = fieldT(L), O = bat(L);
  aiManage(L, rng);
  const bid = batter(L), B = P(O, bid), pit = P(D, D.pitcher);
  // AI offense strategy when not the user's team
  if (O.id !== L.userTeam && off === 'auto') off = aiOffense(L, rng);
  const pc = call && arsenal(pit).includes(call.type) ? call : aiPitch(L, rng);
  D.pc[D.pitcher] = (D.pc[D.pitcher] ?? 0) + 1; st(L, D.pitcher, 'pc');
  const fat = fatigue(D);
  const ctl = pit.r.ctl - fat * 25, q = (pit.r[pc.type] ?? 40) * 0.6 + pit.r.stf * 0.25 + (hard(pc.type) ? pit.r.velo * 0.15 : 10) - fat * 22;
  // where it actually goes
  let loc = pc.loc;
  const mistake = loc !== 'middle' && loc !== 'chase' && rng.chance(clamp((72 - ctl) / 300, 0.01, 0.2));
  if (mistake) loc = 'middle';
  const [tx, ty] = LOC_XY[loc];
  const spread = 0.26 + (75 - ctl) / 200;
  const x = tx + rng.normal(0, spread), y = ty + rng.normal(0, spread);
  const inZone = Math.abs(x) <= 0.95 && Math.abs(y) <= 0.95;
  const v = mph(pc.type, pit.r.velo) - Math.round(fat * 3);
  // the hitter's guess: sit on the fastball when ahead, look soft with two strikes; repeated pitches get timed
  const sitFB = L.count.b > L.count.s ? 0.75 : L.count.s === 2 ? 0.4 : 0.58;
  const guessHard = rng.chance(sitFB);
  const repeat = L.seq.slice(-2).filter((x) => x === pc.type).length;
  const timing = (guessHard === hard(pc.type) ? 0.06 : -0.06) + repeat * 0.03;
  L.seq.push(pc.type);
  // running on the pitch
  const running = off === 'steal2' || off === 'steal3' || off === 'hitrun';
  // swing decision
  let swing: boolean;
  if (off === 'take') swing = false;
  else if (off === 'bunt' || off === 'squeeze') swing = true;
  else if (off === 'hitrun') swing = true;
  else {
    const two = L.count.s === 2;
    const p = inZone ? 0.68 + (two ? 0.2 : 0) - (L.count.b === 3 && !two ? 0.2 : 0) + (off === 'swing' ? 0.15 : 0) : 0.25 - (B.r.eye - 60) / 180 + (two ? 0.12 : 0) + (off === 'swing' ? 0.15 : 0) + (loc === 'chase' && !hard(pc.type) ? 0.06 : 0);
    swing = rng.chance(clamp(p, 0.03, 0.97));
  }
  const pitchInfo = (result: string) => ({ type: pc.type, loc: pc.loc, x, y, result, mph: v });
  const pname = `${v} mph ${PITCH_NAME[pc.type].toLowerCase()}`;
  if (off === 'bunt' || off === 'squeeze') { bunt(L, rng, O, D, bid, off === 'squeeze', pitchInfo, pname, inZone); return done(L, rng); }
  if (!swing) {
    // wild pitch / HBP
    if (!inZone && (L.bases[0] || L.bases[1] || L.bases[2]) && !hard(pc.type) && y < -1 && rng.chance(0.06)) {
      log(L, 'pitch', `${pname} in the dirt gets away: wild pitch.`, { pitch: pitchInfo('ball') });
      L.count.b++; advanceAll(L, O, D, 1, null, 'wild pitch');
      if (L.count.b >= 4) walk(L, rng, O, D, bid, 'walk');
      return done(L, rng);
    }
    if (pc.loc.endsWith('in') && !inZone && rng.chance(0.05)) { log(L, 'pitch', `${B.name} is hit by the pitch.`, { pitch: pitchInfo('hbp') }); walk(L, rng, O, D, bid, 'hbp'); return done(L, rng); }
    const called = inZone ? (Math.abs(x) > 0.8 || Math.abs(y) > 0.8 ? rng.chance(0.7) : true) : (Math.abs(x) < 1.08 && Math.abs(y) < 1.08 ? rng.chance(0.2) : false);
    if (called) { L.count.s++; log(L, 'pitch', `${pname}, called strike ${L.count.s}.`, { pitch: pitchInfo('called strike') }); }
    else { L.count.b++; log(L, 'pitch', `${pname}, ball ${L.count.b}.`, { pitch: pitchInfo('ball') }); }
    if (L.count.s >= 3) strikeout(L, O, D, bid, true);
    else if (L.count.b >= 4) { walk(L, rng, O, D, bid, 'walk'); return done(L, rng); }
    if (running && L.outs < 3) steal(L, rng, O, D, off === 'hitrun' ? 'steal2' : off);
    return done(L, rng);
  }
  // swing
  let whiff = (hard(pc.type) ? 0.21 : 0.35) + (q - B.r.con) / 260 - timing + (loc === 'chase' ? 0.18 : 0) + (loc === 'middle' ? -0.09 : 0) + (pc.type === 'FB' && loc.startsWith('up') ? 0.05 : 0) - O.form + D.form + (off === 'hitrun' ? -0.06 : 0);
  whiff = clamp(whiff, 0.04, 0.65);
  if (rng.chance(whiff)) {
    L.count.s++;
    log(L, 'pitch', `${pname}, swinging strike ${L.count.s}.`, { pitch: pitchInfo('swinging strike') });
    if (L.count.s >= 3) strikeout(L, O, D, bid, false);
    if (running && L.outs < 3) steal(L, rng, O, D, off === 'hitrun' ? 'steal2' : off);
    return done(L, rng);
  }
  if (rng.chance(L.count.s === 2 ? 0.46 : 0.38) && off !== 'hitrun') {
    if (L.count.s < 2) L.count.s++;
    log(L, 'pitch', `${pname}, fouled off.`, { pitch: pitchInfo('foul') });
    return done(L, rng);
  }
  const eq = (B.r.con * 0.5 + B.r.pow * 0.5) - q * 0.55 + (loc === 'middle' ? 12 : 0) + (loc === 'chase' ? -15 : 0) + (pc.type === 'FB' && loc === 'up-in' ? 3 : 0) + timing * 90 + O.form * 100 - D.form * 100 + rng.normal(0, 13) + 15;
  log(L, 'pitch', `${pname}, in play.`, { pitch: pitchInfo('in play') });
  inPlay(L, rng, O, D, bid, eq, running);
  return done(L, rng);
}

function aiOffense(L: BaseLive, rng: Rng): OffCall {
  const O = bat(L), close = Math.abs(L.score.home - L.score.away) <= 2;
  const b1 = L.bases[0] ? P(O, L.bases[0]) : null;
  const bid = batter(L), B = P(O, bid);
  if (L.count.b === 3 && L.count.s < 2 && rng.chance(0.5)) return 'take';
  if (L.bases[2] && L.outs < 2 && close && L.inning >= 7 && B.r.con < 55 && L.count.s < 2 && rng.chance(0.08)) return 'squeeze';
  if (L.bases[0] && !L.bases[1] && L.outs === 0 && close && L.inning >= 6 && B.r.pow < 55 && L.count.s < 2 && rng.chance(0.25)) return 'bunt';
  if (b1 && !L.bases[1] && L.outs < 2 && b1.r.spd >= 68 && L.count.s < 2 && rng.chance(0.09 + (O.aggr === 'aggr' ? 0.05 : 0))) return 'steal2';
  if (b1 && !L.bases[1] && L.outs < 2 && L.count.b >= L.count.s && rng.chance(0.03)) return 'hitrun';
  return 'auto';
}

function strikeout(L: BaseLive, O: BTeam, D: BTeam, bid: string, looking: boolean) {
  st(L, bid, 'k'); st(L, bid, 'ab'); st(L, bid, 'pa'); st(L, D.pitcher, 'k');
  L.outs++; st(L, D.pitcher, 'outs');
  log(L, 'pa', `${P(O, bid).name} strikes out ${looking ? 'looking' : 'swinging'}.`, { big: L.outs === 3 && L.bases.some(Boolean) && L.inning >= 7 ? 'STRANDED THEM' : undefined });
  nextBatter(L, O);
}
function walk(L: BaseLive, rng: Rng, O: BTeam, D: BTeam, bid: string, kind: 'walk' | 'hbp' | 'ibb') {
  st(L, bid, kind === 'hbp' ? 'hbp' : 'bb'); st(L, bid, 'pa'); st(L, D.pitcher, 'bb');
  if (kind !== 'hbp') log(L, 'pa', `${P(O, bid).name} ${kind === 'ibb' ? 'is intentionally walked' : 'walks'}.`);
  // forced runners
  if (L.bases[0]) { if (L.bases[1]) { if (L.bases[2]) score(L, O, D, L.bases[2], bid); L.bases[2] = L.bases[1]; } L.bases[1] = L.bases[0]; }
  L.bases[0] = bid;
  nextBatter(L, O); void rng;
}
export function intentionalWalk(L: BaseLive) { if (L.final || L.pending) return; const rng = new Rng(L.rng); const O = bat(L), D = fieldT(L); walk(L, rng, O, D, batter(L), 'ibb'); done(L, rng); }

function nextBatter(L: BaseLive, O: BTeam) { O.idx++; L.count = { b: 0, s: 0 }; L.seq = []; }

function score(L: BaseLive, O: BTeam, D: BTeam, runner: string, rbiTo: string | null) {
  const s = sideOf(L, O);
  L.score[s]++; L.line[s][L.inning - 1] = (L.line[s][L.inning - 1] ?? 0) + 1;
  st(L, runner, 'r'); if (rbiTo) st(L, rbiTo, 'rbi'); st(L, D.pitcher, 'ra');
  D.runsAllowed[D.pitcher] = (D.runsAllowed[D.pitcher] ?? 0) + 1;
  // pitchers of record follow lead changes
  const lead = L.score.home > L.score.away ? 'home' : L.score.away > L.score.home ? 'away' : null;
  if (lead !== L.record.lead) { if (lead) { L.record[lead] = (lead === 'home' ? L.home : L.away).pitcher; L.record[lead === 'home' ? 'away' : 'home'] = D.pitcher; } L.record.lead = lead; }
}

/** Runners advance n bases (wild pitch, etc.). */
function advanceAll(L: BaseLive, O: BTeam, D: BTeam, n: number, rbi: string | null, why: string) {
  for (let i = 2; i >= 0; i--) {
    const r = L.bases[i]; if (!r) continue;
    const to = i + n;
    L.bases[i] = null;
    if (to >= 3) { score(L, O, D, r, rbi); log(L, 'run', `${P(O, r).name} scores on the ${why}.`); } else L.bases[to] = r;
  }
}

function steal(L: BaseLive, rng: Rng, O: BTeam, D: BTeam, off: OffCall) {
  const from = off === 'steal3' ? 1 : 0;
  const r = L.bases[from]; if (!r || L.bases[from + 1]) return;
  const catcher = D.field.C ? P(D, D.field.C) : null;
  const p = clamp(0.66 + (P(O, r).r.spd - 60) / 110 - ((catcher?.r.arm ?? 55) - 60) / 180 - (from === 1 ? 0.06 : 0) + (L.seq.length && !hard(L.seq[L.seq.length - 1]) ? 0.06 : 0), 0.2, 0.95);
  if (rng.chance(p)) { L.bases[from] = null; L.bases[from + 1] = r; st(L, r, 'sb'); log(L, 'steal', `${P(O, r).name} steals ${from === 0 ? 'second' : 'third'}!`, { big: L.inning >= 7 ? 'STOLEN BASE' : undefined }); }
  else { L.bases[from] = null; L.outs++; st(L, r, 'cs'); st(L, D.pitcher, 'outs'); log(L, 'steal', `${P(O, r).name} is thrown out stealing${catcher ? ` by ${catcher.name}` : ''}.`, { big: 'CAUGHT STEALING' }); if (L.outs >= 3) { L.count = { b: 0, s: 0 }; } }
}

function bunt(L: BaseLive, rng: Rng, O: BTeam, D: BTeam, bid: string, squeeze: boolean, pitchInfo: (r: string) => BEv['pitch'], pname: string, inZone: boolean) {
  const B = P(O, bid);
  const good = clamp(0.62 + (B.r.con - 55) / 200 + (inZone ? 0.08 : -0.2), 0.2, 0.9);
  if (!rng.chance(good)) {
    if (squeeze && L.bases[2]) { const r = L.bases[2]; L.bases[2] = null; L.outs++; st(L, D.pitcher, 'outs'); log(L, 'pa', `${pname}: the squeeze is missed and ${P(O, r).name} is caught off third!`, { pitch: pitchInfo('missed bunt'), big: 'SQUEEZE FOILED' }); }
    else { if (L.count.s < 2) L.count.s++; else { log(L, 'pitch', `${pname}: bunted foul with two strikes. Strikeout.`, { pitch: pitchInfo('foul bunt') }); strikeout(L, O, D, bid, false); return; } log(L, 'pitch', `${pname}: bunt attempt fouled off.`, { pitch: pitchInfo('foul bunt') }); }
    return;
  }
  st(L, bid, 'pa');
  const hit = rng.chance(0.06 + (B.r.spd - 60) / 300);
  if (squeeze && L.bases[2]) { const r = L.bases[2]; L.bases[2] = null; score(L, O, D, r, bid); }
  if (L.bases[1]) { L.bases[2] = L.bases[1]; L.bases[1] = null; }
  if (L.bases[0]) { L.bases[1] = L.bases[0]; L.bases[0] = null; }
  if (hit) { st(L, bid, 'ab'); st(L, bid, 'h'); st(L, D.pitcher, 'ha'); L.hits[sideOf(L, O)]++; L.bases[0] = bid; log(L, 'pa', `${B.name} beats out the bunt for a hit!`, { pitch: pitchInfo('bunt hit') }); }
  else { st(L, bid, 'sh'); L.outs++; st(L, D.pitcher, 'outs'); log(L, 'pa', `${B.name} lays down a ${squeeze ? 'squeeze, run scores' : 'sacrifice'}; runners move up.`, { pitch: pitchInfo('sacrifice'), big: squeeze ? 'SQUEEZE!' : undefined }); }
  nextBatter(L, O);
}

/** Ball in play: hits, outs, double plays, sac flies and the runners. */
function inPlay(L: BaseLive, rng: Rng, O: BTeam, D: BTeam, bid: string, eq: number, running: boolean) {
  const B = P(O, bid);
  const def = defense(D);
  st(L, bid, 'pa');
  const hrP = clamp(0.018 * Math.exp((B.r.pow - 60) / 20 + (eq - 45) / 22), 0.002, 0.2);
  const hitP = clamp(0.325 + (eq - 45) / 210 + (B.r.spd - 60) / 650 - (def - 60) / 330, 0.12, 0.6);
  const errP = clamp(0.022 - (def - 60) / 1500, 0.005, 0.04);
  const roll = rng.next();
  const s = sideOf(L, O);
  if (roll < hrP) {
    const on = L.bases.filter(Boolean).length;
    st(L, bid, 'ab'); st(L, bid, 'h'); st(L, bid, 'hr'); st(L, D.pitcher, 'ha'); st(L, D.pitcher, 'hra'); L.hits[s]++;
    for (let i = 2; i >= 0; i--) { const r = L.bases[i]; if (r) { score(L, O, D, r, bid); L.bases[i] = null; } }
    score(L, O, D, bid, bid);
    const walkoff = L.half === 'bot' && L.inning >= 9 && L.score.home > L.score.away;
    log(L, 'pa', `${B.name} ${on === 3 ? 'hits a GRAND SLAM' : `homers${on ? `, a ${on + 1}-run shot` : ''}`}!`, { big: walkoff ? 'WALK-OFF HOME RUN!' : on === 3 ? 'GRAND SLAM!' : 'HOME RUN!' });
    nextBatter(L, O); return;
  }
  if (roll < hrP + hitP) {
    const r2 = rng.next();
    const tripP = clamp(0.025 + (B.r.spd - 60) / 500, 0.005, 0.08), dblP = clamp(0.2 + (B.r.pow - 60) / 260 + (eq - 45) / 400, 0.08, 0.4);
    const bases = r2 < tripP ? 3 : r2 < tripP + dblP ? 2 : 1;
    st(L, bid, 'ab'); st(L, bid, 'h'); if (bases === 2) st(L, bid, '2b'); if (bases === 3) st(L, bid, '3b'); st(L, D.pitcher, 'ha'); L.hits[s]++;
    const what = bases === 3 ? 'triples' : bases === 2 ? 'doubles' : rng.pick(['singles', 'lines a single', 'grounds a single through', 'bloops a single']);
    const arm = Math.max(...['LF', 'CF', 'RF'].map((k) => D.field[k] ? P(D, D.field[k]).r.arm : 50));
    log(L, 'pa', `${B.name} ${what}${bases === 1 ? '' : bases === 2 ? ' into the gap' : ' to the wall'}.`);
    // runners: lead runner first
    const old = [...L.bases]; L.bases = [null, null, null];
    let decision: SendDecision | null = null;
    for (let i = 2; i >= 0; i--) {
      const r = old[i]; if (!r) continue;
      const base = i + 1; // 1..3
      let to = base + bases;
      const extra = to < 4 && to >= 2; // could try one more
      if (extra) {
        const spd = P(O, r).r.spd;
        const safeP = clamp(0.55 + (spd - 60) / 90 - (arm - 60) / 140 + (L.outs === 2 ? 0.12 : 0) + (running && i === 0 ? 0.25 : 0), 0.1, 0.97);
        const nextTaken = to + 1 <= 3 ? L.bases[to] !== null : false;
        if (!nextTaken && (to + 1 === 4 || to + 1 === 3)) {
          const prompt = !L.quiet && O.id === L.userTeam && L.sendPrompts !== false && to + 1 === 4 && safeP < 0.92 && safeP > 0.25;
          if (prompt && !decision) { decision = { runner: r, from: (i + 1) as 1 | 2, to: 'home', safeP, why: `${P(O, r).name} rounding third on the ${bases === 1 ? 'single' : 'double'}` }; L.bases[to - 1] = r; continue; }
          const thresh = O.aggr === 'aggr' ? 0.55 : O.aggr === 'cons' ? 0.8 : 0.68;
          if (safeP >= thresh) { if (rng.chance(safeP)) to++; else { L.outs++; st(L, D.pitcher, 'outs'); log(L, 'pa', `${P(O, r).name} is thrown out trying to take an extra base!`, { big: 'OUT AT THE PLATE' }); continue; } }
        }
      }
      if (to >= 4) { score(L, O, D, r, bid); log(L, 'run', `${P(O, r).name} scores.`); } else L.bases[to - 1] = r;
    }
    L.bases[bases - 1] = bid;
    if (decision) { L.pending = decision; log(L, 'decision', `Send or hold? ${decision.why}. Safe chance about ${Math.round(decision.safeP * 100)}%.`); }
    if (L.half === 'bot' && L.inning >= 9 && L.score.home > L.score.away) log(L, 'run', `Walk-off! ${O.abbr} wins it.`, { big: 'WALK-OFF!' });
    nextBatter(L, O); return;
  }
  if (rng.chance(errP)) {
    st(L, bid, 'ab'); L.errors[sideOf(L, D)]++;
    log(L, 'pa', `${B.name} reaches on an error.`);
    const old = [...L.bases]; L.bases = [null, null, null];
    for (let i = 2; i >= 0; i--) { const r = old[i]; if (!r) continue; if (i + 1 >= 3) score(L, O, D, r, null); else L.bases[i + 1] = r; }
    L.bases[0] = bid; nextBatter(L, O); return;
  }
  // outs
  const kind = rng.weighted(['ground', 'fly', 'line', 'pop'], [0.45 + (60 - B.r.pow) / 300, 0.33 + (B.r.pow - 60) / 300, 0.09, 0.12]);
  st(L, bid, 'ab');
  if (kind === 'ground' && L.bases[0] && L.outs < 2 && !running && rng.chance(clamp(0.5 - (B.r.spd - 60) / 120 + (def - 60) / 200, 0.15, 0.75))) {
    L.bases[0] = null; L.outs += 2; st(L, D.pitcher, 'outs', 2); st(L, bid, 'gidp');
    log(L, 'pa', `${B.name} grounds into a double play.`, { big: 'DOUBLE PLAY' });
    if (L.outs < 3) { if (L.bases[2]) { const r = L.bases[2]; L.bases[2] = null; score(L, O, D, r, null); } if (L.bases[1]) { L.bases[2] = L.bases[1]; L.bases[1] = null; } }
    nextBatter(L, O); return;
  }
  L.outs++; st(L, D.pitcher, 'outs');
  const fielder = kind === 'fly' ? rng.pick(['LF', 'CF', 'RF']) : kind === 'pop' ? rng.pick(['1B', '2B', 'SS', '3B', 'C']) : rng.pick(['SS', '2B', '3B', '1B', 'P']);
  const fname = fielder === 'P' ? 'the pitcher' : D.field[fielder] ? `${fielder.toLowerCase() === 'c' ? 'the catcher' : P(D, D.field[fielder]).name}` : fielder;
  const text = kind === 'ground' ? `grounds out to ${fname}` : kind === 'fly' ? `flies out to ${fname}` : kind === 'line' ? `lines out to ${fname}` : `pops up to ${fname}`;
  log(L, 'pa', `${B.name} ${text}.`);
  if (L.outs < 3) {
    if (kind === 'fly' && L.bases[2] && rng.chance(clamp(0.72 + (P(O, L.bases[2]).r.spd - 60) / 120, 0.4, 0.95))) { const r = L.bases[2]; L.bases[2] = null; score(L, O, D, r, bid); st(L, bid, 'sf'); st(L, bid, 'ab', -1); log(L, 'run', `${P(O, r).name} tags and scores on the sacrifice fly.`); }
    else if (kind === 'line' && running && L.bases[0] && rng.chance(0.45)) { L.bases[0] = null; L.outs++; st(L, D.pitcher, 'outs'); log(L, 'pa', 'The runner is doubled off first!', { big: 'DOUBLED OFF' }); }
    else if (kind === 'ground') { if (L.bases[2] && L.outs < 3 && rng.chance(0.5)) { const r = L.bases[2]; L.bases[2] = null; score(L, O, D, r, bid); log(L, 'run', `${P(O, r).name} scores on the ground ball.`); } if (L.bases[1] && !L.bases[2]) { L.bases[2] = L.bases[1]; L.bases[1] = null; } if (running && L.bases[0] && !L.bases[1]) { L.bases[1] = L.bases[0]; L.bases[0] = null; } }
  }
  nextBatter(L, O);
}

/** The user's call at third base. */
export function baseDecide(L: BaseLive, send: boolean) {
  const d = L.pending; if (!d) return;
  const rng = new Rng(L.rng);
  const O = bat(L), D = fieldT(L);
  L.pending = undefined;
  const at = L.bases.indexOf(d.runner);
  if (send) {
    if (at >= 0) L.bases[at] = null;
    if (rng.chance(d.safeP)) { score(L, O, D, d.runner, null); log(L, 'run', `${P(O, d.runner).name} is sent... SAFE at the plate!`, { big: 'SAFE AT HOME!' }); }
    else { L.outs++; st(L, D.pitcher, 'outs'); log(L, 'run', `${P(O, d.runner).name} is sent... OUT at the plate!`, { big: 'OUT AT THE PLATE' }); }
  } else log(L, 'run', `${P(O, d.runner).name} holds at third.`);
  done(L, rng);
}

// ---------------------------------------------------------------- bullpen management
function aiManage(L: BaseLive, rng: Rng) {
  const D = fieldT(L);
  if (D.id === L.userTeam) return;
  const p = P(D, D.pitcher), fat = fatigue(D), ra = D.runsAllowed[D.pitcher] ?? 0;
  const lead = L.score[sideOf(L, D)] - L.score[sideOf(L, bat(L))];
  const save = L.inning >= 9 && lead > 0 && lead <= 3 && D.closer && !D.used.includes(D.closer) && D.pitcher !== D.closer;
  const atPAStart = L.count.b === 0 && L.count.s === 0;
  if (!atPAStart) return;
  if (fat > 0.55 || ra >= (p.pos === 'SP' ? 6 : 3) || save) {
    const pen = D.bullpen.filter((id) => !D.used.includes(id) && D.pl[id]);
    if (!pen.length) return;
    const pick = save ? D.closer! : pen.filter((id) => id !== D.closer || L.inning >= 9).sort((a, b) => baseOvr('RP', P(D, b).r) - baseOvr('RP', P(D, a).r))[rng.chance(0.6) ? 0 : Math.min(1, pen.length - 1)] ?? pen[0];
    changePitcher(L, D, pick);
  }
}
function changePitcher(L: BaseLive, D: BTeam, id: string) {
  const old = D.pitcher; D.pitcher = id; D.used.push(id); st(L, id, 'app');
  log(L, 'change', `Pitching change for ${D.abbr}: ${P(D, id).name} replaces ${P(D, old).name} (${D.pc[old] ?? 0} pitches).`);
  (L.record.save ??= {})[id] = L.score[sideOf(L, D)] - L.score[D === L.home ? 'away' : 'home'];
}
export function baseChangePitcher(L: BaseLive, teamId: string, id: string): string {
  const D = L.home.id === teamId ? L.home : L.away;
  if (!D.pl[id] || D.used.includes(id)) return 'That pitcher is not available.';
  changePitcher(L, D, id); return `${P(D, id).name} comes in.`;
}

// ---------------------------------------------------------------- half-innings and the end
function done(L: BaseLive, rng: Rng) {
  if (L.pending) { L.rng = rng.state; return; }
  const walkoff = L.half === 'bot' && L.inning >= 9 && L.score.home > L.score.away;
  if (walkoff) return finish(L, rng);
  if (L.outs >= 3) {
    const lob = L.bases.filter(Boolean).length;
    log(L, 'change', `End of the ${L.half === 'top' ? 'top' : 'bottom'} of the ${ord(L.inning)}${lob ? `, ${lob} left on` : ''}. ${L.away.abbr} ${L.score.away}, ${L.home.abbr} ${L.score.home}.`);
    L.outs = 0; L.bases = [null, null, null]; L.count = { b: 0, s: 0 }; L.seq = [];
    if (L.half === 'top') {
      if (L.inning >= 9 && L.score.home > L.score.away) return finish(L, rng);
      L.half = 'bot'; L.line.home[L.inning - 1] = L.line.home[L.inning - 1] ?? 0;
    } else {
      if (L.inning >= 9 && L.score.home !== L.score.away) return finish(L, rng);
      L.half = 'top'; L.inning++; L.line.away[L.inning - 1] = 0;
      if (L.inning > 20) return finish(L, rng); // never happens in practice; keeps a pathological sim finite
    }
  }
  L.rng = rng.state;
}
function finish(L: BaseLive, rng: Rng) {
  L.final = true;
  const homeWon = L.score.home > L.score.away;
  const W = homeWon ? 'home' : 'away', Lo = homeWon ? 'away' : 'home';
  const wt = homeWon ? L.home : L.away;
  let wp = L.record[W] ?? wt.used[0];
  // a starter needs five innings for the win; otherwise the most effective reliever gets it
  if (wp === wt.used[0] && (L.stats[wp]?.outs ?? 0) < 15 && wt.used.length > 1) wp = wt.used.slice(1).sort((a, b) => (L.stats[b]?.outs ?? 0) - (L.stats[a]?.outs ?? 0))[0];
  st(L, wp, 'w'); st(L, L.record[Lo] ?? (homeWon ? L.away : L.home).used[0], 'l');
  const closer = wt.pitcher;
  if (closer !== wp && (L.record.save?.[closer] ?? 99) <= 3 && (L.record.save?.[closer] ?? 0) > 0) st(L, closer, 'sv');
  log(L, 'end', `Final${L.inning > 9 ? ` (${L.inning})` : ''}: ${L.away.abbr} ${L.score.away}, ${L.home.abbr} ${L.score.home}.`);
  L.rng = rng.state;
}
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
export { ord as inningOrd };

// ---------------------------------------------------------------- quick plate appearances (background games)
function quickPA(L: BaseLive, rng: Rng) {
  const D = fieldT(L), O = bat(L);
  aiManage(L, rng);
  const bid = batter(L), B = P(O, bid), pit = P(D, D.pitcher);
  const fat = fatigue(D);
  const best = Math.max(...arsenal(pit).map((t) => pit.r[t] ?? 0));
  const q = best * 0.45 + pit.r.stf * 0.3 + pit.r.velo * 0.25 - fat * 22;
  const ctl = pit.r.ctl - fat * 25;
  // AI small ball and steals
  const off = aiOffense(L, rng);
  if (off === 'steal2') steal(L, rng, O, D, 'steal2');
  if (L.outs >= 3) return done(L, rng);
  if (off === 'bunt' || off === 'squeeze') { D.pc[D.pitcher] = (D.pc[D.pitcher] ?? 0) + 2; bunt(L, rng, O, D, bid, off === 'squeeze', () => undefined, '', true); return done(L, rng); }
  const kP = clamp(0.2 + (q - B.r.con) / 210 - D.form * 0 + (O.form - D.form) * -0.5, 0.06, 0.42);
  const bbP = clamp(0.115 + (B.r.eye - 60) / 400 - (ctl - 60) / 330, 0.03, 0.22);
  const hbpP = 0.012;
  const r = rng.next();
  const pitches = r < kP ? 4.8 : r < kP + bbP ? 5.6 : 3.4;
  D.pc[D.pitcher] = (D.pc[D.pitcher] ?? 0) + Math.round(pitches + rng.normal(0, 1)); st(L, D.pitcher, 'pc', Math.round(pitches));
  if (r < kP) { strikeout(L, O, D, bid, rng.chance(0.25)); return done(L, rng); }
  if (r < kP + bbP) { walk(L, rng, O, D, bid, 'walk'); return done(L, rng); }
  if (r < kP + bbP + hbpP) { walk(L, rng, O, D, bid, 'hbp'); return done(L, rng); }
  const eq = (B.r.con * 0.5 + B.r.pow * 0.5) - q * 0.55 + rng.normal(0, 14) + 18 + (O.form - D.form) * 100;
  inPlay(L, rng, O, D, bid, eq, false);
  return done(L, rng);
}

export function simBaseQuiet(L: BaseLive) {
  let g = 0;
  while (!L.final && g++ < 400) { const rng = new Rng(L.rng); quickPA(L, rng); if (L.pending) baseDecide(L, L.pending.safeP > 0.65); }
}
/** Live helpers: sim until the half-inning ends, or the game. Pitches are called by the staff. */
export function baseSimTo(L: BaseLive, until: 'pitch' | 'pa' | 'half' | 'end', autoCall: (L: BaseLive) => PitchCall | null = () => null) {
  const startHalf = `${L.inning}${L.half}`, startBatter = bat(L).idx;
  let g = 0;
  while (!L.final && !L.pending && g++ < 3000) {
    basePitch(L, autoCall(L));
    if (until === 'pitch') break;
    if (until === 'pa' && (bat(L).idx !== startBatter || `${L.inning}${L.half}` !== startHalf)) break;
    if (until === 'half' && `${L.inning}${L.half}` !== startHalf) break;
  }
}
export const currentBatter = batter;
export const battingTeam = bat;
export const fieldingTeam = fieldT;
