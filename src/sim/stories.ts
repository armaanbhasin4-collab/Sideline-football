// Locker-room storylines: the human side of a season. Stories start from real game situations
// (a road trip home, a long injury, a walk-on playing well, a senior about to graduate) or from
// life (a new baby, a loss in the family). Some ask the coach to decide something; later beats
// are written from how the player actually played. Effects are on morale and team spirit only.
import type { Player, SeasonStats, WorldState } from './types';
import { Rng, clamp } from './rng';
import { ovr } from './players';
import { userSchool, userCoach } from './world';
import { addNews, sendInbox } from './news';
import { nextId } from './world';

export interface StoryChoice { key: string; label: string; hint: string }
export interface Story {
  id: string; kind: string; playerId: string; schoolId: string; season: number; start: number;
  title: string; tag: string; icon: string; beats: { day: number; text: string }[];
  status: 'active' | 'resolved'; choices?: StoryChoice[]; chosen?: string;
  gameId?: string; // the game this story builds toward (beat written afterwards)
  stage?: string;
}
declare module './types' { interface WorldState { stories?: Record<string, Story> } }

const all = (w: WorldState) => (w.stories ??= {});
export const activeStories = (w: WorldState, sid?: string | null) => Object.values(all(w)).filter((s) => s.status === 'active' && (!sid || s.schoolId === sid)).sort((a, b) => b.start - a.start);
export const storiesFor = (w: WorldState, playerId: string) => Object.values(all(w)).filter((s) => s.playerId === playerId).sort((a, b) => a.start - b.start);
const nm = (p: Player) => `${p.first} ${p.last}`;
const he = (p: Player) => p.first; // first-name references read warmer in beats
const BABY = ['Ava', 'Mila', 'Zion', 'Amara', 'Kai', 'Nova', 'Josiah', 'Aaliyah', 'Malachi', 'Layla', 'Elijah', 'Maya'];
const ELDER = ['grandmother', 'grandfather', 'uncle', 'high school coach'];

function begin(w: WorldState, p: Player, kind: string, o: Partial<Story> & { title: string; tag: string; icon: string; text: string }) {
  const s: Story = { id: nextId(w, 'st'), kind, playerId: p.id, schoolId: p.schoolId!, season: w.season, start: w.day, title: o.title, tag: o.tag, icon: o.icon,
    beats: [{ day: w.day, text: o.text }], status: 'active', choices: o.choices, gameId: o.gameId, stage: o.stage };
  all(w)[s.id] = s;
  p.history.push(`${w.season}: ${o.title}`);
  sendInbox(w, 'Director of player personnel', `${o.icon} ${o.title}`, `${o.text}${o.choices ? '\n\nThis one needs your call: Home → Locker room.' : ''}`, 'story');
  return s;
}
const beat = (w: WorldState, s: Story, text: string, resolve = false) => { s.beats.push({ day: w.day, text }); if (resolve) s.status = 'resolved'; };
const has = (w: WorldState, p: Player, kind: string) => Object.values(all(w)).some((s) => s.playerId === p.id && s.kind === kind && s.season === w.season);
const busy = (w: WorldState, p: Player) => Object.values(all(w)).some((s) => s.playerId === p.id && s.status === 'active');

/** Weekly (Sunday): start new stories for the user's roster and move running ones along. */
export function storiesWeekly(w: WorldState, rng: Rng) {
  const sid = userSchool(w); if (!sid || w.phase === 'offseason') return;
  const pr = w.programs[sid];
  const roster = pr.roster.map((id) => w.players[id]).filter(Boolean);
  const starters = new Set(Object.entries(pr.depth).flatMap(([pos, ids]) => (ids ?? []).slice(0, pos === 'WR' || pos === 'CB' || pos === 'LB' ? 3 : pos === 'OL' ? 5 : pos === 'DL' ? 4 : pos === 'S' ? 2 : 1)));
  const next = Object.values(w.games).filter((g) => g.status === 'scheduled' && g.day > w.day && g.day <= w.day + 7 && (g.homeId === sid || g.awayId === sid))[0];
  const opp = next ? (next.homeId === sid ? next.awayId : next.homeId) : null;
  const active = activeStories(w, sid).filter((s) => s.kind !== 'comeback' && !s.gameId).length;
  for (const s of activeStories(w, sid)) {
    const p = w.players[s.playerId];
    if (!p || p.schoolId !== sid) { beat(w, s, p ? `${nm(p)} has moved on from the program. The story stays with him.` : 'The story ends here.', true); continue; }
    if (s.kind === 'comeback' && s.stage === 'injured' && !p.injury) { s.stage = 'cleared'; beat(w, s, `Cleared. ${he(p)} went through a full practice for the first time in weeks and the sideline gave him a standing ovation.`); if (next) s.gameId = next.id; }
    if (s.choices && !s.chosen && w.day - s.start >= 10) { choose(w, s.id, s.choices[s.choices.length - 1].key, true); }
    if (!s.gameId && !s.choices && w.day - s.start > 28 && s.kind !== 'comeback') beat(w, s, `${he(p)} says the support from the team got him through.`, true);
  }
  // situations from the schedule: homecoming and revenge games next week
  if (next && opp) {
    const away = next.awayId === sid, oppState = w.schools[next.homeId].state;
    for (const p of roster) {
      if (!starters.has(p.id) || busy(w, p)) continue;
      if (away && p.state === oppState && p.state !== w.schools[sid].state && !has(w, p, 'homecoming') && rng.chance(0.6)) {
        begin(w, p, 'homecoming', { title: `${nm(p)} goes home`, tag: `Homecoming in ${p.state}`, icon: '🏠', gameId: next.id,
          text: `${nm(p)} grew up in ${p.hometown}, ${p.state}, a short drive from ${w.schools[next.homeId].stadium}. His family has bought ${rng.int(18, 60)} tickets, and his high school coach is bringing the whole team.` });
        break;
      }
      const from = p.history.map((h) => /Transferred from (.+)/.exec(h)?.[1]).find(Boolean);
      if (from && w.schools[opp].name === from.trim() && !has(w, p, 'revenge')) {
        begin(w, p, 'revenge', { title: `${nm(p)} faces his old team`, tag: `Revenge game vs ${w.schools[opp].abbr}`, icon: '🔥', gameId: next.id,
          text: `${nm(p)} left ${w.schools[opp].name} through the portal. He hasn't said much this week, but teammates say he's been the first one in the building every morning.` });
      }
    }
    // senior night: the last home game
    const homeLeft = Object.values(w.games).filter((g) => g.status === 'scheduled' && g.kind === 'regular' && g.homeId === sid && !g.neutral);
    if (homeLeft.length === 1 && homeLeft[0].id === next.id) {
      const seniors = roster.filter((p) => p.eligUsed >= 3 && p.stats.gp > 0).sort((a, b) => ovr(b) - ovr(a));
      const lead = seniors[0];
      if (lead && !has(w, lead, 'senior')) begin(w, lead, 'senior', { title: 'Senior night', tag: 'Senior night', icon: '🎓', gameId: next.id,
        text: `${seniors.length} seniors will walk out with their families before kickoff against ${w.schools[opp].name}. ${nm(lead)} will lead them out. "I came here as a kid," he said. "I'm leaving as a man."` });
    }
  }
  // life: at most two running stories at a time, about one new one a month
  if (active < 2 && rng.chance(0.3)) {
    const pool = roster.filter((p) => !busy(w, p) && p.stats.gp > 0);
    const p = pool.length ? rng.pick(pool) : null;
    const k = rng.weighted(['loss', 'baby', 'walkon', 'firstgen'], [3, 2, 3, 2]);
    if (p && k === 'loss') {
      const who = rng.pick(ELDER);
      begin(w, p, 'loss', { title: `${nm(p)} loses his ${who}`, tag: `Playing for his ${who}`, icon: '🕊️', stage: who,
        text: `${nm(p)}'s ${who}, who ${who === 'high school coach' ? 'first put a ball in his hands' : 'drove him to every youth game'}, passed away this week. The funeral is Friday in ${p.hometown}.`,
        choices: [{ key: 'leave', label: 'Send him home for the funeral', hint: 'He misses the next game; the team will remember it' }, { key: 'decide', label: 'Let him decide', hint: 'He wants to play; emotions can cut both ways' }] });
    } else if (p && k === 'baby') {
      const kid = rng.pick(BABY);
      begin(w, p, 'baby', { title: `${nm(p)} becomes a dad`, tag: `New dad · baby ${kid}`, icon: '👶', stage: kid,
        text: `${nm(p)} and his partner welcomed a baby, ${kid}, at 3:12 a.m. on ${['Monday', 'Tuesday', 'Wednesday'][rng.int(0, 2)]}. He was at the facility for film by noon.`,
        choices: [{ key: 'rest', label: 'Excuse him from two practices', hint: 'Morale up; a few practice reps lost' }, { key: 'normal', label: 'Business as usual', hint: "He said he's fine" }] });
    } else if (p && k === 'walkon') {
      const wo = roster.filter((x) => x.stars <= 2 && !busy(w, x) && x.stats.gp >= 2 && ovr(x) >= 60 && !has(w, x, 'walkon')).sort((a, b) => ovr(b) - ovr(a))[0];
      if (wo) begin(w, wo, 'walkon', { title: `${nm(wo)}: from walk-on to the two-deep`, tag: 'Former walk-on', icon: '⭐',
        text: `${nm(wo)} paid his own way for ${Math.max(1, wo.year - 1)} year${wo.year > 2 ? 's' : ''}, working nights at a ${rng.pick(['grocery store', 'warehouse', 'pizza place', 'car wash'])}. Now he's playing real snaps. His teammates think he's earned more.`,
        choices: userCoach(w).job?.role === 'HC' ? [{ key: 'award', label: 'Surprise him with a scholarship', hint: 'In front of the team, phone out for his mom' }, { key: 'wait', label: 'Wait until the end of the season', hint: 'Keep him hungry' }]
          : [{ key: 'recommend', label: 'Recommend him for a scholarship', hint: 'The head coach decides' }, { key: 'wait', label: 'Not yet', hint: 'Keep him hungry' }] });
    } else if (p && k === 'firstgen' && p.eligUsed >= 3) {
      begin(w, p, 'firstgen', { title: `${nm(p)} is about to graduate`, tag: 'First in his family to graduate', icon: '🎓',
        text: `${nm(p)} will be the first person in his family to earn a college degree, in ${rng.pick(['sociology', 'business', 'kinesiology', 'communications', 'criminal justice', 'education'])}. His mom has already booked the hotel for graduation.` });
    }
  }
  // the rest of the country: one human story in the national news now and then
  if (rng.chance(0.3)) {
    const sch = rng.pick(Object.values(w.schools).filter((s) => s.subdivision === 'FBS' && s.id !== sid));
    const p = w.players[rng.pick(w.programs[sch.id].roster)];
    if (p) addNews(w, 'story', rng.pick([
      `${sch.name}'s ${nm(p)} (${p.pos}) wears his late father's initials on his wrist tape every Saturday.`,
      `${nm(p)} of ${sch.name} spent his bye week back in ${p.hometown}, running a free youth camp for 200 kids.`,
      `${sch.name} ${p.pos} ${nm(p)} was a walk-on two years ago. This week his coach surprised him with a scholarship.`,
      `${nm(p)} (${sch.name}) learned this week that his younger brother committed to play at his old high school.`,
      `Cancer survivor ${nm(p)} returned to the field for ${sch.name}, 14 months after his last chemotherapy session.`,
    ]), [sch.id], [p.id]);
  }
}

/** Coach's call on a story. */
export function choose(w: WorldState, storyId: string, key: string, auto = false) {
  const s = all(w)[storyId]; if (!s || s.chosen || !s.choices) return { ok: false, msg: 'Already decided.' };
  const p = w.players[s.playerId]; if (!p) return { ok: false, msg: 'Player has left.' };
  s.chosen = key;
  const team = w.programs[s.schoolId].roster.map((id) => w.players[id]).filter(Boolean);
  const lift = (n: number) => team.forEach((x) => (x.morale = clamp(x.morale + n, 0, 100)));
  const next = Object.values(w.games).filter((g) => g.status === 'scheduled' && (g.homeId === s.schoolId || g.awayId === s.schoolId)).sort((a, b) => a.day - b.day)[0];
  let msg = '';
  if (s.kind === 'loss') {
    if (key === 'leave') { p.injury = { weeks: 1, desc: 'family leave' }; p.morale = clamp(p.morale + 10, 0, 100); lift(3); msg = `${he(p)} flew home. The whole position group signed a card for the family, and the team will wear a decal on their helmets this week.`; beat(w, s, msg); s.gameId = undefined; s.stage = 'away'; }
    else { p.morale = clamp(p.morale + 4, 0, 100); msg = `${he(p)} decided to play. "She'd want me out there," he said. He'll fly home after the game.`; beat(w, s, msg); s.gameId = next?.id; }
  } else if (s.kind === 'baby') {
    p.morale = clamp(p.morale + (key === 'rest' ? 14 : 4), 0, 100); if (key === 'rest') lift(1);
    msg = key === 'rest' ? `${he(p)} got two days at home. He came back with pictures for the whole locker room.` : `${he(p)} didn't miss a rep. Teammates chipped in for a car seat.`; beat(w, s, msg); s.gameId = next?.id;
  } else if (s.kind === 'walkon') {
    const yes = key === 'award' || (key === 'recommend' && new Rng([s.start, 7, 7, 7] as any).chance(0.7));
    if (yes) { p.morale = clamp(p.morale + 22, 0, 100); lift(4); msg = `${key === 'award' ? 'In front of the whole team' : 'On your recommendation, the head coach told him in front of the team'}: ${nm(p)} is on scholarship. He FaceTimed his mom from the middle of the pile.`; beat(w, s, msg, true); addNews(w, 'story', `${w.schools[s.schoolId].name} surprises former walk-on ${nm(p)} with a scholarship.`, [s.schoolId], [p.id]); }
    else { msg = key === 'recommend' ? 'The head coach wants to wait until the end of the year.' : `Not yet. ${he(p)} says it only makes him work harder.`; p.morale = clamp(p.morale - 3, 0, 100); beat(w, s, msg, true); }
  }
  if (auto) beat(w, s, 'The staff made the call while you were busy.');
  return { ok: true, msg };
}

/** After each of the user's games: write the next beat from what the player actually did. */
export function storiesAfterGame(w: WorldState, gameId: string, stats: Record<string, Partial<SeasonStats>>) {
  const g = w.games[gameId];
  for (const s of Object.values(all(w)).filter((x) => x.status === 'active' && (x.gameId === gameId || (x.kind === 'comeback' && x.stage === 'cleared')))) {
    const p = w.players[s.playerId]; if (!p) continue;
    const st = stats[p.id] ?? {};
    const mine = g.homeId === s.schoolId ? g.result!.home : g.result!.away, theirs = g.homeId === s.schoolId ? g.result!.away : g.result!.home;
    const won = mine > theirs, opp = w.schools[g.homeId === s.schoolId ? g.awayId : g.homeId].name;
    const line = statLine(st);
    const big = (st.passTd ?? 0) + (st.rushTd ?? 0) + (st.recTd ?? 0) >= 2 || (st.passYds ?? 0) >= 300 || (st.rushYds ?? 0) >= 120 || (st.recYds ?? 0) >= 110 || (st.sacks ?? 0) >= 2 || (st.ints ?? 0) >= 1 || (st.tkl ?? 0) >= 10;
    const td = (st.passTd ?? 0) + (st.rushTd ?? 0) + (st.recTd ?? 0) > 0;
    let text: string;
    if (!line) text = `${he(p)} didn't record a stat in the ${won ? `${mine}-${theirs} win` : `${theirs}-${mine} loss`} against ${opp}, but he was the first one to the student section afterward.`;
    else if (s.kind === 'homecoming') text = big ? `What a night in front of family: ${line}. ${won ? 'His mom' : 'Even in a loss, his mom'} was waiting at the tunnel with a sign she'd made in third grade.` : `${line} in front of the hometown crowd. ${won ? 'A win to remember.' : 'Not the result he wanted, but he stayed an hour signing for kids from his old school.'}`;
    else if (s.kind === 'revenge') text = big ? `Statement made: ${line} against ${opp}. ${won ? 'He kept the game ball.' : 'Not enough to win, but nobody on that sideline forgot him.'}` : `${line} against his old team. ${won ? 'He let the scoreboard talk.' : 'He walked off quietly.'}`;
    else if (s.kind === 'loss') text = `${line}.${td ? ' After his touchdown he pointed to the sky and held it there.' : ''} ${won ? 'The team gave him the game ball for the family.' : 'Afterward, teammates gathered around him at midfield.'}`;
    else if (s.kind === 'baby') text = `${line} in his first game as a father.${td ? ` The touchdown celebration was a cradle rock for ${s.stage}.` : ''}`;
    else if (s.kind === 'senior') text = `Senior night ${won ? 'ended with a win' : 'ended in a loss'}, ${mine}-${theirs}. ${nm(p)}: ${line}. Nobody wanted to leave the field.`;
    else if (s.kind === 'comeback') text = `Back on the field at last: ${line}. ${won ? 'And a win to go with it.' : ''}`;
    else text = `${line}.`;
    beat(w, s, text, true);
    if (big) { p.morale = clamp(p.morale + 6, 0, 100); addNews(w, 'story', `${w.schools[s.schoolId].name}'s ${nm(p)} (${s.tag}): ${line}.`, [s.schoolId], [p.id]); }
  }
}

/** Long injuries on the user's roster start a comeback story. */
export function storiesInjury(w: WorldState) {
  const sid = userSchool(w); if (!sid) return;
  if (activeStories(w, sid).some((s) => s.kind === 'comeback')) return;
  for (const id of w.programs[sid].roster) {
    const p = w.players[id];
    if (p?.injury && p.injury.weeks >= 4 && ovr(p) >= 62 && p.injury.desc !== 'family leave' && !has(w, p, 'comeback') && p.stats.gp > 0)
      begin(w, p, 'comeback', { title: `${nm(p)}'s long road back`, tag: 'Comeback from injury', icon: '💪', stage: 'injured',
        text: `${nm(p)} will miss about ${p.injury.weeks} weeks (${p.injury.desc}). He was in the training room at 6 a.m. the next day asking what he could do.` });
  }
}

function statLine(s: Partial<SeasonStats>) {
  const out: string[] = [];
  if (s.passAtt) out.push(`${s.passCmp}/${s.passAtt}, ${s.passYds} passing yards${s.passTd ? `, ${s.passTd} TD` : ''}${s.passInt ? `, ${s.passInt} INT` : ''}`);
  if (s.rushAtt) out.push(`${s.rushAtt} carries for ${s.rushYds} yards${s.rushTd ? ` and ${s.rushTd} TD` : ''}`);
  if (s.rec) out.push(`${s.rec} catches for ${s.recYds} yards${s.recTd ? ` and ${s.recTd} TD` : ''}`);
  if (s.tkl || s.sacks || s.ints) out.push([s.tkl ? `${s.tkl} tackles` : '', s.sacks ? `${s.sacks} sack${s.sacks > 1 ? 's' : ''}` : '', s.ints ? `${s.ints} interception${s.ints > 1 ? 's' : ''}` : ''].filter(Boolean).join(', '));
  if (s.fga) out.push(`${s.fgm}/${s.fga} field goals`);
  return out.join('; ');
}
