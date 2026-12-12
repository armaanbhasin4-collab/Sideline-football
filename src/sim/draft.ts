// NFL Draft. After the season, underclassmen with three college seasons decide whether to declare;
// the user can pitch their own players to stay. Seniors out of eligibility enter automatically.
// The draft itself (2027: April 29 - May 1, Washington, D.C.; later years same week) is seven rounds of
// 32 picks plus compensatory picks. Draft stock comes from ratings, position value, production, awards,
// team success and a combine/interview variance. Pick order is simulated, not real NFL standings.
import type { Player, WorldState } from './types';
import { Rng, clamp, seedRng } from './rng';
import { ovr, fullName } from './players';
import { userSchool } from './world';
import { addNews, sendInbox } from './news';
import { teamRecord } from './season';

export const NFL_TEAMS = ['Arizona', 'Atlanta', 'Baltimore', 'Buffalo', 'Carolina', 'Chicago', 'Cincinnati', 'Cleveland', 'Dallas', 'Denver', 'Detroit', 'Green Bay', 'Houston', 'Indianapolis', 'Jacksonville', 'Kansas City', 'Las Vegas', 'LA Chargers', 'LA Rams', 'Miami', 'Minnesota', 'New England', 'New Orleans', 'NY Giants', 'NY Jets', 'Philadelphia', 'Pittsburgh', 'San Francisco', 'Seattle', 'Tampa Bay', 'Tennessee', 'Washington'];
export const DRAFT_PICKS = 257; // 7 x 32 + compensatory picks (typical total)
const POS_VALUE: Record<string, number> = { QB: 6, DL: 3, CB: 2.5, OL: 2, WR: 2, TE: -0.5, LB: 0, S: -0.5, RB: -2, K: -14, P: -15 };

export interface DraftPick { round: number; pick: number; overall: number; team: string; playerId: string; name: string; pos: string; schoolId: string; early: boolean }
export interface DraftClass { season: number; picks: DraftPick[]; undrafted: number; done: boolean }
declare module './types' {
  interface WorldState { drafts?: Record<number, DraftClass> }
  interface Player { declared?: boolean; stayPitched?: boolean; draftDecision?: { day: number; deadline: number; leaning: number } }
}

/** Draft value; higher is better. Deterministic per player and season (the combine roll is seeded). */
export function draftScore(w: WorldState, p: Player): number {
  const s = p.stats;
  const prod = (s.passYds / 400 + s.passTd * 0.35 - s.passInt * 0.4 + s.rushYds / 120 + s.rushTd * 0.3 + s.recYds / 110 + s.recTd * 0.3 + s.tkl / 25 + s.sacks * 0.45 + s.ints * 0.6 + s.pbu * 0.1);
  const awards = p.history.filter((h) => h.startsWith(String(w.season))).reduce((a, h) => a + (/Heisman Trophy winner/.test(h) ? 4 : /All-America/.test(h) ? 3 : /Award|Trophy|Medal/.test(h) ? 2.5 : /All-Conference|All-/.test(h) ? 1 : 0), 0);
  const rec = p.schoolId ? teamRecord(w, p.schoolId) : { w: 0, l: 0 };
  const team = (rec.w - 6) * 0.25;
  const ath = (p.r.spd - 75) / 5 + (p.r.str - 70) / 10;
  const level = p.schoolId && w.schools[p.schoolId].subdivision === 'FCS' ? -4 : 0;
  const combine = new Rng(seedRng(`${p.id}:${w.season}:combine`)).normal(0, 2.2);
  return ovr(p) + (POS_VALUE[p.pos] ?? 0) + clamp(prod, 0, 8) + awards + team + ath + level + combine + (p.pot - ovr(p)) * 0.15;
}

function eligibleUnderclassman(p: Player) { return !!p.schoolId && p.year >= 3 && p.eligUsed < 3; } // three years out of high school
function seniorOut(p: Player) { return !!p.schoolId && p.eligUsed >= 3; }

/** Big board: every draft-eligible player ranked, with a projected round. */
export function bigBoard(w: WorldState): { p: Player; score: number; round: number | null; early: boolean }[] {
  const pool = Object.values(w.players).filter((p) => p.schoolId && (seniorOut(p) || eligibleUnderclassman(p)) && ovr(p) >= 58);
  const rows = pool.map((p) => ({ p, score: draftScore(w, p), early: !seniorOut(p) })).sort((a, b) => b.score - a.score);
  // projected rounds assume a typical share of underclassmen declare
  let n = 0;
  return rows.map((r) => { const counted = !r.early || r.score > (rows[64]?.score ?? 0); if (counted) n++; return { ...r, round: counted && n <= DRAFT_PICKS ? Math.min(7, Math.ceil(n / 32)) : null }; });
}

const declareChance = (round: number | null) => round === null ? 0.02 : round <= 1 ? 0.92 : round === 2 ? 0.8 : round === 3 ? 0.55 : round <= 5 ? 0.25 : 0.1;

/** Season end: the user's draft-eligible underclassmen tell you they are thinking about it (one week to pitch). */
export function draftDecisionsOpen(w: WorldState) {
  const key = `draft-open:${w.season}`; if (w.processed[key]) return; w.processed[key] = true;
  const sid = userSchool(w);
  const board = bigBoard(w);
  const lines: string[] = [];
  for (const r of board) {
    if (!r.early || r.p.schoolId !== sid) continue;
    const lean = declareChance(r.round);
    if (lean < 0.08) continue;
    r.p.draftDecision = { day: w.day, deadline: w.day + 7, leaning: lean };
    lines.push(`${fullName(r.p)} (${r.p.pos}) — projected ${r.round ? `round ${r.round}` : 'undrafted'}, ${Math.round(lean * 100)}% leaning to declare`);
  }
  if (sid && lines.length && !w.fastSim) sendInbox(w, 'Director of player personnel', 'Draft decisions: who is leaving early?', `${lines.join('\n')}\n\nYou have a week to make your case (CFP & Awards → NFL Draft).`, 'roster');
}

export const STAY_PITCHES = [
  { key: 'title', label: 'Win a championship together', hint: 'Lands with a contender. Means little at a losing program.' },
  { key: 'starter', label: 'Guaranteed starting role', hint: 'Strong for a backup with upside. Creates a promise you must keep.' },
  { key: 'stock', label: 'One more year boosts your stock', hint: 'Works on mid-round projections, not on first-rounders.' },
  { key: 'nil', label: 'A bigger NIL deal', hint: 'Use the NIL screen to back it up; matters most to underpaid players.' },
  { key: 'degree', label: 'Finish your degree', hint: 'Players who care about academics listen.' },
] as const;

/** Pitch one of your declaring underclassmen to return (one pitch per player). */
export function pitchStay(w: WorldState, playerId: string, key: string): { ok: boolean; msg: string } {
  const p = w.players[playerId]; const sid = userSchool(w);
  if (!p || p.schoolId !== sid || !p.draftDecision) return { ok: false, msg: 'This player is not weighing the draft.' };
  if (p.stayPitched) return { ok: false, msg: 'You already made your pitch.' };
  if (w.day > p.draftDecision.deadline) return { ok: false, msg: 'The deadline has passed.' };
  p.stayPitched = true;
  const round = bigBoard(w).find((r) => r.p.id === p.id)?.round ?? null;
  const rec = teamRecord(w, sid!);
  const starter = (w.programs[sid!].depth[p.pos] ?? []).indexOf(p.id) === 0;
  let pull = 0; let why = '';
  switch (key) {
    case 'title': pull = rec.w >= 10 ? 0.35 : rec.w >= 8 ? 0.15 : -0.05; why = rec.w >= 10 ? 'they believe the title is there for the taking' : 'they do not see a title team'; break;
    case 'starter': pull = starter ? 0.02 : 0.3; why = starter ? 'they already start' : 'a starting job changes their tape'; if (!starter) { const pos = p.pos; w.programs[sid!].depth[pos] = [p.id, ...(w.programs[sid!].depth[pos] ?? []).filter((x) => x !== p.id)]; p.history.push(`${w.season}: promised the starting job to return`); } break;
    case 'stock': pull = round === null || round >= 4 ? 0.35 : round === 3 ? 0.2 : round === 2 ? 0.05 : -0.05; why = round && round <= 2 ? 'their stock is already high' : 'another year of tape could move them up'; break;
    case 'nil': pull = (p.nilAnnual ?? 0) > 0 ? 0.12 : 0.2; why = 'money talks'; break;
    case 'degree': pull = (p.academics - 55) / 120; why = p.academics >= 70 ? 'school matters to them' : 'school is not their priority'; break;
    default: return { ok: false, msg: 'Unknown pitch.' };
  }
  p.draftDecision.leaning = clamp(p.draftDecision.leaning - pull, 0.02, 0.98);
  const msg = `${p.first} ${p.last} heard you out — ${why}. Now ${Math.round(p.draftDecision.leaning * 100)}% leaning to declare.`;
  return { ok: true, msg };
}

/** Deadline: underclassmen decide (AI programs' players roll; the user's use their leaning after pitches). */
export function draftDeadline(w: WorldState) {
  const key = `draft-deadline:${w.season}`; if (w.processed[key]) return; w.processed[key] = true;
  const sid = userSchool(w);
  const board = bigBoard(w);
  const gone: string[] = [], back: string[] = [];
  for (const r of board) {
    if (!r.early) continue;
    const p = r.p;
    const lean = p.draftDecision?.leaning ?? declareChance(r.round);
    const roll = new Rng(seedRng(`${p.id}:${w.season}:declare`)).next();
    if (roll < lean) { p.declared = true; p.history.push(`${w.season}: declared for the NFL Draft`); if (p.schoolId === sid) gone.push(`${fullName(p)} (${p.pos})`); }
    else if (p.schoolId === sid && p.draftDecision) back.push(`${fullName(p)} (${p.pos})`);
    delete p.draftDecision;
  }
  if (sid && !w.fastSim && (gone.length || back.length)) sendInbox(w, 'Director of player personnel', 'Early-entry deadline', `${gone.length ? `Declared: ${gone.join(', ')}.` : 'Nobody declared early.'}${back.length ? `\nComing back: ${back.join(', ')}.` : ''}`, 'roster');
}

/** The draft: everyone declared plus seniors out of eligibility. */
export function runDraft(w: WorldState) {
  const key = `nfl-draft:${w.season}`; if (w.processed[key]) return; w.processed[key] = true;
  const pool = Object.values(w.players).filter((p) => p.schoolId && (p.declared || seniorOut(p)) && ovr(p) >= 50);
  const ranked = pool.map((p) => ({ p, s: draftScore(w, p) })).sort((a, b) => b.s - a.s);
  const rng = new Rng(seedRng(`${w.seed}:${w.season}:draftorder`));
  const order = rng.shuffle([...NFL_TEAMS]);
  const picks: DraftPick[] = [];
  // teams take the best player available with a small reach factor
  const avail = [...ranked];
  for (let i = 0; i < DRAFT_PICKS && avail.length; i++) {
    const round = Math.min(7, Math.floor(i / 32) + 1);
    const look = Math.min(avail.length, round === 1 ? 3 : 5);
    const j = Math.floor(rng.next() ** 2.2 * look);
    const { p } = avail.splice(j, 1)[0];
    const team = order[i % 32];
    picks.push({ round, pick: (i % 32) + 1, overall: i + 1, team, playerId: p.id, name: fullName(p), pos: p.pos, schoolId: p.schoolId!, early: !!p.declared && !seniorOut(p) });
    p.history.push(`${w.season + 1} NFL Draft: round ${round}, pick ${(i % 32) + 1} (No. ${i + 1} overall) — ${team}`);
    if (!seniorOut(p)) p.declared = true; // leaves at rollover
  }
  for (const r of avail) if (r.p.declared) r.p.history.push(`${w.season + 1} NFL Draft: undrafted`);
  (w.drafts ??= {})[w.season] = { season: w.season, picks, undrafted: avail.length, done: true };
  // programs with first-rounders gain a little prestige; it helps recruiting
  const firsts: Record<string, number> = {};
  for (const pk of picks) if (pk.round === 1) firsts[pk.schoolId] = (firsts[pk.schoolId] ?? 0) + 1;
  for (const [s, n] of Object.entries(firsts)) w.programs[s].prestige = clamp(w.programs[s].prestige + Math.min(2, n * 0.5), 0, 100);
  const top = picks[0];
  if (top) addNews(w, 'draft', `${top.team} takes ${top.name} (${top.pos}, ${w.schools[top.schoolId].name}) first overall in the ${w.season + 1} NFL Draft.`, [top.schoolId], [top.playerId]);
  const sid = userSchool(w);
  if (sid && !w.fastSim) {
    const mine = picks.filter((pk) => pk.schoolId === sid);
    sendInbox(w, 'Director of player personnel', `NFL Draft: ${mine.length} of ours picked`, mine.length ? mine.map((pk) => `R${pk.round} #${pk.overall} ${pk.team}: ${pk.name} (${pk.pos})`).join('\n') : 'None of our players were drafted this year.', 'roster');
  }
}
