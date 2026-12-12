import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { setScheme, setPlaycalling, unitAuthority } from '../../sim/actions';
import { OFF_SCHEMES, DEF_SCHEMES, CONCEPTS, FORMATIONS, COVERAGES, FRONTS } from '../../sim/engine/playbook';
import { buildCtx, schemeFit } from '../../sim/engine/context';
import { userCoach } from '../../sim/world';
import { GameplanCard } from '../components/Media';

export function SchemeScreen() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w);
  const [unit, setUnit] = useState<'offense' | 'defense'>(() => (unitAuthority(w, 'offense') && !unitAuthority(w, 'defense') ? 'offense' : 'defense'));
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!sid) return <div><h2>Scheme</h2><p className="muted">You are not currently employed.</p></div>;
  const pr = w.programs[sid];
  const mine = unitAuthority(w, unit);
  const cur = unit === 'offense' ? pr.offScheme : pr.defScheme;
  const schemes = unit === 'offense' ? Object.values(OFF_SCHEMES) : Object.values(DEF_SCHEMES);
  const fits: Record<string, number> = {};
  for (const s of schemes) { const ctx = buildCtx(w, sid, true); if (unit === 'offense') ctx.offScheme = s.id; else ctx.defScheme = s.id; fits[s.id] = schemeFit(ctx, unit); }
  const c = userCoach(w);
  return (
    <div>
      <h2>Scheme & playbook</h2>
      <div className="tabs">{(['offense', 'defense'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}{unitAuthority(w, u) ? '' : ' 🔒'}</button>)}</div>
      {c.job?.role === 'HC' && <div className="card" style={{ marginBottom: 14 }}><h3>Play-calling (head coach)</h3>
        <div className="row"><label><input type="checkbox" checked={w.user.callOffense} onChange={(e) => { const r = setPlaycalling(w, e.target.checked, w.user.callDefense); toast(r.msg, r.ok); bump(); }} /> I call the offense</label>
          <label><input type="checkbox" checked={w.user.callDefense} onChange={(e) => { const r = setPlaycalling(w, w.user.callOffense, e.target.checked); toast(r.msg, r.ok); bump(); }} /> I call the defense</label>
          <span className="muted" style={{ fontSize: 12 }}>Units you don't call are run by your coordinators (AI). You always make 4th-down, PAT and timeout decisions.</span></div></div>}
      <div style={{ marginBottom: 14 }}><GameplanCard /></div>
      {!mine && <div className="warnbox" style={{ marginBottom: 10 }}>Read-only: the {unit} scheme belongs to the {unit === 'offense' ? 'offensive' : 'defensive'} coordinator.</div>}
      <div className="grid2">
        {schemes.map((s) => <div key={s.id} className="card" style={{ borderColor: s.id === cur ? '#2563eb' : undefined }}>
          <div className="row"><h3 style={{ margin: 0 }}>{s.name}</h3>{s.id === cur && <span className="pill blue">current</span>}<span className="grow" /><span className={`pill ${fits[s.id] > 0.55 ? 'good' : fits[s.id] < 0.45 ? 'bad' : ''}`}>roster fit {Math.round(fits[s.id] * 100)}</span></div>
          <p style={{ fontSize: 13 }}>{s.desc}</p>
          {'concepts' in s ? <div className="muted" style={{ fontSize: 12 }}><b>Concepts:</b> {s.concepts.map((x) => CONCEPTS[x]?.name ?? x).join(', ')}<br /><b>Formations:</b> {s.formations.map((x) => FORMATIONS[x]?.name ?? x).join(', ')}</div>
            : <div className="muted" style={{ fontSize: 12 }}><b>Fronts:</b> {(s as any).fronts.map((x: string) => (FRONTS as any)[x]?.name ?? x).join(', ')}<br /><b>Coverages:</b> {(s as any).coverages.map((x: string) => (COVERAGES as any)[x]?.name ?? x).join(', ')}</div>}
          {mine && s.id !== cur && <div style={{ marginTop: 8 }}>{confirm === s.id ? <div className="row"><span className="warnbox">Switching resets installation and cuts familiarity. Confirm?</span><button className="primary small" onClick={() => { const r = setScheme(w, unit, s.id); toast(r.msg, r.ok); setConfirm(null); bump(); }}>Switch</button><button className="small" onClick={() => setConfirm(null)}>Cancel</button></div> : <button className="small" onClick={() => setConfirm(s.id)}>Switch to this scheme</button>}</div>}
        </div>)}
      </div>
    </div>
  );
}
