import { useEffect, useMemo, useState } from 'react';
import { DATA, createWorld, earnedStartOptions, userCoach } from '../../sim/world';
import { startSeason } from '../../sim/season';
import { fastForward, legends, becomeChildOf, legacyStart, type Legend } from '../../sim/legacy';
import { Rng, seedRng } from '../../sim/rng';
import { firstName, lastName } from '../../sim/names';
import type { WorldState } from '../../sim/types';
import { OFF_SCHEMES, DEF_SCHEMES } from '../../sim/engine/playbook';
import { listSaves, loadWorld, importWorld, type SaveMeta } from '../../store/db';
import { Shield } from '../components/common';
import { Stadium } from '../components/art';
import { SportPicker, SportStart, type AnySport } from '../../sports/ui/SportStart';
import type { SportWorld } from '../../sports/types';

export function NewCareer({ onStart, onLoad }: { onStart: (w: WorldState | SportWorld, id: string) => void; onLoad: (w: WorldState, id: string) => void }) {
  const [first, setFirst] = useState('Alex'), [last, setLast] = useState('Morgan'), [age, setAge] = useState(36), [home, setHome] = useState('NY');
  const [off, setOff] = useState('spread'), [def, setDef] = useState('425'), [bg, setBg] = useState<'offense' | 'defense' | 'recruiter' | 'teacher'>('defense');
  const [mode, setMode] = useState<'open' | 'earned'>('open'), [difficulty, setDiff] = useState<'relaxed' | 'normal' | 'hot-seat'>('normal');
  const [school, setSchool] = useState('cornell'), [role, setRole] = useState<'HC' | 'OC' | 'DC'>('DC');
  const [q, setQ] = useState(''), [sub, setSub] = useState<'all' | 'FBS' | 'FCS'>('all');
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [seed] = useState(() => Math.random().toString(36).slice(2, 10));
  const [building, setBuilding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [future, setFuture] = useState(false), [years, setYears] = useState(25), [legacy, setLegacy] = useState(true);
  const [ff, setFf] = useState<{ w: WorldState; season: number; done: number; heads: string[]; finished: boolean } | null>(null);
  const earned = useMemo(() => earnedStartOptions(seed, bg), [seed, bg]);
  const [earnedPick, setEarnedPick] = useState(0);
  const [sport, setSport] = useState<AnySport>('football');
  useEffect(() => { listSaves().then(setSaves).catch(() => setSaves([])); }, []);
  const list = DATA.schools.filter((s) => (sub === 'all' || s.subdivision === sub) && (s.name + s.nickname + s.state + s.conference).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const randomize = () => {
    const r = new Rng(seedRng(Math.random().toString(36)));
    setFirst(firstName(r)); setLast(lastName(r)); setAge(r.int(29, 52));
    const sch = r.pick(DATA.schools); setSchool(sch.id); setHome(r.chance(0.6) ? sch.state : r.pick(DATA.schools).state);
    setRole(r.pick(['HC', 'OC', 'DC'] as const)); setOff(r.pick(Object.keys(OFF_SCHEMES))); setDef(r.pick(Object.keys(DEF_SCHEMES)));
    setBg(r.pick(['offense', 'defense', 'recruiter', 'teacher'] as const)); setMode('open');
    if (future) setYears(r.int(20, 30));
  };
  const start = () => {
    setBuilding(true);
    setTimeout(() => {
      const pick = mode === 'earned' && !future ? earned[earnedPick] : { schoolId: school, role };
      const w = createWorld({ seed, mode: future ? 'open' : mode, difficulty, coach: { first, last, age, homeState: home, offScheme: off, defScheme: def, background: bg }, schoolId: pick.schoolId, role: pick.role });
      startSeason(w);
      if (!future) { onStart(w, `career-${seed}`); return; }
      // simulate the decades in slices so the page stays responsive and shows the headlines
      const it = fastForward(w, years);
      const heads: string[] = [];
      const tick = () => {
        const t0 = performance.now();
        let res = it.next();
        while (!res.done && performance.now() - t0 < 120) res = it.next();
        for (const n of w.news.slice(0, 40)) if ((n.kind === 'champion' || n.kind === 'realignment' || (n.kind === 'awards' && n.text.includes('Heisman Trophy with'))) && !heads.includes(n.text)) heads.unshift(n.text);
        heads.length = Math.min(heads.length, 12);
        if (res.done) { setFf({ w, season: w.season, done: 1, heads: [...heads], finished: true }); setBuilding(false); return; }
        setFf({ w, season: res.value.season, done: res.value.done, heads: [...heads], finished: false });
        setTimeout(tick, 0);
      };
      tick();
    }, 20);
  };
  if (sport !== 'football') return <SportStart sport={sport} setSport={setSport} onStart={onStart} />;
  if (ff?.finished) return <FutureStart w={ff.w} legacy={legacy} first={first} age={age} onStart={(w) => onStart(w, `career-${seed}`)} />;
  const sel = DATA.schools.find((s) => s.id === school)!;
  return (
    <div className="newcareer">
      <div className="hero titlehero">
        <Stadium c1={sel.colors[0]} c2={sel.colors[1]} name={sel.name.toUpperCase()} seed={sel.name.length * 7} />
        <div className="over">
          <div><h1 className="wordmark">SIDELINE</h1><div className="wordmark-sub">College Football Career</div></div>
        </div>
      </div>
      <SportPicker sport={sport} setSport={setSport} />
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
          <div className="futurebox">
            <label className="row"><input type="checkbox" checked={future} onChange={(e) => setFuture(e.target.checked)} /> <b>Start in the future</b></label>
            {future && <>
              <div className="row" style={{ marginTop: 6 }}><input type="range" min={20} max={30} value={years} onChange={(e) => setYears(+e.target.value)} aria-label="Years to simulate" /><b>{years} years</b><span className="muted">→ the {2026 + years} season</span></div>
              <label className="row" style={{ marginTop: 6 }}><input type="checkbox" checked={legacy} onChange={(e) => setLegacy(e.target.checked)} /> Start as the son or daughter of a coach from that history</label>
              <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>Every season in between is simulated: dynasties rise and fall, coaches climb and get fired, FCS programs move up and conferences realign. It takes about a minute. The school and role you pick below are only used if you skip the family business.</p>
            </>}
          </div>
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
      {ff && !ff.finished && <div className="ffbox card">
        <div className="row"><span className="live-dot">SIMULATING</span><b style={{ font: '400 26px/1 var(--display)' }}>{ff.season} season</b><span className="grow" /><span className="muted">{Math.round(ff.done * 100)}%</span></div>
        <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${ff.done * 100}%`, background: 'var(--turf)' }} /></div>
        <ul className="ffheads">{ff.heads.slice(0, 6).map((h) => <li key={h}>{h}</li>)}</ul>
      </div>}
      <div className="row" style={{ marginTop: 16 }}><button className="go" style={{ fontSize: 20, padding: '10px 26px' }} onClick={start} disabled={building}>{building ? (future ? 'Simulating history…' : 'Building the national world…') : future ? `Simulate ${years} years` : 'Start career'}</button>
        <button onClick={randomize} disabled={building} title="Random coach, school, role and schemes">🎲 Randomize</button><span className="muted" style={{ fontSize: 12 }}>Seed {seed} · Saves are stored in this browser (IndexedDB); export from Saves & Settings to back up.</span></div>
    </div>
  );
}

/** After a fast-forward: pick a parent from the era's best coaches, then how to start. */
export function FutureStart({ w, legacy, first, age, onStart, parentId }: { w: WorldState; legacy: boolean; first: string; age: number; onStart: (w: WorldState) => void; parentId?: string }) {
  const legs = useMemo(() => { const l = legends(w, 8); if (parentId && !l.some((x) => x.id === parentId)) { const mine = legends(w, 400).find((x) => x.id === parentId); if (mine) l.unshift(mine); } return l; }, [w, parentId]);
  const [parent, setParent] = useState<Legend | null>(legacy ? legs.find((l) => l.id === parentId) ?? legs[0] ?? null : null);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<{ sid: string; role: 'HC' | 'OC' | 'DC' } | null>(null);
  const pc = parent ? w.coaches[parent.id] : undefined;
  const conf = (id: string) => w.conferences[w.schools[id].conference]?.short ?? '';
  const schools = Object.values(w.schools).filter((s) => (s.name + s.state + conf(s.id)).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 80);
  const options: { sid: string; role: 'HC' | 'OC' | 'DC'; label: string }[] = [];
  if (pc?.job && (pc.job.role === 'HC' || pc.job.role === 'OC' || pc.job.role === 'DC')) {
    options.push({ sid: pc.job.schoolId, role: pc.job.role, label: `Take over ${w.schools[pc.job.schoolId].name} as ${pc.job.role === 'HC' ? 'head coach' : pc.job.role}: ${pc.first} retires` });
    if (pc.job.role === 'HC') { options.push({ sid: pc.job.schoolId, role: 'OC', label: `Join ${pc.first}'s staff at ${w.schools[pc.job.schoolId].name} as offensive coordinator` }); options.push({ sid: pc.job.schoolId, role: 'DC', label: `Join ${pc.first}'s staff as defensive coordinator` }); }
  }
  const go = () => {
    if (!pick) return;
    const uc = userCoach(w);
    if (parent && uc.parentId !== parent.id) becomeChildOf(w, parent.id, first);
    uc.age = age;
    legacyStart(w, pick.sid, pick.role);
    onStart(w);
  };
  const rec = (l: Legend) => `${l.w}-${l.l}`;
  return <div className="newcareer">
    <div className="playoff-hero" style={{ marginTop: 16 }}><div><span className="ph-kicker">Welcome to {w.season}</span><h2>{w.season - 2026} seasons have passed</h2>
      <p>{w.archive.seasons.slice(-3).map((a) => a.champions.cfp ? `${a.season}: ${w.schools[a.champions.cfp].name}` : '').filter(Boolean).join(' · ')}</p></div></div>
    <div className="grid2">
      <div className="card"><h3>{legacy ? 'Choose your parent' : 'Legends of the era'}</h3>
        <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>{legacy ? 'You share the name and a bit of the feel for the game. Recruits and athletic directors know the name.' : 'The best head coaches of the last decades.'}</p>
        {legs.map((l) => <button key={l.id} className={`legendpick ${parent?.id === l.id ? 'on' : ''}`} onClick={() => { if (legacy) { setParent(l); setPick(null); } }} disabled={!legacy}>
          <Shield c1={w.schools[l.lastSchool].colors[0]} c2={w.schools[l.lastSchool].colors[1]} abbr={w.schools[l.lastSchool].abbr} cls="sm" />
          <div><b>{l.name}</b><span>{rec(l)} in {l.seasons} seasons · {l.titles} national title{l.titles === 1 ? '' : 's'} · {l.confTitles} conference</span><span className="muted">{l.job} · age {l.age}</span></div></button>)}
        {legacy && <button className={`legendpick ${!parent ? 'on' : ''}`} onClick={() => { setParent(null); setPick(null); }}><div><b>No famous parent</b><span>Start on your own name.</span></div></button>}
      </div>
      <div className="card"><h3>Where you start</h3>
        {options.map((o) => <button key={o.label} className={`legendpick ${pick?.sid === o.sid && pick.role === o.role ? 'on' : ''}`} onClick={() => setPick({ sid: o.sid, role: o.role })}><Shield c1={w.schools[o.sid].colors[0]} c2={w.schools[o.sid].colors[1]} abbr={w.schools[o.sid].abbr} cls="sm" /><div><b>{o.label}</b></div></button>)}
        <div className="muted" style={{ margin: '10px 0 6px', fontWeight: 600 }}>{options.length ? 'Or pick any program:' : 'Pick any program:'}</div>
        <input placeholder="Search schools…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
        <div className="schoolpick" style={{ marginTop: 8, maxHeight: 260 }}>{schools.map((s) => <div key={s.id} className={pick?.sid === s.id && !options.some((o) => o.sid === s.id && o.role === pick.role) ? 'on' : ''} onClick={() => setPick({ sid: s.id, role: pick?.role ?? 'HC' })}>
          <Shield c1={s.colors[0]} c2={s.colors[1]} abbr={s.abbr} cls="sm" /><span>{s.name}</span><span className="muted" style={{ fontSize: 12 }}>{s.subdivision} · {conf(s.id)}</span></div>)}</div>
        {pick && !options.some((o) => o.sid === pick.sid && o.role === pick.role) && <div className="rolepick" style={{ marginTop: 10 }}>{(['DC', 'OC', 'HC'] as const).map((r) => <button key={r} className={pick.role === r ? 'on' : ''} onClick={() => setPick({ ...pick, role: r })}>{r === 'DC' ? 'Defensive coordinator' : r === 'OC' ? 'Offensive coordinator' : 'Head coach'}</button>)}</div>}
        <div className="row" style={{ marginTop: 14 }}><button className="go" style={{ fontSize: 18 }} disabled={!pick} onClick={go}>Start the {w.season} season{parent ? ` as ${first} ${w.coaches[parent.id].last}` : ''}</button></div>
      </div>
    </div>
  </div>;
}
