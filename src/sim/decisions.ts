// "Next important decision" and unresolved items shown before advancing.
import type { WorldState } from './types';
import { userCoach, userSchool } from './world';
import { userGameToday, rulesetFor } from './season';
import { ovr } from './players';
import { STARTERS } from './engine/context';
import { unitOfPos, type Pos } from './types';

export interface Decision { text: string; screen: string; blocking: boolean }
export function pendingDecisions(w: WorldState): Decision[] {
  const out: Decision[] = [];
  const c = userCoach(w), sid = userSchool(w);
  if (w.live) out.push({ text: 'Your game is in progress.', screen: 'game', blocking: true });
  else if (userGameToday(w)) out.push({ text: 'Game day: coach or simulate your game.', screen: 'game', blocking: true });
  for (const o of w.user.offers) if (o.status === 'open') out.push({ text: `Job offer: ${o.role} at ${w.schools[o.schoolId].name} (expires in ${o.deadline - w.day} days)`, screen: 'career', blocking: o.deadline - w.day <= 1 });
  if (sid && c.job) {
    const pr = w.programs[sid];
    for (const pos of Object.keys(STARTERS) as Pos[]) {
      const u = unitOfPos(pos);
      const mine = (u === 'offense' && c.job.authority.callOffense) || (u === 'defense' && c.job.authority.callDefense) || (u === 'special' && c.job.role === 'HC');
      if (!mine || w.user.autoPractice) continue;
      const inj = (pr.depth[pos] ?? []).slice(0, STARTERS[pos]).filter((id) => w.players[id]?.injury);
      if (inj.length) out.push({ text: `Injured starter on your ${pos} depth chart (${inj.length}). Adjust the depth chart.`, screen: 'roster', blocking: false });
    }
    const considering = pr.roster.map((id) => w.players[id]).filter((p) => p && p.portal === 'considering' && ((unitOfPos(p.pos) === 'offense' && c.job!.authority.offenseRecruit) || (unitOfPos(p.pos) === 'defense' && c.job!.authority.defenseRecruit)));
    if (considering.length && w.day < rulesetFor(w).portal.windows[0][0]) out.push({ text: `${considering.length} of your players are considering the portal (top: ${considering.sort((a, b) => ovr(b) - ovr(a)).slice(0, 2).map((p) => p.last).join(', ')}).`, screen: 'portal', blocking: false });
    if (!w.user.autoRecruit && w.day <= rulesetFor(w).recruiting.nationalSigningDay && w.user.board.length === 0 && c.job.role === 'HC' && (c.job.authority.offenseRecruit || c.job.authority.defenseRecruit)) out.push({ text: 'Your recruiting board is empty.', screen: 'recruiting', blocking: false });
    if (!w.user.autoRecruit && c.job.role === 'HC' && w.user.weeklyHoursUsed === 0 && w.user.board.length > 0 && w.phase !== 'offseason') out.push({ text: `${w.user.recruitHours} recruiting hours unused this week.`, screen: 'recruiting', blocking: false });
  } else out.push({ text: 'You are unemployed: express interest in openings on the Career screen.', screen: 'career', blocking: false });
  return out;
}
