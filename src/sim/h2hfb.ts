// Football hook for head-to-head records.
import type { WorldState, GameRef } from './types';
import { recordH2H, emptyBook } from './h2h';

export function recordFootballH2H(w: WorldState, g: GameRef) {
  if (!g.result || w.fastSim) return; // the fast-forwarded past before a legacy start is not part of the save's history
  const book = (w.h2h ??= emptyBook());
  const u = w.coaches[w.user.coachId], us = u?.job?.schoolId, isHC = u?.job?.role === 'HC';
  const coaches = (sid: string) => { const hc = w.programs[sid]?.staff.HC; const out = hc ? [hc] : []; if (us === sid && !isHC && u) out.push(u.id); return out; };
  recordH2H(book, {
    season: g.season, day: g.day, home: g.homeId, away: g.awayId, hs: g.result.home, as: g.result.away, neutral: g.neutral, name: g.name,
    homeCoaches: coaches(g.homeId), awayCoaches: coaches(g.awayId),
    coachBook: (g.homeId === us || g.awayId === us),
  });
}
