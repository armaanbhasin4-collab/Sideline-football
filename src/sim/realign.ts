// Conference realignment: strong FCS programs reclassify to FBS, and Group of Five standouts
// get invitations to Power conferences. Moves are announced a year ahead and take effect at rollover.
// All of this is alternate history: nothing here predicts real decisions.
import type { RealignMove, WorldState } from './types';
import type { Rng } from './rng';
import { addNews, sendInbox } from './news';
import { POWER, tierOf, userSchool } from './world';

const G5 = ['aac', 'cusa', 'mac', 'mw', 'sbc', 'pac12'];

export function realignment(w: WorldState) {
  return (w.realignment ??= { pending: [], history: [] });
}

const dist = (w: WorldState, a: string, b: string) => {
  const x = w.schools[a], y = w.schools[b];
  const dx = (x.lat - y.lat) * 69, dy = (x.lon - y.lon) * 54;
  return Math.sqrt(dx * dx + dy * dy);
};
const members = (w: WorldState, conf: string) => Object.values(w.schools).filter((s) => s.conference === conf).map((s) => s.id);

/** Win percentage over the last few archived seasons. */
function recentWinPct(w: WorldState, id: string, n = 3) {
  const h = w.programs[id].history.slice(-n);
  const wins = h.reduce((a, r) => a + r.w, 0), games = h.reduce((a, r) => a + r.w + r.l, 0);
  return games ? wins / games : 0.5;
}

/** Best-fitting conference among `options`: nearest on average, with a penalty for already-large leagues. */
function bestHome(w: WorldState, id: string, options: string[], maxSize: number) {
  const scored = options.map((c) => {
    const m = members(w, c).filter((x) => x !== id);
    if (!m.length || m.length >= maxSize) return null;
    const avg = m.reduce((a, x) => a + dist(w, id, x), 0) / m.length;
    return { c, score: avg + m.length * 35 };
  }).filter(Boolean) as { c: string; score: number }[];
  return scored.sort((a, b) => a.score - b.score)[0]?.c;
}

/** Called at rollover, before the season number advances. */
export function realignOffseason(w: WorldState, rng: Rng) {
  const ra = realignment(w), next = w.season + 1, sid = userSchool(w);
  // 1. moves announced last year take effect now
  for (const m of ra.pending.filter((x) => x.effective === next)) {
    const s = w.schools[m.schoolId];
    w.schools[m.schoolId] = { ...s, conference: m.to, subdivision: m.toSub }; // copy: the bundled dataset stays untouched
    ra.history.push(m);
    addNews(w, 'realignment', `${s.name} officially joins the ${w.conferences[m.to].name}${m.fromSub !== m.toSub ? ` and moves up to ${m.toSub}` : ''} for the ${next} season.`, [m.schoolId], []);
    if (m.schoolId === sid) sendInbox(w, 'Athletic Director', `Welcome to the ${w.conferences[m.to].short}`, `We play a ${w.conferences[m.to].short} schedule starting in ${next}. ${m.fromSub !== m.toSub ? 'Expect tougher opponents, more scholarships to fill and bigger revenue.' : 'The conference brings bigger games and more money.'}`, 'career');
  }
  ra.pending = ra.pending.filter((x) => x.effective > next);
  const moving = new Set(ra.pending.map((x) => x.schoolId));

  // 2. new announcements for the season after next
  const announce = (schoolId: string, to: string, kind: RealignMove['kind']) => {
    const s = w.schools[schoolId];
    const m: RealignMove = { schoolId, from: s.conference, to, fromSub: s.subdivision, toSub: w.conferences[to].subdivision, announced: w.season, effective: next + 1, kind };
    ra.pending.push(m); moving.add(schoolId);
    addNews(w, 'realignment', kind === 'reclassify'
      ? `${s.name} accepts an invitation to the ${w.conferences[to].name} and will move from FCS to FBS in ${m.effective}.`
      : `${s.name} will leave the ${w.conferences[s.conference].short} for the ${w.conferences[to].name} in ${m.effective}.`, [schoolId], []);
    if (schoolId === sid) sendInbox(w, 'Athletic Director', kind === 'reclassify' ? 'We are moving up to FBS' : `We are joining the ${w.conferences[to].short}`, `Starting in ${m.effective} we will play in the ${w.conferences[to].name}. Recruits and boosters are excited.`, 'career');
  };

  // FCS to FBS: winning scholarship programs with big enough stadiums and fan support
  const fcsCands = Object.values(w.schools).filter((s) => s.subdivision === 'FCS' && s.aid === 'scholarship' && !moving.has(s.id) && s.capacity >= 15000)
    .map((s) => ({ s, score: w.programs[s.id].prestige * 0.6 + recentWinPct(w, s.id) * 60 + w.programs[s.id].fanSupport * 0.3 + rng.normal(0, 6) }))
    .sort((a, b) => b.score - a.score);
  const nUp = rng.chance(0.35) ? (rng.chance(0.25) ? 2 : 1) : 0;
  for (const c of fcsCands.slice(0, 6)) {
    if (ra.pending.filter((x) => x.announced === w.season && x.kind === 'reclassify').length >= nUp) break;
    const to = bestHome(w, c.s.id, G5, 14);
    if (to) announce(c.s.id, to, 'reclassify');
  }
  // Group of Five to Power: a standout program gets the call now and then
  if (rng.chance(0.15)) {
    const g5 = Object.values(w.schools).filter((s) => tierOf(s) === 'g5' && !moving.has(s.id) && s.conference !== 'ind-fbs' && !['army', 'navy', 'air-force'].includes(s.id))
      .map((s) => ({ s, score: w.programs[s.id].prestige + recentWinPct(w, s.id, 4) * 40 + rng.normal(0, 5) }))
      .sort((a, b) => b.score - a.score)[0];
    if (g5) { const to = bestHome(w, g5.s.id, POWER, 18); if (to) announce(g5.s.id, to, 'power'); }
  }
}
