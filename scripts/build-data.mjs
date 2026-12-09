// Merges verified raw season files into the bundled dataset and writes a validation manifest.
// Usage: npm run build-data
import fs from 'node:fs';
const fbs = JSON.parse(fs.readFileSync('data/raw/fbs2026.json', 'utf8'));
const fcs = JSON.parse(fs.readFileSync('data/raw/fcs2026.json', 'utf8'));
const problems = [];
const conferences = [];
const schools = [];
for (const [src, sub] of [[fbs, 'FBS'], [fcs, 'FCS']]) {
  const remap = (id) => (id === 'ind' ? `ind-${sub.toLowerCase()}` : id);
  for (const c of src.conferences) conferences.push({ ...c, id: remap(c.id), subdivision: sub, name: c.id === 'ind' ? `${sub} Independents` : c.name });
  for (const s of src.schools) {
    schools.push({ ...s, subdivision: sub, conference: remap(s.conference), aid: s.aid ?? 'scholarship', rivals: s.rivals ?? [] });
  }
}
// validation
const ids = new Set(), abbrs = new Map();
for (const s of schools) {
  if (ids.has(s.id)) problems.push(`duplicate id ${s.id}`);
  ids.add(s.id);
  if (abbrs.has(s.abbr)) { const fixed = s.abbr.slice(0, 3) + s.state[0]; problems.push(`abbr ${s.abbr} duplicated (${abbrs.get(s.abbr)} / ${s.id}); renamed ${s.id} to ${fixed}`); s.abbr = fixed; }
  abbrs.set(s.abbr, s.id);
  if (!conferences.find((c) => c.id === s.conference)) problems.push(`unknown conference ${s.conference} for ${s.id}`);
  for (const c of s.colors) if (!/^#[0-9a-fA-F]{6}$/.test(c)) problems.push(`bad color ${c} for ${s.id}`);
}
for (const s of schools) {
  const missing = s.rivals.filter((r) => !ids.has(r));
  if (missing.length) { problems.push(`rival ids not in dataset for ${s.id}: ${missing.join(', ')} (dropped)`); s.rivals = s.rivals.filter((r) => ids.has(r)); }
}
const ivy = schools.filter((s) => s.conference === 'ivy').map((s) => s.id).sort();
const ivyExpected = ['brown', 'columbia', 'cornell', 'dartmouth', 'harvard', 'penn', 'princeton', 'yale'];
if (JSON.stringify(ivy) !== JSON.stringify(ivyExpected)) problems.push(`Ivy mismatch: ${ivy.join(',')}`);
const counts = Object.fromEntries(conferences.map((c) => [c.id, schools.filter((s) => s.conference === c.id).length]));
const manifest = {
  season: 2026, builtOn: new Date().toISOString().slice(0, 10), dataVersion: 'schools-2026.1',
  totals: { FBS: schools.filter((s) => s.subdivision === 'FBS').length, FCS: schools.filter((s) => s.subdivision === 'FCS').length },
  counts, problems,
  sources: [...fbs.sources.map((s) => ({ ...s, file: 'fbs2026.json' })), ...fcs.sources.map((s) => ({ ...s, file: 'fcs2026.json' }))],
  notes: [
    'Conference memberships checked via web-search summaries of official/conference sources on 2026-12-08; Wikipedia/ESPN pages were not directly reachable from the build environment.',
    'prestige/academic, colors, stadium capacities, coordinates and rivals are approximate or simulation estimates.',
  ],
};
fs.writeFileSync('src/data/schools2026.json', JSON.stringify({ manifest, conferences, schools }));
console.log(JSON.stringify(manifest.totals), 'problems:', problems.length);
for (const p of problems) console.log(' -', p);
