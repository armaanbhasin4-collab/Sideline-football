import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { setPractice, unitAuthority } from '../../sim/actions';
import { EMPHASES } from '../../sim/practice';
import type { PracticePlan } from '../../sim/types';
import { Bar } from '../components/common';

const ALLOC: { k: keyof PracticePlan['alloc']; label: string; tip: string }[] = [
  { k: 'install', label: 'Install', tip: 'Learn more scheme concepts; too much at once dilutes familiarity' },
  { k: 'position', label: 'Position drills', tip: 'Player development' },
  { k: 'conditioning', label: 'Conditioning', tip: 'Late-game stamina; adds fatigue now' },
  { k: 'film', label: 'Film / scouting', tip: 'Opponent preparation' },
  { k: 'situational', label: 'Situational', tip: 'Opponent preparation and situational execution' },
  { k: 'recovery', label: 'Recovery', tip: 'Reduces fatigue and injury risk' },
];

export function PracticeScreen() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w);
  const [unit, setUnit] = useState<'offense' | 'defense'>(() => (sid && unitAuthority(w, 'offense') && !unitAuthority(w, 'defense') ? 'offense' : 'defense'));
  const [plan, setPlan] = useState<PracticePlan | null>(() => (sid ? JSON.parse(JSON.stringify(w.programs[sid].practice[unit])) : null));
  const [shownUnit, setShownUnit] = useState(unit);
  if (!sid || !plan) return <div><h2>Practice</h2><p className="muted">You are not currently employed.</p></div>;
  const pr = w.programs[sid];
  const mine = unitAuthority(w, unit);
  if (shownUnit !== unit) { setShownUnit(unit); setPlan(JSON.parse(JSON.stringify(pr.practice[unit]))); }
  const prep = pr.prep[unit];
  const total = Object.values(plan.alloc).reduce((a, b) => a + b, 0);
  const save = () => { const r = setPractice(w, unit, plan); toast(r.msg, r.ok); bump(); };
  return (
    <div>
      <h2>Practice</h2>
      <div className="tabs">{(['offense', 'defense'] as const).map((u) => <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}{unitAuthority(w, u) ? '' : ' 🔒'}</button>)}
        <label className="row" style={{ marginLeft: 'auto', fontSize: 13 }}><input type="checkbox" checked={w.user.autoPractice} onChange={(e) => { w.user.autoPractice = e.target.checked; bump(); }} /> Let my staff plan practice automatically</label></div>
      {!mine && <div className="warnbox" style={{ marginBottom: 10 }}>Read-only: {unit} practice is run by the {unit === 'offense' ? 'offensive' : 'defensive'} coordinator. You can see their plan and results.</div>}
      <div className="grid2">
        <div className="card">
          <h3>Weekly plan (resolves Thursday)</h3>
          <div className="slider"><span>Intensity</span><input type="range" min={1} max={5} value={plan.intensity} disabled={!mine} onChange={(e) => setPlan({ ...plan, intensity: +e.target.value })} /><span>{plan.intensity}</span></div>
          <p className="muted" style={{ fontSize: 12, margin: '2px 0 10px' }}>Higher intensity = faster development and prep, more fatigue and injury exposure.</p>
          {ALLOC.map((a) => <div key={a.k} className="slider" title={a.tip}><span>{a.label}</span><input type="range" min={0} max={60} value={plan.alloc[a.k]} disabled={!mine} onChange={(e) => setPlan({ ...plan, alloc: { ...plan.alloc, [a.k]: +e.target.value } })} /><span>{total ? Math.round((plan.alloc[a.k] / total) * 100) : 0}%</span></div>)}
          <h3 style={{ marginTop: 12 }}>Emphasis (up to 3)</h3>
          <div className="row">{EMPHASES[unit].map((e) => { const on = plan.emphasis.includes(e.id); return <button key={e.id} className={on ? 'primary small' : 'small'} disabled={!mine || (!on && plan.emphasis.length >= 3)} title={e.desc} onClick={() => setPlan({ ...plan, emphasis: on ? plan.emphasis.filter((x) => x !== e.id) : [...plan.emphasis, e.id] })}>{e.name}</button>; })}</div>
          {mine && <div className="row" style={{ marginTop: 12 }}><button className="primary" onClick={save}>Save plan</button><span className="muted" style={{ fontSize: 12 }}>Allocations are normalized to 100%.</span></div>}
        </div>
        <div className="card">
          <h3>Unit status</h3>
          <div className="slider"><span>Opponent prep</span><Bar v={prep.prep} /><span>{Math.round(prep.prep)}</span></div>
          <div className="slider"><span>Scheme familiarity</span><Bar v={prep.familiarity} /><span>{Math.round(prep.familiarity)}</span></div>
          <div className="slider"><span>Concepts installed</span><Bar v={prep.installed} max={30} /><span>{Math.round(prep.installed)}</span></div>
          <h3 style={{ marginTop: 12 }}>Latest practice report</h3>
          {prep.reports.length === 0 ? <p className="muted">No sessions yet this week.</p> : <ul style={{ paddingLeft: 18, fontSize: 13, margin: 0 }}>{prep.reports.slice(-10).map((r, i) => <li key={i}>{r}</li>)}</ul>}
        </div>
      </div>
    </div>
  );
}
