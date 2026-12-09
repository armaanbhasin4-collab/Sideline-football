import { Rng } from '../src/sim/rng';
import { makePlayer } from '../src/sim/players';
import type { Pos } from '../src/sim/types';
import type { GameTeamCtx } from '../src/sim/engine/context';
const COUNTS: Record<Pos, number> = { QB: 3, RB: 4, WR: 7, TE: 3, OL: 9, DL: 8, LB: 6, CB: 6, S: 4, K: 1, P: 1 };
export function synthCtx(id: string, level: number, seed: string, offScheme = 'spread', defScheme = '425'): GameTeamCtx {
  const rng = new Rng([1, 2, 3, seed.length * 7 + level] as any);
  for (let i = 0; i < seed.length; i++) rng.next();
  const depth = {} as Record<Pos, string[]>; const pl: GameTeamCtx['pl'] = {};
  for (const pos of Object.keys(COUNTS) as Pos[]) {
    depth[pos] = [];
    for (let i = 0; i < COUNTS[pos]; i++) { const p = makePlayer(rng, pos, level - i * 2, 3, id, 'TX'); depth[pos].push(p.id); pl[p.id] = { id: p.id, pos, r: p.r, name: p.last, dur: 80 }; }
  }
  return { id, name: id, abbr: id.toUpperCase().slice(0, 4), color: '#123456', color2: '#ffffff', offScheme, defScheme, depth, pl,
    prepO: 60, prepD: 60, famO: 75, famD: 75, installO: 20, installD: 20, emphO: [], emphD: [], rotation: { DL: 0.4 }, conditioning: 0.6,
    tacticsO: 65, tacticsD: 65, tacticsHC: 65, aggressiveness: 0.4, homeBoost: 0, tendencies: {} };
}
