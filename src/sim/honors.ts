// Season honors: weekly CFP committee rankings with a projected bracket, the Heisman Trophy
// (finalists, then a ceremony with simulated ballots) and the national awards show.
import { bracketSize } from './bracket';
import type { CfpReveal, Ceremony, HonorPick, HeismanVote, Player, WorldState } from './types';
import { rulesetFor, allRecords, champion, withRng, rankOf } from './season';
import type { Ruleset } from '../data/ruleset2026';
import { ovr, fullName } from './players';
import { addNews, sendInbox } from './news';
import { userSchool, userCoach } from './world';
import { clamp, type Rng } from './rng';
import type { Pos } from './types';

export function honors(w: WorldState) {
  if (!w.honors || w.honors.season !== w.season) w.honors = { season: w.season, reveals: [], awards: [], ceremonies: [] };
  return w.honors;
}

export function addCeremony(w: WorldState, kind: Ceremony['kind'], title: string, ref?: number) {
  const h = honors(w);
  if (kind === 'cfp') for (const c of h.ceremonies) if (c.kind === 'cfp') c.seen = true; // a newer ranking supersedes an unwatched one
  h.ceremonies.push({ id: `${kind}:${w.season}:${h.ceremonies.length}`, kind, title, day: w.day, seen: false, ref });
}
export function unseenCeremonies(w: WorldState) { return w.honors && w.honors.season === w.season ? w.honors.ceremonies.filter((c) => !c.seen) : []; }

// ---------------------------------------------------------------- CFP committee rankings

/** The 12-team field the ranking implies: five highest-ranked conference champions (projected from
 *  standings until title games are played) plus seven at-large, seeded straight by ranking. */
export function cfpField(w: WorldState, r: Ruleset, ranking: string[]) {
  const champs: Record<string, string> = {};
  for (const c of Object.values(w.conferences)) if (c.subdivision === 'FBS' && c.confGames > 0) { const ch = champion(w, c.id); if (ch) champs[c.id] = ch; }
  const rank = (id: string) => { const i = ranking.indexOf(id); return i < 0 ? 999 : i; };
  const autoIn = Object.values(champs).sort((a, b) => rank(a) - rank(b)).slice(0, r.cfp.autoConfChamps);
  const field = [...autoIn];
  for (const id of ranking) { if (field.length >= r.cfp.teams) break; if (!field.includes(id)) field.push(id); }
  const seeds = r.cfp.straightSeeding ? [...field].sort((a, b) => rank(a) - rank(b)) : field;
  const atLarge = seeds.filter((id) => !autoIn.includes(id)).sort((a, b) => rank(a) - rank(b));
  const lastIn = atLarge.slice(-2);
  const firstOut = ranking.filter((id) => !seeds.includes(id)).slice(0, 4);
  return { seeds, autoIn, champs, lastIn, firstOut };
}

/** ' with a first-round bye' / ' hosting a first-round game' / ' on the road in the first round' for a 0-based seed. */
export function seedRole(n: number, seed: number) {
  const byes = bracketSize(n) - n, hosts = (n - byes) / 2;
  if (seed < byes) return ' with a first-round bye';
  return seed < byes + hosts ? ' hosting a first-round game' : ' on the road in the first round';
}

export function cfpReveal(w: WorldState, final: boolean) {
  const r = rulesetFor(w), h = honors(w);
  const top25 = w.rankings.fbs.slice(0, 25);
  const f = cfpField(w, r, w.rankings.fbs);
  const prev = h.reveals[h.reveals.length - 1]?.top25;
  const all = allRecords(w), recs: Record<string, string> = {};
  for (const id of new Set([...top25, ...f.seeds])) recs[id] = `${all[id].w}-${all[id].l}`; // records as of the release
  const rv: CfpReveal = { n: h.reveals.length + 1, day: w.day, final, top25, prev, seeds: f.seeds, autoIn: f.autoIn, lastIn: f.lastIn, firstOut: f.firstOut, recs };
  h.reveals.push(rv);
  const lead = top25.slice(0, 4).map((id, i) => `${i + 1}. ${w.schools[id].name}`).join(', ');
  addNews(w, 'rankings', final ? `Final CFP rankings: ${lead}.` : `CFP rankings #${rv.n}: ${lead}. Projected field locked in for now: ${f.seeds.length} teams.`, top25.slice(0, 4), []);
  const sid = userSchool(w);
  if (sid && w.schools[sid].subdivision === 'FBS' && !final) {
    const i = top25.indexOf(sid), seed = f.seeds.indexOf(sid);
    if (i >= 0) sendInbox(w, 'CFP Selection Committee', `You are #${i + 1} in CFP rankings #${rv.n}`, seed >= 0 ? `That projects as the No. ${seed + 1} seed${seedRole(f.seeds.length, seed)}.` : 'You are ranked but outside the projected field right now.', 'rankings');
  }
  addCeremony(w, 'cfp', final ? `Final CFP rankings & the ${f.seeds.length}-team bracket` : `CFP rankings reveal #${rv.n}`, h.reveals.length - 1);
  return rv;
}

// ---------------------------------------------------------------- player scoring

const sub = (w: WorldState, p: Player) => (p.schoolId ? w.schools[p.schoolId]?.subdivision : undefined);
function offScore(p: Player) { const s = p.stats; return s.passYds / 20 + s.passTd * 5 - s.passInt * 4 + s.rushYds / 8 + s.rushTd * 6 + s.recYds / 9 + s.recTd * 6 - s.fumLost * 3; }
function defScore(p: Player) { const s = p.stats; return s.tkl * 0.6 + s.sacks * 5 + s.ints * 9 + s.ff * 4 + s.pbu * 1.5; }
function teamBonus(w: WorldState, id: string | null, recs: ReturnType<typeof allRecords>) {
  if (!id) return 0; const rec = recs[id]; const rk = rankOf(w, id);
  return rec.w * 9 - rec.l * 6 + Math.max(0, 26 - rk) * 2;
}
export function statLine(p: Player): string {
  const s = p.stats;
  if (p.pos === 'QB') return `${s.passCmp}/${s.passAtt}, ${s.passYds.toLocaleString()} yds, ${s.passTd} TD, ${s.passInt} INT${s.rushYds > 250 ? ` · ${s.rushYds} rush yds, ${s.rushTd} TD` : ''}`;
  if (p.pos === 'RB') return `${s.rushAtt} car, ${s.rushYds.toLocaleString()} yds, ${s.rushTd} TD${s.recYds > 150 ? ` · ${s.rec} rec, ${s.recYds} yds` : ''}`;
  if (p.pos === 'WR' || p.pos === 'TE') return `${s.rec} rec, ${s.recYds.toLocaleString()} yds, ${s.recTd} TD`;
  if (p.pos === 'K') return `${s.fgm}/${s.fga} FG, ${s.xpm}/${s.xpa} XP`;
  if (p.pos === 'P') return `${s.punts} punts, ${s.punts ? (s.puntYds / s.punts).toFixed(1) : '0.0'} avg`;
  if (p.pos === 'OL') return `${s.gp} starts · ${ovr(p)} OVR`;
  return `${s.tkl} tkl, ${s.sacks} sacks, ${s.ints} INT, ${s.pbu} PBU${s.ff ? `, ${s.ff} FF` : ''}`;
}
export function heismanScore(w: WorldState, p: Player, recs = allRecords(w)) {
  if (p.stats.gp < 6) return 0;
  return offScore(p) + defScore(p) * 0.8 + teamBonus(w, p.schoolId, recs);
}
/** Live Heisman race (also used for the in-season watch list). */
export function heismanRace(w: WorldState, n = 10) {
  const recs = allRecords(w);
  return Object.values(w.players).filter((p) => sub(w, p) === 'FBS' && p.stats.gp >= 3)
    .map((p) => ({ p, score: offScore(p) + defScore(p) * 0.8 + teamBonus(w, p.schoolId, recs) }))
    .sort((a, b) => b.score - a.score).slice(0, n);
}

// ---------------------------------------------------------------- Heisman

/** Ballots: 870 media voters plus former winners and one fan vote, each ranks three players (3-2-1). */
function heismanBallots(w: WorldState, rng: Rng) {
  const pool = heismanRace(w, 10);
  const tally: Record<string, HeismanVote> = {};
  for (const c of pool) tally[c.p.id] = { id: c.p.id, schoolId: c.p.schoolId!, line: statLine(c.p), first: 0, second: 0, third: 0, pts: 0 };
  const voters = 870 + 20 + 1;
  // each region of voters shares a lean, so the race is not a coin flip per ballot
  const lean = pool.map(() => rng.normal(0, 0.05));
  for (let v = 0; v < voters; v++) {
    const ballot = pool.map((c, i) => ({ id: c.p.id, s: c.score * (1 + lean[i] + rng.normal(0, 0.09)) })).sort((a, b) => b.s - a.s);
    tally[ballot[0].id].first++; tally[ballot[1].id].second++; tally[ballot[2].id].third++;
  }
  const out = Object.values(tally).map((t) => ({ ...t, pts: t.first * 3 + t.second * 2 + t.third })).sort((a, b) => b.pts - a.pts);
  return out.filter((t) => t.pts > 0);
}

export function heismanFinalists(w: WorldState) {
  const h = honors(w);
  const votes = withRng(w, (rng) => heismanBallots(w, rng));
  if (!votes.length) return;
  // the Trust invites the top vote-getters: always three, a fourth or fifth if close
  const third = votes[2]?.pts ?? 0;
  const finalists = votes.filter((v, i) => i < 3 || (i < 5 && v.pts >= third * 0.6));
  h.heisman = { votes, finalists: finalists.map((f) => f.id) };
  addNews(w, 'awards', `Heisman Trophy finalists: ${finalists.map((f) => `${fullName(w.players[f.id])} (${w.schools[f.schoolId].abbr})`).join(', ')}.`, finalists.map((f) => f.schoolId), finalists.map((f) => f.id));
  const sid = userSchool(w);
  for (const f of finalists) if (f.schoolId === sid) sendInbox(w, 'Heisman Trust', `${fullName(w.players[f.id])} is a Heisman finalist`, `${fullName(w.players[f.id])} is headed to New York for the ceremony on Saturday. ${f.line}.`, 'awards');
  addCeremony(w, 'heisman-finalists', 'Heisman Trophy finalists announced');
}

export function heismanCeremony(w: WorldState) {
  const h = honors(w);
  if (!h.heisman) heismanFinalists(w);
  if (!h.heisman) return;
  const win = h.heisman.votes[0];
  h.heisman.winner = win.id;
  const p = w.players[win.id];
  p.history.push(`${w.season} Heisman Trophy winner`);
  p.morale = clamp(p.morale + 10, 0, 100);
  const pr = w.programs[win.schoolId]; pr.prestige = clamp(pr.prestige + 1, 0, 99);
  addNews(w, 'awards', `${fullName(p)} (${w.schools[win.schoolId].name}, ${p.pos}) wins the ${w.season} Heisman Trophy with ${win.pts.toLocaleString()} points and ${win.first} first-place votes.`, [win.schoolId], [p.id]);
  if (win.schoolId === userSchool(w)) sendInbox(w, 'Heisman Trust', `${fullName(p)} wins the Heisman Trophy!`, `Recruits noticed: a Heisman winner raises your program's profile. ${win.line}.`, 'awards');
  addCeremony(w, 'heisman', `The ${w.season} Heisman Trophy ceremony`);
}

// ---------------------------------------------------------------- awards show

interface AwardDef { name: string; sub: 'FBS' | 'FCS'; desc: string; pos?: Pos[]; score: (p: Player) => number }
const AWARDS: AwardDef[] = [
  { name: 'Maxwell Award', sub: 'FBS', desc: 'Best all-around player', score: (p) => offScore(p) + defScore(p) * 0.8 },
  { name: 'Walter Camp Player of the Year', sub: 'FBS', desc: 'Player of the year', score: (p) => offScore(p) + defScore(p) * 0.8 },
  { name: 'Davey O\'Brien Award', sub: 'FBS', desc: 'Top quarterback', pos: ['QB'], score: (p) => offScore(p) + (p.stats.passAtt ? (p.stats.passCmp / p.stats.passAtt) * 60 : 0) },
  { name: 'Doak Walker Award', sub: 'FBS', desc: 'Top running back', pos: ['RB'], score: offScore },
  { name: 'Biletnikoff Award', sub: 'FBS', desc: 'Top receiver', pos: ['WR'], score: offScore },
  { name: 'John Mackey Award', sub: 'FBS', desc: 'Top tight end', pos: ['TE'], score: offScore },
  { name: 'Outland Trophy', sub: 'FBS', desc: 'Top interior lineman', pos: ['OL', 'DL'], score: (p) => ovr(p) * 3 + p.stats.gp * 2 + (p.pos === 'DL' ? p.stats.sacks * 2 : 0) },
  { name: 'Bronko Nagurski Trophy', sub: 'FBS', desc: 'Top defensive player', pos: ['DL', 'LB', 'CB', 'S'], score: defScore },
  { name: 'Chuck Bednarik Award', sub: 'FBS', desc: 'Defensive player of the year', pos: ['DL', 'LB', 'CB', 'S'], score: (p) => defScore(p) + ovr(p) * 0.5 },
  { name: 'Lombardi Award', sub: 'FBS', desc: 'Top lineman or linebacker', pos: ['OL', 'DL', 'LB'], score: (p) => ovr(p) * 3 + p.stats.gp * 2 + p.stats.sacks * 3 + p.stats.tkl * 0.3 },
  { name: 'Johnny Unitas Golden Arm Award', sub: 'FBS', desc: 'Top upperclass quarterback', pos: ['QB'], score: (p) => (p.eligUsed >= 2 ? offScore(p) : 0) },
  { name: 'Shaun Alexander Freshman of the Year', sub: 'FBS', desc: 'Top freshman', score: (p) => (p.year <= 1 ? offScore(p) + defScore(p) * 0.8 : 0) },
  { name: 'Butkus Award', sub: 'FBS', desc: 'Top linebacker', pos: ['LB'], score: defScore },
  { name: 'Jim Thorpe Award', sub: 'FBS', desc: 'Top defensive back', pos: ['CB', 'S'], score: (p) => defScore(p) + p.stats.ints * 4 },
  { name: 'Lou Groza Award', sub: 'FBS', desc: 'Top place-kicker', pos: ['K'], score: (p) => p.stats.fgm * 4 - (p.stats.fga - p.stats.fgm) * 5 + p.stats.xpm * 0.3 },
  { name: 'Ray Guy Award', sub: 'FBS', desc: 'Top punter', pos: ['P'], score: (p) => (p.stats.punts >= 20 ? p.stats.puntYds / p.stats.punts : 0) },
  { name: 'Walter Payton Award', sub: 'FCS', desc: 'Top FCS offensive player', pos: ['QB', 'RB', 'WR', 'TE'], score: offScore },
  { name: 'Buck Buchanan Award', sub: 'FCS', desc: 'Top FCS defensive player', pos: ['DL', 'LB', 'CB', 'S'], score: defScore },
];

export function awardsShow(w: WorldState) {
  const h = honors(w), recs = allRecords(w), sid = userSchool(w);
  const picks: HonorPick[] = [];
  withRng(w, (rng) => {
    for (const a of AWARDS) {
      const ranked = Object.values(w.players).filter((p) => sub(w, p) === a.sub && p.stats.gp >= 6 && (!a.pos || a.pos.includes(p.pos)) && a.score(p) !== 0)
        .map((p) => ({ p, s: (a.score(p) + teamBonus(w, p.schoolId, recs) * 0.5) * (1 + rng.normal(0, 0.04)) })).sort((x, y) => y.s - x.s);
      if (!ranked.length) continue;
      const fin = ranked.slice(0, 3), win = fin[0];
      picks.push({ award: a.name, sub: a.sub, desc: a.desc, kind: 'player', id: win.p.id, schoolId: win.p.schoolId!, line: statLine(win.p), finalists: fin.map((f) => ({ id: f.p.id, schoolId: f.p.schoolId!, line: statLine(f.p) })) });
    }
  });
  // coaches: head coach of the year is wins above what the program was expected to do
  for (const [award, s, desc] of [['Paul "Bear" Bryant Award', 'FBS', 'National coach of the year'], ['Eddie Robinson Award', 'FCS', 'FCS coach of the year']] as const) {
    const ranked = Object.values(w.schools).filter((x) => x.subdivision === s && w.programs[x.id].staff.HC)
      .map((x) => { const rec = recs[x.id]; const gp = rec.w + rec.l || 1; return { id: x.id, s: (rec.w / gp) * 100 - w.programs[x.id].expectations + rec.w * 2 + Math.max(0, 26 - rankOf(w, x.id)) }; })
      .sort((a, b) => b.s - a.s).slice(0, 3);
    if (!ranked.length) continue;
    const coachLine = (id: string) => `${recs[id].w}-${recs[id].l} · ${w.schools[id].name}`;
    const win = ranked[0], hc = w.coaches[w.programs[win.id].staff.HC!];
    picks.push({ award, sub: s, desc, kind: 'coach', id: hc.id, schoolId: win.id, line: coachLine(win.id), finalists: ranked.map((r) => ({ id: w.programs[r.id].staff.HC!, schoolId: r.id, line: coachLine(r.id) })) });
  }
  // assistants: coordinator evaluations from the end of the regular season
  const coords = Object.values(w.coaches).filter((c) => c.lastEval && c.lastEval.season === w.season && (c.lastEval.role === 'DC' || c.lastEval.role === 'OC') && c.job);
  const fbsCoords = coords.filter((c) => w.schools[c.job!.schoolId].subdivision === 'FBS').sort((a, b) => b.lastEval!.score - a.lastEval!.score);
  if (fbsCoords.length) {
    const f = fbsCoords.slice(0, 3);
    picks.push({ award: 'Broyles Award', sub: 'FBS', desc: 'Top assistant coach', kind: 'coach', id: f[0].id, schoolId: f[0].job!.schoolId, line: `${f[0].lastEval!.role} · ${w.schools[f[0].job!.schoolId].name}`, finalists: f.map((c) => ({ id: c.id, schoolId: c.job!.schoolId, line: `${c.lastEval!.role} · ${w.schools[c.job!.schoolId].name}` })) });
  }
  for (const s of ['FBS', 'FCS'] as const) for (const role of ['OC', 'DC'] as const) {
    const best = coords.filter((c) => c.lastEval!.role === role && w.schools[c.job!.schoolId].subdivision === s).sort((a, b) => b.lastEval!.score - a.lastEval!.score);
    if (!best.length) continue;
    const name = `${s} ${role === 'DC' ? 'Defensive' : 'Offensive'} Coordinator of the Year`;
    picks.push({ award: name, sub: s, desc: role === 'DC' ? 'Best defense, by unit evaluation' : 'Best offense, by unit evaluation', kind: 'coach', id: best[0].id, schoolId: best[0].job!.schoolId, line: w.schools[best[0].job!.schoolId].name, finalists: best.slice(0, 3).map((c) => ({ id: c.id, schoolId: c.job!.schoolId, line: w.schools[c.job!.schoolId].name })) });
  }

  const me = userCoach(w);
  for (const pk of picks) {
    if (pk.kind === 'player') {
      const p = w.players[pk.id]; p.history.push(`${w.season} ${pk.award}`);
      addNews(w, 'awards', `${fullName(p)} (${w.schools[pk.schoolId].name}, ${p.pos}) wins the ${pk.award}.`, [pk.schoolId], [p.id]);
      if (pk.schoolId === sid) sendInbox(w, 'Awards', `${fullName(p)} wins the ${pk.award}`, `${pk.desc}. ${pk.line}.`, 'awards');
    } else {
      const c = w.coaches[pk.id]; c.awards.push(`${w.season} ${pk.award}`); c.reputation = clamp(c.reputation + (pk.award.includes('Coordinator') ? 4 : 6), 0, 99);
      addNews(w, 'awards', `${c.first} ${c.last} (${w.schools[pk.schoolId].name}) wins the ${pk.award}.`, [pk.schoolId], [c.id]);
      if (c.id === me.id) sendInbox(w, 'Awards', `You won the ${pk.award}`, `${pk.desc}. Your reputation rises.`, 'awards');
    }
  }
  h.awards = picks;
  addCeremony(w, 'awards', `The ${w.season} College Football Awards`);
}
