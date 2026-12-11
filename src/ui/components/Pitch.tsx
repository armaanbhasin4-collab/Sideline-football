// Recruiting pitch UI: school report card, phone-call pitch, official-visit planner, in-home visit.
import { useState } from 'react';
import { useW } from '../state';
import { userSchool, userCoach } from '../../sim/world';
import { contact, scheduleVisit, homeVisit, portalPitch, portalOffer } from '../../sim/actions';
import { portalTotal } from '../../sim/portal';
import { ovr } from '../../sim/players';
import { dateLabel } from '../../data/ruleset2026';
import { CATS, reportCard, known, impLabel, priorities, canCall, ACTIVITIES, VISIT_BASE_HOURS, VISIT_MAX_ACTS, HOME_GUESTS, nextHomeGame, visited, letter, catScore, type Cat, type Target } from '../../sim/pitch';
import { rulesetFor } from '../../sim/season';
import type { Prospect } from '../../sim/types';
import { Logo } from './common';

const gcls = (g: string) => (g === '—' ? 'gn' : g.startsWith('A') ? 'ga' : g.startsWith('B') ? 'gb' : g.startsWith('C') ? 'gc' : 'gd');
export const Grade = ({ g }: { g: string }) => <span className={`lg ${gcls(g)}`}>{g}</span>;
const rcls = (p: Prospect, k: Cat) => { const i = priorities(p).indexOf(k); return i < 0 ? 'i0' : i < 2 ? 'i3' : i < 4 ? 'i2' : 'i1'; };

/** The program's report card in all 15 categories (player-specific ones shown as typical). */
export function ReportCard() {
  const { w } = useW();
  const sid = userSchool(w)!;
  const rc = reportCard(w, sid);
  return <div className="card"><h3>Our pitch: {w.schools[sid].name} report card</h3>
    <p className="muted small">What recruits hear about you. Playing time, distance from home and scheme fit depend on the player; they show on each prospect's Pitch tab.</p>
    <div className="reportcard">{rc.map((c) => <div key={c.key} className="rc-cell"><Grade g={['pt', 'home', 'scheme'].includes(c.key) ? '—' : c.g} /><span>{c.label}</span></div>)}</div></div>;
}

export function ProspectPitch({ p, act }: { p: Prospect; act: (r: { ok: boolean; msg: string }) => void }) {
  const { w } = useW();
  const sid = userSchool(w)!;
  const [tab, setTab] = useState<'pitch' | 'visit' | 'home' | 'log'>('pitch');
  const [topics, setTopics] = useState<Cat[]>([]);
  const [acts, setActs] = useState<string[]>([]);
  const [guest, setGuest] = useState('solo');
  const [focus, setFocus] = useState<Cat[]>([]);
  const kn = known(w, p.id), top5 = priorities(p);
  const rivals = Object.entries(p.interest).filter(([s]) => s !== sid).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s]) => s);
  const rc = reportCard(w, sid, p);
  const left = w.user.recruitHours - w.user.weeklyHoursUsed;
  const toggle = <T,>(arr: T[], set: (v: T[]) => void, v: T, max: number) => set(arr.includes(v) ? arr.filter((x) => x !== v) : arr.length >= max ? [...arr.slice(1), v] : [...arr, v]);
  const v = visited(w, p.id);
  const visitDone = p.visits.some((x) => x.schoolId === sid);
  const visitsLeft = rulesetFor(w).recruiting.officialVisitsPerProspect - p.visits.length;
  const hg = nextHomeGame(w);
  const vHours = VISIT_BASE_HOURS + ACTIVITIES.filter((a) => acts.includes(a.key)).reduce((a, x) => a + x.hours, 0);
  const g = (k: Cat) => letter(catScore(w, sid, k, p));
  const log = (w.user.pitchLog ?? {})[p.id] ?? [];
  return <div className="pitch">
    <div className="seg">{(['pitch', 'visit', 'home', 'log'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'pitch' ? 'Phone pitch' : t === 'visit' ? 'Official visit' : t === 'home' ? 'Home visit' : `Log (${log.length})`}</button>)}</div>
    <div className="top5"><span className="eyebrow">His top 5</span>{top5.map((k, i) => <span key={k} className={`t5 ${kn.has(k) ? 'on' : ''}`}><b>#{i + 1}</b>{kn.has(k) ? <><Grade g={g(k)} /> {CATS.find((c) => c.key === k)!.short}</> : '?'}</span>)}</div>
    {tab === 'pitch' && <>
      <p className="muted small">Pick up to two topics. A strong grade in something he cares about moves him; pitching a weak grade on something he cares about can backfire. Each topic wears thin the more you repeat it. You learn what he cares about as you talk.</p>
      <table className="pitchtable"><thead><tr><th>Category</th><th>Us</th>{rivals.map((r) => <th key={r}><Logo id={r} sm /></th>)}<th>His priority</th></tr></thead>
        <tbody>{rc.map((c) => { const on = topics.includes(c.key); return <tr key={c.key} className={on ? 'on' : ''} onClick={() => toggle(topics, setTopics, c.key, 2)}>
          <td><input type="checkbox" readOnly checked={on} /> {c.label}</td><td><Grade g={c.g} /></td>{rivals.map((r) => <td key={r}><Grade g={letter(catScore(w, r, c.key, p))} /></td>)}
          <td>{kn.has(c.key) ? <span className={`imp ${rcls(p, c.key)}`}>{impLabel(p, c.key)}</span> : <span className="muted">?</span>}</td></tr>; })}</tbody></table>
      <div className="row" style={{ marginTop: 8 }}><button className="primary" disabled={!topics.length || !canCall(w, p.id) || left < 1} onClick={() => { act(contact(w, p.id, topics)); setTopics([]); }}>Call him (1h){topics.length ? `: ${topics.map((t) => CATS.find((c) => c.key === t)!.short).join(' + ')}` : ''}</button>
        <span className="muted small">{!canCall(w, p.id) ? 'Already called this week.' : `${left}h left this week`}</span></div>
    </>}
    {tab === 'visit' && (visitDone ? <div className="okbox">Official visit done{v?.visit ? `: ${ACTIVITIES.filter((a) => v.visit!.includes(a.key)).map((a) => a.label.toLowerCase()).join(', ')}` : ''}.</div> : visitsLeft <= 0 ? <p className="warnbox">He has used all {rulesetFor(w).recruiting.officialVisitsPerProspect} official visits.</p> : <>
      <p className="muted small">Plan his weekend on campus: up to {VISIT_MAX_ACTS} stops. Each stop sells its categories harder than a phone call. {hg ? <>Home game this week vs {w.schools[hg.awayId].name}: the game-day pass is available.</> : 'No home game this week, so no game-day pass.'}</p>
      <div className="itin">{ACTIVITIES.map((a) => { const on = acts.includes(a.key), dis = !!a.needsHomeGame && !hg; return <button key={a.key} disabled={dis} className={`itin-item ${on ? 'on' : ''}`} onClick={() => toggle(acts, setActs, a.key, VISIT_MAX_ACTS)}>
        <b>{a.label}</b><span>{a.cats.map((k) => <span key={k} className="itin-cat"><Grade g={g(k)} /> {CATS.find((c) => c.key === k)!.short}{kn.has(k) ? <em className={`imp ${rcls(p, k)}`}>{impLabel(p, k)}</em> : null}</span>)}</span><i>{a.hours}h</i></button>; })}</div>
      <div className="row" style={{ marginTop: 8 }}><button className="primary" disabled={!acts.length || vHours > left} onClick={() => { act(scheduleVisit(w, p.id, acts)); setActs([]); }}>Host the visit ({vHours}h)</button><span className="muted small">{left}h left this week · {visitsLeft} official visit{visitsLeft === 1 ? '' : 's'} left for him</span></div>
    </>)}
    {tab === 'home' && (v?.home ? <div className="okbox">You've been in his home.</div> : <>
      <p className="muted small">Sit down with {p.first} and his family in {p.hometown}. Families weigh academics, coach stability and distance from home more than players do. Once per recruit, 4 hours.</p>
      <span className="eyebrow">Who comes with you</span>
      <div className="seg" style={{ marginBottom: 8, flexWrap: 'wrap' }}>{HOME_GUESTS.filter((x) => !(x.notHC && userCoach(w).job?.role === 'HC')).map((x) => <button key={x.key} className={guest === x.key ? 'on' : ''} onClick={() => setGuest(x.key)}>{x.label}</button>)}</div>
      <span className="eyebrow">Kitchen-table talking points (pick 2)</span>
      <div className="chips">{CATS.map((c) => <button key={c.key} className={`chip ${focus.includes(c.key) ? 'on' : ''}`} onClick={() => toggle(focus, setFocus, c.key, 2)}><Grade g={g(c.key)} /> {c.short}{['academic', 'stability', 'home'].includes(c.key) && <em> family</em>}</button>)}</div>
      <div className="row" style={{ marginTop: 8 }}><button className="primary" disabled={!focus.length || left < 4} onClick={() => act(homeVisit(w, p.id, guest, focus))}>Visit his home (4h)</button><span className="muted small">{left}h left this week</span></div>
    </>)}
    {tab === 'log' && (log.length ? <ol className="pitchlog">{[...log].reverse().map((e, i) => <li key={i}><b>{e.kind}</b> <span className={e.total >= 0 ? 'good' : 'bad'}>{e.total >= 0 ? '+' : ''}{e.total}</span><ul>{e.lines.map((l, j) => <li key={j}>{l}</li>)}</ul></li>)}</ol> : <p className="muted">No conversations yet.</p>)}
  </div>;
}

/** Transfer portal: his Top 5 (then Top 3), his priorities, and a weekly pitch call. */
export function PortalPitch({ pid, act }: { pid: string; act: (r: { ok: boolean; msg: string }) => void }) {
  const { w, openPlayer } = useW();
  const sid = userSchool(w)!;
  const pl = w.players[pid];
  const [topics, setTopics] = useState<Cat[]>([]);
  if (!pl) return null;
  const t: Target = { id: pl.id, pos: pl.pos, state: pl.state, r: pl.r, stars: pl.stars };
  const kn = known(w, pid), top5 = priorities(t);
  const list = pl.portalList ?? [];
  const tot = (s: string) => portalTotal(w, pl, s) ?? 0;
  const max = Math.max(1, ...list.map(tot), tot(sid));
  const left = w.user.recruitHours - w.user.weeklyHoursUsed;
  return <div className="card">
    <div className="row"><h3 style={{ margin: 0 }}><a onClick={() => openPlayer(pid)}>{pl.first} {pl.last}</a></h3><span className="muted">{pl.pos} · {ovr(pl)} OVR · from {w.schools[pl.schoolId!]?.name}</span></div>
    <p className="muted small">Decides around {pl.portalDecide ? dateLabel(pl.portalDecide) : '—'}. He narrows to a Top 3 about four days before.</p>
    <h3>His Top {list.length}</h3>
    {list.map((s) => <div key={s} className="slider"><span><Logo id={s} sm /> {w.schools[s].abbr}</span><div className="bar"><i style={{ width: `${(tot(s) / max) * 100}%`, background: s === sid ? 'var(--turf)' : '#94a3b8' }} /></div><span /></div>)}
    {!list.includes(sid) && (list.length <= 3 ? <p className="warnbox">He's down to his final three. You missed the window on this one.</p> : <button className="small primary" onClick={() => act(portalOffer(w, pid))}>Offer him a spot</button>)}
    <div className="top5" style={{ marginTop: 10 }}><span className="eyebrow">His top 5</span>{top5.map((k, i) => <span key={k} className={`t5 ${kn.has(k) ? 'on' : ''}`}><b>#{i + 1}</b>{kn.has(k) ? <><Grade g={letter(catScore(w, sid, k, t))} /> {CATS.find((c) => c.key === k)!.short}</> : '?'}</span>)}</div>
    <table className="pitchtable"><thead><tr><th>Category</th><th>Us</th>{list.filter((s) => s !== sid).slice(0, 2).map((r) => <th key={r}><Logo id={r} sm /></th>)}<th>His priority</th></tr></thead>
      <tbody>{CATS.map((c) => { const on = topics.includes(c.key); return <tr key={c.key} className={on ? 'on' : ''} onClick={() => setTopics(on ? topics.filter((x) => x !== c.key) : topics.length >= 2 ? [topics[1], c.key] : [...topics, c.key])}>
        <td><input type="checkbox" readOnly checked={on} /> {c.label}</td><td><Grade g={letter(catScore(w, sid, c.key, t))} /></td>{list.filter((s) => s !== sid).slice(0, 2).map((r) => <td key={r}><Grade g={letter(catScore(w, r, c.key, t))} /></td>)}
        <td>{kn.has(c.key) ? <span className="imp i2">{impLabel(t, c.key)}</span> : <span className="muted">?</span>}</td></tr>; })}</tbody></table>
    <div className="row" style={{ marginTop: 8 }}><button className="primary" disabled={!topics.length || !canCall(w, pid) || left < 1} onClick={() => { act(portalPitch(w, pid, topics)); setTopics([]); }}>Call him (1h)</button><span className="muted small">{!canCall(w, pid) ? 'Already called this week.' : `${left}h left this week`}</span></div>
  </div>;
}
