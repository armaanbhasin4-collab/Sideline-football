// Season-long scouting: what every program calls, as percentages. Opposing staffs know their own
// tendencies too, and a sharp coordinator will sometimes break one for the user's game.
import type { Program, WorldState } from './types';
import { COVERAGES, FRONTS, FORMATIONS } from './engine/playbook';
import { Rng, seedRng } from './rng';

declare module './types' { interface Program { scout?: Record<string, number>; scoutGames?: number } }
declare module './engine/context' { interface GameTeamCtx { avoidCov?: string } }

export function scoutAfterGame(pr: Program, t: Record<string, number>) {
  const s = (pr.scout ??= {});
  for (const [k, v] of Object.entries(t)) s[k] = (s[k] ?? 0) + v;
  pr.scoutGames = (pr.scoutGames ?? 0) + 1;
}

const BUCKETS: [string, string][] = [['first', '1st down'], ['short', '2nd/3rd & short'], ['medium', '2nd/3rd & medium'], ['long', '2nd/3rd & long'], ['redzone', 'Red zone'], ['twomin', 'Two-minute']];
const CAT_LABEL: Record<string, string> = { inside_run: 'Inside run', outside_run: 'Outside run', option: 'Option', quick_pass: 'Quick pass', mid_pass: 'Intermediate pass', deep_pass: 'Deep pass', screen: 'Screen', play_action: 'Play action' };
export interface Pct { key: string; label: string; pct: number; n: number }

function pcts(s: Record<string, number>, prefix: string, label: (k: string) => string): Pct[] {
  const rows = Object.entries(s).filter(([k]) => k.startsWith(prefix) && k.split(':').length === 2).map(([k, n]) => ({ key: k.slice(prefix.length), n }));
  const tot = rows.reduce((a, r) => a + r.n, 0) || 1;
  return rows.map((r) => ({ key: r.key, label: label(r.key), n: r.n, pct: r.n / tot })).sort((a, b) => b.pct - a.pct);
}

export function scoutReport(w: WorldState, schoolId: string) {
  const pr = w.programs[schoolId];
  const s = pr.scout ?? {};
  const games = pr.scoutGames ?? 0;
  const situations = BUCKETS.map(([b, label]) => { const run = s[`${b}:run`] ?? 0, pass = s[`${b}:pass`] ?? 0; return { key: b, label, run: run / (run + pass || 1), n: run + pass }; });
  const covs = pcts(s, 'cov:', (k) => COVERAGES[k]?.name ?? k);
  const fronts = pcts(s, 'front:', (k) => FRONTS[k]?.name ?? k);
  const press = pcts(s, 'press:', (k) => ({ none: 'No blitz', lb: 'LB blitz', db: 'DB blitz', zero: 'Zero blitz' } as Record<string, string>)[k] ?? k);
  const blitz = 1 - (press.find((p) => p.key === 'none')?.pct ?? 1);
  const cats = pcts(s, 'cat:', (k) => CAT_LABEL[k] ?? k);
  const forms = pcts(s, 'form:', (k) => FORMATIONS[k]?.name ?? k);
  // coverage on long-yardage downs
  const longCov = Object.entries(s).filter(([k]) => k.startsWith('dsit:long:')).map(([k, n]) => ({ key: k.slice(10), n }));
  const lt = longCov.reduce((a, r) => a + r.n, 0) || 1;
  const longCovs = longCov.map((r) => ({ key: r.key, label: COVERAGES[r.key]?.name ?? r.key, n: r.n, pct: r.n / lt })).sort((a, b) => b.pct - a.pct);
  return { games, situations, covs, fronts, press, blitz, cats, forms, longCovs, offScheme: pr.offScheme, defScheme: pr.defScheme };
}

/** Before a game against the user, the opposing DC may play away from its favourite coverage.
 *  Sharper coordinators (tactics, scheme skill) self-scout more often. Deterministic per game. */
export function selfScout(w: WorldState, schoolId: string, gameId: string): string | undefined {
  const pr = w.programs[schoolId];
  const top = scoutReport(w, schoolId).covs[0];
  if (!top || (pr.scoutGames ?? 0) < 2 || top.pct < 0.3) return undefined;
  const dc = pr.staff.DC ? w.coaches[pr.staff.DC] : pr.staff.HC ? w.coaches[pr.staff.HC] : null;
  const p = Math.min(0.7, Math.max(0.1, 0.25 + ((dc?.attrs.tactics ?? 50) - 50) / 100));
  const roll = new Rng(seedRng(`${w.seed}:${gameId}:selfscout`)).next();
  return roll < p ? top.key : undefined;
}
