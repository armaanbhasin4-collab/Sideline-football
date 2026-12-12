// The recruiting pitch: every school is graded in 15 categories, every prospect cares about some of
// them more than others, and the coach chooses what to sell. Phone calls, official-visit itineraries
// and in-home visits all run through the same math: a strong grade in something he cares about
// moves him; a weak grade in something he cares about can cost you.
import type { Pos, Prospect, Ratings, WorldState } from './types';
/** Anyone being recruited: a high-school prospect or a player in the transfer portal. */
export interface Target { id: string; pos: Pos; state: string; r: Ratings; stars: number; prefs?: Prospect['prefs'] }
import { clamp } from './rng';
import { STATE_LL, milesBetween } from './recruiting';
import { overall } from './players';
import { STARTERS } from './engine/context';
import { tierOf, userCoach, userSchool } from './world';
import { OFF_SCHEMES, DEF_SCHEMES } from './engine/playbook';
import { unitOfPos } from './types';

export const CATS = [
  { key: 'pt', label: 'Playing time', short: 'Playing time' },
  { key: 'home', label: 'Proximity to home', short: 'Close to home' },
  { key: 'contender', label: 'Championship contender', short: 'Contender' },
  { key: 'tradition', label: 'Program tradition', short: 'Tradition' },
  { key: 'campus', label: 'Campus lifestyle', short: 'Campus life' },
  { key: 'stadium', label: 'Stadium atmosphere', short: 'Stadium' },
  { key: 'pro', label: 'Pro potential', short: 'Pro potential' },
  { key: 'tv', label: 'Brand exposure', short: 'Exposure' },
  { key: 'academic', label: 'Academic prestige', short: 'Academics' },
  { key: 'conf', label: 'Conference prestige', short: 'Conference' },
  { key: 'coachp', label: 'Coach prestige', short: 'Coach prestige' },
  { key: 'stability', label: 'Coach stability', short: 'Stability' },
  { key: 'facilities', label: 'Athletic facilities', short: 'Facilities' },
  { key: 'nil', label: 'NIL & compensation', short: 'NIL' },
  { key: 'scheme', label: 'Scheme fit', short: 'Scheme fit' },
] as const;
export type Cat = typeof CATS[number]['key'];
export const catLabel = (k: Cat) => CATS.find((c) => c.key === k)!.label;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const LETTERS: [number, string][] = [[93, 'A+'], [87, 'A'], [82, 'A-'], [77, 'B+'], [72, 'B'], [67, 'B-'], [62, 'C+'], [56, 'C'], [50, 'C-'], [44, 'D+'], [38, 'D'], [30, 'D-'], [0, 'F']];
export const letter = (v: number) => LETTERS.find(([t]) => v >= t)![1];

/** One school's grade (0-100) in one category; the per-player ones need the prospect. */
export function catScore(w: WorldState, sid: string, k: Cat, p?: Target): number {
  const s = w.schools[sid], pr = w.programs[sid];
  const tier = s.subdivision === 'FCS' ? 'fcs' : tierOf(s);
  const hc = w.coaches[pr.staff.HC ?? ''];
  const eloRank = Object.values(w.programs).filter((x) => x.elo > pr.elo).length + 1;
  const hist = pr.history.slice(-10);
  switch (k) {
    case 'pt': {
      if (!p) return 60;
      const est = overall(p.r, p.pos);
      const better = (pr.depth[p.pos] ?? []).slice(0, STARTERS[p.pos] + 1).filter((id) => { const q = w.players[id]; return q && overall(q.r, q.pos) > est + 4 && q.eligUsed < 3; }).length;
      return clamp(98 - better * (90 / (STARTERS[p.pos] + 1.5)), 10, 98);
    }
    case 'home': { if (!p) return 60; const mi = milesBetween(STATE_LL[p.state] ?? [38, -90], [s.lat, s.lon]); return clamp(100 - mi / 13, 5, 99); }
    case 'contender': return clamp(100 - eloRank * 0.75, 10, 99);
    case 'tradition': return clamp(s.prestige * 0.7 + pr.prestige * 0.3 + hist.filter((h) => /champ|CFP|title/i.test(h.postseason ?? '')).length * 3, 15, 99);
    case 'campus': return clamp(55 + hash(sid + 'campus') * 40 + (s.academic - 60) / 6, 30, 98);
    case 'stadium': return clamp(Math.sqrt(s.capacity / 110000) * 70 + pr.fanSupport * 0.3 + (pr.venue?.stadium ?? 0), 15, 99);
    case 'pro': return clamp(pr.prestige * 0.6 + pr.facilities * 0.2 + (hc?.attrs.teaching ?? 50) * 0.25, 15, 99);
    case 'tv': return clamp((tier === 'power' ? 55 : tier === 'g5' ? 35 : 15) + pr.prestige * 0.4 + (sid === 'notre-dame' ? 12 : 0), 10, 99);
    case 'academic': return clamp(s.academic, 20, 99);
    case 'conf': return clamp({ sec: 96, b1g: 95, big12: 80, acc: 80 }[s.conference as 'sec'] ?? (sid === 'notre-dame' ? 90 : tier === 'g5' ? 52 + hash(s.conference) * 12 : 30 + hash(s.conference) * 12), 10, 99);
    case 'coachp': return clamp((hc?.reputation ?? 50) * 0.8 + 18, 10, 99);
    case 'stability': { const j = hc?.job; if (!j) return 35; return clamp(hc.security * 0.6 + Math.min(5, j.years) * 6 + (hc.age > 65 ? -15 : 0), 10, 99); }
    case 'facilities': return clamp(pr.facilities, 10, 99);
    case 'nil': return clamp(pr.finances.participatesRevShare ? 25 + pr.finances.athleteCompPool / 21_000_000 * 45 + pr.finances.nilMarket * 0.3 : 15 + pr.finances.nilMarket * 0.3, 5, 99);
    case 'scheme': {
      if (!p) return 60;
      const sch = unitOfPos(p.pos) === 'offense' ? pr.offScheme : pr.defScheme;
      const names = Object.keys(unitOfPos(p.pos) === 'offense' ? OFF_SCHEMES : DEF_SCHEMES);
      const fav = names[Math.floor(hash(p.id + 'scheme') * names.length)];
      return fav === sch ? 95 : clamp(45 + hash(p.id + sch) * 40, 30, 85);
    }
  }
}
export const reportCard = (w: WorldState, sid: string, p?: Target) => CATS.map((c) => { const v = catScore(w, sid, c.key, p); return { ...c, v, g: letter(v) }; });

/** Portal players have no recruiting profile; derive one that leans on playing time. */
export function prefsOf(p: Target): Prospect['prefs'] {
  if (p.prefs) return p.prefs;
  const h = (k: string) => hash(p.id + k);
  return { proximity: 0.2 + h('px') * 0.8, prestige: 0.3 + h('pr') * 0.7, playingTime: 0.6 + h('pt') * 0.4, academics: h('ac') * 0.8, money: 0.2 + h('mo') * 0.8, scheme: 0.1 + h('sc') * 0.7, development: 0.2 + h('dv') * 0.7 };
}
/** His five priorities, most important first. Everything else he doesn't weigh. */
export function priorities(p: Target): Cat[] {
  const pf = prefsOf(p);
  const base: Record<Cat, number> = {
    pt: pf.playingTime, home: pf.proximity, contender: pf.prestige * 0.8, tradition: pf.prestige * 0.6, campus: 0.5,
    stadium: 0.55, pro: pf.development * 0.9 + (p.stars >= 4 ? 0.3 : 0), tv: pf.prestige * 0.5, academic: pf.academics,
    conf: pf.prestige * 0.5, coachp: 0.5, stability: 0.45, facilities: pf.development * 0.6, nil: pf.money, scheme: pf.scheme,
  };
  return (Object.keys(base) as Cat[]).map((k) => ({ k, v: base[k] + hash(p.id + k) * 0.6 })).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.k);
}
const RANK_W = [3, 2.6, 2.2, 1.8, 1.4];
/** Weight of each category for him: 3 for his #1 priority down to 1.4 for #5, 0 if not in his top five. */
export function importance(p: Target): Record<Cat, number> {
  const pr = priorities(p);
  return Object.fromEntries(CATS.map((c) => [c.key, pr.includes(c.key) ? RANK_W[pr.indexOf(c.key)] : 0])) as Record<Cat, number>;
}
export function impLabel(p: Target, k: Cat) { const i = priorities(p).indexOf(k); return i < 0 ? 'Doesn’t care' : `#${i + 1} priority`; }

/** What the user's staff has learned about a prospect's priorities. */
export function known(w: WorldState, pid: string): Set<Cat> { return new Set(((w.user.pitch ??= {})[pid]?.known ?? []) as Cat[]); }
function rec(w: WorldState, pid: string) { return ((w.user.pitch ??= {})[pid] ??= { known: [], pitched: {}, lastCall: -99 }); }
export const visited = (w: WorldState, pid: string) => (w.user.pitch ?? {})[pid];

export interface PitchLine { cat: Cat; grade: string; imp: number; gain: number; text: string }
/** Interest change from selling one category to him. Repeating a topic wears thin. */
function sell(w: WorldState, p: Target, k: Cat, mult: number): PitchLine {
  const sid = userSchool(w)!, r = rec(w, p.id);
  const v = catScore(w, sid, k, p), imp = importance(p)[k];
  const skill = 0.7 + userCoach(w).attrs.recruiting / 150;
  const wear = Math.pow(0.6, r.pitched[k] ?? 0);
  const raw = imp === 0 ? 0.3 : imp * (v - 48) / 22;
  const gain = Math.round(raw * skill * wear * mult * 10) / 10;
  r.pitched[k] = (r.pitched[k] ?? 0) + 1;
  if (!r.known.includes(k)) r.known.push(k);
  const g = letter(v);
  const lab = impLabel(p, k);
  const text = imp === 0 ? `He shrugged at ${catLabel(k).toLowerCase()}. It isn't in his top five.`
    : gain >= 3.5 ? `He lit up talking about ${catLabel(k).toLowerCase()} (${g}), his ${lab}.`
    : gain > 0.8 ? `${catLabel(k)} (${g}) landed: his ${lab}.`
    : gain > -0.8 ? `${catLabel(k)} (${g}) didn't move him much, even as his ${lab}.`
    : `Bad sell: ${catLabel(k).toLowerCase()} is his ${lab}, and your ${g} didn't stand up to his other options.`;
  return { cat: k, grade: g, imp, gain, text };
}
function apply(w: WorldState, p: Target & { interest?: Record<string, number> }, lines: PitchLine[], base: number) {
  const sid = userSchool(w)!;
  const total = base + lines.reduce((a, l) => a + l.gain, 0);
  const into = p.interest ?? ((w.user.portalInterest ??= {})[p.id] ??= {});
  into[sid] = clamp((into[sid] ?? 0) + total, 0, 100);
  return Math.round(total * 10) / 10;
}
/** On the first call he tells you what matters most. */
function revealTop(w: WorldState, p: Target) {
  const r = rec(w, p.id);
  const top = priorities(p).filter((k) => !r.known.includes(k));
  if (top.length) { r.known.push(top[0]); return `He told you ${catLabel(top[0]).toLowerCase()} is his ${impLabel(p, top[0])}.`; }
  return '';
}

export function canCall(w: WorldState, pid: string) { const r = (w.user.pitch ?? {})[pid]; return !r || w.day - r.lastCall >= 7; }
/** Phone call (1h, weekly): pitch up to two topics. */
export function pitchCall(w: WorldState, p: Target & { interest?: Record<string, number> }, topics: Cat[]) {
  const r = rec(w, p.id); r.lastCall = w.day;
  const first = r.known.length === 0;
  const lines = topics.slice(0, 2).map((k) => sell(w, p, k, 1));
  const tip = first ? revealTop(w, p) : '';
  const total = apply(w, p, lines, 1);
  return { lines, tip, total };
}

export const ACTIVITIES = [
  { key: 'stadium', label: 'Stadium tour, his name on the board', hours: 1, cats: ['stadium'] as Cat[] },
  { key: 'gameday', label: 'Game-day sideline pass', hours: 2, cats: ['stadium', 'contender'] as Cat[], needsHomeGame: true },
  { key: 'facilities', label: 'Facilities walkthrough', hours: 1, cats: ['facilities'] as Cat[] },
  { key: 'depth', label: 'Position meeting + depth chart talk', hours: 1, cats: ['pt'] as Cat[] },
  { key: 'scheme', label: 'Install session in the film room', hours: 1, cats: ['scheme'] as Cat[] },
  { key: 'academic', label: 'Meeting with an academic advisor', hours: 1, cats: ['academic'] as Cat[] },
  { key: 'campus', label: 'Night out with a player host', hours: 1, cats: ['campus'] as Cat[] },
  { key: 'tradition', label: 'Trophy room and program history', hours: 1, cats: ['tradition', 'conf'] as Cat[] },
  { key: 'pro', label: 'Dinner with NFL alumni', hours: 2, cats: ['pro', 'tv'] as Cat[] },
  { key: 'nil', label: 'Meeting with the collective', hours: 2, cats: ['nil'] as Cat[] },
  { key: 'hc', label: 'Sit-down in the head coach’s office', hours: 2, cats: ['coachp', 'stability'] as Cat[] },
];
export const VISIT_BASE_HOURS = 2, VISIT_MAX_ACTS = 4;
export function nextHomeGame(w: WorldState) {
  const sid = userSchool(w);
  return Object.values(w.games).filter((g) => g.status === 'scheduled' && g.homeId === sid && !g.neutral && g.day >= w.day && g.day <= w.day + 7).sort((a, b) => a.day - b.day)[0];
}
/** Official visit: you build the weekend. Each stop sells its categories at 1.4x a phone call. */
export function runVisit(w: WorldState, p: Prospect, acts: string[]) {
  const chosen = ACTIVITIES.filter((a) => acts.includes(a.key)).slice(0, VISIT_MAX_ACTS);
  const lines: PitchLine[] = [];
  for (const a of chosen) for (const k of a.cats) lines.push(sell(w, p, k, a.key === 'gameday' ? 1.7 : 1.4 / a.cats.length * (a.cats.length > 1 ? 1.4 : 1)));
  // the player-host night can go sideways
  let incident = '';
  if (acts.includes('campus') && hash(p.id + w.day) < 0.12) { incident = 'His host got him back to the hotel at 4 a.m.; his mom was not thrilled.'; lines.push({ cat: 'campus', grade: '', imp: 0, gain: -4, text: incident }); }
  const tip = revealTop(w, p);
  const total = apply(w, p, lines, 4);
  return { lines, tip, total };
}

export const HOME_GUESTS = [
  { key: 'solo', label: 'Just you', mult: 1 },
  { key: 'hc', label: 'Bring the head coach', mult: 1.35, notHC: true },
  { key: 'position', label: 'Bring his position coach', mult: 1.15, extra: 'pt' as Cat },
  { key: 'player', label: 'Bring a current player from his area', mult: 1.15, extra: 'campus' as Cat },
];
/** In-home visit (4h, once): sit at the kitchen table with his family. Families weigh academics,
 *  stability and distance from home more than he does. */
export function runHomeVisit(w: WorldState, p: Prospect, guest: string, focus: Cat[]) {
  const g = HOME_GUESTS.find((x) => x.key === guest) ?? HOME_GUESTS[0];
  const fam: Partial<Record<Cat, number>> = { academic: 1.3, stability: 1.3, home: 1.3 };
  const lines = focus.slice(0, 2).map((k) => sell(w, p, k, g.mult * (fam[k] ?? 1)));
  if (g.extra) lines.push(sell(w, p, g.extra, 0.8));
  rec(w, p.id).home = true;
  const momLikes = (Object.keys(fam) as Cat[]).filter((k) => !rec(w, p.id).known.includes(k));
  if (momLikes.length) rec(w, p.id).known.push(momLikes[0]);
  const total = apply(w, p, lines, 5);
  return { lines, tip: `His family asked a lot about ${catLabel(momLikes[0] ?? 'academic').toLowerCase()}.`, total };
}
