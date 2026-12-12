import type { WorldState } from '../sim/types';
import { SAVE_VERSION } from '../sim/world';
import { RULESETS } from '../data/ruleset2026';
/** Structural validation before a save/import may replace the current career. */
export function validateWorld(w: any): string[] {
  const e: string[] = [];
  if (!w || typeof w !== 'object') return ['not an object'];
  if (w.kind === 'sport') {
    for (const k of ['version', 'sport', 'season', 'day', 'schools', 'programs', 'players', 'coaches', 'games', 'user', 'rng', 'table']) if (!(k in w)) e.push(`missing ${k}`);
    if (!e.length && !w.coaches[w.user?.coachId]) e.push('user coach missing');
    if (!e.length && !['hoops', 'base'].includes(w.sport)) e.push(`unknown sport ${w.sport}`);
    return e;
  }
  for (const k of ['version', 'rulesetId', 'season', 'day', 'schools', 'programs', 'players', 'coaches', 'games', 'user', 'rng']) if (!(k in w)) e.push(`missing ${k}`);
  if (e.length) return e;
  if (typeof w.version !== 'number' || w.version > SAVE_VERSION) e.push(`unsupported save version ${w.version}`);
  if (!RULESETS[w.rulesetId]) e.push(`unknown ruleset ${w.rulesetId}`);
  if (!Array.isArray(w.rng) || w.rng.length !== 4) e.push('bad rng state');
  if (!w.coaches[w.user?.coachId]) e.push('user coach missing');
  for (const [id, p] of Object.entries<any>(w.players)) { if (p.schoolId && !w.programs[p.schoolId]) { e.push(`player ${id} at unknown school`); break; } }
  return e;
}
/** Forward migrations, applied in order. Each bumps version by one. */
export function migrate(w: WorldState): WorldState {
  const m = w as any;
  if (m.kind === 'sport') return w;
  if (m.version < 2) { for (const pr of Object.values<any>(m.programs)) pr.rotation ??= { DL: 0.4 }; m.version = 2; }
  if (m.version < 3) { for (const pr of Object.values<any>(m.programs)) { pr.board ??= []; pr.classCommits ??= 0; } m.version = 3; }
  return w;
}
