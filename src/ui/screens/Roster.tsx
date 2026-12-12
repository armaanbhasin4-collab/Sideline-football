import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { setDepth, setRotation, unitAuthority } from '../../sim/actions';
import { autoDepth } from '../../sim/world';
import { ovr, classLabel, fullName } from '../../sim/players';
import { STARTERS, ROTATE } from '../../sim/engine/context';
import { unitOfPos, type Pos, type Player } from '../../sim/types';
import { Table, PlayerLink } from '../components/common';
import { devTrait, potRead, potCeiling, gradeClass } from '../dash';

const Delta = ({ d }: { d: number }) => <span className={`delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–'}</span>;
const Trait = ({ p }: { p: Player }) => { const t = devTrait(p); return <span className={`dtrait ${t.cls}`}>{t.label}</span>; };
export const Pot = ({ p }: { p: Player }) => { const g = potRead(p); return <span title="Potential: the OVR your staff thinks this player reaches if fully developed"><span className={`grade ${gradeClass(g)}`}>{g}</span> <span className="muted" style={{ fontSize: 11 }}>≈{potCeiling(p)}</span></span>; };

const POSS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

export function Roster() {
  const { w, bump, toast, openPlayer } = useW();
  const sid = userSchool(w);
  const [pos, setPos] = useState<Pos>('QB');
  const [view, setView] = useState<'depth' | 'roster' | 'dev'>('depth');
  if (!sid) return <div><h2>Roster</h2><p className="muted">You are not currently employed.</p></div>;
  const pr = w.programs[sid];
  const unit = unitOfPos(pos);
  const mine = unitAuthority(w, unit);
  const order = pr.depth[pos] ?? [];
  const move = (i: number, d: number) => {
    const o = [...order]; const j = i + d; if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    const r = setDepth(w, pos, o); toast(r.msg, r.ok); bump();
  };
  const roster = pr.roster.map((id) => w.players[id]).filter(Boolean) as Player[];
  return (
    <div>
      <h2>Roster & depth chart — {w.schools[sid].name}</h2>
      <div className="tabs"><button className={view === 'depth' ? 'on' : ''} onClick={() => setView('depth')}>Depth chart</button><button className={view === 'roster' ? 'on' : ''} onClick={() => setView('roster')}>Full roster ({roster.length})</button><button className={view === 'dev' ? 'on' : ''} onClick={() => setView('dev')}>Development</button></div>
      {view === 'dev' && <DevView roster={roster} />}
      {view === 'dev' ? null : view === 'depth' ? <>
        <div className="tabs">{POSS.map((p) => <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>{p}{unitAuthority(w, unitOfPos(p)) ? '' : ' 🔒'}</button>)}</div>
        {!mine && <div className="warnbox" style={{ marginBottom: 10 }}>Read-only: the {pos} depth chart is controlled by the {unit === 'offense' ? 'offensive coordinator' : unit === 'defense' ? 'defensive coordinator' : 'head coach'}. Changes are refused by the game engine, not just hidden.</div>}
        <div className="grid2">
          <div className="card">
            <div className="row"><h3 style={{ margin: 0 }}>{pos} — {STARTERS[pos]} starter{STARTERS[pos] > 1 ? 's' : ''}</h3><span className="grow" />{mine && <button className="small" onClick={() => { autoDepth(w, sid, [unit]); toast('Depth chart reset by ratings and health.'); bump(); }}>Auto-sort my unit</button>}</div>
            <table><thead><tr><th>#</th><th>Player</th><th>Class</th><th className="num">OVR</th><th>Potential</th><th>Status</th><th /></tr></thead><tbody>
              {order.map((id, i) => { const p = w.players[id]; if (!p) return null; return <tr key={id} className={i < STARTERS[pos] ? 'me' : ''}>
                <td>{i + 1}</td><td><PlayerLink id={id} /></td><td>{classLabel(p)}</td><td className="num"><b>{ovr(p)}</b> <Delta d={ovr(p) - (p.ovrStart ?? ovr(p))} /></td><td><Pot p={p} /></td>
                <td>{p.injury ? <span className="pill bad">Out {p.injury.weeks}w</span> : p.fatigue > 30 ? <span className="pill warn">Fatigued</span> : p.portal !== 'none' ? <span className="pill warn">Portal: {p.portal}</span> : ''}</td>
                <td>{mine && <><button className="small" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>▲</button> <button className="small" aria-label="Move down" disabled={i === order.length - 1} onClick={() => move(i, 1)}>▼</button></>}</td></tr>; })}
            </tbody></table>
          </div>
          <div className="card">
            <h3>Rotation</h3>
            {ROTATE[pos] !== undefined ? <>
              <p className="muted" style={{ fontSize: 13 }}>Share of snaps given to backups at {pos}. More rotation keeps starters fresh late in games but plays weaker players.</p>
              <div className="slider"><span>Backup share</span><input type="range" min={0} max={60} disabled={!mine} value={Math.round((pr.rotation[pos] ?? 0.2) * 100)} onChange={(e) => { const r = setRotation(w, pos, +e.target.value / 100); if (!r.ok) toast(r.msg, false); bump(); }} /><span>{Math.round((pr.rotation[pos] ?? 0.2) * 100)}%</span></div>
            </> : <p className="muted">No rotation at this position.</p>}
          </div>
        </div>
      </> : <div className="card">
        <Table rows={roster} rowKey={(p) => p.id} initialSort="ovr" cols={[
          { k: 'name', label: 'Name', get: (p) => <button className="link" onClick={() => openPlayer(p.id)}>{fullName(p)}</button>, sort: (p) => p.last },
          { k: 'pos', label: 'Pos', get: (p) => p.pos, sort: (p) => POSS.indexOf(p.pos) },
          { k: 'cls', label: 'Class', get: (p) => classLabel(p), sort: (p) => p.eligUsed },
          { k: 'ovr', label: 'OVR', get: (p) => <b>{ovr(p)}</b>, sort: (p) => -ovr(p), num: true },
          { k: 'd', label: '+/-', get: (p) => <Delta d={ovr(p) - (p.ovrStart ?? ovr(p))} />, sort: (p) => -(ovr(p) - (p.ovrStart ?? ovr(p))), num: true },
          { k: 'pot', label: 'Pot', get: (p) => <Pot p={p} />, sort: (p) => -p.pot },
          { k: 'dev', label: 'Dev', get: (p) => <Trait p={p} />, sort: (p) => -p.pot - p.work / 4 },
          { k: 'stars', label: '★', get: (p) => p.stars || '—', sort: (p) => -p.stars, num: true },
          { k: 'home', label: 'Hometown', get: (p) => `${p.hometown}, ${p.state}` },
          { k: 'fam', label: 'Scheme fam.', get: (p) => Math.round(p.familiarity), sort: (p) => -p.familiarity, num: true },
          { k: 'mor', label: 'Morale', get: (p) => Math.round(p.morale), sort: (p) => -p.morale, num: true },
          { k: 'st', label: 'Status', get: (p) => p.injury ? `Injured (${p.injury.desc})` : p.portal !== 'none' ? `Portal: ${p.portal}` : p.redshirtUsed && p.eligUsed === 0 ? 'Redshirt' : '' },
          { k: 'gp', label: 'GP', get: (p) => p.stats.gp, sort: (p) => -p.stats.gp, num: true },
        ]} />
      </div>}
    </div>
  );
}

/** Who is getting better: this season's risers, last offseason's report, and each player's trajectory. */
function DevView({ roster }: { roster: Player[] }) {
  const { w, openPlayer } = useW();
  const rows = roster.map((p) => ({ p, o: ovr(p), d: ovr(p) - (p.ovrStart ?? ovr(p)) }));
  const risers = [...rows].sort((a, b) => b.d - a.d).slice(0, 10);
  const rep = w.user.devReport;
  const repRows = rep ? rep.rows.filter((r) => w.players[r.id]).sort((a, b) => (b.to - b.from) - (a.to - a.from)) : [];
  const traits = ['Elite', 'Star', 'Impact', 'Normal'].map((t) => ({ t, n: roster.filter((p) => devTrait(p).label === t).length }));
  const avgGain = repRows.length ? (repRows.reduce((a, r) => a + r.to - r.from, 0) / repRows.length).toFixed(1) : null;
  const spark = (p: Player) => { const h = [...(p.ovrHist ?? []).map((x) => x.o), ovr(p)]; if (h.length < 2) return null; const lo = Math.min(...h) - 2, hi = Math.max(...h) + 2;
    return <svg className="spark" viewBox={`0 0 ${(h.length - 1) * 20} 24`} width={(h.length - 1) * 20} height={24} aria-hidden><polyline fill="none" stroke="var(--turf)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={h.map((v, i) => `${i * 20},${24 - ((v - lo) / (hi - lo)) * 22 - 1}`).join(' ')} /></svg>; };
  return <div className="grid2">
    <div className="statgrid" style={{ gridColumn: '1 / -1', marginTop: 0 }}>
      {traits.map(({ t, n }) => <div key={t} className="tile"><span className="eyebrow">{t} developers</span><b>{n}</b><small>{t === 'Elite' ? 'Rare ceiling and work ethic' : t === 'Star' ? 'High ceiling' : t === 'Impact' ? 'Good ceiling or grinders' : 'Steady'}</small></div>)}
      <div className="tile"><span className="eyebrow">Summer gain</span><b>{avgGain ? `+${avgGain}` : '—'}</b><small>{rep ? `Average OVR gain before ${rep.season}` : 'Report after your first offseason'}</small></div>
    </div>
    <div className="card"><h3>Rising this season</h3><p className="muted" style={{ fontSize: 13 }}>Practice reps, playing time, your staff's teaching and facilities all drive growth. Players closer to their ceiling grow slower.</p>
      <table><thead><tr><th>Player</th><th>Pos</th><th className="num">OVR</th><th className="num">Since Aug</th><th>Pot</th><th>Dev</th><th>Trend</th></tr></thead><tbody>
        {risers.map(({ p, o, d }) => <tr key={p.id}><td><button className="link" onClick={() => openPlayer(p.id)}>{fullName(p)}</button></td><td>{p.pos}</td><td className="num"><b>{o}</b></td><td className="num"><Delta d={d} /></td><td><Pot p={p} /></td><td><Trait p={p} /></td><td>{spark(p)}</td></tr>)}
      </tbody></table></div>
    <div className="card"><h3>{rep ? `Offseason progression · ${rep.season}` : 'Offseason progression'}</h3>
      {!rep ? <p className="muted">After each season, players develop over the summer. Your strength staff's report shows up here and in your inbox.</p> :
        <div style={{ maxHeight: 460, overflow: 'auto' }}><table><thead><tr><th>Player</th><th>Pos</th><th className="num">Before</th><th className="num">After</th><th className="num">Change</th></tr></thead><tbody>
          {repRows.map((r) => { const p = w.players[r.id]; return <tr key={r.id}><td><button className="link" onClick={() => openPlayer(p.id)}>{fullName(p)}</button></td><td>{p.pos}</td><td className="num">{r.from}</td><td className="num"><b>{r.to}</b></td><td className="num"><Delta d={r.to - r.from} /></td></tr>; })}
        </tbody></table></div>}</div>
  </div>;
}
