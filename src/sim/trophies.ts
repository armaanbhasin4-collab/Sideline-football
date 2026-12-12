// All-Conference and All-America teams, school and national record books, coach milestones,
// championship banners and rings, and senior day.
import type { BoxScore, GameRef, Player, Pos, SeasonStats, WorldState } from './types';
import { addNews, sendInbox } from './news';
import { fullName, ovr } from './players';
import { userCoach, userSchool } from './world';
import { clamp } from './rng';

export type TitleKind = 'national' | 'conference';
export interface Title { season: number; schoolId: string; kind: TitleKind; label: string; coaches: { id: string; role: string }[] }
export interface RecEntry { value: number; playerId?: string; name: string; season: number; schoolId: string; note?: string }
export interface RecordBook { game: Record<string, RecEntry>; season: Record<string, RecEntry>; career: Record<string, RecEntry>; team: Record<string, RecEntry> }
export interface AllTeamPick { pos: Pos; id: string; schoolId: string; team: 1 | 2 }

declare module './types' {
  interface WorldState {
    titles?: Title[];
    records?: { since: number; school: Record<string, RecordBook>; FBS: RecordBook; FCS: RecordBook };
    allTeams?: { season: number; america: Record<'FBS' | 'FCS', AllTeamPick[]>; conf: Record<string, AllTeamPick[]> }[];
    milestones?: Record<string, number[]>; // coach id -> career-win milestones reached
  }
}

// ---------------------------------------------------------------- All-America / All-Conference

const SLOTS: [Pos, number][] = [['QB', 1], ['RB', 2], ['WR', 3], ['TE', 1], ['OL', 5], ['DL', 4], ['LB', 3], ['CB', 2], ['S', 2], ['K', 1], ['P', 1]];
const s0 = (p: Player) => p.stats;
export function allTeamScore(p: Player): number {
  const s = s0(p);
  const off = s.passYds / 20 + s.passTd * 5 - s.passInt * 4 + s.rushYds / 8 + s.rushTd * 6 + s.recYds / 9 + s.recTd * 6 - s.fumLost * 3;
  const def = s.tkl * 0.6 + s.sacks * 5 + s.ints * 9 + s.ff * 4 + s.pbu * 1.5;
  const base = ovr(p) * 1.2 + s.gp * 2;
  switch (p.pos) {
    case 'OL': return base * 2.2 + s.gp * 4;
    case 'K': return s.fgm * 4 - (s.fga - s.fgm) * 5 + s.xpm * 0.3 + base * 0.3;
    case 'P': return (s.punts >= 15 ? s.puntYds / s.punts : 0) * 3 + base * 0.3;
    case 'DL': case 'LB': case 'CB': case 'S': return def + base;
    default: return off + base;
  }
}

function pickTeams(cands: Player[], teams: (1 | 2)[]): AllTeamPick[] {
  const out: AllTeamPick[] = [];
  for (const [pos, n] of SLOTS) {
    const ranked = cands.filter((p) => p.pos === pos && p.stats.gp >= 6).sort((a, b) => allTeamScore(b) - allTeamScore(a) || a.id.localeCompare(b.id));
    teams.forEach((t, ti) => ranked.slice(ti * n, ti * n + n).forEach((p) => out.push({ pos, id: p.id, schoolId: p.schoolId!, team: t })));
  }
  return out;
}

/** Announced with the national awards. Players get the honour in their history (the draft reads it). */
export function selectAllTeams(w: WorldState) {
  w.allTeams ??= [];
  if (w.allTeams.some((a) => a.season === w.season)) return;
  const bySub: Record<'FBS' | 'FCS', Player[]> = { FBS: [], FCS: [] };
  const byConf: Record<string, Player[]> = {};
  for (const p of Object.values(w.players)) {
    if (!p.schoolId) continue;
    const sc = w.schools[p.schoolId];
    bySub[sc.subdivision as 'FBS' | 'FCS']?.push(p);
    (byConf[sc.conference] ??= []).push(p);
  }
  const america = { FBS: pickTeams(bySub.FBS, [1, 2]), FCS: pickTeams(bySub.FCS, [1]) };
  const conf: Record<string, AllTeamPick[]> = {};
  for (const [cid, ps] of Object.entries(byConf)) if (w.conferences[cid]?.confGames > 0) conf[cid] = pickTeams(ps, [1]);
  w.allTeams.push({ season: w.season, america, conf });
  w.allTeams = w.allTeams.slice(-12);
  const sid = userSchool(w);
  const mine: string[] = [];
  for (const sub of ['FBS', 'FCS'] as const) for (const pk of america[sub]) {
    const p = w.players[pk.id]; p.history.push(`${w.season} ${sub === 'FCS' ? 'FCS ' : ''}All-American (${pk.team === 1 ? 'first' : 'second'} team)`);
    p.morale = clamp(p.morale + 4, 0, 100);
    if (pk.schoolId === sid) mine.push(`${fullName(p)} (${p.pos}, ${pk.team === 1 ? '1st' : '2nd'} team)`);
  }
  const confMine: string[] = [];
  for (const [cid, picks] of Object.entries(conf)) for (const pk of picks) {
    const p = w.players[pk.id]; p.history.push(`${w.season} All-${w.conferences[cid].short} (first team)`);
    if (pk.schoolId === sid) confMine.push(`${fullName(p)} (${p.pos})`);
  }
  const fbs1 = america.FBS.filter((x) => x.team === 1);
  const top = Object.entries(fbs1.reduce((a, x) => ({ ...a, [x.schoolId]: (a[x.schoolId] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1])[0];
  addNews(w, 'awards', `All-America team announced.${top ? ` ${w.schools[top[0]].name} leads with ${top[1]} first-team pick${top[1] > 1 ? 's' : ''}.` : ''}`, top ? [top[0]] : [], fbs1.slice(0, 3).map((x) => x.id));
  if (sid && (mine.length || confMine.length)) sendInbox(w, 'Sports information', 'All-America and All-Conference honours', `${mine.length ? `All-Americans: ${mine.join(', ')}.\n` : ''}${confMine.length ? `First-team All-Conference: ${confMine.join(', ')}.` : ''}`, 'awards');
}

// ---------------------------------------------------------------- record books

export const REC_STATS: { k: keyof SeasonStats; label: string; game?: boolean; career?: boolean }[] = [
  { k: 'passYds', label: 'Passing yards', game: true, career: true }, { k: 'passTd', label: 'Passing TDs', game: true, career: true },
  { k: 'rushYds', label: 'Rushing yards', game: true, career: true }, { k: 'rushTd', label: 'Rushing TDs', game: true, career: true },
  { k: 'recYds', label: 'Receiving yards', game: true, career: true }, { k: 'rec', label: 'Receptions', game: true, career: true }, { k: 'recTd', label: 'Receiving TDs', game: true, career: true },
  { k: 'tkl', label: 'Tackles', game: true, career: true }, { k: 'sacks', label: 'Sacks', game: true, career: true }, { k: 'ints', label: 'Interceptions', game: true, career: true },
  { k: 'fgm', label: 'Field goals made', game: true, career: true },
];
export const TEAM_RECS: Record<string, string> = { pts: 'Points in a game', margin: 'Margin of victory', wins: 'Wins in a season', seasonPts: 'Points in a season' };
const emptyBook = (): RecordBook => ({ game: {}, season: {}, career: {}, team: {} });
function books(w: WorldState, schoolId: string): RecordBook[] {
  w.records ??= { since: w.season, school: {}, FBS: emptyBook(), FCS: emptyBook() };
  const sub = w.schools[schoolId]?.subdivision as 'FBS' | 'FCS';
  return [(w.records.school[schoolId] ??= emptyBook()), ...(sub ? [w.records[sub]] : [])];
}
/** Records a new mark; returns which books (school / national) it broke. */
function mark(w: WorldState, schoolId: string, part: keyof RecordBook, key: string, e: RecEntry): ('school' | 'national')[] {
  const out: ('school' | 'national')[] = [];
  books(w, schoolId).forEach((b, i) => { const cur = b[part][key]; if (e.value > 0 && (!cur || e.value > cur.value)) { b[part][key] = e; out.push(i === 0 ? 'school' : 'national'); } });
  return out;
}

export function recordsAfterGame(w: WorldState, g: GameRef, box: BoxScore) {
  const sid = userSchool(w);
  const broke: string[] = [];
  for (const [pid, st] of Object.entries(box.players)) {
    const p = w.players[pid]; if (!p?.schoolId) continue;
    const opp = p.schoolId === g.homeId ? g.awayId : g.homeId;
    for (const r of REC_STATS) if (r.game && st[r.k]) {
      const hit = mark(w, p.schoolId, 'game', r.k, { value: st[r.k]!, playerId: p.id, name: fullName(p), season: w.season, schoolId: p.schoolId, note: `vs ${w.schools[opp].abbr}` });
      if (hit.includes('national') && w.records!.since < w.season) addNews(w, 'records', `Record: ${fullName(p)} (${w.schools[p.schoolId].abbr}) sets the ${w.schools[p.schoolId].subdivision} single-game mark (since 2026) with ${st[r.k]} ${r.label.toLowerCase()}.`, [p.schoolId], [p.id]);
      if (p.schoolId === sid && hit.includes('school')) broke.push(`${fullName(p)}: ${st[r.k]} ${r.label.toLowerCase()}`);
    }
  }
  for (const [id, pts, opp] of [[g.homeId, box.home, box.away], [g.awayId, box.away, box.home]] as const) {
    const vs = `vs ${w.schools[id === g.homeId ? g.awayId : g.homeId].abbr}`;
    if (mark(w, id, 'team', 'pts', { value: pts, name: w.schools[id].name, season: w.season, schoolId: id, note: vs }).includes('school') && id === sid) broke.push(`team: ${pts} points`);
    if (pts > opp) mark(w, id, 'team', 'margin', { value: pts - opp, name: w.schools[id].name, season: w.season, schoolId: id, note: vs });
  }
  if (broke.length && sid && w.records && w.season > w.records.since) sendInbox(w, 'Sports information', 'School record!', broke.join('\n'), 'awards');
}

export function recordsSeasonEnd(w: WorldState, recs: Record<string, { w: number; pf: number }>) {
  for (const p of Object.values(w.players)) {
    if (!p.schoolId) continue;
    for (const r of REC_STATS) {
      if (p.stats[r.k]) mark(w, p.schoolId, 'season', r.k, { value: p.stats[r.k], playerId: p.id, name: fullName(p), season: w.season, schoolId: p.schoolId });
      if (r.career) {
        const tot = p.career.filter((c) => c.schoolId === p.schoolId).reduce((a, c) => a + ((c.stats as any)[r.k] ?? 0), 0) + p.stats[r.k];
        if (tot) mark(w, p.schoolId, 'career', r.k, { value: tot, playerId: p.id, name: fullName(p), season: w.season, schoolId: p.schoolId, note: 'through ' + w.season });
      }
    }
  }
  for (const [id, r] of Object.entries(recs)) {
    if (!w.schools[id]) continue;
    mark(w, id, 'team', 'wins', { value: r.w, name: w.schools[id].name, season: w.season, schoolId: id });
    mark(w, id, 'team', 'seasonPts', { value: r.pf, name: w.schools[id].name, season: w.season, schoolId: id });
  }
}

// ---------------------------------------------------------------- coach milestones

const MILESTONES = [1, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400];
/** Career wins as a head coach, including the current season. */
export function hcWins(w: WorldState, coachId: string) {
  const c = w.coaches[coachId]; if (!c) return 0;
  const past = c.history.filter((h) => h.role === 'HC' && h.season !== w.season).reduce((a, h) => a + h.w, 0);
  let now = 0;
  if (c.job?.role === 'HC') for (const g of Object.values(w.games)) if (g.season === w.season && g.status === 'final' && (g.homeId === c.job.schoolId || g.awayId === c.job.schoolId) && g.result) {
    const mine = g.homeId === c.job.schoolId ? g.result.home : g.result.away, them = g.homeId === c.job.schoolId ? g.result.away : g.result.home;
    if (mine > them) now++;
  }
  return past + now;
}

export function milestonesAfterGame(w: WorldState, g: GameRef) {
  if (!g.result || g.result.home === g.result.away) return;
  const winId = g.result.home > g.result.away ? g.homeId : g.awayId;
  const hc = w.programs[winId]?.staff.HC; if (!hc) return;
  const total = hcWins(w, hc);
  if (!MILESTONES.includes(total)) return;
  w.milestones ??= {};
  const got = (w.milestones[hc] ??= []);
  if (got.includes(total)) return;
  got.push(total);
  const c = w.coaches[hc], me = userCoach(w);
  if (total >= 100 || c.id === me.id) {
    c.awards.push(`${w.season}: ${total === 1 ? 'first career win as a head coach' : `${total}th career win`}`);
    if (total >= 100) addNews(w, 'milestone', `${c.first} ${c.last} (${w.schools[winId].name}) earns career win No. ${total}.`, [winId], [c.id]);
  }
  if (c.id === me.id) sendInbox(w, 'Athletic Director', total === 1 ? 'Your first win as a head coach' : `Career win No. ${total}`, total === 1 ? 'The game ball is yours. Congratulations on win No. 1.' : `${total} wins as a head coach. The team presented you with the game ball.`, 'awards');
}

// ---------------------------------------------------------------- championships, banners and rings

export function recordTitle(w: WorldState, schoolId: string, kind: TitleKind, label: string) {
  w.titles ??= [];
  if (w.titles.some((t) => t.season === w.season && t.schoolId === schoolId && t.label === label)) return;
  const st = w.programs[schoolId].staff;
  const coaches = (['HC', 'OC', 'DC'] as const).filter((r) => st[r]).map((r) => ({ id: st[r]!, role: r }));
  w.titles.push({ season: w.season, schoolId, kind, label, coaches });
  for (const c of coaches) { const co = w.coaches[c.id]; if (co) co.awards.push(`${w.season} ${label}${c.role !== 'HC' ? ` (${c.role})` : ''}`); }
  if (schoolId === userSchool(w)) for (const p of Object.values(w.players)) if (p.schoolId === schoolId) p.morale = clamp(p.morale + (kind === 'national' ? 10 : 5), 0, 100);
}

export interface Banner { season: number; kind: TitleKind; label: string; schoolId: string }
/** Every title a school has won since the career began (seasons archived before titles were kept included). */
export function bannersOf(w: WorldState, schoolId: string): Banner[] {
  const out: Banner[] = (w.titles ?? []).filter((t) => t.schoolId === schoolId).map((t) => ({ season: t.season, kind: t.kind, label: t.label, schoolId }));
  const has = (s: number, k: TitleKind) => out.some((b) => b.season === s && b.kind === k);
  for (const a of w.archive.seasons) {
    if ((a.champions.cfp === schoolId || a.champions.fcs === schoolId) && !has(a.season, 'national')) out.push({ season: a.season, kind: 'national', label: a.champions.cfp === schoolId ? 'National Champions' : 'FCS National Champions', schoolId });
    const conf = Object.entries(a.champions.conf).find(([, id]) => id === schoolId);
    if (conf && !has(a.season, 'conference')) out.push({ season: a.season, kind: 'conference', label: `${w.conferences[conf[0]]?.short ?? conf[0]} Champions`, schoolId });
  }
  return out.sort((a, b) => b.season - a.season || (a.kind === 'national' ? -1 : 1));
}
/** Titles a coach was on staff for. */
export function coachTitles(w: WorldState, coachId: string) {
  return (w.titles ?? []).filter((t) => t.coaches.some((c) => c.id === coachId)).map((t) => ({ ...t, role: t.coaches.find((c) => c.id === coachId)!.role }));
}

// ---------------------------------------------------------------- senior day

/** Seniors honoured before the last regular-season home game. */
export function seniorDay(w: WorldState, gameId: string): Player[] | null {
  const g = w.games[gameId];
  if (!g || g.kind !== 'regular' || g.neutral) return null;
  const later = Object.values(w.games).some((x) => x.season === g.season && x.kind === 'regular' && x.homeId === g.homeId && !x.neutral && x.day > g.day);
  if (later) return null;
  return Object.values(w.players).filter((p) => p.schoolId === g.homeId && (p.eligUsed >= 3 || p.year >= 4)).sort((a, b) => ovr(b) - ovr(a));
}
