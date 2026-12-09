import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { setDepth, setRotation, unitAuthority } from '../../sim/actions';
import { autoDepth } from '../../sim/world';
import { ovr, classLabel, fullName } from '../../sim/players';
import { STARTERS, ROTATE } from '../../sim/engine/context';
import { unitOfPos, type Pos, type Player } from '../../sim/types';
import { Table, PlayerLink } from '../components/common';

const POSS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

export function Roster() {
  const { w, bump, toast, openPlayer } = useW();
  const sid = userSchool(w);
  const [pos, setPos] = useState<Pos>('QB');
  const [view, setView] = useState<'depth' | 'roster'>('depth');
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
      <div className="tabs"><button className={view === 'depth' ? 'on' : ''} onClick={() => setView('depth')}>Depth chart</button><button className={view === 'roster' ? 'on' : ''} onClick={() => setView('roster')}>Full roster ({roster.length})</button></div>
      {view === 'depth' ? <>
        <div className="tabs">{POSS.map((p) => <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>{p}{unitAuthority(w, unitOfPos(p)) ? '' : ' 🔒'}</button>)}</div>
        {!mine && <div className="warnbox" style={{ marginBottom: 10 }}>Read-only: the {pos} depth chart is controlled by the {unit === 'offense' ? 'offensive coordinator' : unit === 'defense' ? 'defensive coordinator' : 'head coach'}. Changes are refused by the game engine, not just hidden.</div>}
        <div className="grid2">
          <div className="card">
            <div className="row"><h3 style={{ margin: 0 }}>{pos} — {STARTERS[pos]} starter{STARTERS[pos] > 1 ? 's' : ''}</h3><span className="grow" />{mine && <button className="small" onClick={() => { autoDepth(w, sid, [unit]); toast('Depth chart reset by ratings and health.'); bump(); }}>Auto-sort my unit</button>}</div>
            <table><thead><tr><th>#</th><th>Player</th><th>Class</th><th className="num">OVR</th><th>Status</th><th /></tr></thead><tbody>
              {order.map((id, i) => { const p = w.players[id]; if (!p) return null; return <tr key={id} className={i < STARTERS[pos] ? 'me' : ''}>
                <td>{i + 1}</td><td><PlayerLink id={id} /></td><td>{classLabel(p)}</td><td className="num"><b>{ovr(p)}</b></td>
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
