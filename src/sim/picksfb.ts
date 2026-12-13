// Football lines and expert picks for every game (the road show adds its own desk and a guest picker).
import type { WorldState, GameRef } from './types';
import { pregameOdds } from './venue';
import { showFor, SHOW_NAME } from './tv';
import { makeLine, expertPicks, hash01, nameAt, panelNames, type GameLine, type Pick } from './picks';

export const PANEL_NAME = 'The Saturday Slate';
export function panelOf(w: WorldState) {
  const n = panelNames(`${w.seed}:fb`, ['1', '2', '3', '4']);
  return [
    { who: n[0], role: 'Studio host' },
    { who: n[1], role: 'Former head coach' },
    { who: n[2], role: 'Former quarterback' },
    { who: n[3], role: 'National writer' },
    { who: 'Gridiron Index', role: 'Stats model' },
  ];
}
const GUEST_JOBS = ['country singer', 'stand-up comic', 'Olympic sprinter', 'retired NFL lineman', 'late-night host', 'astronaut', 'pro golfer', 'chart-topping rapper'];

/** Points for and against per game, with blowouts capped and a 27-point prior so one rout does not set the total. */
function ppg(w: WorldState, id: string) {
  let pf = 27 * 4, pa = 27 * 4, n = 4;
  for (const g of Object.values(w.games)) {
    if (g.season !== w.season || g.status !== 'final' || !g.result || (g.homeId !== id && g.awayId !== id)) continue;
    const mine = g.homeId === id ? g.result.home : g.result.away, theirs = g.homeId === id ? g.result.away : g.result.home;
    pf += Math.min(45, mine); pa += Math.min(45, theirs); n++;
  }
  return { off: pf / n, def: pa / n };
}
export function fbLine(w: WorldState, g: GameRef): GameLine {
  const p = pregameOdds(w, g).adj, H = ppg(w, g.homeId), A = ppg(w, g.awayId);
  const total = (H.off + A.def) / 2 + (A.off + H.def) / 2;
  return makeLine('fb', g.homeId, g.awayId, p, Math.max(36, Math.min(72, total)));
}
export function fbPicks(w: WorldState, g: GameRef): { panel: string; picks: Pick[]; show: boolean } {
  const p = pregameOdds(w, g).adj;
  if (showFor(w, g.id)) {
    const host = w.schools[g.homeId];
    const n = panelNames(`${w.seed}:show`, ['1', '2', '3']);
    const desk = [
      { who: n[0], role: `${SHOW_NAME} host` },
      { who: n[1], role: 'Former linebacker' },
      { who: n[2], role: 'Former head coach' },
      { who: 'Gridiron Index', role: 'Stats model' },
    ];
    const job = GUEST_JOBS[Math.floor(hash01(`${g.id}:guestjob`) * GUEST_JOBS.length)];
    const guest = { who: nameAt(`${w.seed}:${g.id}`, 'guest'), role: `Guest picker · ${host.name} alum and ${job}` };
    return { panel: `${SHOW_NAME} desk`, picks: expertPicks(`${w.seed}:${g.id}`, g.homeId, g.awayId, p, desk, guest), show: true };
  }
  return { panel: PANEL_NAME, picks: expertPicks(`${w.seed}:${g.id}`, g.homeId, g.awayId, p, panelOf(w)), show: false };
}
