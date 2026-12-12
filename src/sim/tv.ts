// Television: each week the biggest matchups get national windows and the top one is the Game of the Week
// with the lead broadcast crew. A traveling Saturday pregame show ("Campus Countdown", fictional) sets up
// at one campus a week; when it is yours, you go on the show. Crews and the show are invented, not real.
import type { GameRef, PlayEvent, WorldState } from './types';
import { Rng, seedRng, clamp } from './rng';
import { rankOf } from './season';
import { addNews, sendInbox } from './news';
import { userSchool } from './world';
import { fullName } from './players';

export type Slot = 'gotw' | 'prime' | 'national' | 'regional' | 'stream';
export interface Crew { id: string; tier: 'A' | 'B' | 'C' | 'D'; pbp: string; analyst: string; sideline?: string }
export interface TvSlot { slot: Slot; crew: string; time: string }
export interface RoadShow { gameId: string; day: number; answers?: Record<string, string> }

declare module './types' {
  interface WorldState { tv?: { crews: Crew[]; slots: Record<string, TvSlot>; shows: RoadShow[] } }
}

export const SHOW_NAME = 'Campus Countdown';
export const SLOT_LABEL: Record<Slot, string> = { gotw: 'Game of the Week', prime: 'National · prime time', national: 'National TV', regional: 'Regional TV', stream: 'Streaming' };

const FIRST = ['Dale', 'Marcy', 'Theo', 'Rhonda', 'Gus', 'Priya', 'Lamar', 'Nadia', 'Cal', 'Joelle', 'Hank', 'Simone', 'Rafael', 'Bea', 'Corey', 'Imani'];
const LAST = ['Whitfield', 'Okafor', 'Lindgren', 'Castellano', 'Brightwater', 'Ashby', 'Mbeki', 'Vance', 'Delacroix', 'Tanaka', 'Holloway', 'Sutter', 'Ferreira', 'Quinlan', 'Abara', 'Prescott'];

function crews(w: WorldState): Crew[] {
  const tv = (w.tv ??= { crews: [], slots: {}, shows: [] });
  if (tv.crews.length) return tv.crews;
  const rng = new Rng(seedRng(`${w.seed}:tv-crews`));
  const used = new Set<string>();
  const name = () => { for (;;) { const n = `${rng.pick(FIRST)} ${rng.pick(LAST)}`; if (!used.has(n)) { used.add(n); return n; } } };
  tv.crews = (['A', 'B', 'C', 'D'] as const).map((tier, i) => ({ id: `crew${i}`, tier, pbp: name(), analyst: name(), sideline: tier === 'A' || tier === 'B' ? name() : undefined }));
  return tv.crews;
}
export const crewOf = (w: WorldState, id: string) => crews(w).find((c) => c.id === id);

/** How much the country wants to watch a game. */
export function interest(w: WorldState, g: GameRef) {
  const rs = (id: string) => { const r = rankOf(w, id); return r && r <= 25 ? 26 - r : 0; };
  const H = w.schools[g.homeId], A = w.schools[g.awayId];
  const both = rs(g.homeId) > 0 && rs(g.awayId) > 0 ? 12 : 0;
  const rival = H.rivals?.includes(A.id) || A.rivals?.includes(H.id) ? 8 : 0;
  const pres = (w.programs[g.homeId].prestige + w.programs[g.awayId].prestige) / 10;
  const fcs = H.subdivision === 'FCS' || A.subdivision === 'FCS' ? -25 : 0;
  return rs(g.homeId) + rs(g.awayId) + both + rival + pres + (g.confGame ? 2 : 0) + (g.kind !== 'regular' ? 15 : 0) + fcs;
}

/** Sunday: set the TV windows and the road show for the coming week's regular-season games. */
export function tvWeekly(w: WorldState) {
  if (w.fastSim) return;
  const tv = (w.tv ??= { crews: [], slots: {}, shows: [] }); crews(w);
  const week = Object.values(w.games).filter((g) => g.status === 'scheduled' && g.day > w.day && g.day <= w.day + 7 && !tv.slots[g.id]);
  if (!week.length) return;
  const ranked = week.map((g) => ({ g, s: interest(w, g) })).sort((a, b) => b.s - a.s || a.g.id.localeCompare(b.g.id));
  ranked.forEach(({ g, s }, i) => {
    const fbs = w.schools[g.homeId].subdivision === 'FBS' || w.schools[g.awayId].subdivision === 'FBS';
    const slot: Slot = i === 0 ? 'gotw' : i <= 2 ? 'prime' : i <= 8 && fbs ? 'national' : fbs && s > 8 ? 'regional' : 'stream';
    const crew = slot === 'gotw' ? 'crew0' : slot === 'prime' ? 'crew1' : slot === 'national' ? 'crew2' : 'crew3';
    const time = slot === 'gotw' ? '7:30 PM ET' : slot === 'prime' ? (i === 1 ? '8:00 PM ET' : '3:30 PM ET') : slot === 'national' ? ['12:00 PM ET', '3:30 PM ET', '4:00 PM ET', '7:00 PM ET'][i % 4] : ['12:00 PM ET', '2:00 PM ET', '6:00 PM ET'][i % 3];
    tv.slots[g.id] = { slot, crew, time };
  });
  const top = ranked[0].g;
  addNews(w, 'tv', `Game of the Week: ${w.schools[top.awayId].name} at ${w.schools[top.homeId].name}, ${tv.slots[top.id].time}, with ${crewOf(w, 'crew0')!.pbp} and ${crewOf(w, 'crew0')!.analyst} on the call.`, [top.homeId, top.awayId], []);
  // the road show goes to the best atmosphere: a ranked home team, a big game, and not last week's campus
  const lastSite = tv.shows.length ? w.games[tv.shows[tv.shows.length - 1].gameId]?.homeId : undefined;
  const site = ranked.filter(({ g }) => w.schools[g.homeId].subdivision === 'FBS' && g.homeId !== lastSite && !g.neutral)
    .map(({ g, s }) => ({ g, a: s + (w.programs[g.homeId].fanSupport ?? 50) / 6 + ((rankOf(w, g.homeId) ?? 99) <= 25 ? 6 : 0) }))
    .sort((a, b) => b.a - a.a)[0]?.g;
  if (site) {
    tv.shows.push({ gameId: site.id, day: site.day });
    tv.shows = tv.shows.slice(-30);
    addNews(w, 'tv', `${SHOW_NAME} is headed to ${w.schools[site.homeId].city} for ${w.schools[site.awayId].name} at ${w.schools[site.homeId].name}.`, [site.homeId, site.awayId], []);
    const sid = userSchool(w);
    if (sid && (site.homeId === sid || site.awayId === sid)) sendInbox(w, 'Sports information', `${SHOW_NAME} is coming to our game`, `The traveling pregame show will be at ${w.schools[site.homeId].stadium} on game day. They want you on set before kickoff: answer from Game Day.`, 'tv');
  }
  const sid = userSchool(w);
  const mine = week.find((g) => g.homeId === sid || g.awayId === sid);
  if (mine && sid) { const t = tv.slots[mine.id]; if (t.slot !== 'stream') sendInbox(w, 'Sports information', `TV: ${SLOT_LABEL[t.slot]}`, `Our game is ${SLOT_LABEL[t.slot].toLowerCase()} at ${t.time}${t.slot === 'gotw' || t.slot === 'prime' || t.slot === 'national' ? ` with ${crewOf(w, t.crew)!.pbp} and ${crewOf(w, t.crew)!.analyst}` : ''}. Recruits will be watching.`, 'tv'); }
}

export const tvSlot = (w: WorldState, gameId: string) => w.tv?.slots[gameId];
export const showFor = (w: WorldState, gameId: string) => w.tv?.shows.find((s) => s.gameId === gameId);

/** National exposure: winners of big TV games gain momentum (recruiting buzz). */
export function tvAfterGame(w: WorldState, g: GameRef) {
  const t = tvSlot(w, g.id); if (!t || !g.result || g.result.home === g.result.away) return;
  const win = g.result.home > g.result.away ? g.homeId : g.awayId, lose = win === g.homeId ? g.awayId : g.homeId;
  const bump = t.slot === 'gotw' ? 3 : t.slot === 'prime' ? 2 : t.slot === 'national' ? 1 : 0;
  const show = showFor(w, g.id) ? 1 : 0;
  w.programs[win].momentum = clamp(w.programs[win].momentum + bump + show, 0, 100);
  if (bump >= 2) w.programs[lose].momentum = clamp(w.programs[lose].momentum - 1, 0, 100);
}

// ---------------------------------------------------------------- on the set of the road show

export interface ShowQ { id: string; q: string; options: { key: string; label: string; effect: string }[] }
export function showQuestions(w: WorldState, gameId: string): ShowQ[] {
  const g = w.games[gameId], sid = userSchool(w)!;
  const opp = w.schools[g.homeId === sid ? g.awayId : g.homeId];
  const star = w.programs[sid].roster.map((id) => w.players[id]).filter(Boolean).sort((a, b) => (b.stats.passYds + b.stats.rushYds + b.stats.recYds + b.stats.tkl * 10) - (a.stats.passYds + a.stats.rushYds + a.stats.recYds + a.stats.tkl * 10))[0];
  return [
    { id: 'stage', q: `The whole country is watching ${w.schools[sid].name} today. What does this game mean?`, options: [
      { key: 'statement', label: '"We came to make a statement."', effect: 'Team fired up (+form); so are they' },
      { key: 'process', label: '"It\'s one game. We stick to the process."', effect: 'Steady: small lift, no bulletin board' },
      { key: 'recruits', label: '"This is the stage recruits want to play on."', effect: 'Program momentum (recruiting buzz)' },
    ] },
    { id: 'player', q: `Who should people be watching${star ? ` besides ${fullName(star)}` : ''}?`, options: [
      { key: 'star', label: star ? `"${fullName(star)}. Best player on the field."` : '"Our quarterback."', effect: 'Star morale up' },
      { key: 'team', label: '"Our whole defense. Nobody talks about them."', effect: 'Team morale up' },
      { key: 'respect', label: `"Honestly? ${opp.name} has a great team."`, effect: 'Respectful: they get no extra fuel' },
    ] },
  ];
}

export function answerShow(w: WorldState, gameId: string, qid: string, key: string): string {
  const sh = showFor(w, gameId), sid = userSchool(w);
  if (!sh || !sid) return 'You are not on the show this week.';
  sh.answers ??= {};
  if (sh.answers[qid]) return 'Already answered.';
  sh.answers[qid] = key;
  const pr = w.programs[sid];
  const mot = ((w.motivation ??= {})[gameId] ??= { us: 0, them: 0 });
  const live = w.live && w.live.gameId === gameId ? w.live : null;
  const add = (us: number, them: number) => {
    if (live && live.userTeam) { const m = live.userTeam === live.homeId ? live.ctx.home : live.ctx.away, o = live.userTeam === live.homeId ? live.ctx.away : live.ctx.home; m.form = (m.form ?? 0) + us; o.form = (o.form ?? 0) + them; }
    else { mot.us += us; mot.them += them; }
  };
  const players = pr.roster.map((id) => w.players[id]).filter(Boolean);
  switch (key) {
    case 'statement': add(0.2, 0.1); return 'The crowd behind the set goes wild. Your locker room loved it; so did theirs.';
    case 'process': add(0.08, 0); return 'Measured and calm. The analysts nod along.';
    case 'recruits': pr.momentum = clamp(pr.momentum + 2, 0, 100); return 'Recruits watching at home heard that. Program momentum +2.';
    case 'star': { const s = players.sort((a, b) => (b.stats.passYds + b.stats.rushYds + b.stats.recYds) - (a.stats.passYds + a.stats.rushYds + a.stats.recYds))[0]; if (s) s.morale = clamp(s.morale + 6, 0, 100); return 'Your star saw the clip before warmups.'; }
    case 'team': for (const p of players) p.morale = clamp(p.morale + 1, 0, 100); return 'The defense will remember that.';
    case 'respect': add(0, -0.05); return 'No bulletin-board material today.';
  }
  return 'Noted.';
}

// ---------------------------------------------------------------- the booth

const pick = (arr: string[], n: number) => arr[Math.abs(n) % arr.length];
/** One or two booth lines for a big moment of a televised game. Pure: no random draws. */
export function boothLines(w: WorldState, e: PlayEvent, crew: Crew): { who: string; text: string }[] {
  const ab = (id: string) => w.schools[id]?.name ?? '';
  const nm = (id?: string) => { const p = id ? w.players[id] : undefined; return p ? `${p.first} ${p.last}` : ''; };
  const h = e.n * 7 + e.quarter;
  const out: { who: string; text: string }[] = [];
  if (e.score?.type === 'TD') {
    out.push({ who: crew.pbp, text: pick([`Touchdown, ${ab(e.score.team)}!`, `${nm(e.target ?? e.rusher)}... in for six!`, `Touchdown! ${ab(e.score.team)} punches it in.`, `${ab(e.score.team)} finds the end zone!`], h) });
    out.push({ who: crew.analyst, text: pick(['Watch the leverage on that play: the safety never had a chance.', 'That is great design. They set it up three plays ago.', 'You have to tip your cap to the line on that one.', 'That is why you take the shot there.'], h + 1) });
  } else if (e.score?.type === 'INT TD') out.push({ who: crew.pbp, text: `Picked off... and taken all the way back! ${nm(e.defender)}!` });
  else if (e.turnover === 'int') { out.push({ who: crew.pbp, text: `Intercepted by ${nm(e.defender)}!` }); out.push({ who: crew.analyst, text: pick(['The quarterback stared that receiver down the whole way.', 'The coverage rotated late and baited that throw.', 'You cannot put that ball in harm\'s way there.'], h) }); }
  else if (e.turnover === 'fumble') out.push({ who: crew.pbp, text: pick(['The ball is out! Scramble for it...', 'Fumble! And the defense recovers!'], h) });
  else if (e.turnover === 'downs') out.push({ who: crew.pbp, text: `Stuffed on fourth down! ${ab(e.defense)} takes over.` });
  else if (e.kind === 'sack') out.push({ who: crew.analyst, text: pick(['Nowhere to go. That pocket collapsed in a hurry.', 'Great rush plan: they ran the stunt right at the weak side.'], h) });
  else if (e.yards >= 25 && ['run', 'pass', 'scramble'].includes(e.kind)) { out.push({ who: crew.pbp, text: `${nm(e.target ?? e.rusher)} breaks free... ${e.yards} yards!` }); out.push({ who: crew.analyst, text: pick(['One missed tackle and it\'s a foot race.', 'That\'s a coverage bust, plain and simple.', 'The play-action froze both linebackers.'], h) }); }
  else if (e.score?.type === 'FG') out.push({ who: crew.pbp, text: `The kick is... good. ${ab(e.score.team)} adds three.` });
  else if (e.firstDown && e.down === 4) out.push({ who: crew.analyst, text: 'Gutsy call. That\'s a staff that trusts its players.' });
  return out;
}
