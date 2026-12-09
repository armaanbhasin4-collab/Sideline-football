// Schemes, formations, concepts and defensive calls. Different schemes contain different concepts
// with different personnel demands — not renamed copies of one bonus table.
import type { DefCall, OffCategory, Pos, RatingKey } from '../types';

export interface Formation { id: string; name: string; rb: number; te: number; wr: number; runMod: number; passMod: number; shotgun: boolean }
export const FORMATIONS: Record<string, Formation> = {
  gun11: { id: 'gun11', name: 'Shotgun 11', rb: 1, te: 1, wr: 3, runMod: 0, passMod: 1, shotgun: true },
  pistol11: { id: 'pistol11', name: 'Pistol 11', rb: 1, te: 1, wr: 3, runMod: 1, passMod: 0, shotgun: true },
  empty10: { id: 'empty10', name: 'Empty 10', rb: 1, te: 0, wr: 4, runMod: -4, passMod: 2, shotgun: true },
  spread10: { id: 'spread10', name: 'Spread 10', rb: 1, te: 0, wr: 4, runMod: -1, passMod: 2, shotgun: true },
  single12: { id: 'single12', name: 'Singleback 12', rb: 1, te: 2, wr: 2, runMod: 1, passMod: 0, shotgun: false },
  iform21: { id: 'iform21', name: 'I-Form 21', rb: 2, te: 1, wr: 2, runMod: 2, passMod: -1, shotgun: false },
  heavy13: { id: 'heavy13', name: 'Heavy 13', rb: 1, te: 3, wr: 1, runMod: 3, passMod: -2, shotgun: false },
  flexbone: { id: 'flexbone', name: 'Flexbone', rb: 3, te: 0, wr: 2, runMod: 3, passMod: -2, shotgun: false },
};

export interface Concept {
  id: string; name: string; cat: OffCategory; formations: string[];
  /** situational modifiers in "yards-equivalent" units */
  vsBlitz: number; vsMan: number; vsZone: number; vsRunEmph: number; vsPassEmph: number; vsContain: number; vsDeepShell: number;
  keys: RatingKey[]; // which offensive ratings matter most
  depth: number;     // typical air yards (pass) / 0 for runs
  install: number;   // installation cost
}
const C = (id: string, name: string, cat: OffCategory, formations: string[], m: Partial<Concept>): Concept => ({
  id, name, cat, formations, vsBlitz: 0, vsMan: 0, vsZone: 0, vsRunEmph: 0, vsPassEmph: 0, vsContain: 0, vsDeepShell: 0, keys: [], depth: 0, install: 3, ...m,
});

export const CONCEPTS: Record<string, Concept> = Object.fromEntries([
  // runs
  C('inside_zone', 'Inside Zone', 'inside_run', ['gun11', 'pistol11', 'single12', 'spread10'], { keys: ['rbk', 'car', 'agi'], vsPassEmph: 1.5, vsRunEmph: -1.5, install: 2 }),
  C('duo', 'Duo', 'inside_run', ['single12', 'iform21', 'heavy13', 'pistol11'], { keys: ['rbk', 'str', 'car'], vsPassEmph: 1.8, vsRunEmph: -1.2, vsBlitz: -0.5, install: 3 }),
  C('power', 'Power O', 'inside_run', ['iform21', 'heavy13', 'single12'], { keys: ['rbk', 'str', 'car'], vsPassEmph: 2, vsRunEmph: -1, vsBlitz: -1, install: 3 }),
  C('counter', 'Counter GT', 'inside_run', ['iform21', 'single12', 'pistol11', 'heavy13'], { keys: ['rbk', 'agi', 'car'], vsBlitz: 1, vsRunEmph: -1.2, vsPassEmph: 1.5, install: 4 }),
  C('draw', 'QB/RB Draw', 'inside_run', ['gun11', 'empty10', 'spread10'], { keys: ['agi', 'car', 'pbk'], vsPassEmph: 3, vsBlitz: 1.5, vsRunEmph: -3, install: 2 }),
  C('outside_zone', 'Outside Zone', 'outside_run', ['gun11', 'pistol11', 'single12', 'iform21'], { keys: ['spd', 'agi', 'rbk'], vsContain: -2, vsPassEmph: 1.5, vsRunEmph: -1, install: 3 }),
  C('toss', 'Toss Sweep', 'outside_run', ['iform21', 'single12', 'heavy13'], { keys: ['spd', 'rbk'], vsContain: -2.5, vsBlitz: 1, vsRunEmph: -1, install: 2 }),
  C('jet', 'Jet Sweep', 'outside_run', ['gun11', 'spread10', 'flexbone'], { keys: ['spd', 'agi'], vsContain: -3, vsMan: 1.5, vsRunEmph: 0, install: 3 }),
  C('zone_read', 'Zone Read', 'option', ['gun11', 'pistol11', 'spread10'], { keys: ['spd', 'iq', 'car'], vsContain: -3, vsBlitz: 1, vsRunEmph: -0.5, install: 4 }),
  C('rpo_glance', 'RPO Glance', 'option', ['gun11', 'pistol11', 'spread10'], { keys: ['iq', 'tha', 'rte'], vsRunEmph: 2.5, vsPassEmph: -1.5, vsMan: 0.5, install: 5 }),
  C('triple', 'Triple Option', 'option', ['flexbone'], { keys: ['spd', 'iq', 'car'], vsContain: -2, vsRunEmph: -0.5, vsBlitz: 1.5, vsPassEmph: 2.5, install: 6 }),
  C('midline', 'Midline Option', 'option', ['flexbone', 'pistol11'], { keys: ['str', 'iq', 'car'], vsRunEmph: -1, vsPassEmph: 2, install: 5 }),
  // quick
  C('slant_flat', 'Slant-Flat', 'quick_pass', ['gun11', 'spread10', 'empty10', 'single12'], { keys: ['tha', 'rte', 'cth'], depth: 5, vsBlitz: 2, vsZone: 0.5, vsMan: 0.5, install: 2 }),
  C('stick', 'Stick', 'quick_pass', ['gun11', 'single12', 'spread10', 'iform21'], { keys: ['tha', 'cth', 'iq'], depth: 5, vsZone: 1.5, vsMan: -0.5, install: 2 }),
  C('hitch', 'Quick Hitch', 'quick_pass', ['gun11', 'spread10', 'empty10'], { keys: ['tha', 'cth'], depth: 6, vsZone: 1, vsDeepShell: 1.5, install: 1 }),
  C('mesh', 'Mesh', 'quick_pass', ['gun11', 'spread10', 'empty10'], { keys: ['tha', 'rte', 'agi'], depth: 5, vsMan: 2.5, vsZone: 0, vsBlitz: 1, install: 4 }),
  // intermediate
  C('dagger', 'Dagger', 'mid_pass', ['gun11', 'spread10', 'empty10'], { keys: ['tha', 'rte', 'thp'], depth: 16, vsZone: 1.5, vsBlitz: -2, vsDeepShell: -0.5, install: 4 }),
  C('flood', 'Flood', 'mid_pass', ['gun11', 'single12', 'pistol11'], { keys: ['tha', 'rte', 'iq'], depth: 12, vsZone: 2, vsMan: -1, vsBlitz: -1, install: 3 }),
  C('y_cross', 'Y-Cross', 'mid_pass', ['gun11', 'spread10', 'single12'], { keys: ['tha', 'rte', 'cth'], depth: 14, vsMan: 1.5, vsZone: 1, vsBlitz: -2, install: 4 }),
  C('levels', 'Levels', 'mid_pass', ['gun11', 'empty10', 'spread10'], { keys: ['tha', 'iq', 'rte'], depth: 11, vsZone: 2, vsBlitz: -1, install: 3 }),
  C('curl_flat', 'Curl-Flat', 'mid_pass', ['single12', 'iform21', 'gun11'], { keys: ['tha', 'cth'], depth: 10, vsZone: 1, vsDeepShell: 1, install: 2 }),
  // deep
  C('four_verts', 'Four Verticals', 'deep_pass', ['gun11', 'spread10', 'empty10'], { keys: ['thp', 'spd', 'tha'], depth: 28, vsZone: 0.5, vsDeepShell: -3, vsBlitz: -2.5, vsMan: 1, install: 3 }),
  C('post_wheel', 'Post-Wheel', 'deep_pass', ['gun11', 'pistol11', 'single12'], { keys: ['thp', 'spd', 'rte'], depth: 24, vsMan: 2, vsDeepShell: -2, vsBlitz: -2, install: 4 }),
  C('go_fade', 'Go / Back-Shoulder Fade', 'deep_pass', ['gun11', 'spread10', 'iform21'], { keys: ['thp', 'cth', 'spd'], depth: 25, vsMan: 1.5, vsZone: -1, vsDeepShell: -2.5, install: 2 }),
  C('shot_post', 'Max-Pro Post', 'deep_pass', ['iform21', 'single12', 'heavy13'], { keys: ['thp', 'pbk', 'spd'], depth: 30, vsBlitz: 0.5, vsDeepShell: -2, vsRunEmph: 1, install: 3 }),
  // screens
  C('rb_screen', 'RB Screen', 'screen', ['gun11', 'single12', 'pistol11'], { keys: ['agi', 'cth', 'rbk'], depth: -2, vsBlitz: 3.5, vsPassEmph: 0, vsRunEmph: 0.5, vsZone: -1, install: 3 }),
  C('bubble', 'Bubble / Tunnel Screen', 'screen', ['gun11', 'spread10', 'empty10'], { keys: ['spd', 'agi', 'rbk'], depth: -1, vsBlitz: 2, vsMan: 1, vsContain: -1.5, install: 2 }),
  C('te_screen', 'TE Screen', 'screen', ['single12', 'heavy13', 'iform21'], { keys: ['cth', 'str', 'rbk'], depth: 0, vsBlitz: 3, vsPassEmph: 0.5, install: 3 }),
  // play action
  C('pa_boot', 'PA Bootleg', 'play_action', ['single12', 'iform21', 'pistol11', 'heavy13'], { keys: ['tha', 'spd', 'iq'], depth: 12, vsRunEmph: 3.5, vsContain: -2.5, vsBlitz: -1.5, install: 4 }),
  C('pa_shot', 'PA Deep Shot', 'play_action', ['iform21', 'single12', 'pistol11', 'flexbone'], { keys: ['thp', 'spd', 'pbk'], depth: 26, vsRunEmph: 4, vsDeepShell: -2, vsBlitz: -2, install: 4 }),
  C('rpo_bubble', 'PA Seam / RPO', 'play_action', ['gun11', 'pistol11'], { keys: ['iq', 'tha', 'cth'], depth: 15, vsRunEmph: 3, vsZone: 0.5, vsBlitz: -1, install: 5 }),
].map((c) => [c.id, c]));

export interface OffScheme {
  id: string; name: string; desc: string; concepts: string[]; formations: string[];
  weights: Record<OffCategory, number>; tempo: number; // 0..1 hurry preference
  personnel: Partial<Record<Pos, RatingKey[]>>; // what the scheme demands from each position group
}
const W = (ir: number, or: number, op: number, qp: number, mp: number, dp: number, sc: number, pa: number): Record<OffCategory, number> =>
  ({ inside_run: ir, outside_run: or, option: op, quick_pass: qp, mid_pass: mp, deep_pass: dp, screen: sc, play_action: pa });

export const OFF_SCHEMES: Record<string, OffScheme> = {
  spread: { id: 'spread', name: 'Spread RPO', desc: 'Shotgun spacing, zone read and RPO conflict; needs a mobile, decisive QB and quick WRs.',
    concepts: ['inside_zone', 'draw', 'outside_zone', 'jet', 'zone_read', 'rpo_glance', 'slant_flat', 'stick', 'mesh', 'dagger', 'y_cross', 'four_verts', 'go_fade', 'bubble', 'rb_screen', 'rpo_bubble'],
    formations: ['gun11', 'spread10', 'pistol11', 'empty10'], weights: W(15, 8, 14, 16, 14, 8, 10, 15), tempo: 0.6,
    personnel: { QB: ['spd', 'iq', 'tha'], WR: ['spd', 'rte'], RB: ['agi', 'cth'], OL: ['rbk', 'pbk', 'agi'] } },
  pro: { id: 'pro', name: 'Pro-Style', desc: 'Under-center and gun mix, play action off a downhill run game; needs a pocket QB, TE and physical OL.',
    concepts: ['inside_zone', 'duo', 'power', 'outside_zone', 'toss', 'stick', 'curl_flat', 'flood', 'y_cross', 'dagger', 'post_wheel', 'shot_post', 'rb_screen', 'te_screen', 'pa_boot', 'pa_shot'],
    formations: ['single12', 'iform21', 'gun11', 'heavy13'], weights: W(20, 10, 0, 13, 17, 9, 7, 16), tempo: 0.25,
    personnel: { QB: ['tha', 'iq', 'thp'], TE: ['cth', 'rbk'], OL: ['rbk', 'pbk', 'str'], RB: ['car', 'str'] } },
  airraid: { id: 'airraid', name: 'Air Raid', desc: 'Four-wide passing with mesh, stick and verticals; demands an accurate QB, deep WR room and pass protection.',
    concepts: ['inside_zone', 'draw', 'slant_flat', 'stick', 'hitch', 'mesh', 'dagger', 'y_cross', 'levels', 'four_verts', 'go_fade', 'bubble', 'rb_screen'],
    formations: ['spread10', 'empty10', 'gun11'], weights: W(12, 3, 0, 24, 22, 15, 14, 0), tempo: 0.75,
    personnel: { QB: ['tha', 'iq', 'thp'], WR: ['rte', 'cth', 'spd'], OL: ['pbk'] } },
  power: { id: 'power', name: 'Power Run', desc: 'Gap schemes, heavy personnel and play action; needs a strong OL, TEs and a durable back.',
    concepts: ['duo', 'power', 'counter', 'toss', 'inside_zone', 'stick', 'curl_flat', 'flood', 'shot_post', 'te_screen', 'pa_boot', 'pa_shot'],
    formations: ['iform21', 'heavy13', 'single12'], weights: W(34, 12, 0, 8, 12, 6, 6, 22), tempo: 0.1,
    personnel: { OL: ['rbk', 'str'], RB: ['car', 'str'], TE: ['rbk'], QB: ['iq'] } },
  option: { id: 'option', name: 'Flexbone Option', desc: 'Triple and midline option with constraint passes; needs disciplined QB decision-making and speed in the backfield.',
    concepts: ['triple', 'midline', 'counter', 'jet', 'toss', 'pa_shot', 'curl_flat', 'go_fade', 'pa_boot'],
    formations: ['flexbone', 'pistol11'], weights: W(18, 14, 38, 3, 6, 4, 0, 17), tempo: 0.2,
    personnel: { QB: ['iq', 'spd', 'car'], RB: ['spd', 'car'], OL: ['rbk', 'agi'] } },
  multiple: { id: 'multiple', name: 'Multiple', desc: 'Broad menu across personnel groupings; flexible but costs more installation time to master.',
    concepts: ['inside_zone', 'duo', 'power', 'counter', 'outside_zone', 'zone_read', 'rpo_glance', 'slant_flat', 'stick', 'mesh', 'flood', 'dagger', 'y_cross', 'post_wheel', 'four_verts', 'rb_screen', 'bubble', 'pa_boot', 'pa_shot'],
    formations: ['gun11', 'single12', 'iform21', 'pistol11', 'spread10'], weights: W(18, 10, 7, 15, 16, 9, 9, 16), tempo: 0.4,
    personnel: { QB: ['tha', 'iq'], OL: ['rbk', 'pbk'], WR: ['rte'], TE: ['cth', 'rbk'] } },
};

export interface DefScheme { id: string; name: string; desc: string; fronts: string[]; coverages: string[]; blitzRate: number; personnel: Partial<Record<Pos, RatingKey[]>> }
export const DEF_SCHEMES: Record<string, DefScheme> = {
  '43': { id: '43', name: '4-3 Over', desc: 'Four-man fronts, gap-sound run defense; needs a disruptive DL and rangy LBs.', fronts: ['43', 'nickel', 'goal'], coverages: ['c3', 'c1', 'c2', 'c4'], blitzRate: 0.22, personnel: { DL: ['prs', 'rsd'], LB: ['rsd', 'tak', 'spd'] } },
  '34': { id: '34', name: '3-4 Odd', desc: 'Two-gap nose and edge OLBs who rush and drop; needs a big nose and versatile linebackers.', fronts: ['34', 'nickel', 'goal'], coverages: ['c3', 'c1', 'c4', 'c2'], blitzRate: 0.3, personnel: { DL: ['str', 'rsd'], LB: ['prs', 'cov', 'tak'] } },
  '425': { id: '425', name: '4-2-5 Nickel', desc: 'Built for spread offenses — five DBs, quarters and pattern-match; needs athletic safeties.', fronts: ['nickel', 'dime', '43'], coverages: ['c4', 'c3', 'c1', 'c2', 'c6'], blitzRate: 0.25, personnel: { S: ['cov', 'tak', 'spd'], CB: ['cov', 'spd'], DL: ['prs'] } },
  '335': { id: '335', name: '3-3-5 Stack', desc: 'Movement and disguise, frequent simulated pressure; needs speed over size.', fronts: ['335', 'dime', 'nickel'], coverages: ['c3', 'c1', 'c0', 'c4'], blitzRate: 0.4, personnel: { LB: ['spd', 'prs'], S: ['spd', 'tak'], DL: ['agi'] } },
  multiple: { id: 'multiple', name: 'Multiple / Hybrid', desc: 'Matchup-based front and coverage menu; strong with veteran, high-IQ defenders, slower to install.', fronts: ['43', '34', 'nickel', 'dime', 'goal'], coverages: ['c1', 'c2', 'c3', 'c4', 'c6', 'c0'], blitzRate: 0.28, personnel: { LB: ['iq', 'cov'], S: ['iq', 'cov'] } },
};

export const FRONTS: Record<string, { name: string; run: number; pass: number; box: number }> = {
  '43': { name: '4-3', run: 1, pass: 0, box: 7 }, '34': { name: '3-4', run: 0.5, pass: 0.5, box: 7 },
  nickel: { name: 'Nickel 4-2-5', run: -0.5, pass: 1, box: 6 }, dime: { name: 'Dime 4-1-6', run: -2, pass: 2, box: 5 },
  '335': { name: '3-3-5', run: -0.5, pass: 1, box: 6 }, goal: { name: 'Goal Line 6-2', run: 3, pass: -3, box: 8 },
};
export const COVERAGES: Record<string, { name: string; man: boolean; deep: number; under: number }> = {
  c0: { name: 'Cover 0', man: true, deep: 0, under: 1 }, c1: { name: 'Cover 1', man: true, deep: 1, under: 0.5 },
  c2: { name: 'Cover 2', man: false, deep: 2, under: 1 }, c3: { name: 'Cover 3', man: false, deep: 3, under: 0.5 },
  c4: { name: 'Quarters', man: false, deep: 4, under: 0 }, c6: { name: 'Cover 6', man: false, deep: 3, under: 0.5 },
};

export interface DefPreset { id: string; name: string; call: DefCall; desc: string }
export const DEF_PRESETS: DefPreset[] = [
  { id: 'base', name: 'Base Balanced', desc: 'Sound front, Cover 3', call: { front: 'base', coverage: 'c3', pressure: 'none', emphasis: 'balanced', contain: false } },
  { id: 'runstop', name: 'Run Stop', desc: 'Load the box, run fits', call: { front: 'base', coverage: 'c1', pressure: 'lb', emphasis: 'run', contain: false } },
  { id: 'contain', name: 'Edge Contain', desc: 'Set the edge vs outside runs/option', call: { front: 'base', coverage: 'c3', pressure: 'none', emphasis: 'run', contain: true } },
  { id: 'zone', name: 'Cover 2 Zone', desc: 'Keep it in front, rally', call: { front: 'nickel', coverage: 'c2', pressure: 'none', emphasis: 'pass', contain: false } },
  { id: 'quarters', name: 'Quarters', desc: 'Two-high, take away verticals', call: { front: 'nickel', coverage: 'c4', pressure: 'none', emphasis: 'balanced', contain: false } },
  { id: 'manblitz', name: 'Man Blitz', desc: 'Cover 1 with LB pressure', call: { front: 'base', coverage: 'c1', pressure: 'lb', emphasis: 'pass', contain: false } },
  { id: 'zero', name: 'Zero Blitz', desc: 'All-out pressure, no help', call: { front: 'nickel', coverage: 'c0', pressure: 'zero', emphasis: 'pass', contain: false } },
  { id: 'prevent', name: 'Prevent', desc: 'Dime, deep drop', call: { front: 'dime', coverage: 'c4', pressure: 'none', emphasis: 'pass', contain: true } },
  { id: 'goal', name: 'Goal Line', desc: 'Heavy front near the goal', call: { front: 'goal', coverage: 'c0', pressure: 'lb', emphasis: 'run', contain: false } },
];

export const BASIC_OFF: { cat: OffCategory; name: string; desc: string }[] = [
  { cat: 'inside_run', name: 'Inside Run', desc: 'Between the tackles' },
  { cat: 'outside_run', name: 'Outside Run', desc: 'Stretch/sweep to the edge' },
  { cat: 'option', name: 'Option / RPO', desc: 'Read a defender' },
  { cat: 'quick_pass', name: 'Quick Pass', desc: 'Out fast, beats pressure' },
  { cat: 'mid_pass', name: 'Intermediate Pass', desc: '10–18 yard concepts' },
  { cat: 'deep_pass', name: 'Deep Pass', desc: 'Shot downfield' },
  { cat: 'screen', name: 'Screen', desc: 'Punish the rush' },
  { cat: 'play_action', name: 'Play Action', desc: 'Sell run, throw' },
];

/** Resolve a scheme-specific concept for a basic category call. */
export function conceptFor(scheme: string, cat: OffCategory, pick: (arr: string[]) => string): string {
  const s = OFF_SCHEMES[scheme] ?? OFF_SCHEMES.multiple;
  const list = s.concepts.filter((c) => CONCEPTS[c].cat === cat);
  if (list.length) return pick(list);
  // scheme lacks this category: fall back to the nearest basic concept (unfamiliar, so penalized later)
  const any = Object.values(CONCEPTS).filter((c) => c.cat === cat).map((c) => c.id);
  return pick(any);
}
export function formationFor(scheme: string, concept: string, pick: (arr: string[]) => string): string {
  const s = OFF_SCHEMES[scheme] ?? OFF_SCHEMES.multiple;
  const c = CONCEPTS[concept];
  const ok = c.formations.filter((f) => s.formations.includes(f));
  return pick(ok.length ? ok : c.formations);
}
export function resolveFront(defScheme: string, front: string): string {
  if (front !== 'base') return front;
  return (DEF_SCHEMES[defScheme] ?? DEF_SCHEMES['43']).fronts[0];
}
