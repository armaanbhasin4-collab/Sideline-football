// Non-conference booking rules shared by all three sports.
export type Site = 'home' | 'away' | 'neutral';
export interface SchedPick { opp: string; site: Site; event?: string; venue?: string; contract?: boolean }
export interface SchedInvite { event: string; name: string; venue: string; opp: string }
export interface SchedPlan { season: number; picks: SchedPick[]; invites: SchedInvite[] }

/** Would the other program sign this game? Stronger programs won't come to a weaker one's place. */
export function willAccept(mine: number, theirs: number, site: Site): { ok: boolean; why: string } {
  const gap = theirs - mine;
  if (site === 'away') return { ok: true, why: 'They get a home game: easy yes.' };
  if (site === 'neutral') return gap <= 15 ? { ok: true, why: 'A neutral-site game works for both sides.' } : { ok: false, why: "They'd rather host a program at your level than meet on neutral ground." };
  return gap <= 4 ? { ok: true, why: gap < -10 ? 'A guarantee game: they take the check and come to you.' : 'An even trade: they will come to you.' } : { ok: false, why: "They won't visit a smaller program. Offer to play at their place or at a neutral site." };
}
