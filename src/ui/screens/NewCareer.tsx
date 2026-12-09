import { useEffect, useMemo, useState } from 'react';
import { DATA, createWorld, earnedStartOptions } from '../../sim/world';
import { startSeason } from '../../sim/season';
import type { WorldState } from '../../sim/types';
import { OFF_SCHEMES, DEF_SCHEMES } from '../../sim/engine/playbook';
import { listSaves, loadWorld, importWorld, type SaveMeta } from '../../store/db';
import { Shield } from '../components/common';
import { Stadium } from '../components/art';

export function NewCareer({ onStart, onLoad }: { onStart: (w: WorldState, id: string) => void; onLoad: (w: WorldState, id: string) => void }) {
  const [first, setFirst] = useState('Alex'), [last, setLast] = useState('Morgan'), [age, setAge] = useState(36), [home, setHome] = useState('NY');
  const [off, setOff] = useState('spread'), [def, setDef] = useState('425'), [bg, setBg] = useState<'offense' | 'defense' | 'recruiter' | 'teacher'>('defense');
  const [mode, setMode] = useState<'open' | 'earned'>('open'), [difficulty, setDiff] = useState<'relaxed' | 'normal' | 'hot-seat'>('normal');
  const [school, setSchool] = useState('cornell'), [role, setRole] = useState<'HC' | 'OC' | 'DC'>('DC');
  const [q, setQ] = useState(''), [sub, setSub] = useState<'all' | 'FBS' | 'FCS'>('all');
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [seed] = useState(() => Math.random().toString(36).slice(2, 10));
  const [building, setBuilding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const earned = useMemo(() => earnedStartOptions(seed, bg), [seed, bg]);
  const [earnedPick, setEarnedPick] = useState(0);
  useEffect(() => { listSaves().then(setSaves).catch(() => setSaves([])); }, []);
  const list = DATA.schools.filter((s) => (sub === 'all' || s.subdivision === sub) && (s.name + s.nickname + s.state + s.conference).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const start = () => {
    setBuilding(true);
    setTimeout(() => {
      const pick = mode === 'earned' ? earned[earnedPick] : { schoolId: school, role };
      const w = createWorld({ seed, mode, difficulty, coach: { first, last, age, homeState: home, offScheme: off, defScheme: def, background: bg }, schoolId: pick.schoolId, role: pick.role });
      startSeason(w);
      onStart(w, `career-${seed}`);
    }, 20);
  };
  const sel = DATA.schools.find((s) => s.id === school)!;
  return (
    <div className="newcareer">
      <div className="hero titlehero">
        <Stadium c1={sel.colors[0]} c2={sel.colors[1]} name={sel.name.toUpperCase()} seed={sel.name.length * 7} />
        <div className="over">
          <div><h1 className="wordmark">SIDELINE</h1><div className="wordmark-sub">College Football Career</div></div>
        </div>
      </div>
      <p className="muted" style={{ marginTop: 0, fontWeight: 600 }}>Every Division I program: {DATA.manifest.totals.FBS} FBS and {DATA.manifest.totals.FCS} FCS, on the {DATA.manifest.season} rules. Players and staff are generated.</p>
      {saves.length > 0 && <div className="card" style={{ marginBottom: 16 }}><h3>Continue a career</h3>
        {saves.slice(0, 6).map((s) => <div key={s.id} className="row" style={{ padding: '4px 0' }}><b>{s.name}</b><span className="muted">{s.school} · {s.role} · {s.season} · {new Date(s.updated).toLocaleString()} · {s.kind}</span><span className="grow" /><button className="small" onClick={() => loadWorld(s.id).then((w) => onLoad(w, s.id.split(':')[0])).catch((e) => setErr(String(e)))}>Load</button></div>)}

      </div>}
      <div className="row" style={{ marginBottom: 12 }}>{err && <div className="warnbox">{err}</div>}
        <label className="small" style={{ fontSize: 12 }}>Import file: <input type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const w = await importWorld(await f.text()); onLoad(w, `career-${w.seed}`); } catch (err) { setErr(String(err)); } }} /></label></div>
      <div className="grid2">
        <div className="card">
          <h3>Your coach</h3>
          <div className="row"><input aria-label="First name" value={first} onChange={(e) => setFirst(e.target.value)} /><input aria-label="Last name" value={last} onChange={(e) => setLast(e.target.value)} /></div>
          <div className="row" style={{ marginTop: 8 }}><label>Age <input type="number" min={26} max={65} value={age} onChange={(e) => setAge(+e.target.value)} style={{ width: 70 }} /></label>
            <label>Home state <input value={home} maxLength={2} onChange={(e) => setHome(e.target.value.toUpperCase())} style={{ width: 50 }} /></label></div>
          <div className="row" style={{ marginTop: 8 }}><label>Offense <select value={off} onChange={(e) => setOff(e.target.value)}>{Object.values(OFF_SCHEMES).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label>Defense <select value={def} onChange={(e) => setDef(e.target.value)}>{Object.values(DEF_SCHEMES).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
          <div style={{ marginTop: 8 }}>Background: <div className="tabs">{(['offense', 'defense', 'recruiter', 'teacher'] as const).map((b) => <button key={b} className={bg === b ? 'on' : ''} onClick={() => setBg(b)}>{b === 'offense' ? 'Offensive mind' : b === 'defense' ? 'Defensive mind' : b === 'recruiter' ? 'Recruiter' : 'Teacher/developer'}</button>)}</div>
            <p className="muted" style={{ fontSize: 12 }}>{bg === 'recruiter' ? '+Recruiting, slightly weaker tactics.' : bg === 'teacher' ? '+Teaching (player development), slightly weaker recruiting.' : '+Tactics.'} Skills improve with experience; nobody masters everything.</p></div>
          <div>Mode: <div className="tabs"><button className={mode === 'open' ? 'on' : ''} onClick={() => setMode('open')}>Open career</button><button className={mode === 'earned' ? 'on' : ''} onClick={() => setMode('earned')}>Earned career</button></div></div>
          <div>Job security: <div className="tabs">{(['relaxed', 'normal', 'hot-seat'] as const).map((d) => <button key={d} className={difficulty === d ? 'on' : ''} onClick={() => setDiff(d)}>{d}</button>)}</div>
            <p className="muted" style={{ fontSize: 12 }}>Affects how quickly poor evaluations cost you your job. It never fixes game results.</p></div>
        </div>
        {mode === 'open' ? <div className="card">
          <h3>Choose a program and role</h3>
          <div className="row"><input placeholder="Search schools, states, conferences…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
            <select value={sub} onChange={(e) => setSub(e.target.value as any)}><option value="all">All</option><option value="FBS">FBS</option><option value="FCS">FCS</option></select></div>
          <div className="schoolpick" style={{ marginTop: 8 }} role="listbox" aria-label="Schools">
            {list.map((s) => <div key={s.id} role="option" aria-selected={s.id === school} tabIndex={0} className={s.id === school ? 'on' : ''} onClick={() => setSchool(s.id)} onKeyDown={(e) => e.key === 'Enter' && setSchool(s.id)}>
              <Shield c1={s.colors[0]} c2={s.colors[1]} abbr={s.abbr} cls="sm" />
              <span>{s.name}</span><span className="muted" style={{ fontSize: 12 }}>{s.subdivision} · {DATA.conferences.find((c) => c.id === s.conference)?.short} · {s.state}</span></div>)}
          </div>
          <div className="picked"><Shield c1={sel.colors[0]} c2={sel.colors[1]} abbr={sel.abbr} cls="lg" /><div><b>{sel.name} {sel.nickname}</b><div className="muted" style={{ fontSize: 14 }}>{sel.subdivision} · {DATA.conferences.find((c) => c.id === sel.conference)?.name} · {sel.city}, {sel.state}</div>
            {sel.aid !== 'scholarship' && <div className="muted" style={{ fontSize: 13 }}>{sel.aid === 'need-based' ? 'Ivy League: no athletic scholarships; admissions and need-based aid are decided by the school.' : 'Non-scholarship program.'}</div>}</div></div>
          <div className="rolepick" style={{ marginTop: 10 }}>{(['DC', 'OC', 'HC'] as const).map((r) => <button key={r} className={role === r ? 'on' : ''} onClick={() => setRole(r)}>{r === 'DC' ? 'Defensive coordinator' : r === 'OC' ? 'Offensive coordinator' : 'Head coach'}</button>)}</div>
        </div> : <div className="card">
          <h3>Plausible starting opportunities</h3>
          {earned.map((o, i) => { const s = DATA.schools.find((x) => x.id === o.schoolId)!; return <div key={i} className={`row card`} style={{ marginBottom: 8, borderColor: earnedPick === i ? 'var(--pylon)' : undefined, background: earnedPick === i ? '#fff4d6' : undefined, cursor: 'pointer' }} onClick={() => setEarnedPick(i)}><b>{o.role} — {s.name}</b><span className="muted">{s.subdivision}, {DATA.conferences.find((c) => c.id === s.conference)?.short}</span><div className="muted" style={{ fontSize: 12, width: '100%' }}>{o.why}</div></div>; })}
        </div>}
      </div>
      <div className="row" style={{ marginTop: 16 }}><button className="go" style={{ fontSize: 20, padding: '10px 26px' }} onClick={start} disabled={building}>{building ? 'Building the national world…' : 'Start career'}</button><span className="muted" style={{ fontSize: 12 }}>Seed {seed} · Saves are stored in this browser (IndexedDB); export from Saves & Settings to back up.</span></div>
    </div>
  );
}
