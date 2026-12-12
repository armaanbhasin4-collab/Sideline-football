// Men's college basketball, possession by possession. Two 20-minute halves, 5-minute overtimes, 30-second
// shot clock, team fouls reset each half (one-and-one at 7, double bonus at 10), five fouls and you're out.
// The same engine runs live games (with text) and background games (quiet: no text kept).
import { Rng, clamp } from '../../sim/rng';
import type { SPlayer } from '../types';

export const HOOPS_POS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
export const HOOPS_KEYS = ['sht3', 'mid', 'ins', 'ft', 'pas', 'hnd', 'reb', 'pdef', 'idef', 'blk', 'stl', 'ath', 'sta', 'iq'] as const;
export const HOOPS_LABEL: Record<string, string> = { sht3: '3PT', mid: 'Mid', ins: 'Inside', ft: 'FT', pas: 'Pass', hnd: 'Handle', reb: 'Reb', pdef: 'Per D', idef: 'Int D', blk: 'Block', stl: 'Steal', ath: 'Athl', sta: 'Stam', iq: 'IQ' };
const W: Record<string, Partial<Record<string, number>>> = {
  PG: { hnd: 3, pas: 3, sht3: 2, pdef: 2, stl: 1.5, iq: 2, ath: 1.5, mid: 1, ft: 0.5 },
  SG: { sht3: 3, mid: 2, hnd: 1.5, pdef: 2, ath: 1.5, stl: 1, ins: 1, iq: 1, ft: 0.5 },
  SF: { sht3: 2, mid: 1.5, ins: 1.5, pdef: 2, ath: 2, reb: 1, iq: 1, idef: 0.5 },
  PF: { ins: 2.5, reb: 2.5, idef: 2, blk: 1, ath: 1.5, mid: 1, sht3: 0.5, iq: 1 },
  C: { ins: 3, reb: 3, idef: 3, blk: 2, ath: 1, iq: 0.5 },
};
export function hoopsOvr(pos: string, r: Record<string, number>) {
  const w = W[pos] ?? W.SF; let s = 0, t = 0;
  for (const [k, v] of Object.entries(w)) { s += (r[k] ?? 50) * v!; t += v!; }
  return Math.round(s / t);
}

export type OffCall = 'auto' | 'pnr' | 'post' | 'iso' | 'drive' | 'three' | 'motion';
export type DefCall = 'man' | 'zone' | 'press';
export type Tempo = 'push' | 'normal' | 'slow';
export const OFF_LABEL: Record<OffCall, string> = { auto: 'Staff call', pnr: 'Pick and roll', post: 'Post up', iso: 'Isolation', drive: 'Drive and kick', three: 'Spread for three', motion: 'Motion' };
export const DEF_LABEL: Record<DefCall, string> = { man: 'Man-to-man', zone: '2-3 zone', press: 'Full-court press' };

interface HP { id: string; name: string; pos: string; r: Record<string, number> }
export interface HTeam {
  id: string; abbr: string; color: string; pl: Record<string, HP>; floor: string[]; avail: string[]; // avail = rotation order (starters first)
  fat: Record<string, number>; pf: Record<string, number>; fouls: number; timeouts: number;
  off: OffCall; def: DefCall; tempo: Tempo; autoSubs: boolean; tactics: number; home: boolean; form: number; foulLate?: boolean;
}
export interface HEv { n: number; period: number; clock: number; team: string; text: string; pts?: number; kind: 'shot' | 'ft' | 'to' | 'foul' | 'sub' | 'timeout' | 'period' | 'end'; score: { home: number; away: number }; big?: string }
export interface HoopsLive {
  sport: 'hoops'; gameId: string; home: HTeam; away: HTeam; period: number; clock: number; poss: 'home' | 'away';
  score: { home: number; away: number }; byPeriod: { home: number[]; away: number[] }; events: HEv[]; quiet: boolean;
  stats: Record<string, Record<string, number>>; final: boolean; rng: [number, number, number, number]; userTeam?: string; run: { team: string; pts: number }; transition: boolean;
}

const PERIOD = 1200, OT = 300;

export function hoopsTeam(players: SPlayer[], o: { id: string; abbr: string; color: string; home: boolean; tactics: number; starters?: string[]; rotation?: string[] }): HTeam {
  const healthy = players.filter((p) => !p.injury);
  const byOvr = [...healthy].sort((a, b) => hoopsOvr(b.pos, b.r) - hoopsOvr(a.pos, a.r));
  let starters = (o.starters ?? []).filter((id) => healthy.some((p) => p.id === id)).slice(0, 5);
  for (const pos of HOOPS_POS) if (starters.length < 5 && !starters.some((id) => healthy.find((p) => p.id === id)?.pos === pos)) { const p = byOvr.find((x) => x.pos === pos && !starters.includes(x.id)); if (p) starters.push(p.id); }
  for (const p of byOvr) if (starters.length < 5 && !starters.includes(p.id)) starters.push(p.id);
  const rot = [...(o.rotation ?? []).filter((id) => healthy.some((p) => p.id === id) && !starters.includes(id)), ...byOvr.map((p) => p.id).filter((id) => !starters.includes(id) && !(o.rotation ?? []).includes(id))];
  const pl: Record<string, HP> = {};
  for (const p of healthy) pl[p.id] = { id: p.id, name: `${p.first[0]}. ${p.last}`, pos: p.pos, r: p.r };
  return { id: o.id, abbr: o.abbr, color: o.color, pl, floor: starters, avail: [...starters, ...rot], fat: {}, pf: {}, fouls: 0, timeouts: 4, off: 'auto', def: 'man', tempo: 'normal', autoSubs: true, tactics: o.tactics, home: o.home, form: 0 };
}

export function newHoopsGame(gameId: string, home: HTeam, away: HTeam, seed: [number, number, number, number], quiet = false): HoopsLive {
  const L: HoopsLive = { sport: 'hoops', gameId, home, away, period: 1, clock: PERIOD, poss: 'home', score: { home: 0, away: 0 }, byPeriod: { home: [0], away: [0] }, events: [], quiet, stats: {}, final: false, rng: seed, run: { team: '', pts: 0 }, transition: false };
  const rng = new Rng(seed);
  L.poss = rng.chance(0.5) ? 'home' : 'away'; // opening tip
  const tip = L.poss === 'home' ? home : away;
  log(L, rng, tip.id, 'period', `Tip-off: ${tip.abbr} wins the jump.`);
  L.rng = rng.state;
  for (const t of [home, away]) for (const id of t.floor) st(L, id, 'gs', 1);
  return L;
}

function st(L: HoopsLive, id: string | undefined, k: string, v = 1) { if (!id) return; const s = (L.stats[id] ??= {}); s[k] = (s[k] ?? 0) + v; }
function log(L: HoopsLive, _rng: Rng, team: string, kind: HEv['kind'], text: string, pts?: number, big?: string) {
  if (L.quiet && kind !== 'end') return;
  L.events.push({ n: L.events.length, period: L.period, clock: L.clock, team, text, pts, kind, score: { ...L.score }, big });
  if (L.events.length > 600) L.events.splice(0, L.events.length - 600);
}
const side = (L: HoopsLive, id: string) => (L.home.id === id ? 'home' : 'away');
const avg = (t: HTeam, k: string) => t.floor.reduce((a, id) => a + (t.pl[id]?.r[k] ?? 50) * (1 - (t.fat[id] ?? 0) / 300), 0) / Math.max(1, t.floor.length);
const val = (t: HTeam, id: string, k: string) => (t.pl[id]?.r[k] ?? 50) * (1 - (t.fat[id] ?? 0) / 250);

/** The staff's call for this trip, from personnel. */
function autoOff(t: HTeam, rng: Rng): OffCall {
  const pg = t.floor.map((id) => t.pl[id]).sort((a, b) => b.r.hnd + b.r.pas - a.r.hnd - a.r.pas)[0];
  const big = t.floor.map((id) => t.pl[id]).sort((a, b) => b.r.ins - a.r.ins)[0];
  const shooters = t.floor.filter((id) => t.pl[id].r.sht3 >= 68).length;
  const star = t.floor.map((id) => t.pl[id]).sort((a, b) => b.r.ath + b.r.mid + b.r.ins - a.r.ath - a.r.mid - a.r.ins)[0];
  const w: [OffCall, number][] = [['pnr', 2 + (pg.r.pas - 60) / 15], ['post', 1 + (big.r.ins - 62) / 10], ['iso', 0.8 + (star.r.ath + star.r.mid - 130) / 30], ['drive', 1.5 + (pg.r.hnd - 60) / 20], ['three', 0.6 + shooters * 0.5], ['motion', 1.6 + (avg(t, 'iq') - 60) / 15]];
  return rng.weighted(w.map((x) => x[0]), w.map((x) => Math.max(0.2, x[1])));
}
function autoDef(L: HoopsLive, d: HTeam, o: HTeam, rng: Rng): DefCall {
  const late = L.period >= 2 && L.clock < 240;
  const margin = L.score[side(L, d.id)] - L.score[side(L, o.id)];
  if (late && margin < -6 && avg(d, 'ath') > 62) return 'press';
  const shoot = avg(o, 'sht3'), inside = avg(o, 'ins');
  if (inside - shoot > 8 && rng.chance(0.6)) return 'zone';
  if (avg(d, 'ath') > 70 && rng.chance(0.12)) return 'press';
  return rng.chance(0.12) ? 'zone' : 'man';
}

function pickWeighted(rng: Rng, ids: string[], f: (id: string) => number) { return rng.weighted(ids, ids.map((id) => Math.max(0.05, f(id)))); }

/** Substitutions: tired or foul-troubled players come out; best rested replacement by position fit. */
function subs(L: HoopsLive, t: HTeam, rng: Rng, force = false) {
  if (!t.autoSubs && !force) return;
  const lateClose = L.period >= 2 && L.clock < 180 && Math.abs(L.score.home - L.score.away) <= 8;
  for (let i = 0; i < t.floor.length; i++) {
    const id = t.floor[i];
    const fouls = t.pf[id] ?? 0, fat = t.fat[id] ?? 0;
    const trouble = (L.period === 1 && fouls >= 2 && L.clock > 300) || (L.period === 2 && fouls >= 4 && L.clock > 300);
    const tired = fat > (lateClose ? 70 : 42);
    if (!(trouble || tired)) continue;
    const bench = t.avail.filter((x) => !t.floor.includes(x) && (t.pf[x] ?? 0) < 5 && (t.fat[x] ?? 0) < 25);
    if (!bench.length) continue;
    const me = t.pl[id];
    const sub = bench.sort((a, b) => fit(t, b, me.pos) - fit(t, a, me.pos))[0];
    if (!tired && !trouble) continue;
    t.floor[i] = sub;
    log(L, rng, t.id, 'sub', `${t.abbr} sub: ${t.pl[sub].name} in for ${me.name}${trouble ? ' (foul trouble)' : ''}.`);
  }
}
function fit(t: HTeam, id: string, pos: string) { const p = t.pl[id]; return hoopsOvr(pos, p.r) - (p.pos === pos ? 0 : 6) - (t.fat[id] ?? 0) / 4 + (t.avail.indexOf(id) < 0 ? -50 : -t.avail.indexOf(id) * 0.3); }

/** Manually swap a player (user). */
export function hoopsSub(L: HoopsLive, teamId: string, outId: string, inId: string): string {
  const t = L.home.id === teamId ? L.home : L.away;
  const i = t.floor.indexOf(outId);
  if (i < 0 || t.floor.includes(inId) || !t.pl[inId]) return 'Not a valid substitution.';
  if ((t.pf[inId] ?? 0) >= 5) return `${t.pl[inId].name} has fouled out.`;
  t.floor[i] = inId;
  const rng = new Rng(L.rng); log(L, rng, t.id, 'sub', `${t.abbr} sub: ${t.pl[inId].name} in for ${t.pl[outId].name}.`); L.rng = rng.state;
  return `${t.pl[inId].name} checks in.`;
}
export function hoopsTimeout(L: HoopsLive, teamId: string): string {
  const t = L.home.id === teamId ? L.home : L.away;
  if (t.timeouts <= 0) return 'No timeouts left.';
  t.timeouts--; for (const id of t.floor) t.fat[id] = Math.max(0, (t.fat[id] ?? 0) - 8);
  t.form += 0.015; L.run = { team: '', pts: 0 };
  const rng = new Rng(L.rng); log(L, rng, t.id, 'timeout', `Timeout, ${t.abbr}. (${t.timeouts} left)`); L.rng = rng.state;
  return `Timeout ${t.abbr}: legs back, run stopped.`;
}

function addPts(L: HoopsLive, team: HTeam, pts: number) {
  const s = side(L, team.id); L.score[s] += pts; L.byPeriod[s][L.period - 1] = (L.byPeriod[s][L.period - 1] ?? 0) + pts;
  if (L.run.team === team.id) L.run.pts += pts; else L.run = { team: team.id, pts };
}

function freeThrows(L: HoopsLive, rng: Rng, o: HTeam, shooter: string, n: number, oneAndOne = false): number {
  let made = 0;
  const p = clamp(0.71 + (val(o, shooter, 'ft') - 57) / 170 + o.form, 0.4, 0.94);
  for (let i = 0; i < n; i++) {
    st(L, shooter, 'fta');
    if (rng.chance(p)) { made++; st(L, shooter, 'ftm'); st(L, shooter, 'pts'); addPts(L, o, 1); }
    else if (oneAndOne && i === 0) break;
  }
  const tried = oneAndOne && made === 0 ? 1 : n;
  log(L, rng, o.id, 'ft', `${o.pl[shooter].name} ${made}-of-${tried} at the line.`, made);
  return made;
}

/** One possession. Returns false when the game is over. */
export function hoopsStep(L: HoopsLive): boolean {
  if (L.final) return false;
  const rng = new Rng(L.rng);
  const o = L.poss === 'home' ? L.home : L.away, d = L.poss === 'home' ? L.away : L.home;
  subs(L, o, rng); subs(L, d, rng);
  const margin = L.score[L.poss] - L.score[L.poss === 'home' ? 'away' : 'home'];
  const late = L.period >= 2 && L.clock <= 60;
  // intentional foul: trailing late (AI) or when the defending user asked for it
  const aiFoul = late && margin > 0 && margin <= 8 && L.clock < 45 && d.id !== L.userTeam;
  if ((aiFoul || (d.foulLate && d.id === L.userTeam && margin > 0)) && L.clock > 0) {
    const target = o.floor.slice().sort((a, b) => val(o, a, 'ft') - val(o, b, 'ft'))[rng.chance(0.6) ? 0 : 1] ?? o.floor[0];
    const fouler = d.floor[rng.int(0, d.floor.length - 1)];
    const el = Math.min(L.clock, rng.int(2, 6));
    tick(L, o, d, el);
    d.fouls++; d.pf[fouler] = (d.pf[fouler] ?? 0) + 1; st(L, fouler, 'pf');
    log(L, rng, d.id, 'foul', `${d.abbr} fouls intentionally: ${d.pl[fouler].name} on ${o.pl[target].name}.`);
    if (d.fouls >= 10) freeThrows(L, rng, o, target, 2); else if (d.fouls >= 7) freeThrows(L, rng, o, target, 2, true); else freeThrows(L, rng, o, target, 2, true);
    if (d.pf[fouler] >= 5) fouledOut(L, d, fouler, rng);
    return endPoss(L, rng, d);
  }
  const call = o.off === 'auto' ? autoOff(o, rng) : o.off;
  const dcall: DefCall = d.id === L.userTeam ? d.def : autoDef(L, d, o, rng);
  // possession length
  let tempo = o.tempo;
  if (o.id !== L.userTeam) tempo = late && margin > 0 ? 'slow' : late && margin < 0 ? 'push' : (avg(o, 'ath') > 66 ? 'push' : 'normal');
  let el = tempo === 'push' ? rng.int(8, 15) : tempo === 'slow' ? rng.int(18, 28) : rng.int(12, 21);
  if (L.transition) { el = Math.max(4, el - 7); }
  if (dcall === 'press') el += 2;
  const holdForLast = L.clock <= 35 && L.clock > 0 && (margin >= -2 || (L.period === 1));
  if (holdForLast) el = Math.max(1, L.clock - 2);
  el = Math.min(el, L.clock, 30);
  tick(L, o, d, el);
  const handler = o.floor.slice().sort((a, b) => val(o, b, 'hnd') + val(o, b, 'pas') - val(o, a, 'hnd') - val(o, a, 'pas'))[0];
  // turnover
  let toP = 0.16 + (avg(d, 'stl') - 60) / 380 - (val(o, handler, 'hnd') + val(o, handler, 'pas') - 125) / 520 - (avg(o, 'iq') - 60) / 600;
  if (dcall === 'press') toP += 0.045 - (avg(o, 'hnd') - 60) / 450;
  if (call === 'iso') toP += 0.01; if (call === 'motion') toP -= 0.01;
  if (L.transition) toP += 0.01;
  toP = clamp(toP, 0.07, 0.3);
  L.transition = false;
  if (rng.chance(toP)) {
    const loser = rng.chance(0.55) ? handler : o.floor[rng.int(0, 4)];
    st(L, loser, 'to');
    const steal = rng.chance(0.52);
    if (steal) {
      const thief = pickWeighted(rng, d.floor, (id) => val(d, id, 'stl') ** 2);
      st(L, thief, 'stl'); L.transition = true;
      log(L, rng, d.id, 'to', `${d.pl[thief].name} picks off ${o.pl[loser].name}${dcall === 'press' ? ' in the press' : ''}.`, undefined, dcall === 'press' ? 'PRESS FORCES A TURNOVER' : undefined);
    } else log(L, rng, o.id, 'to', `Turnover ${o.abbr}: ${rng.pick(['travel on', 'offensive foul on', 'bad pass by', 'shot clock violation,'])} ${o.pl[loser].name}.`);
    return endPoss(L, rng, d);
  }
  // non-shooting foul in the bonus
  if (rng.chance(0.095)) {
    const fouler = pickWeighted(rng, d.floor, (id) => 100 - val(d, id, 'iq'));
    d.fouls++; d.pf[fouler] = (d.pf[fouler] ?? 0) + 1; st(L, fouler, 'pf');
    if (d.pf[fouler] >= 5) fouledOut(L, d, fouler, rng);
    if (d.fouls >= 7) {
      const t = pickWeighted(rng, o.floor, (id) => val(o, id, 'hnd'));
      log(L, rng, d.id, 'foul', `Foul on ${d.pl[fouler].name}; ${o.abbr} in the ${d.fouls >= 10 ? 'double ' : ''}bonus.`);
      freeThrows(L, rng, o, t, 2, d.fouls < 10);
      return endPoss(L, rng, d);
    }
  }
  // shooter and shot type by play
  const weight = (id: string) => {
    const p = o.pl[id], r = (k: string) => val(o, id, k);
    const scorer = (r('sht3') + r('mid') + r('ins') + r('ath')) / 4;
    let w = (scorer - 40) ** 1.6;
    if (call === 'pnr') w *= p.pos === 'PG' || p.pos === 'C' ? 1.7 : 0.8;
    if (call === 'post') w *= p.pos === 'C' || p.pos === 'PF' ? 2.2 : 0.6;
    if (call === 'iso') w *= 1 + (scorer - 60) / 15;
    if (call === 'three') w *= (r('sht3') / 60) ** 3;
    if (call === 'drive') w *= p.pos === 'PG' || p.pos === 'SG' || p.pos === 'SF' ? 1.4 : 0.8;
    return w;
  };
  const shooter = pickWeighted(rng, o.floor, weight);
  const S = (k: string) => val(o, shooter, k);
  let pRim = 0.34 + (S('ins') - S('sht3')) / 260, p3 = 0.33 + (S('sht3') - 62) / 120;
  if (call === 'post') { pRim += 0.2; p3 -= 0.15; } if (call === 'three') { p3 += 0.2; pRim -= 0.1; } if (call === 'drive') { pRim += 0.12; p3 += 0.05; } if (call === 'pnr') pRim += 0.05;
  if (dcall === 'zone') { p3 += 0.07; pRim -= 0.08; } if (dcall === 'press') pRim += 0.04;
  if (L.transition) pRim += 0.1;
  pRim = clamp(pRim, 0.1, 0.8); p3 = clamp(p3, 0.03, 0.7);
  const roll = rng.next();
  const type: 'rim' | 'mid' | 'three' = roll < pRim ? 'rim' : roll < pRim + p3 ? 'three' : 'mid';
  const defender = pickWeighted(rng, d.floor, (id) => (d.pl[id].pos === o.pl[shooter].pos ? 3 : 1));
  const dv = (k: string) => val(d, defender, k);
  const rimProt = Math.max(...d.floor.map((id) => val(d, id, 'idef')));
  const ctxEdge = o.form - d.form + (o.home ? 0.012 : 0) + (o.tactics - d.tactics) / 4000 + (avg(o, 'iq') - avg(d, 'iq')) / 2500;
  let make = type === 'rim' ? 0.58 + (S('ins') + S('ath') / 2 - 95) / 230 - (rimProt - 62) / 260 - (dcall === 'zone' ? 0.03 : 0)
    : type === 'mid' ? 0.4 + (S('mid') - 62) / 210 - (dv('pdef') - 62) / 320
      : 0.33 + (S('sht3') - 64) / 230 - (dv('pdef') - 62) / 380 + (dcall === 'zone' ? 0.005 : 0);
  if (call === 'pnr' || call === 'motion') make += 0.015;
  if (L.clock <= 2 && holdForLast) make -= 0.06;
  make = clamp(make + ctxEdge, 0.15, 0.82);
  // block
  if (type !== 'three' && rng.chance(clamp(0.06 + (Math.max(...d.floor.map((id) => val(d, id, 'blk'))) - 60) / 400, 0.02, 0.16))) {
    const blocker = pickWeighted(rng, d.floor, (id) => val(d, id, 'blk') ** 2);
    st(L, shooter, 'fga'); st(L, blocker, 'blk');
    log(L, rng, d.id, 'shot', `${o.pl[shooter].name} goes up... BLOCKED by ${d.pl[blocker].name}!`, 0, 'BLOCKED!');
    return rebound(L, rng, o, d, 'rim');
  }
  const fouled = rng.chance(type === 'rim' ? 0.21 : type === 'mid' ? 0.07 : 0.025);
  const made = rng.chance(fouled ? make * 0.6 : make);
  const pts = type === 'three' ? 3 : 2;
  if (fouled) {
    const fouler = defender; d.fouls++; d.pf[fouler] = (d.pf[fouler] ?? 0) + 1; st(L, fouler, 'pf');
    if (d.pf[fouler] >= 5) fouledOut(L, d, fouler, rng);
  }
  if (!fouled || made) { st(L, shooter, 'fga'); if (type === 'three') st(L, shooter, 'tpa'); }
  if (made) {
    st(L, shooter, 'fgm'); st(L, shooter, 'pts', pts); if (type === 'three') st(L, shooter, 'tpm');
    addPts(L, o, pts);
    let ast = '';
    if (rng.chance(type === 'three' ? 0.82 : type === 'mid' ? 0.45 : 0.5) && call !== 'iso') {
      const passer = pickWeighted(rng, o.floor.filter((x) => x !== shooter), (id) => val(o, id, 'pas') ** 2);
      st(L, passer, 'ast'); ast = ` (${o.pl[passer].name} assist)`;
    }
    const desc = type === 'three' ? rng.pick(['buries a three', 'hits from deep', 'drains the corner three', 'splashes a three']) : type === 'mid' ? rng.pick(['knocks down the jumper', 'hits a pull-up', 'nails the fadeaway']) : rng.pick(['finishes at the rim', 'lays it in', S('ath') > 72 ? 'throws it down' : 'scores inside', 'drops in a hook']);
    const big = L.period >= 2 && L.clock <= 3 && Math.abs(L.score.home - L.score.away) <= 3 ? 'AT THE BUZZER!' : type === 'three' && L.run.pts >= 8 && L.run.team === o.id ? `${L.run.pts}-0 RUN` : desc === 'throws it down' ? 'SLAM!' : undefined;
    log(L, rng, o.id, 'shot', `${o.pl[shooter].name} ${desc}${ast}${fouled ? ' and the foul!' : '.'}`, pts, big);
    if (fouled) freeThrows(L, rng, o, shooter, 1);
    return endPoss(L, rng, d);
  }
  if (fouled) { log(L, rng, d.id, 'foul', `Shooting foul on ${d.pl[defender].name}.`); freeThrows(L, rng, o, shooter, pts); return endPoss(L, rng, d); }
  log(L, rng, o.id, 'shot', `${o.pl[shooter].name} misses ${type === 'three' ? 'from three' : type === 'mid' ? 'the jumper' : 'inside'}.`, 0);
  return rebound(L, rng, o, d, type);
}

function fouledOut(L: HoopsLive, t: HTeam, id: string, rng: Rng) {
  log(L, rng, t.id, 'foul', `${t.pl[id].name} has fouled out.`, undefined, 'FOULED OUT');
  const i = t.floor.indexOf(id);
  const bench = t.avail.filter((x) => !t.floor.includes(x) && (t.pf[x] ?? 0) < 5);
  if (i >= 0 && bench.length) t.floor[i] = bench.sort((a, b) => fit(t, b, t.pl[id].pos) - fit(t, a, t.pl[id].pos))[0];
}

function rebound(L: HoopsLive, rng: Rng, o: HTeam, d: HTeam, type: string): boolean {
  const oreb = clamp(0.29 + (avg(o, 'reb') - avg(d, 'reb')) / 160 + (type === 'three' ? 0.02 : 0) - (d.def === 'zone' ? -0.02 : 0), 0.15, 0.45);
  if (rng.chance(oreb)) {
    const g = pickWeighted(rng, o.floor, (id) => val(o, id, 'reb') ** 2); st(L, g, 'oreb'); st(L, g, 'reb');
    log(L, rng, o.id, 'shot', `Offensive rebound, ${o.pl[g].name}.`);
    return endPeriodCheck(L, rng);
  }
  const g = pickWeighted(rng, d.floor, (id) => val(d, id, 'reb') ** 2); st(L, g, 'reb');
  if (rng.chance(0.2)) L.transition = true;
  return endPoss(L, rng, d);
}

function tick(L: HoopsLive, o: HTeam, d: HTeam, el: number) {
  L.clock -= el;
  for (const t of [o, d]) {
    for (const id of t.floor) { t.fat[id] = clamp((t.fat[id] ?? 0) + el * (0.07 - (t.pl[id].r.sta - 50) / 2000) * (t === o && o.tempo === 'push' ? 1.15 : 1) * (t.def === 'press' ? 1.15 : 1), 0, 100); st(L, id, 'sec', el); }
    for (const id of t.avail) if (!t.floor.includes(id)) t.fat[id] = Math.max(0, (t.fat[id] ?? 0) - el * 0.12);
  }
}

function endPoss(L: HoopsLive, rng: Rng, next: HTeam): boolean {
  L.poss = side(L, next.id);
  return endPeriodCheck(L, rng);
}
function endPeriodCheck(L: HoopsLive, rng: Rng): boolean {
  if (L.clock > 0) { L.rng = rng.state; return true; }
  if (L.period >= 2 && L.score.home !== L.score.away) {
    L.final = true;
    const w = L.score.home > L.score.away ? L.home : L.away;
    log(L, rng, w.id, 'end', `Final${L.period > 2 ? ` (${L.period - 2 > 1 ? `${L.period - 2}OT` : 'OT'})` : ''}: ${L.away.abbr} ${L.score.away}, ${L.home.abbr} ${L.score.home}.`);
    L.rng = rng.state; return false;
  }
  L.period++; L.clock = L.period >= 3 ? OT : PERIOD;
  L.byPeriod.home.push(0); L.byPeriod.away.push(0);
  if (L.period === 2) { L.home.fouls = 0; L.away.fouls = 0; }
  for (const t of [L.home, L.away]) { for (const id of t.avail) t.fat[id] = Math.max(0, (t.fat[id] ?? 0) - (L.period === 2 ? 40 : 10)); if (L.period >= 3) t.timeouts = Math.max(t.timeouts, 1); }
  L.poss = L.period === 2 ? (L.poss === 'home' ? 'away' : 'home') : rng.chance(0.5) ? 'home' : 'away';
  log(L, rng, L.home.id, 'period', L.period === 2 ? `Halftime: ${L.away.abbr} ${L.score.away}, ${L.home.abbr} ${L.score.home}.` : `Tied at ${L.score.home}. Overtime!`, undefined, L.period >= 3 ? 'OVERTIME' : undefined);
  L.rng = rng.state; return true;
}

export function hoopsSimTo(L: HoopsLive, stop: 'poss' | 'media' | 'half' | 'end') {
  const p0 = L.period, c0 = L.clock;
  let guard = 0;
  while (!L.final && guard++ < 2000) {
    hoopsStep(L);
    if (stop === 'poss') break;
    if (stop === 'media' && (c0 - L.clock >= 240 || L.period !== p0)) break;
    if (stop === 'half' && L.period !== p0) break;
  }
}
export function simHoopsQuiet(L: HoopsLive) { let g = 0; while (!L.final && g++ < 3000) hoopsStep(L); }
