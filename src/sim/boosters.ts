// Optional: going to the athletic director and the boosters for more NIL money when the school's
// revenue-share budget is not enough. Off by default (a setting on the NIL screen). Booster money is a
// reserve on top of the school allocation, drawn on only once the school's own budget is used up.
// Promises made to boosters are checked at the end of the season.
import type { WorldState } from './types';
import { Rng, clamp, seedRng } from './rng';
import { userCoach, userSchool } from './world';
import { addNews, sendInbox } from './news';
import { teamRecord } from './season';

declare module './types' {
  interface Finances { boosterPool?: number; boosterLog?: { season: number; day: number; text: string }[] }
  interface UserCareer { boosterAsks?: boolean; boosterPromise?: { season: number; wins: number; pledge: number } }
}

export const BOOSTER_PITCHES = [
  { key: 'vision', label: 'Sell the vision', hint: 'Steady money. Works best at a program with tradition and a coach who recruits well.' },
  { key: 'results', label: 'Point to the results', hint: 'Scales with how the season is going.' },
  { key: 'title', label: 'Promise a title run', hint: 'The biggest checks, but they expect two more wins than your program usually gets. Miss and you pay for it.' },
  { key: 'facility', label: 'Offer naming rights', hint: 'Smaller pledge, but the program gains a facilities upgrade.' },
] as const;

const fmt = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
const log = (w: WorldState, sid: string, text: string) => { const f = w.programs[sid].finances; (f.boosterLog ??= []).push({ season: w.season, day: w.day, text }); };

function guard(w: WorldState): { sid: string } | { err: string } {
  const sid = userSchool(w), c = userCoach(w);
  if (!sid) return { err: 'You are not employed.' };
  if (!w.user.boosterAsks) return { err: 'Turn on booster and AD requests first (NIL screen).' };
  if (c.job?.role !== 'HC') return { err: 'Only the head coach meets with the athletic director and the big boosters. As a coordinator, ask the head coach for unit support instead.' };
  if (!w.programs[sid].finances.participatesRevShare) return { err: 'This school does not make revenue-share payments.' };
  return { sid };
}

/** Ask the athletic director for a bigger football share of the athletics revenue-share pool (once a season). */
export function askAD(w: WorldState): { ok: boolean; msg: string } {
  const gd = guard(w); if ('err' in gd) return { ok: false, msg: gd.err };
  const sid = gd.sid, c = userCoach(w), pr = w.programs[sid], f = pr.finances;
  const key = `ad-ask:${sid}:${w.season}`;
  if (w.processed[key]) return { ok: false, msg: 'You already made your case to the AD this season.' };
  w.processed[key] = true;
  const rec = teamRecord(w, sid);
  const wp = rec.w / Math.max(1, rec.w + rec.l);
  const rng = new Rng(seedRng(key + w.seed));
  const p = clamp(0.25 + (c.security - 50) / 150 + (wp - 0.5) * 0.6 + (pr.prestige - 60) / 250, 0.05, 0.9);
  if (f.footballShare >= 0.85) return { ok: false, msg: 'Football already gets nearly the whole pool; the AD cannot move more without gutting other sports.' };
  if (rng.chance(p)) {
    const bump = Math.round(rng.float(0.02, 0.05) * 100) / 100;
    f.footballShare = Math.min(0.85, f.footballShare + bump);
    log(w, sid, `AD raised football's share of the pool by ${Math.round(bump * 100)} points.`);
    return { ok: true, msg: `The AD agreed: football's share of the revenue-share pool rises ${Math.round(bump * 100)} points (now ${Math.round(f.footballShare * 100)}%).` };
  }
  c.security = clamp(c.security - 2, 0, 100);
  return { ok: false, msg: `The AD said no: "${wp < 0.5 ? 'Win more games and we can talk.' : 'Our other programs need that money too.'}" (job security −2)` };
}

/** Meet the boosters (once a month): a pledge goes into the booster reserve. */
export function boosterMeeting(w: WorldState, pitch: string): { ok: boolean; msg: string } {
  const gd = guard(w); if ('err' in gd) return { ok: false, msg: gd.err };
  const sid = gd.sid, c = userCoach(w), pr = w.programs[sid], f = pr.finances;
  const key = `boosters:${sid}:${w.season}:${Math.floor(w.day / 30)}`;
  if (w.processed[key]) return { ok: false, msg: 'You already worked the booster room this month.' };
  if (pitch === 'title' && w.user.boosterPromise?.season === w.season) return { ok: false, msg: 'You already promised a title run this season.' };
  if (!BOOSTER_PITCHES.some((b) => b.key === pitch)) return { ok: false, msg: 'Unknown pitch.' };
  if (pitch === 'title') { const r0 = teamRecord(w, sid); if (w.phase === 'postseason' || w.phase === 'offseason' || r0.w + r0.l > 2) return { ok: false, msg: 'A title-run promise only works before the season is underway (preseason or the first two games).' }; }
  w.processed[key] = true;
  const rng = new Rng(seedRng(key + w.seed));
  const rec = teamRecord(w, sid);
  const wp = (rec.w + 1) / Math.max(2, rec.w + rec.l + 2);
  const base = (f.athleteCompPool * f.footballShare) * 0.05 * (0.4 + f.donorEnthusiasm / 70);
  const mult = pitch === 'vision' ? 0.7 + pr.prestige / 140 + (c.attrs.recruiting - 50) / 120
    : pitch === 'results' ? 0.4 + wp * 1.4
    : pitch === 'title' ? 1.7
    : 0.75;
  const pledge = Math.round((base * mult * rng.float(0.75, 1.25)) / 5000) * 5000;
  if (pledge < 10_000) return { ok: true, msg: 'The boosters listened politely and wrote nothing down. Win and come back.' };
  f.boosterPool = (f.boosterPool ?? 0) + pledge;
  f.donorEnthusiasm = clamp(f.donorEnthusiasm + 1, 5, 98);
  if (pitch === 'title') {
    const usual = Math.round(pr.history.slice(-3).reduce((a, h) => a + h.w, 0) / Math.max(1, Math.min(3, pr.history.length)) || 7);
    w.user.boosterPromise = { season: w.season, wins: usual + 2, pledge };
    addNews(w, 'nil', `${w.schools[sid].name} boosters open their checkbooks after Coach ${c.last} promises a title run.`, [sid], [c.id]);
  }
  if (pitch === 'facility') pr.facilities = clamp(pr.facilities + 1, 0, 100);
  log(w, sid, `${BOOSTER_PITCHES.find((b) => b.key === pitch)!.label}: ${fmt(pledge)} pledged a year.`);
  return { ok: true, msg: `Boosters pledged ${fmt(pledge)} a year to the NIL reserve${pitch === 'title' ? ` — they expect at least ${w.user.boosterPromise!.wins} wins` : pitch === 'facility' ? ' and a facilities upgrade' : ''}.` };
}

/** Season end: booster promises are judged; the reserve shrinks as pledges lapse. */
export function boostersSeasonEnd(w: WorldState) {
  const sid = userSchool(w);
  const p = w.user.boosterPromise;
  if (sid && p && p.season === w.season) {
    const rec = teamRecord(w, sid);
    const f = w.programs[sid].finances, c = userCoach(w);
    if (rec.w >= p.wins) { f.donorEnthusiasm = clamp(f.donorEnthusiasm + 6, 5, 98); sendInbox(w, 'Collective president', 'You delivered', `${rec.w} wins. The boosters are thrilled and the pledge renews.`, 'nil'); }
    else {
      f.boosterPool = Math.max(0, (f.boosterPool ?? 0) - p.pledge * 0.75);
      f.donorEnthusiasm = clamp(f.donorEnthusiasm - 10, 5, 98);
      c.security = clamp(c.security - 8, 0, 100);
      sendInbox(w, 'Collective president', 'The boosters are not happy', `You promised ${p.wins} wins and delivered ${rec.w}. Most of the title-run money is gone, and the AD heard about it (job security −8).`, 'nil');
    }
    delete w.user.boosterPromise;
  }
  for (const pr of Object.values(w.programs)) if (pr.finances.boosterPool) pr.finances.boosterPool = Math.round(pr.finances.boosterPool * 0.75 / 5000) * 5000;
}
