// Fast-forward and legacy careers: simulate decades of history with quick results, then start as the
// son or daughter of a coach (or anyone else). Also lets a retiring user hand the whistle to their kid.
import type { Coach, Role, WorldState } from './types';
import { advanceDay, withRng } from './season';
import { completeHire, vacate } from './career';
import { makeCoach, placeUser, releaseCoach, tierOf, userCoach } from './world';
import { addNews, sendInbox } from './news';
import { clamp } from './rng';

/** Takes the user's coach out of the world for the duration (their job is filled), then runs `years`
 *  seasons with quick results. A generator so the UI can show progress: it yields the season it is in. */
export function* fastForward(w: WorldState, years: number): Generator<{ season: number; done: number }, void> {
  const uc = userCoach(w);
  const target = w.season + years;
  if (uc.job) {
    const sid = uc.job.schoolId, role = uc.job.role;
    releaseCoach(w, uc.id, 'Stepped away');
    if (role !== 'POS') vacate(w, sid, role);
    withRng(w, (rng) => { const c = makeCoach(w, rng, { level: tierOf(w.schools[sid]) === 'power' ? 60 : 52, homeState: w.schools[sid].state }); completeHire(w, c.id, sid, role, rng); });
  }
  uc.retired = true; // out of every search while history runs
  w.fastSim = true;
  const start = w.season;
  let guard = 0;
  while (w.season < target && guard++ < years * 400) {
    advanceDay(w);
    if (guard % 14 === 0) yield { season: w.season, done: (w.season - start) / years };
  }
  w.fastSim = false;
  uc.retired = false;
  w.inbox = [];
  w.user.offers = [];
  w.honors = undefined;
}

// ---------------------------------------------------------------- legends

export interface Legend { id: string; name: string; seasons: number; w: number; l: number; titles: number; confTitles: number; awards: number; lastSchool: string; job: string; score: number; age: number; retired: boolean }

/** Head-coaching résumés built from coach histories and the season archive. */
export function legends(w: WorldState, n = 10): Legend[] {
  const champBy: Record<number, string | undefined> = {};
  const confBy: Record<number, string[]> = {};
  for (const a of w.archive.seasons) { champBy[a.season] = a.champions.cfp ?? undefined; confBy[a.season] = Object.values(a.champions.conf ?? {}); }
  const fcsBy: Record<number, string | undefined> = {};
  for (const a of w.archive.seasons) fcsBy[a.season] = a.champions.fcs;
  const out: Legend[] = [];
  for (const c of Object.values(w.coaches)) {
    if (c.isUser) continue;
    const hc = c.history.filter((h) => h.role === 'HC');
    if (hc.length < 4) continue;
    const seasons = new Set(hc.map((h) => h.season)).size;
    const wins = hc.reduce((a, h) => a + h.w, 0), losses = hc.reduce((a, h) => a + h.l, 0);
    const titles = hc.filter((h) => champBy[h.season] === h.schoolId || fcsBy[h.season] === h.schoolId).length;
    const confTitles = hc.filter((h) => confBy[h.season]?.includes(h.schoolId)).length;
    const last = c.job?.schoolId ?? hc[hc.length - 1].schoolId;
    const big = hc.filter((h) => tierOf(w.schools[h.schoolId]) === 'power').length;
    const score = wins * 1 + titles * 40 + confTitles * 10 + c.awards.length * 6 + big * 2 - losses * 0.5;
    out.push({ id: c.id, name: `${c.first} ${c.last}`, seasons, w: wins, l: losses, titles, confTitles, awards: c.awards.length, lastSchool: last, job: c.job ? `${c.job.role}, ${w.schools[c.job.schoolId].name}` : c.retired ? 'Retired' : 'Out of coaching', score, age: c.age, retired: !!c.retired || !c.job });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}

/** Make the user's coach the child of `parentId`: shares the surname, inherits part of the parent's
 *  feel for the game, and starts with a little name recognition. */
export function becomeChildOf(w: WorldState, parentId: string, first: string) {
  const uc = userCoach(w), p = w.coaches[parentId];
  uc.first = first; uc.last = p.last; uc.parentId = p.id;
  uc.homeState = p.homeState;
  for (const k of Object.keys(uc.attrs) as (keyof Coach['attrs'])[]) uc.attrs[k] = Math.round(clamp(uc.attrs[k] + (p.attrs[k] - 55) * 0.3, 25, 85));
  const lg = legends(w, 40).find((l) => l.id === p.id);
  uc.reputation = clamp(uc.reputation + 4 + Math.min(8, (lg?.titles ?? 0) * 3 + (lg?.confTitles ?? 0)), 0, 70);
  uc.history = [];
}

/** The parent steps down so the child can take over (or join the staff). */
export function legacyStart(w: WorldState, schoolId: string, role: 'HC' | 'OC' | 'DC') {
  const uc = userCoach(w);
  const parent = uc.parentId ? w.coaches[uc.parentId] : undefined;
  if (parent?.job?.schoolId === schoolId && parent.job.role === role) {
    releaseCoach(w, parent.id, 'Retired');
    parent.retired = true;
    addNews(w, 'carousel', `${parent.first} ${parent.last} retires at ${w.schools[schoolId].name}; ${uc.first} ${uc.last} takes over the family business.`, [schoolId], [parent.id, uc.id]);
  }
  placeUser(w, schoolId, role);
  if (parent) sendInbox(w, `${parent.first} ${parent.last}`, 'Proud of you, kid', parent.job || parent.retired ? `I spent ${parent.history.length} seasons on sidelines. Trust your staff, take care of your players, and call your mother.` : 'Go get them.', 'career');
}

/** Retiring user: create their son or daughter as the new user coach. */
export function passTheWhistle(w: WorldState, first: string, age: number) {
  const old = userCoach(w);
  const kid = withRng(w, (rng) => makeCoach(w, rng, { level: 55, homeState: old.homeState, offScheme: old.offScheme, defScheme: old.defScheme, age }));
  Object.assign(kid, { first, last: old.last, generated: false, isUser: true, parentId: old.id, ambition: 80, loyalty: 60, reputation: clamp(38 + Math.round((old.reputation - 50) / 4), 30, 60), history: [] });
  kid.attrs = { tactics: 52, teaching: 52, scouting: 50, recruiting: 52, leadership: 50, adaptability: 52, staffMgmt: 48 };
  for (const k of Object.keys(kid.attrs) as (keyof Coach['attrs'])[]) kid.attrs[k] = Math.round(clamp(kid.attrs[k] + (old.attrs[k] - 55) * 0.3, 25, 85));
  const sid = old.job?.schoolId, role = old.job?.role as Role | undefined;
  if (old.job) releaseCoach(w, old.id, 'Retired');
  old.isUser = false; old.retired = true;
  w.user.coachId = kid.id;
  w.user.offers = [];
  addNews(w, 'carousel', `${old.first} ${old.last} retires after ${old.history.length} seasons.`, sid ? [sid] : [], [old.id]);
  return { sid, role };
}
