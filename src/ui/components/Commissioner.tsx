import { useState } from 'react';
import { useW } from '../state';
import { Shield, SchoolLink } from './common';
import { editSchool, moveConference, createExpansion, cancelExpansion, confMembers, MAX_CONF } from '../../sim/custom';
import { realignment } from '../../sim/realign';
import { userSchool } from '../../sim/world';
import { setRival, rivalry } from '../../sim/venue';

const confOptions = (w: ReturnType<typeof useW>['w']) => Object.values(w.conferences).sort((a, b) => (a.subdivision === b.subdivision ? a.name.localeCompare(b.name) : a.subdivision === 'FBS' ? -1 : 1));

/** Edit any school's identity, program dials and conference. */
export function TeamEditor({ initial }: { initial?: string }) {
  const { w, toast, bump } = useW();
  const [id, setId] = useState(initial ?? userSchool(w) ?? Object.keys(w.schools)[0]);
  const s = w.schools[id], pr = w.programs[id];
  const [f, setF] = useState(() => ({ ...s, c1: s.colors[0], c2: s.colors[1], prestige: pr.prestige, facilities: pr.facilities, fanSupport: pr.fanSupport, academics: pr.academics }));
  const pick = (nid: string) => { const ns = w.schools[nid], np = w.programs[nid]; setId(nid); setF({ ...ns, c1: ns.colors[0], c2: ns.colors[1], prestige: np.prestige, facilities: np.facilities, fanSupport: np.fanSupport, academics: np.academics }); };
  const pending = realignment(w).pending.find((m) => m.schoolId === id);
  const [to, setTo] = useState(pending?.to ?? s.conference);
  const save = () => {
    const err = editSchool(w, id, { name: f.name, fullName: f.fullName, nickname: f.nickname, abbr: f.abbr, city: f.city, state: f.state, stadium: f.stadium, capacity: Number(f.capacity), colors: [f.c1, f.c2] },
      { prestige: Number(f.prestige), facilities: Number(f.facilities), fanSupport: Number(f.fanSupport), academics: Number(f.academics) });
    if (err) return toast(err, false);
    if (to !== (pending?.to ?? s.conference)) { const e2 = moveConference(w, id, to); if (e2) return toast(e2, false); }
    toast(`${f.name} updated`, true); bump();
  };
  const txt = (k: 'name' | 'fullName' | 'nickname' | 'abbr' | 'city' | 'state' | 'stadium', label: string, width = 180) =>
    <label className="fld">{label}<input value={f[k]} style={{ width }} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  const num = (k: 'prestige' | 'facilities' | 'fanSupport' | 'academics', label: string) =>
    <label className="fld">{label} <b className="num">{f[k]}</b><input type="range" min={5} max={99} value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /></label>;
  return <div className="card">
    <h3>Team editor</h3>
    <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
      <select value={id} onChange={(e) => pick(e.target.value)}>{Object.values(w.schools).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <Shield c1={f.c1} c2={f.c2} abbr={(f.abbr || '?').toUpperCase().slice(0, 5)} cls="lg" />
      <div><b>{f.name} {f.nickname}</b><div className="muted" style={{ fontSize: 12 }}>{f.stadium} · {Number(f.capacity).toLocaleString()} · {f.city}, {f.state}</div></div>
    </div>
    <div className="editgrid">
      {txt('name', 'Short name')}{txt('fullName', 'Full name', 240)}{txt('nickname', 'Nickname')}{txt('abbr', 'Abbr', 70)}
      {txt('city', 'City')}{txt('state', 'State', 50)}{txt('stadium', 'Stadium', 240)}
      <label className="fld">Capacity<input type="number" value={f.capacity} style={{ width: 100 }} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></label>
      <label className="fld">Primary<input type="color" value={f.c1} onChange={(e) => setF({ ...f, c1: e.target.value })} /></label>
      <label className="fld">Secondary<input type="color" value={f.c2} onChange={(e) => setF({ ...f, c2: e.target.value })} /></label>
    </div>
    <div className="editgrid">{num('prestige', 'Prestige')}{num('facilities', 'Facilities')}{num('fanSupport', 'Fan support')}{num('academics', 'Academics')}</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
      <label className="fld">Conference (from {w.season + 1})<select value={to} onChange={(e) => setTo(e.target.value)}>{confOptions(w).map((c) => <option key={c.id} value={c.id}>{c.subdivision} · {c.name}{c.id === s.conference ? ' (current)' : ''}</option>)}</select></label>
      {pending && <span className="pill warn">Joins the {w.conferences[pending.to].short} in {pending.effective}</span>}
      <button className="primary" onClick={save}>Save changes</button>
    </div>
    <div className="rivaledit"><span className="eyebrow">Rivals</span>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{s.rivals.filter((r) => w.schools[r]).map((r) => { const rv = rivalry(w, id, r); return <span key={r} className="pill rivalry">🔥 {w.schools[r].name} · {rv.label} · upset +{Math.round(rv.upset * 100)}% <button className="link" title="Remove" onClick={() => { setRival(w, id, r, false); bump(); }}>✕</button></span>; })}
        {!s.rivals.length && <span className="muted small">None yet.</span>}
        <select value="" onChange={(e) => { if (!e.target.value) return; const err = setRival(w, id, e.target.value, true); if (err) toast(err, false); else { toast(`${s.name} and ${w.schools[e.target.value].name} are now rivals`, true); bump(); } }}>
          <option value="">+ Add a rival…</option>{Object.values(w.schools).filter((x) => x.id !== id && !s.rivals.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <p className="muted small">Rivalry games get louder crowds and a flame tag on the schedule, and the underdog plays above itself: the upset factor grows with how heated it is (mutual rivals, same conference, recent close games).</p></div>
    <p className="muted" style={{ fontSize: 12 }}>Name, colors and stadium change right away. A conference move (up or down a level) takes effect next season so this year's schedule stays intact. Changes stay in this career only.</p>
  </div>;
}

/** Create a brand-new program that starts play next season. */
export function ExpansionForm() {
  const { w, toast, bump } = useW();
  const blank = { name: '', nickname: '', abbr: '', city: '', state: '', conference: 'ind-fbs', c1: '#1d4ed8', c2: '#f59e0b', stadium: '', capacity: 30000, prestige: 35, rival: '', coachIt: false };
  const [f, setF] = useState(blank);
  const list = w.expansion ?? [];
  const create = () => {
    const r = createExpansion(w, { name: f.name, nickname: f.nickname, abbr: f.abbr, city: f.city, state: f.state, conference: f.conference, colors: [f.c1, f.c2], stadium: f.stadium, capacity: Number(f.capacity), prestige: Number(f.prestige), rivals: f.rival ? [f.rival] : [], coachIt: f.coachIt });
    if (r.error) return toast(r.error, false);
    toast(`${f.name} ${f.nickname} will begin play in ${w.season + 1}`, true); setF(blank); bump();
  };
  const t = (k: 'name' | 'nickname' | 'abbr' | 'city' | 'state' | 'stadium', label: string, ph: string, width = 170) =>
    <label className="fld">{label}<input placeholder={ph} value={f[k]} style={{ width }} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return <div className="card">
    <h3>Create an expansion team</h3>
    <div className="row" style={{ gap: 10 }}><Shield c1={f.c1} c2={f.c2} abbr={(f.abbr || 'NEW').toUpperCase().slice(0, 5)} cls="lg" /><div><b>{f.name || 'New program'} {f.nickname}</b><div className="muted" style={{ fontSize: 12 }}>Begins play in {w.season + 1} · a full roster and staff are built at the offseason rollover</div></div></div>
    <div className="editgrid">
      {t('name', 'School name', 'e.g. Gulf Coast')}{t('nickname', 'Nickname', 'e.g. Herons')}{t('abbr', 'Abbr', 'GCU', 70)}
      {t('city', 'City', 'Mobile')}{t('state', 'State', 'AL', 50)}{t('stadium', 'Stadium', 'Harbor Field', 200)}
      <label className="fld">Capacity<input type="number" value={f.capacity} style={{ width: 100 }} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></label>
      <label className="fld">Primary<input type="color" value={f.c1} onChange={(e) => setF({ ...f, c1: e.target.value })} /></label>
      <label className="fld">Secondary<input type="color" value={f.c2} onChange={(e) => setF({ ...f, c2: e.target.value })} /></label>
      <label className="fld">Starting prestige <b className="num">{f.prestige}</b><input type="range" min={5} max={90} value={f.prestige} onChange={(e) => setF({ ...f, prestige: Number(e.target.value) })} /></label>
      <label className="fld">Conference<select value={f.conference} onChange={(e) => setF({ ...f, conference: e.target.value })}>{confOptions(w).map((c) => { const n = confMembers(w, c.id), full = !c.id.startsWith('ind') && n >= MAX_CONF; return <option key={c.id} value={c.id} disabled={full}>{c.subdivision} · {c.name} ({n}{full ? ', full' : ''})</option>; })}</select></label>
      <label className="fld">Rival<select value={f.rival} onChange={(e) => setF({ ...f, rival: e.target.value })}><option value="">None</option>{Object.values(w.schools).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="fld row" style={{ gap: 6 }}><input type="checkbox" checked={f.coachIt} onChange={(e) => setF({ ...f, coachIt: e.target.checked })} /> Become its first head coach (leaves your current job at rollover)</label>
    </div>
    <button className="primary" onClick={create}>Found program</button>
    {list.length > 0 && <><h4 style={{ marginTop: 12 }}>Expansion programs</h4>
      {list.map((e) => <div key={e.id} className="row" style={{ gap: 8, padding: '4px 0', borderBottom: '1px solid #f1f5f9' }}>
        <Shield c1={e.colors[0]} c2={e.colors[1]} abbr={e.abbr} cls="sm" />
        {w.schools[e.id] ? <SchoolLink id={e.id} /> : <b>{e.name} {e.nickname}</b>}
        <span className="muted" style={{ fontSize: 12 }}>{w.conferences[e.conference]?.short} · {w.schools[e.id] ? `playing since ${e.joins}` : `joins ${e.joins}`}{e.coachIt && !w.schools[e.id] ? ' · you coach' : ''}</span>
        {!w.schools[e.id] && <button className="small ghost" onClick={() => { cancelExpansion(w, e.id); bump(); }}>Cancel</button>}
      </div>)}</>}
  </div>;
}

export function Commissioner({ initial }: { initial?: string }) {
  const { w } = useW();
  return <div className="grid2"><TeamEditor initial={initial && w.schools[initial] ? initial : undefined} /><ExpansionForm /></div>;
}
