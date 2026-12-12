// Contract talks: every job offer is a package (salary, years, an NIL fund for your roster, incentives
// and perks), and you can push on any part of it. Leverage comes from your reputation, how badly the
// school needs a coach, and competing offers you can shop around. Push too hard and they walk away.
import type { JobOffer, WorldState } from './types';
import { addNews, sendInbox } from './news';
import { userCoach, userSchool } from './world';
import { attractiveness } from './career';
import { teamRecord } from './season';
import { clamp, Rng, seedRng } from './rng';

export interface Incentive { key: 'wins' | 'conf' | 'cfp' | 'title' | 'apr'; label: string; amount: number }
export interface Package { nilPool: number; incentives: Incentive[]; perks: string[] }
export interface Talks { round: number; patience: number; log: string[]; final?: boolean }

declare module './types' {
  interface JobOffer { pkg?: Package; talks?: Talks; base?: { salary: number; nilPool: number }; counterNil?: number }
  interface Contract { nilCommit?: number; perks?: string[]; incentives?: Incentive[] }
  interface Coach { earnings?: number }
}

export const PERKS: { id: string; label: string; cost: number; effect: string }[] = [
  { id: 'car', label: 'Courtesy cars for you and your family', cost: 1, effect: 'Cosmetic' },
  { id: 'club', label: 'Country club membership', cost: 1, effect: 'Cosmetic' },
  { id: 'house', label: 'A house near campus (housing allowance)', cost: 2, effect: 'Cosmetic' },
  { id: 'tickets', label: 'Season tickets and a suite for family', cost: 1, effect: 'Cosmetic' },
  { id: 'jet', label: 'Private plane for recruiting trips', cost: 3, effect: '+2 recruiting hours a week' },
  { id: 'staff', label: 'Assistant salary pool +20%', cost: 3, effect: 'Bigger budget to hire assistants' },
  { id: 'facility', label: 'Facility upgrade commitment', cost: 4, effect: 'Facilities +4 when you arrive' },
  { id: 'recruit', label: 'Recruiting budget +25%', cost: 2, effect: 'More recruiting money' },
];

const tierOfSchool = (w: WorldState, sid: string) => { const s = w.schools[sid]; return s.subdivision === 'FCS' ? 0 : ['sec', 'b1g', 'acc', 'big12'].includes(s.conference) || sid === 'notre-dame' ? 2 : 1; };

/** The package as first offered (deterministic, so old saves get one too). */
export function pkgOf(w: WorldState, o: JobOffer): Package {
  if (o.pkg) return o.pkg;
  const t = tierOfSchool(w, o.schoolId), f = w.programs[o.schoolId].finances;
  const rng = new Rng(seedRng(`${w.seed}:${o.id}:pkg`));
  const roleK = o.role === 'HC' ? 1 : 0.35;
  const nilPool = Math.round(((t === 2 ? rng.float(1.2, 3.2) : t === 1 ? rng.float(0.2, 0.8) : rng.float(0, 0.1)) * 1e6 * roleK * (f.participatesRevShare || t === 0 ? 1 : 0.6)) / 25000) * 25000;
  const scale = o.role === 'HC' ? (t === 2 ? 1 : t === 1 ? 0.35 : 0.1) : (t === 2 ? 0.3 : 0.1);
  const r5 = (x: number) => Math.round((x * scale) / 5000) * 5000;
  const incentives: Incentive[] = [
    { key: 'wins', label: 'Bonus for 9+ wins', amount: r5(250000) },
    { key: 'conf', label: 'Conference championship', amount: r5(400000) },
    { key: 'cfp', label: t === 0 ? 'FCS playoff berth' : 'College Football Playoff berth', amount: r5(500000) },
    { key: 'title', label: 'National championship', amount: r5(1000000) },
  ];
  const perks = t === 0 ? ['car'] : t === 1 ? ['car', 'tickets'] : ['car', 'club', 'tickets'];
  o.pkg = { nilPool, incentives, perks };
  o.base = { salary: o.salary, nilPool };
  return o.pkg;
}

/** 0..1: how much room you have to push this school. */
export function leverage(w: WorldState, o: JobOffer) {
  const u = userCoach(w);
  const want = attractiveness(w, o.schoolId, o.role);
  const repEdge = (u.reputation - want * 0.8) / 60;
  const rivals = w.user.offers.filter((x) => x.status === 'open' && x.id !== o.id).length;
  const desperate = w.programs[o.schoolId].vacancy.some((v) => v.role === o.role && w.day - v.since > 10) ? 0.1 : 0;
  return clamp(0.35 + repEdge + rivals * 0.15 + desperate, 0.05, 0.95);
}

function talks(o: JobOffer): Talks { return (o.talks ??= { round: 0, patience: 100, log: [] }); }
/** The most the school will go to on salary and on the NIL fund. */
export function ceilings(w: WorldState, o: JobOffer) {
  pkgOf(w, o);
  const L = leverage(w, o), t = tierOfSchool(w, o.schoolId);
  return { salary: Math.round(o.base!.salary * (1.08 + L * 0.35)), nilPool: Math.round(Math.max(o.base!.nilPool, t === 2 ? 500000 : t === 1 ? 100000 : 25000) * (1.2 + L * 1.3)), perkPts: 2 + t * 2 + Math.round(L * 4), years: o.role === 'HC' ? 7 : 4 };
}

export type Ask = { kind: 'salary' | 'nil'; target: number } | { kind: 'years' } | { kind: 'perk'; perk: string } | { kind: 'incentives' };

function perkCost(ids: string[]) { return ids.reduce((a, id) => a + (PERKS.find((p) => p.id === id)?.cost ?? 1), 0); }

export function negotiate(w: WorldState, offerId: string, ask: Ask): { ok: boolean; msg: string } {
  const o = w.user.offers.find((x) => x.id === offerId);
  if (!o || o.status !== 'open') return { ok: false, msg: 'That offer is no longer open.' };
  const pkg = pkgOf(w, o), tk = talks(o), cap = ceilings(w, o), s = w.schools[o.schoolId];
  if (tk.final) return { ok: false, msg: `${s.name} says this is their final offer.` };
  tk.round++;
  const say = (m: string) => { tk.log.push(m); return m; };
  const over = (val: number, max: number) => val / max;
  let res: { ok: boolean; msg: string };
  if (ask.kind === 'salary' || ask.kind === 'nil') {
    const cur = ask.kind === 'salary' ? o.salary : pkg.nilPool, max = ask.kind === 'salary' ? cap.salary : cap.nilPool;
    const what = ask.kind === 'salary' ? 'salary' : 'NIL fund for your roster';
    if (ask.target <= cur) return { ok: false, msg: 'That is not more than they already offer.' };
    if (ask.target <= max) { if (ask.kind === 'salary') o.salary = ask.target; else pkg.nilPool = ask.target; tk.patience -= 10; res = { ok: true, msg: say(`${s.name} agrees: ${what} to $${ask.target.toLocaleString()}.`) }; }
    else if (cur < max) { const mid = Math.round((cur + max) / 2 / 5000) * 5000; if (ask.kind === 'salary') o.salary = mid; else pkg.nilPool = mid; tk.patience -= 18; res = { ok: true, msg: say(`${s.name} counters at $${mid.toLocaleString()} for the ${what}.`) }; }
    else { tk.patience -= over(ask.target, max) > 1.25 ? 35 : 22; res = { ok: false, msg: say(`${s.name} won't go higher on the ${what}.`) }; }
    if (ask.kind === 'salary') o.buyout = Math.round(o.salary * Math.min(3, o.years) * 0.4);
  } else if (ask.kind === 'years') {
    if (o.years >= cap.years) { tk.patience -= 15; res = { ok: false, msg: say(`${s.name} won't go past ${cap.years} years.`) }; }
    else { o.years++; o.buyout = Math.round(o.salary * Math.min(3, o.years) * 0.4); tk.patience -= 12; res = { ok: true, msg: say(`${s.name} adds a year: ${o.years} years, buyout $${o.buyout.toLocaleString()}.`) }; }
  } else if (ask.kind === 'perk') {
    const p = PERKS.find((x) => x.id === ask.perk);
    if (!p || pkg.perks.includes(p.id)) return { ok: false, msg: 'Already in the deal.' };
    if (perkCost([...pkg.perks, p.id]) <= cap.perkPts) { pkg.perks.push(p.id); tk.patience -= 6 + p.cost * 2; res = { ok: true, msg: say(`${s.name} adds: ${p.label.toLowerCase()}.`) }; }
    else { tk.patience -= 14; res = { ok: false, msg: say(`${s.name} says no to the ${p.label.toLowerCase()}.`) }; }
  } else {
    if (tk.log.some((l) => l.includes('incentives'))) { tk.patience -= 15; res = { ok: false, msg: say(`${s.name} already raised the incentives once.`) }; }
    else { for (const i of pkg.incentives) i.amount = Math.round((i.amount * (1.25 + leverage(w, o) * 0.5)) / 5000) * 5000; tk.patience -= 10; res = { ok: true, msg: say(`${s.name} raises every incentive.`) }; }
  }
  if (tk.patience <= 0) {
    // overreach: a school with little need walks away; otherwise it's their final offer
    if (leverage(w, o) < 0.45) { o.status = 'withdrawn'; addNews(w, 'carousel', `${s.name} ends talks with ${userCoach(w).first} ${userCoach(w).last}.`, [o.schoolId], [userCoach(w).id]); return { ok: false, msg: say(`${s.name} has heard enough and pulls the offer.`) }; }
    tk.final = true; res = { ...res, msg: say(`${res.msg} They say this is their final offer.`) };
  }
  return res;
}

/** Use one offer to get another school to match its salary or NIL fund. */
export function shopOffer(w: WorldState, offerId: string, otherId: string, what: 'salary' | 'nil') {
  const o = w.user.offers.find((x) => x.id === offerId), other = w.user.offers.find((x) => x.id === otherId);
  if (!o || !other || other.status !== 'open') return { ok: false, msg: 'Both offers must be open.' };
  const target = what === 'salary' ? other.salary : pkgOf(w, other).nilPool;
  const r = negotiate(w, offerId, { kind: what, target });
  return { ...r, msg: `Shown the ${w.schools[other.schoolId].name} offer: ${r.msg}` };
}

/** Your current school can fight to keep you: match salary and the NIL fund, within its means. */
export function askToMatch(w: WorldState, offerId: string) {
  const o = w.user.offers.find((x) => x.id === offerId), u = userCoach(w), sid = userSchool(w);
  if (!o || !u.job || !sid) return { ok: false, msg: 'Nothing to match.' };
  if (o.talks?.log.some((l) => l.startsWith('Current school'))) return { ok: false, msg: 'They already answered.' };
  const pkg = pkgOf(w, o), tk = talks(o);
  const value = Math.min(1.25, 0.6 + (u.lastEval?.score ?? 50) / 100 + (u.relationships[sid] ?? 0) / 200);
  const raise = Math.max(0, Math.round(((o.salary - u.job.salary) * value) / 5000) * 5000);
  const nil = Math.max(0, Math.round(((pkg.nilPool - (u.job.nilCommit ?? 0)) * value * 0.8) / 25000) * 25000);
  o.counter = Math.max(o.counter ?? 0, raise);
  o.counterNil = nil;
  tk.log.push(`Current school: we'll add $${o.counter.toLocaleString()} a year${nil ? ` and $${nil.toLocaleString()} to your NIL fund` : ''} if you stay (applied if you decline).`);
  return { ok: true, msg: tk.log[tk.log.length - 1] };
}

/** Accepted: the perks and the NIL fund come with you. */
export function applyPackage(w: WorldState, o: JobOffer) {
  const pkg = pkgOf(w, o), u = userCoach(w), j = u.job; if (!j) return;
  j.nilCommit = pkg.nilPool; j.perks = [...pkg.perks]; j.incentives = pkg.incentives.map((i) => ({ ...i }));
  const pr = w.programs[o.schoolId], f = pr.finances;
  f.boosterPool = Math.max(f.boosterPool ?? 0, pkg.nilPool);
  if (pkg.perks.includes('facility')) pr.facilities = Math.min(99, pr.facilities + 4);
  if (pkg.perks.includes('staff')) f.staffPool = Math.round(f.staffPool * 1.2);
  if (pkg.perks.includes('recruit')) f.recruitingBudget = Math.round(f.recruitingBudget * 1.25);
  if (pkg.perks.includes('jet')) w.user.recruitHours += 2;
}

/** Declined with a counter from home: apply the NIL part too. */
export function applyRetention(w: WorldState, o: JobOffer) {
  const nil = o.counterNil, u = userCoach(w);
  if (!nil || !u.job) return;
  u.job.nilCommit = (u.job.nilCommit ?? 0) + nil;
  const f = w.programs[u.job.schoolId].finances; f.boosterPool = (f.boosterPool ?? 0) + nil;
}

/** Season end: pay incentives, and the NIL fund in the contract renews. */
export function contractSeasonEnd(w: WorldState) {
  const u = userCoach(w), j = u.job, sid = userSchool(w); if (!j || !sid) return;
  const f = w.programs[sid].finances;
  if (j.nilCommit) f.boosterPool = Math.max(f.boosterPool ?? 0, j.nilCommit);
  if (!j.incentives?.length) return;
  const rec = teamRecord(w, sid);
  const conf = w.postseason.confChamps[w.schools[sid].conference] === sid || (w.titles ?? []).some((t) => t.season === w.season && t.schoolId === sid && t.kind === 'conference');
  const playoff = (w.postseason.cfp?.seeds ?? []).includes(sid) || (w.postseason.fcs?.field ?? []).includes(sid);
  const title = w.postseason.cfp?.champion === sid || w.postseason.fcs?.champion === sid;
  const hit = j.incentives.filter((i) => (i.key === 'wins' && rec.w >= 9) || (i.key === 'conf' && conf) || (i.key === 'cfp' && playoff) || (i.key === 'title' && title));
  const total = hit.reduce((a, i) => a + i.amount, 0);
  if (!total) return;
  u.earnings = (u.earnings ?? 0) + total;
  sendInbox(w, 'Athletic Director', 'Contract incentives earned', `${hit.map((i) => `${i.label}: $${i.amount.toLocaleString()}`).join('\n')}\nTotal: $${total.toLocaleString()}.`, 'career');
}
