// Commissioner tools: edit any school's identity and create user-made expansion programs.
// Edits copy the school record (the bundled dataset is never mutated). Conference moves and
// expansion programs take effect at the next rollover, so the current schedule stays valid.
import type { SchoolInfo, WorldState, Subdivision } from './types';
import type { Rng } from './rng';
import { initProgram, placeUser, userSchool } from './world';
import { realignment } from './realign';
import { addNews, sendInbox } from './news';

export interface ExpansionSpec {
  id: string; name: string; nickname: string; abbr: string; city: string; state: string;
  conference: string; colors: [string, string]; stadium: string; capacity: number;
  prestige: number; rivals: string[]; created: number; joins: number; coachIt?: boolean;
}
declare module './types' { interface WorldState { expansion?: ExpansionSpec[] } }

export const MAX_CONF = 18;
export type SchoolEdit = Partial<Pick<SchoolInfo, 'name' | 'fullName' | 'nickname' | 'abbr' | 'city' | 'state' | 'colors' | 'stadium' | 'capacity'>>;
export interface ProgramEdit { prestige?: number; facilities?: number; fanSupport?: number; academics?: number }

const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
const HEX = /^#[0-9a-f]{6}$/i;

export const confMembers = (w: WorldState, conf: string) => Object.values(w.schools).filter((s) => s.conference === conf).length
  + (w.expansion ?? []).filter((e) => e.conference === conf).length
  + realignment(w).pending.filter((m) => m.to === conf).length - realignment(w).pending.filter((m) => m.from === conf).length;

/** Edit a school's identity (copy-on-write) and, optionally, its program dials. Returns an error message or null. */
export function editSchool(w: WorldState, id: string, edit: SchoolEdit, prog: ProgramEdit = {}): string | null {
  const s = w.schools[id], pr = w.programs[id];
  if (!s || !pr) return 'Unknown school';
  const next: SchoolInfo = { ...s };
  for (const k of ['name', 'fullName', 'nickname', 'city', 'stadium'] as const) {
    const v = edit[k]; if (v === undefined) continue;
    const t = v.trim().slice(0, 48); if (!t) return `${k} can't be empty`; next[k] = t;
  }
  if (edit.abbr !== undefined) { const a = edit.abbr.trim().toUpperCase().slice(0, 5); if (a.length < 2) return 'Abbreviation needs 2–5 letters'; next.abbr = a; }
  if (edit.state !== undefined) { const st = edit.state.trim().toUpperCase(); if (!/^[A-Z]{2}$/.test(st)) return 'State must be a 2-letter code'; next.state = st; }
  if (edit.colors) { if (!edit.colors.every((c) => HEX.test(c))) return 'Colors must be #RRGGBB'; next.colors = [edit.colors[0], edit.colors[1]]; }
  if (edit.capacity !== undefined) next.capacity = clampN(edit.capacity, 1000, 115000);
  w.schools[id] = next;
  if (prog.prestige !== undefined) pr.prestige = clampN(prog.prestige, 5, 99);
  if (prog.facilities !== undefined) pr.facilities = clampN(prog.facilities, 10, 99);
  if (prog.fanSupport !== undefined) pr.fanSupport = clampN(prog.fanSupport, 10, 99);
  if (prog.academics !== undefined) pr.academics = clampN(prog.academics, 10, 99);
  return null;
}

/** Queue a conference move for next season (any direction, including FBS ↔ FCS). */
export function moveConference(w: WorldState, id: string, to: string): string | null {
  const s = w.schools[id], c = w.conferences[to];
  if (!s || !c) return 'Unknown school or conference';
  const ra = realignment(w);
  ra.pending = ra.pending.filter((m) => !(m.schoolId === id && m.kind === 'custom'));
  if (to === s.conference) return null; // cancels a queued move
  if (ra.pending.some((m) => m.schoolId === id)) return `${s.name} already has a move announced`;
  if (!to.startsWith('ind') && confMembers(w, to) >= MAX_CONF) return `The ${c.short} is full (${MAX_CONF} teams)`;
  ra.pending.push({ schoolId: id, from: s.conference, to, fromSub: s.subdivision, toSub: c.subdivision, announced: w.season, effective: w.season + 1, kind: 'custom' });
  addNews(w, 'realignment', `${s.name} will join the ${c.name} in ${w.season + 1}.`, [id], []);
  return null;
}

export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

/** Register a new program. It is built (roster, staff, finances) at the next rollover and plays from next season. */
export function createExpansion(w: WorldState, spec: Omit<ExpansionSpec, 'id' | 'created' | 'joins'>): { id?: string; error?: string } {
  const name = spec.name.trim(), nick = spec.nickname.trim();
  if (!name || !nick) return { error: 'Name and nickname are required' };
  const base = 'x-' + slug(name);
  if (base === 'x-') return { error: 'Name needs letters or numbers' };
  let id = base, n = 2;
  while (w.schools[id] || (w.expansion ?? []).some((e) => e.id === id)) id = `${base}-${n++}`;
  const c = w.conferences[spec.conference];
  if (!c) return { error: 'Pick a conference' };
  if (!spec.conference.startsWith('ind') && confMembers(w, spec.conference) >= MAX_CONF) return { error: `The ${c.short} is full (${MAX_CONF} teams)` };
  const abbr = spec.abbr.trim().toUpperCase().slice(0, 5);
  if (abbr.length < 2) return { error: 'Abbreviation needs 2–5 letters' };
  if (!/^[A-Z]{2}$/.test(spec.state.trim().toUpperCase())) return { error: 'State must be a 2-letter code' };
  if (!spec.colors.every((x) => HEX.test(x))) return { error: 'Colors must be #RRGGBB' };
  const e: ExpansionSpec = {
    ...spec, id, name: name.slice(0, 40), nickname: nick.slice(0, 30), abbr, state: spec.state.trim().toUpperCase(),
    city: spec.city.trim() || name, stadium: spec.stadium.trim() || `${name} Stadium`,
    capacity: clampN(spec.capacity, 3000, 110000), prestige: clampN(spec.prestige, 5, 90),
    rivals: spec.rivals.filter((r) => w.schools[r]).slice(0, 3), created: w.season, joins: w.season + 1,
  };
  (w.expansion ??= []).push(e);
  addNews(w, 'realignment', `Expansion: the ${e.name} ${e.nickname} will begin play in the ${c.name} in ${e.joins}.`, [], []);
  return { id };
}

export function cancelExpansion(w: WorldState, id: string) { w.expansion = (w.expansion ?? []).filter((e) => e.id !== id); }

/** Where a new school sits on the map: the average of existing schools in its state, else its conference. */
function locate(w: WorldState, state: string, conf: string): [number, number] {
  const pick = (f: (s: SchoolInfo) => boolean) => { const l = Object.values(w.schools).filter(f); return l.length ? [l.reduce((a, s) => a + s.lat, 0) / l.length, l.reduce((a, s) => a + s.lon, 0) / l.length] as [number, number] : null; };
  return pick((s) => s.state === state) ?? pick((s) => s.conference === conf) ?? [38, -95];
}

/** Called at rollover (inside the rng and pid context), before next season's schedule is made. */
export function materializeExpansion(w: WorldState, rng: Rng) {
  const next = w.season + 1;
  const due = (w.expansion ?? []).filter((e) => e.joins <= next && !w.schools[e.id]);
  for (const e of due) {
    const conf = w.conferences[e.conference];
    const [lat, lon] = locate(w, e.state, e.conference);
    const s: SchoolInfo = {
      id: e.id, name: e.name, fullName: e.name, nickname: e.nickname, abbr: e.abbr, city: e.city, state: e.state, lat, lon,
      subdivision: conf.subdivision as Subdivision, conference: e.conference, colors: e.colors, stadium: e.stadium, capacity: e.capacity,
      rivals: [...e.rivals], aid: 'scholarship', prestige: e.prestige, academic: 60, confidence: 'low', notes: `User-created expansion program (${e.created}).`,
    };
    w.schools[e.id] = s;
    for (const r of e.rivals) { const o = w.schools[r]; if (o && !o.rivals.includes(e.id)) w.schools[r] = { ...o, rivals: [...o.rivals, e.id] }; }
    const pr = initProgram(w, rng, s);
    pr.elo = 1400 + e.prestige * 2;
    for (const cid of [pr.staff.HC, pr.staff.OC, pr.staff.DC, pr.staff.ST, ...pr.staff.assistants]) { const c = cid ? w.coaches[cid] : null; if (c?.job) c.job.startSeason = next; }
    const hc = pr.staff.HC ? w.coaches[pr.staff.HC] : null;
    if (hc) hc.history = hc.history.filter((h) => !h.note?.startsWith('Pre-2026'));
    addNews(w, 'realignment', `The ${e.name} ${e.nickname} take the field for the first time in ${next}, joining the ${conf.name}.`, [e.id], []);
    if (e.coachIt) {
      placeUser(w, e.id, 'HC');
      sendInbox(w, 'Athletic Director', `Welcome, founding head coach`, `The ${e.name} ${e.nickname} are yours to build. The first roster was assembled from transfers and walk-ons; recruiting starts now.`, 'career');
    } else if (userSchool(w) && e.rivals.includes(userSchool(w)!)) {
      sendInbox(w, 'Athletic Director', `A new rival: ${e.name}`, `The expansion ${e.nickname} have named us as a rival. Expect them on the schedule.`, 'career');
    }
  }
}
