import { useMemo, useState } from 'react';
import type { SportId, SportWorld } from '../types';
import { sportSchools, sportFacts } from '../data';
import { createSportWorld } from '../world';
import { Shield } from '../../ui/components/common';
import { Rng, seedRng } from '../../sim/rng';
import { firstName, lastName } from '../../sim/names';

export type AnySport = 'football' | SportId;
export function SportPicker({ sport, setSport }: { sport: AnySport; setSport: (s: AnySport) => void }) {
  const opts: [AnySport, string, string][] = [['football', 'Football', '🏈'], ['hoops', 'Basketball', '🏀'], ['base', 'Baseball', '⚾']];
  return <div className="sportpick" role="tablist" aria-label="Sport">{opts.map(([k, l, e]) => <button key={k} role="tab" aria-selected={sport === k} className={sport === k ? 'on' : ''} onClick={() => setSport(k)}><span className="em">{e}</span>{l}</button>)}</div>;
}

export function SportStart({ sport, setSport, onStart }: { sport: SportId; setSport: (s: AnySport) => void; onStart: (w: SportWorld, id: string) => void }) {
  const { schools, confs } = useMemo(() => sportSchools(sport), [sport]);
  const [first, setFirst] = useState('Alex'), [last, setLast] = useState('Morgan');
  const [q, setQ] = useState(''), [tier, setTier] = useState<'all' | 'power' | 'high' | 'mid' | 'low'>('all');
  const list = Object.values(schools).filter((s) => (tier === 'all' || confs[s.conf].tier === tier) && (s.name + s.nickname + s.state + confs[s.conf].short).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.prestige - a.prestige || a.name.localeCompare(b.name));
  const [pick, setPick] = useState<string>(sport === 'hoops' ? 'georgia' : 'georgia');
  const [busy, setBusy] = useState(false);
  const sel = schools[pick] ?? list[0];
  const facts: any = sportFacts(sport);
  const go = () => { setBusy(true); setTimeout(() => { const seed = Math.random().toString(36).slice(2, 10); const w = createSportWorld({ sport, schoolId: sel.id, first, last, seed }); onStart(w, `${sport}-${seed}`); }, 20); };
  const tierLabel = (p: number) => (p >= 85 ? 'Blue blood' : p >= 70 ? 'Contender' : p >= 50 ? 'Solid' : p >= 30 ? 'Rebuild' : 'Long climb');
  return <div className="newcareer">
    <div className="shero" style={{ background: `linear-gradient(120deg, ${sel.colors[0]}, ${sel.colors[1]})`, color: '#fff' }}>
      <Shield c1={sel.colors[0]} c2={sel.colors[1]} abbr={sel.abbr} cls="xl" />
      <div><h1 className="wordmark" style={{ margin: 0 }}>SIDELINE</h1><div className="wordmark-sub">College {sport === 'hoops' ? 'Basketball' : 'Baseball'} Career</div></div>
    </div>
    <SportPicker sport={sport} setSport={setSport} />
    <p className="muted" style={{ fontWeight: 600 }}>{sport === 'hoops'
      ? `Every Division I men's basketball program (${Object.keys(schools).length}) in ${Object.keys(confs).length} conferences, 2026-27 alignment. Defending champion: ${schools[facts.defendingChampion]?.name ?? facts.defendingChampion}. March Madness 2027 grows to 76 teams; the Final Four is in Detroit.`
      : `Every Division I baseball program (${Object.keys(schools).length}) in ${Object.keys(confs).length} conferences, 2027 alignment. Defending champion: ${schools[facts.defendingChampion]?.name ?? facts.defendingChampion}. Regionals, super regionals, then Omaha.`}
      {' '}Program strength follows each school's standing in this sport, not football. Players and coaches are generated.</p>
    <div className="grid2">
      <div className="card"><h3>Your coach</h3>
        <div className="row"><input aria-label="First name" value={first} onChange={(e) => setFirst(e.target.value)} /><input aria-label="Last name" value={last} onChange={(e) => setLast(e.target.value)} />
          <button onClick={() => { const r = new Rng(seedRng(Math.random().toString(36))); setFirst(firstName(r)); setLast(lastName(r)); const all = Object.values(schools); setPick(r.pick(all).id); }}>Randomize</button></div>
        <p className="small muted">You start as head coach. Win to earn offers from bigger programs; miss the board's goals and your seat gets hot.</p>
        <div className="card" style={{ marginTop: 10 }}><div className="row"><Shield c1={sel.colors[0]} c2={sel.colors[1]} abbr={sel.abbr} cls="lg" /><div><b style={{ fontSize: 20 }}>{sel.name} {sel.nickname}</b><div className="muted">{confs[sel.conf].name} · {sel.venue} ({sel.capacity.toLocaleString()})</div>
          <div className="row" style={{ marginTop: 4 }}><span className="pill blue">Prestige {sel.prestige}</span><span className="pill">{tierLabel(sel.prestige)}</span></div></div></div></div>
        <button className="go" style={{ fontSize: 18, marginTop: 12 }} disabled={busy || !first || !last} onClick={go}>{busy ? 'Building the season…' : `Start the ${sport === 'hoops' ? '2026-27' : '2027'} season ▸`}</button>
      </div>
      <div className="card"><h3>Pick a program</h3>
        <div className="row"><input placeholder="Search schools…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          <select value={tier} onChange={(e) => setTier(e.target.value as any)}><option value="all">All leagues</option><option value="power">Power</option><option value="high">High major</option><option value="mid">Mid major</option><option value="low">Low major</option></select></div>
        <div className="schoolpick" style={{ marginTop: 8, maxHeight: 380 }}>{list.map((s) => <div key={s.id} className={pick === s.id ? 'on' : ''} onClick={() => setPick(s.id)}>
          <Shield c1={s.colors[0]} c2={s.colors[1]} abbr={s.abbr} cls="sm" /><span>{s.name}</span><span className="muted" style={{ fontSize: 12 }}>{confs[s.conf].short} · {s.prestige}</span></div>)}</div>
      </div>
    </div>
  </div>;
}
