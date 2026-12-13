// Season schedule generation. A game is one shared GameRef used by both teams.
import type { GameRef, WorldState, SchoolInfo } from './types';
import { Rng } from './rng';
import type { Ruleset } from '../data/ruleset2026';
import { nextId, userSchool } from './world';
import { placeUserPicks, placeMarquee, applyNeutralRivalries, protectedConfPairs, type SchedCtx } from './marquee';

export const weekDay = (r: Ruleset, week: number) => r.calendar.week1Day + (week - 1) * 7;

function dist(a: SchoolInfo, b: SchoolInfo) {
  const dx = (a.lat - b.lat) * 69, dy = (a.lon - b.lon) * 54;
  return Math.sqrt(dx * dx + dy * dy);
}

function circleRounds(teams: string[]): [string, string][][] {
  const t = [...teams];
  if (t.length % 2) t.push('BYE');
  const n = t.length, rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i], b = t[n - 1 - i];
      if (a !== 'BYE' && b !== 'BYE') pairs.push((r + i) % 2 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    t.splice(1, 0, t.pop()!);
  }
  return rounds;
}

export function generateSchedule(w: WorldState, r: Ruleset, rng: Rng): GameRef[] {
  const season = r.season;
  const games: GameRef[] = [];
  const busy = new Map<string, Set<number>>(); // team -> weeks
  const count = new Map<string, number>(), homeCount = new Map<string, number>(), fcsOpp = new Map<string, number>();
  const played = new Set<string>();
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const target = (s: SchoolInfo) => (s.conference === 'ivy' ? r.games.ivyGames : s.subdivision === 'FBS' ? r.games.fbsGames : r.games.fcsGames);
  const lastWeek = (s: SchoolInfo) => (s.subdivision === 'FBS' ? r.calendar.regularWeeksFBS : r.calendar.regularWeeksFCS);
  const firstWeek = (s: SchoolInfo) => (s.conference === 'ivy' ? r.calendar.ivyFirstWeek : 1);
  for (const id of Object.keys(w.schools)) { busy.set(id, new Set()); count.set(id, 0); homeCount.set(id, 0); fcsOpp.set(id, 0); }
  const add = (home: string, away: string, week: number, conf: boolean) => {
    const g: GameRef = { id: nextId(w, 'g'), season, week, day: weekDay(r, week), homeId: home, awayId: away, neutral: false, kind: 'regular', confGame: conf, status: 'scheduled' };
    games.push(g); busy.get(home)!.add(week); busy.get(away)!.add(week);
    count.set(home, count.get(home)! + 1); count.set(away, count.get(away)! + 1); homeCount.set(home, homeCount.get(home)! + 1);
    played.add(key(home, away));
    const sh = w.schools[home], sa = w.schools[away];
    if (sh.subdivision !== sa.subdivision) { const f = sh.subdivision === 'FBS' ? home : away; fcsOpp.set(f, fcsOpp.get(f)! + 1); }
    return g;
  };
  // conference games
  for (const conf of Object.values(w.conferences)) {
    if (conf.confGames <= 0) continue;
    const teams = rng.shuffle(Object.values(w.schools).filter((s) => s.conference === conf.id).map((s) => s.id));
    if (teams.length < 2) continue;
    const sample = w.schools[teams[0]];
    const odd = teams.length % 2 === 1;
    const all = circleRounds(teams);
    const nRounds = Math.min(all.length, conf.confGames + (odd ? 1 : 0));
    // a fresh draw each season, keeping neutral-site rivalries (Florida–Georgia, Red River) on the schedule
    const prot = protectedConfPairs(w, conf.id);
    let rounds = rng.shuffle([...all]), best = -1;
    for (let t = 0; t < 80 && prot.length; t++) {
      const cand = rng.shuffle([...all]);
      const has = prot.filter(([a, b]) => cand.slice(0, nRounds).some((rd) => rd.some(([h, x]) => (h === a && x === b) || (h === b && x === a)))).length;
      if (has > best) { best = has; rounds = cand; }
      if (has === prot.length) break;
    }
    const fw = firstWeek(sample), lw = lastWeek(sample);
    // conference play occupies the back of the season, leaving early weeks for non-conference games
    const available = [] as number[];
    for (let wk = Math.max(fw, lw - nRounds - 2 + 1); wk <= lw; wk++) available.push(wk);
    const weeks = rng.shuffle([...available]).slice(0, nRounds).sort((a, b) => a - b);
    // play a protected rivalry's round on its traditional weekend (Florida–Georgia in late October, Red River in mid-October)
    for (const [a, b, tw] of prot) {
      if (!tw || !available.includes(tw)) continue;
      const i = rounds.slice(0, nRounds).findIndex((rd) => rd.some(([h, x]) => (h === a && x === b) || (h === b && x === a)));
      if (i < 0 || weeks[i] === tw) continue;
      const j = weeks.indexOf(tw);
      if (j >= 0) [rounds[i], rounds[j]] = [rounds[j], rounds[i]]; else weeks[i] = tw;
    }
    for (let i = 0; i < nRounds; i++) {
      for (const [h, a] of rounds[i]) {
        if (count.get(h)! >= conf.confGames + 0 && odd && count.get(a)! >= conf.confGames) continue;
        const cg = (id: string) => games.filter((g) => g.confGame && (g.homeId === id || g.awayId === id)).length;
        if (cg(h) >= conf.confGames || cg(a) >= conf.confGames) continue;
        const [hh, aa] = homeCount.get(h)! > homeCount.get(a)! ? [a, h] : [h, a];
        add(hh, aa, weeks[i], true);
      }
    }
  }
  // the user's bookings, then marquee neutral-site games
  const sid = w.fastSim ? null : userSchool(w);
  const ctx: SchedCtx = {
    add, free: (id, wk) => !busy.get(id)!.has(wk), room: (id) => count.get(id)! < target(w.schools[id]),
    played: (a, b) => played.has(key(a, b)), lastWeek: (id) => lastWeek(w.schools[id]),
  };
  placeUserPicks(w, season, sid, ctx, rng);
  placeMarquee(w, season, sid, ctx, rng);
  // protected non-conference rivalries first
  for (const s of Object.values(w.schools)) {
    for (const rid of s.rivals) {
      const o = w.schools[rid];
      if (!o || o.conference === s.conference || played.has(key(s.id, rid))) continue;
      if (s.subdivision !== o.subdivision && (fcsOpp.get(s.subdivision === 'FBS' ? s.id : rid)! >= 1)) continue;
      if (s.conference === 'ivy' || o.conference === 'ivy') { if (!(s.conference === 'ivy' && o.conference === 'ivy')) { if (o.subdivision === 'FBS' || s.subdivision === 'FBS') continue; } }
      if (count.get(s.id)! >= target(s) || count.get(rid)! >= target(o)) continue;
      const lw = Math.min(lastWeek(s), lastWeek(o)), fw = Math.max(firstWeek(s), firstWeek(o));
      for (let wk = lw; wk >= fw; wk--) {
        if (!busy.get(s.id)!.has(wk) && !busy.get(rid)!.has(wk)) { const home = rng.chance(0.5) ? s.id : rid; add(home, home === s.id ? rid : s.id, wk, false); break; }
      }
    }
  }
  // fill non-conference greedily week by week
  const ids = Object.keys(w.schools);
  for (let pass = 0; pass < 3; pass++) {
    for (let wk = 1; wk <= r.calendar.regularWeeksFBS; wk++) {
      const needers = rng.shuffle(ids.filter((id) => {
        const s = w.schools[id];
        return count.get(id)! < target(s) && !busy.get(id)!.has(wk) && wk >= firstWeek(s) && wk <= lastWeek(s);
      }));
      const taken = new Set<string>();
      for (const id of needers) {
        if (taken.has(id)) continue;
        const s = w.schools[id];
        let best: string | null = null, bestScore = -Infinity;
        for (const oid of needers) {
          if (oid === id || taken.has(oid) || played.has(key(id, oid))) continue;
          const o = w.schools[oid];
          if (o.conference === s.conference && w.conferences[s.conference].confGames > 0) continue;
          if (s.conference === 'ivy' && o.subdivision === 'FBS') continue;
          if (o.conference === 'ivy' && s.subdivision === 'FBS') continue;
          let sc = -dist(s, o) / (s.subdivision === 'FCS' && o.subdivision === 'FCS' ? 110 : 250) + rng.next() * 2;
          if (s.subdivision !== o.subdivision) {
            const fbs = s.subdivision === 'FBS' ? id : oid, fcs = fbs === id ? oid : id;
            if (fcsOpp.get(fbs)! >= 1) continue;
            const fcsGamesVsFbs = games.filter((g) => (g.homeId === fcs || g.awayId === fcs) && w.schools[g.homeId === fcs ? g.awayId : g.homeId].subdivision === 'FBS').length;
            if (fcsGamesVsFbs >= 2 || w.schools[fcs].aid !== 'scholarship') continue;
            sc += wk <= 4 ? 1.5 : -3; // FCS money games mostly early (and pass >0 relaxes)
            if (pass === 0 && rng.chance(0.5)) sc -= 2;
          } else sc += 1.5 - Math.abs(s.prestige - o.prestige) / 25;
          if (s.rivals.includes(oid)) sc += 6;
          if (sc > bestScore) { bestScore = sc; best = oid; }
        }
        if (best) {
          taken.add(id); taken.add(best);
          const o = w.schools[best];
          let home: string;
          if (s.subdivision !== o.subdivision) home = s.subdivision === 'FBS' ? id : best;
          else home = homeCount.get(id)! <= homeCount.get(best)! ? id : best;
          add(home, home === id ? best : id, wk, false);
        }
      }
    }
  }
  // repair pass: anyone still short gets any free, short opponent (FCS money-game limits relaxed)
  for (const id of rng.shuffle(ids.filter((x) => count.get(x)! < target(w.schools[x])))) {
    const s = w.schools[id];
    for (let wk = firstWeek(s); wk <= lastWeek(s) && count.get(id)! < target(s); wk++) {
      if (busy.get(id)!.has(wk)) continue;
      const opp = rng.shuffle(ids.filter((oid) => {
        const o = w.schools[oid];
        if (oid === id || played.has(key(id, oid)) || busy.get(oid)!.has(wk) || count.get(oid)! >= target(o)) return false;
        if (wk < firstWeek(o) || wk > lastWeek(o)) return false;
        if (o.conference === s.conference && w.conferences[s.conference].confGames > 0) return false;
        if ((s.conference === 'ivy' && o.subdivision === 'FBS') || (o.conference === 'ivy' && s.subdivision === 'FBS')) return false;
        return true;
      })).sort((a, b) => dist(s, w.schools[a]) - dist(s, w.schools[b]))[0];
      if (!opp) continue;
      const o = w.schools[opp];
      const home = s.subdivision !== o.subdivision ? (s.subdivision === 'FBS' ? id : opp) : homeCount.get(id)! <= homeCount.get(opp)! ? id : opp;
      add(home, home === id ? opp : id, wk, false);
    }
  }
  // last resort (odd slot counts after realignment): a short FBS team books an FCS opponent for a 12th game
  for (const id of ids.filter((x) => w.schools[x].subdivision === 'FBS' && count.get(x)! < target(w.schools[x]) - 1)) {
    const s = w.schools[id];
    for (let wk = firstWeek(s); wk <= lastWeek(s) && count.get(id)! < target(s) - 1; wk++) {
      if (busy.get(id)!.has(wk)) continue;
      const opp = ids.filter((oid) => { const o = w.schools[oid];
        return o.subdivision === 'FCS' && o.conference !== 'ivy' && !played.has(key(id, oid)) && !busy.get(oid)!.has(wk) && count.get(oid)! <= target(o) && wk <= lastWeek(o); })
        .sort((a, b) => dist(s, w.schools[a]) - dist(s, w.schools[b]))[0];
      if (opp) add(id, opp, wk, false);
    }
  }
  applyNeutralRivalries(w, season, games);
  return games;
}

/** Validation used by tests and the soak run: returns a list of problems (empty = valid). */
export function validateSchedule(w: WorldState, season: number, r: Ruleset): string[] {
  const probs: string[] = [];
  const games = Object.values(w.games).filter((g) => g.season === season && g.kind === 'regular');
  const perTeamWeek = new Map<string, number>();
  const pairs = new Set<string>();
  for (const g of games) {
    if (g.homeId === g.awayId) probs.push(`self game ${g.id}`);
    for (const t of [g.homeId, g.awayId]) {
      const k = `${t}@${g.week}`;
      if (perTeamWeek.has(k)) probs.push(`${t} double-booked week ${g.week}`);
      perTeamWeek.set(k, 1);
    }
    const pk = [g.homeId, g.awayId].sort().join('|');
    if (pairs.has(pk)) probs.push(`duplicate matchup ${pk}`);
    pairs.add(pk);
  }
  for (const s of Object.values(w.schools)) {
    const n = games.filter((g) => g.homeId === s.id || g.awayId === s.id).length;
    const t = s.conference === 'ivy' ? r.games.ivyGames : s.subdivision === 'FBS' ? r.games.fbsGames : r.games.fcsGames;
    if (n > t + (s.subdivision === 'FCS' ? 1 : 0)) probs.push(`${s.id} has ${n} games (> ${t})`);
    if (n < t - 2) probs.push(`${s.id} has only ${n} games (target ${t})`);
  }
  return probs;
}
