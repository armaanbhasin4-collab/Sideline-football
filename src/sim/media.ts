// The noise around the team: pregame and halftime speeches, the head coach's weekly game plan for the
// coordinators (or the head coach's directive when you are a coordinator), and a social feed of beat
// writers, national insiders, fans, players and opposing coaches, including call-outs you can answer.
// Effects are small and land on game-day "form" (engine/game.ts prepEdge), morale, fan support and relationships.
import { fbLine, fbPicks } from './picksfb';
import { pickedAgainst } from './picks';
import type { GamePlan, LiveGameState, WorldState } from './types';
import { Rng, clamp, seedRng } from './rng';
import { userCoach, userSchool, nextId } from './world';
import { sendInbox, addNews } from './news';

export interface FeedPost {
  id: string; day: number; season: number; who: string; handle: string; role: 'reporter' | 'insider' | 'fan' | 'player' | 'coach' | 'rival' | 'staff';
  text: string; likes: number; schoolIds: string[];
  callout?: { gameId: string; from: string; options: { key: string; label: string; hint: string }[]; chosen?: string };
}
declare module './types' {
  interface WorldState { feed?: FeedPost[]; motivation?: Record<string, { us: number; them: number }> }
  interface LiveGameState { speech?: { pregame?: string; halftime?: string } }
}

const feed = (w: WorldState) => (w.feed ??= []);
function post(w: WorldState, p: Omit<FeedPost, 'id' | 'day' | 'season'>) {
  const f = feed(w);
  const x: FeedPost = { id: nextId(w, 'fp'), day: w.day, season: w.season, ...p };
  f.push(x);
  if (f.length > 160) f.splice(0, f.length - 160);
  return x;
}
export const feedFor = (w: WorldState, n = 40) => [...feed(w)].reverse().slice(0, n);

// ---------- speeches ----------
export interface Speech { key: string; label: string; line: string; when: ('pregame' | 'halftime')[] }
export const SPEECHES: Speech[] = [
  { key: 'fire', label: 'Fire them up', line: 'Nobody walks into our house and pushes us around. Go take it.', when: ['pregame', 'halftime'] },
  { key: 'focus', label: 'Calm and focused', line: 'Do your job. One play at a time. The scoreboard takes care of itself.', when: ['pregame', 'halftime'] },
  { key: 'underdog', label: 'Nobody believes in us', line: 'Every expert picked against you this week. Make them eat it.', when: ['pregame'] },
  { key: 'respect', label: 'Respect the opponent', line: 'This team will punch you in the mouth if you let it. No letdowns.', when: ['pregame'] },
  { key: 'family', label: 'Play for each other', line: 'Look at the man next to you. That is who you play for tonight.', when: ['pregame', 'halftime'] },
  { key: 'legacy', label: 'This is your legacy', line: 'Years from now they will ask where you were tonight. Write that story.', when: ['pregame'] },
  { key: 'challenge', label: 'Challenge their pride', line: 'That first half was not us. Who are we going to be for thirty minutes?', when: ['halftime'] },
  { key: 'praise', label: 'Keep doing it', line: 'That is the best half we have played. Same thing. Do not exhale.', when: ['halftime'] },
];

export function winProb(w: WorldState, gameId: string, teamId: string): number {
  const g = w.games[gameId];
  const opp = g.homeId === teamId ? g.awayId : g.homeId;
  const home = g.neutral ? 0 : g.homeId === teamId ? 55 : -55;
  return 1 / (1 + 10 ** ((w.programs[opp].elo - w.programs[teamId].elo - home) / 400));
}

/** How well a speech fits the moment, about -0.25..0.4 (added to the team's game-day form). */
export function speechFit(w: WorldState, g: LiveGameState, key: string, when: 'pregame' | 'halftime'): { fit: number; read: string } {
  const sid = g.userTeam!, opp = sid === g.homeId ? g.awayId : g.homeId;
  const p = winProb(w, g.gameId, sid);
  const ref = w.games[g.gameId];
  const rival = w.schools[sid].rivals?.includes(opp);
  const big = rival || ref.kind !== 'regular' || (w.rankings.fbs.indexOf(opp) >= 0 && w.rankings.fbs.indexOf(opp) < 25);
  const morale = avgMorale(w, sid);
  const margin = sid === g.homeId ? g.score.home - g.score.away : g.score.away - g.score.home;
  let fit = 0.05; let read = 'The room nods along.';
  if (when === 'pregame') {
    switch (key) {
      case 'fire': fit = big ? 0.32 : p > 0.75 ? -0.05 : 0.12; read = big ? 'The building is shaking. They are ready to run through a wall.' : p > 0.75 ? 'A lot of energy for a game this lopsided; some guys are amped and sloppy.' : 'Good juice in the room.'; break;
      case 'focus': fit = p > 0.6 ? 0.2 : 0.08; read = p > 0.6 ? 'Business-like. Exactly what a favorite needs.' : 'Steady, but the room wanted more.'; break;
      case 'underdog': {
        // the room knows what the experts said this week
        const pk = fbPicks(w, ref).picks, against = pk.filter((x) => x.team !== sid).length, share = pickedAgainst(pk, sid);
        const line = fbLine(w, ref), dog = line.fav !== null && line.fav !== sid;
        const told = `${against} of ${pk.length} picked against you`;
        fit = share >= 0.75 && dog ? 0.38 : share >= 0.5 ? 0.22 : share <= 0.25 ? -0.2 : 0.02;
        read = share >= 0.75 && dog ? `${told}, and you are getting ${line.spread} points. The chip on their shoulder is real. They believe.`
          : share >= 0.5 ? `${told}. It landed: they have something to prove.`
          : share <= 0.25 ? `Nobody bought it: ${against === 0 ? 'every expert picked you' : told}${line.fav === sid ? ` and you are favored by ${line.spread}` : ''}.`
          : `${told}. It landed with some of them.`;
        break;
      }
      case 'respect': fit = p > 0.75 ? 0.25 : p < 0.4 ? -0.1 : 0.1; read = p > 0.75 ? 'No trap-game vibes. They are locked in.' : p < 0.4 ? 'Talking up a team that is already favored spooked a few guys.' : 'Measured. Fine.'; break;
      case 'family': fit = morale < 60 ? 0.3 : 0.12; read = morale < 60 ? 'Exactly what a frustrated locker room needed. They are together.' : 'A good reminder; the room is already close.'; break;
      case 'legacy': fit = ref.kind !== 'regular' || big ? 0.34 : -0.05; read = ref.kind !== 'regular' || big ? 'Seniors had tears in their eyes. This one matters and they feel it.' : 'A big speech for a normal Saturday; some eye-rolls.'; break;
    }
  } else {
    switch (key) {
      case 'fire': fit = margin < -7 ? 0.3 : margin > 14 ? -0.08 : 0.12; read = margin < -7 ? 'Chairs moved. They come out of the tunnel angry.' : margin > 14 ? 'Yelling with a big lead felt strange.' : 'They respond.'; break;
      case 'focus': fit = Math.abs(margin) <= 7 ? 0.24 : 0.08; read = Math.abs(margin) <= 7 ? 'Calm adjustments in a tight game. Good half to build on.' : 'Fine, but it did not change much.'; break;
      case 'family': fit = margin < 0 ? 0.18 : 0.1; read = 'They pull together.'; break;
      case 'challenge': fit = margin < 0 ? 0.32 : margin > 10 ? -0.15 : 0.08; read = margin < 0 ? 'Pride stung. Leaders stood up and spoke after you.' : margin > 10 ? 'Questioning a team up big confused them.' : 'Point taken.'; break;
      case 'praise': fit = margin > 7 ? 0.22 : margin < 0 ? -0.2 : 0.08; read = margin > 7 ? 'Confidence is sky high.' : margin < 0 ? 'Praise while losing felt hollow.' : 'They appreciated it.'; break;
    }
  }
  return { fit: clamp(fit, -0.25, 0.4), read };
}
function avgMorale(w: WorldState, sid: string) {
  const r = w.programs[sid].roster.map((id) => w.players[id]).filter(Boolean);
  return r.length ? r.reduce((a, p) => a + p.morale, 0) / r.length : 70;
}

/** Give a speech; head coaches address the team, coordinators their unit (half the effect). */
export function giveSpeech(w: WorldState, key: string, when: 'pregame' | 'halftime'): { ok: boolean; msg: string } {
  const g = w.live; if (!g || !g.userTeam) return { ok: false, msg: 'No game.' };
  const sp = SPEECHES.find((s) => s.key === key && s.when.includes(when)); if (!sp) return { ok: false, msg: 'Unknown speech.' };
  const done = (g.speech ??= {});
  if (done[when]) return { ok: false, msg: 'You already spoke.' };
  if (when === 'pregame' && g.events.some((e) => ['run', 'pass', 'sack', 'scramble', 'punt'].includes(e.kind))) return { ok: false, msg: 'The game has started.' };
  if (when === 'halftime' && !(g.quarter === 3 && g.clock === 900)) return { ok: false, msg: 'Halftime only.' };
  const { fit, read } = speechFit(w, g, key, when);
  const hc = userCoach(w).job?.role === 'HC';
  const ctx = g.userTeam === g.homeId ? g.ctx.home : g.ctx.away;
  ctx.form = (ctx.form ?? 0) + fit * (hc ? 1 : 0.5) * (when === 'halftime' ? 0.8 : 1); // on top of the random game-day form (sd 0.7)
  done[when] = key;
  return { ok: true, msg: `${hc ? '' : 'Unit speech: '}${read}` };
}

// ---------- game plan ----------
export const PLAN_LABELS = {
  run: ['Throw it around', 'Balanced', 'Lean on the run'],
  aggr: ['Conservative', 'Normal', 'Aggressive'],
  blitz: ['Sit back', 'Mix it up', 'Bring pressure'],
} as const;
export function planText(p: GamePlan) {
  const t = (k: keyof typeof PLAN_LABELS) => PLAN_LABELS[k][Math.round(p[k]) + 1];
  return `${t('run')} · ${t('aggr')} · ${t('blitz')}`;
}
/** Head coach sets the week's direction for the coordinators (affects AI play-calling for units the user does not call). */
export function setGameplan(w: WorldState, plan: Pick<GamePlan, 'run' | 'aggr' | 'blitz'>): { ok: boolean; msg: string } {
  const c = userCoach(w), sid = userSchool(w);
  if (!sid || c.job?.role !== 'HC') return { ok: false, msg: 'Only the head coach sets the game plan.' };
  const p = { run: clamp(Math.round(plan.run), -1, 1), aggr: clamp(Math.round(plan.aggr), -1, 1), blitz: clamp(Math.round(plan.blitz), -1, 1) };
  w.programs[sid].gameplan = { ...p, setBy: c.id, week: w.day };
  const pr = w.programs[sid];
  const oc = pr.staff.OC ? w.coaches[pr.staff.OC] : null, dc = pr.staff.DC ? w.coaches[pr.staff.DC] : null;
  // coordinators react: a plan against their scheme's nature costs a little goodwill
  const notes: string[] = [];
  if (oc && p.run !== 0) { const schemeRun = /pro|power|option|air raid/i.test(pr.offScheme) ? (/air raid/i.test(pr.offScheme) ? -1 : 1) : 0; if (schemeRun && schemeRun !== p.run) { oc.relationships[c.id] = (oc.relationships[c.id] ?? 0) - 2; notes.push(`${oc.last} (OC) pushed back a little: it is not how the system is built, but the offense will do it.`); } else notes.push(`${oc.last} (OC): "Got it, coach."`); }
  if (dc && p.blitz !== 0) notes.push(`${dc.last} (DC): "${p.blitz > 0 ? 'Love it. We are coming after them.' : 'We will keep everything in front of us.'}"`);
  return { ok: true, msg: `Game plan set: ${planText(p as GamePlan)}.${notes.length ? ' ' + notes.join(' ') : ''}` };
}
/** When the user is a coordinator, the AI head coach sends a weekly directive (inbox + shown on Game Day). */
export function hcDirective(w: WorldState, rng: Rng) {
  const c = userCoach(w), sid = userSchool(w);
  if (!sid || !c.job || c.job.role === 'HC') return;
  const pr = w.programs[sid];
  const hc = pr.staff.HC ? w.coaches[pr.staff.HC] : null; if (!hc) return;
  const opp = nextGameOpp(w, sid); if (!opp) return;
  const me = w.programs[sid].elo, them = w.programs[opp.opp].elo;
  const run = me > them + 80 ? 1 : rng.chance(0.3) ? (rng.chance(0.5) ? 1 : -1) : 0;
  const aggr = me < them - 60 ? 1 : me > them + 120 ? -1 : 0;
  const blitz = rng.chance(0.35) ? (rng.chance(0.5) ? 1 : -1) : 0;
  pr.gameplan = { run, aggr, blitz, setBy: hc.id, week: w.day };
  const unit = c.job.role === 'OC' ? 'offense' : c.job.role === 'DC' ? 'defense' : null;
  if (!unit) return;
  const ask = unit === 'offense' ? (run > 0 ? 'I want us to run the football this week. Wear them down.' : run < 0 ? 'Their front is stout; spread them out and throw it.' : aggr > 0 ? 'Take your shots. We need explosives to win this one.' : 'Stay balanced and protect the football.')
    : (blitz > 0 ? 'Get after their quarterback. I want pressure.' : blitz < 0 ? 'Keep a lid on it. No busts, make them drive the length of the field.' : 'Play sound, assignment football.');
  sendInbox(w, `Coach ${hc.last} (HC)`, `Game plan vs ${w.schools[opp.opp].name}`, `${ask}\n\nThe head coach will look at the tape after the game to see if you followed through.`, 'staff');
  (w.user as any).directive = { gameId: opp.gameId, unit, run, blitz, aggr, hc: hc.id };
}
/** After the user's game: did the coordinator follow the head coach's directive? */
export function judgeDirective(w: WorldState, g: LiveGameState) {
  const d = (w.user as any).directive as { gameId: string; unit: 'offense' | 'defense'; run: number; blitz: number; hc: string } | undefined;
  if (!d || d.gameId !== g.gameId) return;
  delete (w.user as any).directive;
  const sid = g.userTeam!, c = userCoach(w), hc = w.coaches[d.hc]; if (!hc) return;
  const mine = g.events.filter((e) => (d.unit === 'offense' ? e.offense === sid && e.offCaller === 'user' : e.defense === sid && e.defCaller === 'user'));
  if (mine.length < 8) return;
  let followed = true; let what = '';
  if (d.unit === 'offense' && d.run !== 0) { const runs = mine.filter((e) => e.kind === 'run' || e.kind === 'kneel').length / mine.length; followed = d.run > 0 ? runs >= 0.5 : runs <= 0.42; what = `${Math.round(runs * 100)}% runs`; }
  else if (d.unit === 'defense' && d.blitz !== 0) { const bl = mine.filter((e) => e.defCall && e.defCall.pressure !== 'none').length / mine.length; followed = d.blitz > 0 ? bl >= 0.3 : bl <= 0.15; what = `${Math.round(bl * 100)}% pressure calls`; }
  else return;
  hc.relationships[c.id] = clamp((hc.relationships[c.id] ?? 0) + (followed ? 4 : -6), -100, 100);
  c.relationships[hc.id] = clamp((c.relationships[hc.id] ?? 0) + (followed ? 2 : -2), -100, 100);
  sendInbox(w, `Coach ${hc.last} (HC)`, followed ? 'Film review: that is what I asked for' : 'Film review: we need to talk', followed ? `You called it the way we planned (${what}). I appreciate that.` : `I asked for something different and got ${what}. We are on the same staff; I need to trust the plan gets called.`, 'staff');
}

function nextGameOpp(w: WorldState, sid: string) {
  const g = Object.values(w.games).filter((x) => x.season === w.season && x.status === 'scheduled' && (x.homeId === sid || x.awayId === sid) && x.day >= w.day).sort((a, b) => a.day - b.day)[0];
  return g ? { gameId: g.id, opp: g.homeId === sid ? g.awayId : g.homeId, game: g } : null;
}

// ---------- social feed ----------
const FAN = ['@BlueChipBrad', '@SaturdaysAreFor', '@TailgateTammy', '@Section112', '@CFBdegen', '@OldGradOtis', '@CouchCoachKev', '@RecruitNiknik'];
const INSIDERS = [{ who: 'National insider', handle: '@CFBInsiderDesk' }, { who: 'National columnist', handle: '@TheSaturdayColumn' }, { who: 'Stats nerd', handle: '@EPAperPlay' }];
const beatOf = (w: WorldState, sid: string) => ({ who: `${w.schools[sid].name} beat writer`, handle: `@${w.schools[sid].abbr.replace(/[^A-Za-z]/g, '')}Beat` });

/** Posts after the user's game: the beat writer, a national take, fans, and a player. */
export function feedAfterGame(w: WorldState, g: LiveGameState, team?: string) {
  const sid = g.userTeam ?? team; if (!sid) return;
  const rng = new Rng(seedRng(`${w.seed}:${g.gameId}:feed`));
  const opp = sid === g.homeId ? g.awayId : g.homeId;
  const us = sid === g.homeId ? g.score.home : g.score.away, them = sid === g.homeId ? g.score.away : g.score.home;
  const won = us > them, S = w.schools[sid], O = w.schools[opp];
  const beat = beatOf(w, sid);
  const top = Object.entries(g.stats).filter(([id]) => w.players[id]?.schoolId === sid).sort((a, b) => ((b[1].passYds ?? 0) / 3 + (b[1].rushYds ?? 0) + (b[1].recYds ?? 0) + (b[1].tkl ?? 0) * 8) - ((a[1].passYds ?? 0) / 3 + (a[1].rushYds ?? 0) + (a[1].recYds ?? 0) + (a[1].tkl ?? 0) * 8))[0];
  const star = top ? w.players[top[0]] : null;
  post(w, { ...beat, role: 'reporter', text: `FINAL: ${S.name} ${us}, ${O.name} ${them}. ${won ? (us - them >= 21 ? 'Never in doubt.' : 'They found a way.') : us - them <= -21 ? 'Ugly from start to finish.' : 'Close, but another one slips away.'}${star ? ` ${star.first} ${star.last} was the story.` : ''}`, likes: rng.int(200, 2400), schoolIds: [sid, opp] });
  const ins = rng.pick(INSIDERS);
  if (Math.abs(us - them) <= 3 || (!won && w.rankings.fbs.indexOf(sid) >= 0 && w.rankings.fbs.indexOf(sid) < 15) || (won && w.rankings.fbs.indexOf(opp) >= 0 && w.rankings.fbs.indexOf(opp) < 15)) {
    post(w, { ...ins, role: 'insider', text: won ? `${S.name} just made a statement. That win is going to show up when the committee meets.` : `Big loss for ${S.name}. The margin for error is getting thin.`, likes: rng.int(1500, 9000), schoolIds: [sid] });
  }
  const fanText = won ? rng.pick([`WE ARE SO BACK 🔥🔥`, `${S.abbr} football is fun again. Don't @ me.`, `Ok coach, I see you. Good win.`, `Every week this staff earns more of my trust.`])
    : rng.pick([`Somebody explain that 4th quarter to me. I'll wait.`, `I've seen enough. Changes need to be made.`, `Fire the... no. Ok. Deep breaths. Still a long season.`, `Same old ${S.abbr}. Wake me up when it's basketball season.`]);
  post(w, { who: 'Fan', handle: rng.pick(FAN), role: 'fan', text: fanText, likes: rng.int(10, 900), schoolIds: [sid] });
  if (star) post(w, { who: `${star.first} ${star.last}`, handle: `@${star.first[0]}${star.last}`.replace(/[^@A-Za-z0-9]/g, ''), role: 'player', text: won ? rng.pick(['God is good. On to the next. 🙏', 'Brotherhood. That one was for the seniors.', 'We not done. 1-0 again this week.']) : rng.pick(['On me. We will be back.', 'Head up. Back to work Monday.', 'Not the result we wanted. Proud of my brothers.']), likes: rng.int(800, 12000), schoolIds: [sid] });
  // the losing coach sometimes says something spicy about the winner
  if (won && rng.chance(0.15)) {
    const oc = w.programs[opp].staff.HC ? w.coaches[w.programs[opp].staff.HC!] : null;
    if (oc) post(w, { who: `Coach ${oc.first} ${oc.last} (${O.abbr})`, handle: `@Coach${oc.last}`, role: 'rival', text: rng.pick([`Credit to them. We beat ourselves today, though.`, `They made a few more plays. I would like to see them do it again.`, `Proud of our kids. That officiating crew will be hearing from the conference.`]), likes: rng.int(300, 5000), schoolIds: [opp, sid] });
  }
}

/** Weekly: insider notes, and sometimes next week's opponent calls your team out. */
export function feedWeekly(w: WorldState, rng: Rng) {
  const sid = userSchool(w); if (!sid) return;
  const nx = nextGameOpp(w, sid);
  const S = w.schools[sid];
  const rk = w.rankings.fbs.indexOf(sid);
  if (rk >= 0 && rk < 25 && rng.chance(0.5)) post(w, { ...rng.pick(INSIDERS), role: 'insider', text: `${S.name} at No. ${rk + 1}. ${rk < 4 ? 'Looking like a playoff team.' : rk < 12 ? 'Firmly in the at-large conversation.' : 'Still work to do.'}`, likes: rng.int(400, 6000), schoolIds: [sid] });
  if (!nx || nx.game.day - w.day > 7) return;
  const opp = nx.opp, O = w.schools[opp];
  const oc = w.programs[opp].staff.HC ? w.coaches[w.programs[opp].staff.HC!] : null; if (!oc) return;
  const rival = S.rivals?.includes(opp);
  if (!rng.chance(rival ? 0.55 : 0.12)) return;
  if (feed(w).some((p) => p.callout?.gameId === nx.gameId)) return;
  const line = rng.pick([
    `Honestly? I don't think ${S.name} is as good as their record. We'll find out Saturday.`,
    `They talk a lot over there. We'll do our talking between the lines.`,
    `${S.name} is soft up front. Everybody's seen it on tape.`,
    `I've got a lot of respect for their players. Their coaching staff, we'll see.`,
    `${rival ? 'This rivalry has been one-sided long enough.' : 'Nobody in our building is scared of them.'}`,
  ]);
  post(w, { who: `Coach ${oc.first} ${oc.last} (${O.abbr})`, handle: `@Coach${oc.last}`, role: 'rival', text: `"${line}" — at ${O.name}'s weekly press conference`, likes: rng.int(2000, 20000), schoolIds: [opp, sid],
    callout: { gameId: nx.gameId, from: oc.id, options: [
      { key: 'fire', label: 'Fire back', hint: 'Your players love it; their locker room gets fired up too.' },
      { key: 'board', label: 'Pin it on the bulletin board', hint: 'Say nothing publicly; your team reads it all week.' },
      { key: 'high', label: 'Take the high road', hint: 'Fans and boosters approve; no edge either way.' },
    ] } });
  sendInbox(w, 'Sports information director', `${O.name}'s coach called us out`, `Coach ${oc.last} took a shot at us this week. How do you want to respond? (Home → The Feed)`, 'media');
}

export function answerCallout(w: WorldState, postId: string, key: string): { ok: boolean; msg: string } {
  const p = feed(w).find((x) => x.id === postId);
  if (!p?.callout || p.callout.chosen) return { ok: false, msg: 'Nothing to answer.' };
  const g = w.games[p.callout.gameId]; if (!g || g.status !== 'scheduled') return { ok: false, msg: 'That game has been played.' };
  const sid = userSchool(w)!; const c = userCoach(w);
  p.callout.chosen = key;
  const mot = ((w.motivation ??= {})[g.id] ??= { us: 0, them: 0 });
  const rival = w.coaches[p.callout.from];
  if (key === 'fire') { mot.us += 0.15; mot.them += 0.12; post(w, { who: `Coach ${c.first} ${c.last} (${w.schools[sid].abbr})`, handle: `@Coach${c.last}`, role: 'coach', text: `Heard what was said. We'll see everybody Saturday. Bring your best.`, likes: 15000, schoolIds: [sid] }); if (rival) rival.relationships[c.id] = (rival.relationships[c.id] ?? 0) - 10; addNews(w, 'media', `${w.schools[sid].name}'s coach fires back at ${rival?.last ?? 'a rival coach'} ahead of their matchup.`, [sid], [c.id]); return { ok: true, msg: 'Your team is fired up. So is theirs.' }; }
  if (key === 'board') { mot.us += 0.2; return { ok: true, msg: 'The quote goes up in the locker room. Your players read it every day this week.' }; }
  w.programs[sid].fanSupport = clamp(w.programs[sid].fanSupport + 1, 0, 100);
  post(w, { who: `Coach ${c.first} ${c.last} (${w.schools[sid].abbr})`, handle: `@Coach${c.last}`, role: 'coach', text: `Lot of respect for their program. Focused on us.`, likes: 4000, schoolIds: [sid] });
  return { ok: true, msg: 'Classy. Boosters noticed.' };
}

/** Called when the user's live game is created: call-out motivation lands on game-day form. */
export function applyMotivation(w: WorldState, g: LiveGameState) {
  const m = w.motivation?.[g.gameId]; if (!m || !g.userTeam) return;
  const mine = g.userTeam === g.homeId ? g.ctx.home : g.ctx.away, theirs = g.userTeam === g.homeId ? g.ctx.away : g.ctx.home;
  mine.form = (mine.form ?? 0) + m.us; theirs.form = (theirs.form ?? 0) + m.them;
}
