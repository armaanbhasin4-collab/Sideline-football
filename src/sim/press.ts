// Post-game press conference: two or three questions from the media after each of the user's games.
// Answers move morale, fan support and job security a little, and the best quote makes the news.
import type { LiveGameState, SeasonStats, WorldState } from './types';
import { clamp } from './rng';
import { userCoach, userSchool } from './world';
import { addNews } from './news';

export interface PressOption { key: string; label: string; effect: string }
export interface PressQ { id: string; q: string; options: PressOption[]; playerId?: string }

const yds = (s: Partial<SeasonStats>) => (s.passYds ?? 0) + (s.rushYds ?? 0) + (s.recYds ?? 0);
const tds = (s: Partial<SeasonStats>) => (s.passTd ?? 0) + (s.rushTd ?? 0) + (s.recTd ?? 0);
function line(s: Partial<SeasonStats>) {
  if (s.passAtt) return `${s.passCmp}/${s.passAtt}, ${s.passYds} yards, ${s.passTd ?? 0} TD, ${s.passInt ?? 0} INT`;
  if ((s.rushYds ?? 0) >= (s.recYds ?? 0) && s.rushAtt) return `${s.rushAtt} carries, ${s.rushYds} yards, ${s.rushTd ?? 0} TD`;
  if (s.rec) return `${s.rec} catches, ${s.recYds} yards, ${s.recTd ?? 0} TD`;
  return `${s.tkl ?? 0} tackles, ${s.sacks ?? 0} sacks, ${s.ints ?? 0} INT`;
}

export function pressQuestions(w: WorldState, g: LiveGameState): PressQ[] {
  const sid = userSchool(w); if (!sid) return [];
  const mine = g.homeId === sid ? g.score.home : g.score.away, theirs = g.homeId === sid ? g.score.away : g.score.home;
  const opp = w.schools[g.homeId === sid ? g.awayId : g.homeId];
  const won = mine > theirs, blowout = Math.abs(mine - theirs) >= 21;
  const out: PressQ[] = [];
  out.push(won ? { id: 'result', q: blowout ? `${mine}-${theirs}. Was this as dominant as it looked?` : `${mine}-${theirs} over ${opp.name}. What was the difference tonight?`, options: [
    { key: 'players', label: '"It\'s all on the players. They earned this all week."', effect: 'Team morale up' },
    { key: 'standard', label: '"This is the standard here. Get used to it."', effect: 'Fans fired up, a little bulletin-board material' },
    { key: 'next', label: '"Enjoy it tonight. Tomorrow it\'s on to the next one."', effect: 'Steady; staff and players appreciate the focus' },
  ] } : { id: 'result', q: `${theirs}-${mine} loss to ${opp.name}. What went wrong?`, options: [
    { key: 'blame', label: '"That\'s on me. I have to coach better."', effect: 'Players rally around you; boosters notice' },
    { key: 'execution', label: '"We didn\'t execute. Plain and simple."', effect: 'Honest, but some players take it personally' },
    { key: 'refs', label: '"Ask the officials about a few of those calls."', effect: 'Fans love it; the conference office won\'t' },
  ] });
  // a player question: the star of the night, or the guy who struggled
  const ours = Object.entries(g.stats).filter(([id]) => w.players[id]?.schoolId === sid);
  const star = ours.sort((a, b) => tds(b[1]) * 40 + yds(b[1]) + (b[1].sacks ?? 0) * 40 + (b[1].ints ?? 0) * 50 - (tds(a[1]) * 40 + yds(a[1]) + (a[1].sacks ?? 0) * 40 + (a[1].ints ?? 0) * 50))[0];
  const qb = ours.find(([id, s]) => w.players[id]?.pos === 'QB' && (s.passAtt ?? 0) >= 10);
  if (qb && (qb[1].passInt ?? 0) >= 2 && !won) {
    const p = w.players[qb[0]];
    out.push({ id: 'struggle', playerId: p.id, q: `${p.first} ${p.last} went ${line(qb[1])}. Is he still your quarterback?`, options: [
      { key: 'back', label: `"Absolutely. ${p.first} is our guy, and I'd go to war with him."`, effect: `${p.first}'s confidence up` },
      { key: 'compete', label: '"Every job on this team is open this week."', effect: `${p.first} stung; the backups are listening` },
    ] });
  } else if (star) {
    const p = w.players[star[0]];
    out.push({ id: 'star', playerId: p.id, q: `Talk about ${p.first} ${p.last}'s night: ${line(star[1])}.`, options: [
      { key: 'praise', label: `"${p.first} is a special player. The country is starting to find out."`, effect: `${p.first} gets a boost; national attention` },
      { key: 'team', label: `"He'd tell you it was the ten guys around him."`, effect: 'Whole team feels it' },
    ] });
  }
  const s = w.schools[sid];
  if (s.rivals?.includes(opp.id)) out.push({ id: 'rival', q: `What does it mean to ${won ? 'beat' : 'lose to'} ${opp.name}?`, options: [
    { key: 'everything', label: won ? '"It means everything to this state. This one\'s for the fans."' : '"It hurts. It should hurt. We\'ll remember this."', effect: 'Fan support swings with the result' },
    { key: 'another', label: '"It counts the same as any other game."', effect: 'Fans won\'t love that answer' },
  ] });
  return out;
}

/** Apply one answer. Effects are small: this is about tone, not a cheat code. */
export function pressAnswer(w: WorldState, qid: string, key: string): string {
  const g = w.live; const sid = userSchool(w); if (!g || !sid) return '';
  if ((g.press ??= []).some((x) => x.startsWith(qid + ':'))) return 'Already answered.';
  const qs = pressQuestions(w, g); const q = qs.find((x) => x.id === qid); const o = q?.options.find((x) => x.key === key);
  if (!q || !o) return '';
  g.press.push(`${qid}:${key}`);
  const pr = w.programs[sid], c = userCoach(w);
  const team = pr.roster.map((id) => w.players[id]).filter(Boolean);
  const lift = (n: number) => team.forEach((p) => (p.morale = clamp(p.morale + n, 0, 100)));
  const pl = q.playerId ? w.players[q.playerId] : null;
  const fans = (n: number) => (pr.fanSupport = clamp(pr.fanSupport + n, 0, 100));
  const sec = (n: number) => (c.security = clamp(c.security + n, 0, 100));
  switch (`${qid}:${key}`) {
    case 'result:players': lift(3); break;
    case 'result:standard': fans(2); lift(1); break;
    case 'result:next': lift(1); sec(0.5); break;
    case 'result:blame': lift(3); sec(-1); break;
    case 'result:execution': lift(-2); sec(0.5); break;
    case 'result:refs': fans(1); sec(-2); addNews(w, 'press', `The conference office says it will review comments made by ${w.schools[sid].name}'s ${c.first} ${c.last} about officiating.`, [sid], []); break;
    case 'struggle:back': if (pl) pl.morale = clamp(pl.morale + 10, 0, 100); break;
    case 'struggle:compete': if (pl) pl.morale = clamp(pl.morale - 8, 0, 100); lift(1); break;
    case 'star:praise': if (pl) pl.morale = clamp(pl.morale + 6, 0, 100); break;
    case 'star:team': lift(1); if (pl) pl.morale = clamp(pl.morale + 2, 0, 100); break;
    case 'rival:everything': fans(g.score.home === g.score.away ? 0 : ((g.homeId === sid) === (g.score.home > g.score.away) ? 3 : 1)); break;
    case 'rival:another': fans(-2); break;
  }
  const quote = o.label.replace(/^"|"$/g, '');
  if (qid === 'result' || key === 'praise' || key === 'compete' || key === 'everything') addNews(w, 'press', `${w.schools[sid].name}'s ${c.first} ${c.last}: "${quote}"`, [sid], pl ? [pl.id] : []);
  return o.effect;
}
