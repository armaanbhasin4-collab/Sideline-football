import { recordFootballH2H } from './h2hfb';
// Quick results for fast-forwarded seasons: no play-by-play, just a score drawn from the two rosters
// (calibrated to the full engine: about 3 points of margin per point of starter rating) and plausible
// stat lines for the starters, so records, awards and histories still mean something.
import type { BoxScore, GameRef, Pos, SeasonStats, TeamGameStats, WorldState } from './types';
import { Rng, clamp, seedRng } from './rng';
import { ovr } from './players';
import { nextId } from './world';
import { STARTERS } from './engine/context';
import { rivalry } from './venue';

const STR = new Map<string, { day: number; v: number }>();
/** Average rating of a team's healthy starters (cached per day). */
export function teamStrength(w: WorldState, id: string) {
  const c = STR.get(id);
  if (c && c.day === w.day) return c.v;
  const pr = w.programs[id];
  let sum = 0, n = 0;
  for (const [pos, k] of Object.entries(STARTERS) as [Pos, number][]) {
    const ids = (pr.depth[pos] ?? []).filter((x) => w.players[x] && !w.players[x].injury).slice(0, k);
    for (const x of ids) { sum += ovr(w.players[x]); n++; }
    for (let i = ids.length; i < k; i++) { sum += 35; n++; }
  }
  const hc = w.coaches[pr.staff.HC ?? ''];
  const v = sum / Math.max(1, n) + (hc ? (hc.attrs.tactics - 55) / 25 : 0);
  STR.set(id, { day: w.day, v });
  return v;
}

const team0 = (): TeamGameStats => ({ plays: 0, yds: 0, passYds: 0, rushYds: 0, firstDowns: 0, turnovers: 0, thirdAtt: 0, thirdConv: 0, penalties: 0, penYds: 0, top: 0, sacks: 0, drives: 0, pts: 0 });

function splitPoints(rng: Rng, pts: number) {
  // touchdowns (7), field goals (3) and the odd safety, adding up exactly
  let td = 0, fg = 0, rest = pts;
  while (rest >= 7 && rng.chance(0.78)) { td++; rest -= 7; }
  while (rest >= 3) { fg++; rest -= 3; }
  while (rest >= 7) { td++; rest -= 7; }
  return { td, fg, xpMiss: 0, safety: 0, extra: rest };
}

export function quickGame(w: WorldState, gameId: string) {
  const g = w.games[gameId];
  if (g.status === 'final') return;
  const rng = new Rng(seedRng(`${w.seed}:${gameId}:quick`));
  const sh = teamStrength(w, g.homeId), sa = teamStrength(w, g.awayId);
  const rv = rivalry(w, g.homeId, g.awayId); // rivalry games are closer than the rosters say
  const margin = ((sh - sa) * 3.1 + (g.neutral ? 0 : 3)) * (1 - rv.upset * 0.5) + rng.normal(0, 13);
  const total = clamp(rng.normal(50, 11), 10, 105);
  let home = Math.round(clamp((total + margin) / 2, 0, 80)), away = Math.round(clamp((total - margin) / 2, 0, 80));
  const fix = (x: number) => (x === 1 ? 0 : x === 4 ? 3 : x === 5 ? 6 : x);
  home = fix(home); away = fix(away);
  let ot = 0;
  if (home === away) { ot = 1; if (rng.chance(0.5 + (sh - sa) / 40)) home += rng.chance(0.7) ? 7 : 3; else away += rng.chance(0.7) ? 7 : 3; }
  const box: BoxScore = {
    id: nextId(w, 'b'), gameId, homeId: g.homeId, awayId: g.awayId, home, away, ot,
    quarters: { home: [], away: [] }, team: { home: team0(), away: team0() }, players: {}, summary: [],
  };
  for (const side of ['home', 'away'] as const) {
    const id = side === 'home' ? g.homeId : g.awayId, opp = side === 'home' ? g.awayId : g.homeId;
    const pts = side === 'home' ? home : away, oppPts = side === 'home' ? away : home;
    const t = box.team[side]; t.pts = pts;
    statLines(w, rng, id, opp, pts, oppPts, t, box.players);
  }
  w.boxes[box.id] = box;
  g.result = { home, away, ot, boxId: box.id };
  g.status = 'final';
  recordFootballH2H(w, g);
  w.counters.finals = (w.counters.finals ?? 0) + 1;
  for (const [pid, st] of Object.entries(box.players)) {
    const p = w.players[pid]; if (!p) continue;
    for (const [k, v] of Object.entries(st)) (p.stats as any)[k] += v;
    p.gamesThisSeason++;
    if (!p.injury && rng.chance(0.01)) p.injury = { weeks: rng.weighted([1, 2, 3, 6], [40, 25, 20, 15]), desc: rng.pick(['ankle sprain', 'knee', 'shoulder', 'hamstring']) };
  }
  // keep only the starters' lines on the box; national boxes are pruned after a season anyway
  return { home, away };
}

function statLines(w: WorldState, rng: Rng, id: string, opp: string, pts: number, oppPts: number, t: TeamGameStats, out: BoxScore['players']) {
  const d = w.programs[id].depth, od = w.programs[opp].depth;
  const pick = (pos: Pos, i: number) => (d[pos] ?? []).filter((x) => w.players[x] && !w.players[x].injury)[i];
  const add = (pid: string | undefined, k: keyof SeasonStats, v: number) => { if (!pid || !v) return; const s = (out[pid] ??= { gp: 1 }); (s as any)[k] = ((s as any)[k] ?? 0) + v; };
  const { td, fg } = splitPoints(rng, pts);
  const passTd = Math.round(td * rng.float(0.55, 0.75)), rushTd = td - passTd;
  const passAtt = Math.round(clamp(rng.normal(33 + (oppPts - pts) / 4, 5), 14, 55));
  const cmp = Math.round(passAtt * clamp(rng.normal(0.6, 0.06), 0.35, 0.8));
  const passYds = Math.max(40, Math.round(cmp * rng.normal(12, 1.6) + (pts - 26) * 3));
  const rushAtt = Math.round(clamp(rng.normal(32 + (pts - oppPts) / 5, 5), 15, 55));
  const rushYds = Math.round(rushAtt * clamp(rng.normal(4.3 + (pts - 26) / 40, 0.9), 1.5, 8));
  const ints = rng.weighted([0, 1, 2, 3], [45, 35, 15, 5]);
  t.passYds = passYds; t.rushYds = rushYds; t.yds = passYds + rushYds; t.plays = passAtt + rushAtt; t.turnovers = ints;
  const qb = pick('QB', 0);
  add(qb, 'passAtt', passAtt); add(qb, 'passCmp', cmp); add(qb, 'passYds', passYds); add(qb, 'passTd', passTd); add(qb, 'passInt', ints);
  const qbRush = Math.round(rushAtt * 0.15), rb1 = Math.round((rushAtt - qbRush) * 0.64);
  add(qb, 'rushAtt', qbRush); add(qb, 'rushYds', Math.round(rushYds * 0.12));
  add(pick('RB', 0), 'rushAtt', rb1); add(pick('RB', 0), 'rushYds', Math.round(rushYds * 0.5)); add(pick('RB', 0), 'rushTd', Math.round(rushTd * 0.5));
  add(pick('RB', 1), 'rushAtt', rushAtt - qbRush - rb1); add(pick('RB', 1), 'rushYds', Math.round(rushYds * 0.38)); add(pick('RB', 1), 'rushTd', rushTd - Math.round(rushTd * 0.5));
  const targets: [string | undefined, number][] = [[pick('WR', 0), 0.29], [pick('WR', 1), 0.22], [pick('WR', 2), 0.15], [pick('TE', 0), 0.16], [pick('RB', 0), 0.1], [pick('TE', 1) ?? pick('WR', 3), 0.08]];
  let tdLeft = passTd;
  for (const [pid, share] of targets) {
    const rec = Math.round(cmp * share * rng.float(0.7, 1.3));
    add(pid, 'rec', rec); add(pid, 'tgt', Math.round(rec * 1.5)); add(pid, 'recYds', Math.round(passYds * share * rng.float(0.7, 1.3)));
    const tds = Math.min(tdLeft, rng.chance(share * 2) ? 1 + (rng.chance(share) ? 1 : 0) : 0); add(pid, 'recTd', tds); tdLeft -= tds;
  }
  add(pick('WR', 0), 'recTd', tdLeft);
  add(pick('K', 0), 'fga', fg + (rng.chance(0.3) ? 1 : 0)); add(pick('K', 0), 'fgm', fg); add(pick('K', 0), 'xpa', td); add(pick('K', 0), 'xpm', td);
  const punts = Math.max(0, Math.round(rng.normal(5 - pts / 12, 1.3)));
  add(pick('P', 0), 'punts', punts); add(pick('P', 0), 'puntYds', Math.round(punts * rng.normal(43, 3)));
  // defense: this team's defenders against the opponent's offense
  const dpick = (pos: Pos, i: number) => (d[pos] ?? []).filter((x) => w.players[x] && !w.players[x].injury)[i];
  const tackles: [Pos, number, number][] = [['LB', 0, 8], ['LB', 1, 6.5], ['S', 0, 5.5], ['S', 1, 4.5], ['LB', 2, 4], ['CB', 0, 3.5], ['CB', 1, 3], ['DL', 0, 3], ['DL', 1, 2.5], ['DL', 2, 2], ['DL', 3, 1.8], ['CB', 2, 2]];
  for (const [pos, i, m] of tackles) add(dpick(pos, i), 'tkl', Math.max(0, Math.round(rng.normal(m, 1.8))));
  const sacks = rng.weighted([0, 1, 2, 3, 4, 5], [12, 25, 28, 20, 10, 5]); t.sacks = sacks;
  for (let k = 0; k < sacks; k++) add(rng.chance(0.7) ? dpick('DL', rng.int(0, 3)) : dpick('LB', rng.int(0, 2)), 'sacks', 1);
  const oppInts = rng.weighted([0, 1, 2, 3], [45, 35, 15, 5]);
  for (let k = 0; k < oppInts; k++) add(rng.chance(0.6) ? dpick('CB', rng.int(0, 2)) : dpick('S', rng.int(0, 1)), 'ints', 1);
  for (let k = 0; k < rng.int(2, 7); k++) add(rng.chance(0.65) ? dpick('CB', rng.int(0, 2)) : dpick('S', rng.int(0, 1)), 'pbu', 1);
  if (rng.chance(0.4)) add(dpick('DL', rng.int(0, 3)), 'ff', 1);
  // everyone who started gets a game played
  for (const [pos, k] of Object.entries(STARTERS) as [Pos, number][]) for (let i = 0; i < k; i++) { const pid = pick(pos, i); if (pid && !out[pid]) out[pid] = { gp: 1 }; }
  void od;
}
