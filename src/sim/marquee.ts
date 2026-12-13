// Football marquee games, neutral-site rivalries and the user's non-conference bookings.
import type { WorldState, GameRef } from './types';
import { FB_EVENTS, FB_NEUTRAL, type FbEvent } from '../data/marquee';
import { willAccept, type SchedPlan, type SchedPick, type Site } from './booking';
import { userSchool, userRole } from './world';
import { sendInbox } from './news';
import { Rng } from './rng';

export const fbEventById = (id: string) => FB_EVENTS.find((e) => e.id === id);
const plan = (w: WorldState, season: number): SchedPlan => {
  if (!w.sched || w.sched.season !== season) w.sched = { season, picks: [], invites: [] };
  return w.sched;
};
/** The season the user is booking for: next season once this one's schedule exists. */
export const bookingSeason = (w: WorldState) => (Object.values(w.games).some((g) => g.season === w.season && g.kind === 'regular') ? w.season + 1 : w.season);

/** Non-conference games the user can book (12 minus conference games minus protected rivals). */
export function nonConfSlots(w: WorldState, sid: string): { total: number; rivals: string[] } {
  const s = w.schools[sid], conf = w.conferences[s.conference];
  const games = s.conference === 'ivy' ? 10 : s.subdivision === 'FBS' ? 12 : 11;
  const rivals = s.rivals.filter((r) => w.schools[r] && w.schools[r].conference !== s.conference && w.schools[r].subdivision === s.subdivision);
  return { total: Math.max(0, games - conf.confGames - rivals.length), rivals };
}
export const canSchedule = (w: WorldState) => userRole(w) === 'HC';

export function bookingCheck(w: WorldState, opp: string, site: Site) {
  const sid = userSchool(w)!;
  const me = w.programs[sid].prestige, them = w.programs[opp].prestige;
  const o = w.schools[opp], s = w.schools[sid];
  if (o.conference === s.conference) return { ok: false, why: 'Conference opponents are already on the schedule.' };
  if (s.subdivision === 'FBS' && o.subdivision === 'FCS' && site !== 'home') return { ok: false, why: 'FCS programs play at FBS stadiums.' };
  return willAccept(me, them, site);
}
export function bookGame(w: WorldState, opp: string, site: Site): string {
  const sid = userSchool(w)!, season = bookingSeason(w), p = plan(w, season);
  if (p.picks.length >= nonConfSlots(w, sid).total) return 'Your non-conference schedule is full. Cancel a game first.';
  if (p.picks.some((x) => x.opp === opp)) return `${w.schools[opp].name} is already on your ${season} schedule.`;
  const c = bookingCheck(w, opp, site);
  if (!c.ok) return `${w.schools[opp].name} declined: ${c.why}`;
  p.picks.push({ opp, site });
  return `Booked for ${season}: ${site === 'away' ? 'at' : 'vs'} ${w.schools[opp].name}${site === 'neutral' ? ' (neutral site)' : ''}.`;
}
export function cancelPick(w: WorldState, opp: string) {
  if (!w.sched) return;
  w.sched.picks = w.sched.picks.filter((x) => x.opp !== opp || x.contract);
}
export function acceptInvite(w: WorldState, i: number): string {
  const p = w.sched; if (!p) return '';
  const inv = p.invites[i]; if (!inv) return '';
  const sid = userSchool(w)!;
  if (p.picks.length >= nonConfSlots(w, sid).total) return 'Your non-conference schedule is full. Cancel a game first.';
  p.picks.push({ opp: inv.opp, site: 'neutral', event: inv.event, venue: inv.venue });
  p.invites.splice(i, 1);
  return `Signed: ${inv.name} vs ${w.schools[inv.opp].name} at ${inv.venue}.`;
}
export function declineInvite(w: WorldState, i: number) { w.sched?.invites.splice(i, 1); }

/** At the start of a season: contracts and invitations for next season. */
export function refreshInvites(w: WorldState, rng: Rng) {
  const sid = userSchool(w); if (!sid || w.fastSim) return;
  const season = w.season + 1, p = plan(w, season), s = w.schools[sid];
  // announced games the program is already under contract for
  for (const e of FB_EVENTS) for (const [a, b] of e.matchups[season] ?? []) {
    if (a !== sid && b !== sid) continue;
    const opp = a === sid ? b : a;
    if (!p.picks.some((x) => x.opp === opp)) p.picks.push({ opp, site: 'neutral', event: e.id, venue: `${e.venue}, ${e.city}`, contract: true });
  }
  if (s.subdivision !== 'FBS' || p.invites.length) return;
  const me = w.programs[sid].prestige;
  const open = FB_EVENTS.filter((e) => !e.matchups[season] && me >= e.minPrestige - 6 && !p.picks.some((x) => x.event === e.id));
  for (const e of rng.shuffle(open).slice(0, 2)) {
    const pool = Object.values(w.schools).filter((o) => o.subdivision === 'FBS' && o.conference !== s.conference && o.id !== sid && w.programs[o.id].prestige >= e.minPrestige - 4 && Math.abs(w.programs[o.id].prestige - me) <= 18);
    if (e.host === sid) continue;
    if (!pool.length && !e.host) continue;
    const opp = e.host ?? pool[rng.int(0, pool.length - 1)].id;
    if (!w.schools[opp] || w.schools[opp].conference === s.conference) continue;
    p.invites.push({ event: e.id, name: e.name, venue: `${e.venue}, ${e.city}`, opp });
  }
  if (p.invites.length) sendInbox(w, 'Athletic Director', `Marquee game invitation${p.invites.length > 1 ? 's' : ''} for ${season}`, p.invites.map((x) => `${x.name}: ${w.schools[x.opp].name} at ${x.venue}.`).join(' ') + ' Accept or decline on the Calendar screen under Future schedule.', 'schedule');
}

export interface SchedCtx {
  add: (home: string, away: string, week: number, conf: boolean) => GameRef;
  free: (id: string, week: number) => boolean;
  room: (id: string) => boolean;
  played: (a: string, b: string) => boolean;
  lastWeek: (id: string) => number;
}
/** Conference pairs that must meet every year (neutral-site rivalries such as Florida–Georgia). */
export const protectedConfPairs = (w: WorldState, conf: string) => FB_NEUTRAL.filter((r) => w.schools[r.a]?.conference === conf && w.schools[r.b]?.conference === conf).map((r) => [r.a, r.b, r.week] as [string, string, number | undefined]);
const mark = (g: GameRef, name: string, venue: string) => { g.neutral = true; g.name = name; g.site = venue; };

/** The user's bookings for this season (placed right after conference games). */
export function placeUserPicks(w: WorldState, season: number, sid: string | null, ctx: SchedCtx, rng: Rng) {
  if (!sid || w.sched?.season !== season) return;
  for (const pk of w.sched.picks) {
    if (!w.schools[pk.opp] || ctx.played(sid, pk.opp) || !ctx.room(sid) || !ctx.room(pk.opp)) continue;
    const e = pk.event ? fbEventById(pk.event) : undefined;
    const weeks = e ? [e.week, ...rng.shuffle(range(1, ctx.lastWeek(sid)))] : rng.shuffle(range(1, Math.min(ctx.lastWeek(sid), ctx.lastWeek(pk.opp)) - 2)).concat(range(1, ctx.lastWeek(sid)));
    const wk = weeks.find((x) => ctx.free(sid, x) && ctx.free(pk.opp, x));
    if (wk === undefined) continue;
    const home = pk.site === 'away' ? pk.opp : sid;
    const g = ctx.add(home, home === sid ? pk.opp : sid, wk, false);
    if (pk.site === 'neutral') mark(g, e?.name ?? 'Neutral-site game', pk.venue ?? `${w.schools[home].city} (neutral site)`);
  }
}
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

/** Marquee events: announced matchups, otherwise invited programs (not the user's, who gets invitations). */
export function placeMarquee(w: WorldState, season: number, sid: string | null, ctx: SchedCtx, rng: Rng) {
  for (const e of FB_EVENTS) {
    const fixed = e.matchups[season];
    if (fixed) {
      for (const [a, b] of fixed) {
        if (!w.schools[a] || !w.schools[b] || ctx.played(a, b) || !ctx.room(a) || !ctx.room(b)) continue;
        // announced matchups keep their week when they can; otherwise the first open week
        const wk = [e.week, ...range(1, Math.min(ctx.lastWeek(a), ctx.lastWeek(b)))].find((x) => ctx.free(a, x) && ctx.free(b, x));
        if (wk !== undefined) mark(ctx.add(a, b, wk, false), e.name, `${e.venue}, ${e.city}`);
      }
      continue;
    }
    if (w.sched?.season === season && w.sched.picks.some((x) => x.event === e.id)) continue; // the user took this year's game
    for (let k = 0; k < e.games; k++) pickPair(w, e, sid, ctx, rng);
  }
}
function pickPair(w: WorldState, e: FbEvent, sid: string | null, ctx: SchedCtx, rng: Rng) {
  const sub = e.sub ?? 'FBS';
  const pool = rng.shuffle(Object.values(w.schools).filter((s) => s.subdivision === sub && s.conference !== 'ivy' && s.id !== sid && w.programs[s.id].prestige >= e.minPrestige && ctx.room(s.id) && ctx.free(s.id, e.week)).map((s) => s.id));
  if (e.host) { if (!w.schools[e.host] || e.host === sid || !ctx.room(e.host) || !ctx.free(e.host, e.week)) return; pool.splice(0, pool.length, e.host, ...pool.filter((x) => x !== e.host)); }
  for (const a of e.host ? [e.host] : pool) {
    const b = pool.find((x) => x !== a && w.schools[x].conference !== w.schools[a].conference && !ctx.played(a, x) && Math.abs(w.programs[x].prestige - w.programs[a].prestige) <= 15);
    if (b) { mark(ctx.add(a, b, e.week, false), e.name, `${e.venue}, ${e.city}`); return; }
  }
}
/** Rivalries played at neutral sites: whichever week they land on, they move to the neutral venue. */
export function applyNeutralRivalries(w: WorldState, season: number, games: GameRef[]) {
  for (const r of FB_NEUTRAL) {
    if (r.years === 'even' && season % 2) continue;
    if (r.years === 'odd' && season % 2 === 0) continue;
    if (r.seasons && !r.seasons.includes(season)) continue;
    const g = games.find((x) => (x.homeId === r.a && x.awayId === r.b) || (x.homeId === r.b && x.awayId === r.a));
    const [venue, city] = r.venues?.[season] ?? [r.venue, r.city];
    if (!g) continue;
    mark(g, r.name, `${venue}, ${city}`);
    // keep its traditional weekend when both teams are open then (swap with one team's game otherwise)
    if (r.week && g.week !== r.week) {
      const on = (id: string) => games.find((x) => x !== g && x.week === r.week && (x.homeId === id || x.awayId === id));
      const ga = on(r.a), gb = on(r.b);
      const others = (x: GameRef) => [x.homeId, x.awayId];
      const freeAt = (ids: string[], wk: number, skip: GameRef[]) => ids.every((id) => !games.some((x) => !skip.includes(x) && x.week === wk && (x.homeId === id || x.awayId === id)));
      if (!ga && !gb) { g.day += (r.week - g.week) * 7; g.week = r.week; }
      else if (ga && !gb && freeAt(others(ga), g.week, [g, ga])) { const wk = g.week; ga.day += (wk - ga.week) * 7; ga.week = wk; g.day += (r.week - wk) * 7; g.week = r.week; }
      else if (gb && !ga && freeAt(others(gb), g.week, [g, gb])) { const wk = g.week; gb.day += (wk - gb.week) * 7; gb.week = wk; g.day += (r.week - wk) * 7; g.week = r.week; }
      else if (ga && gb && ga !== gb && freeAt([...others(ga), ...others(gb)].filter((id) => id !== r.a && id !== r.b), g.week, [g, ga, gb])) {
        // both busy: move both of their games to the open week and the rivalry onto its weekend
        const wk = g.week; for (const x of [ga, gb]) { x.day += (wk - x.week) * 7; x.week = wk; } g.day += (r.week - wk) * 7; g.week = r.week;
      }
      else if (ga && ga === gb) { const wk = g.week; ga.day += (wk - ga.week) * 7; ga.week = wk; g.day += (r.week - wk) * 7; g.week = r.week; }
    }
  }
}
export type { SchedPick };
