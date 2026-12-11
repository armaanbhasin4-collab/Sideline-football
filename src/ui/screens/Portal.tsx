import { useState } from 'react';
import { useW, money } from '../state';
import { userSchool, userCoach } from '../../sim/world';
import { talk, retentionComp } from '../../sim/actions';
import { computeDissatisfaction } from '../../sim/portal';
import { nilEstimate } from '../../sim/finance';
import { rulesetFor } from '../../sim/season';
import { dateLabel } from '../../data/ruleset2026';
import { ovr, classLabel, fullName } from '../../sim/players';
import { unitOfPos, type Player } from '../../sim/types';
import { PlayerLink, SchoolLink, Logo } from '../components/common';
import { PortalPitch } from '../components/Pitch';

export function PortalScreen() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w);
  const [tab, setTab] = useState<'retention' | 'portal' | 'promises'>('retention');
  const [amt, setAmt] = useState(30000);
  const [sel, setSel] = useState<string | null>(null);
  if (!sid) return <div><h2>Portal</h2><p className="muted">You are not currently employed.</p></div>;
  const c = userCoach(w);
  const can = (p: Player) => c.job?.role === 'HC' || (unitOfPos(p.pos) === 'offense' && c.job?.authority.offenseRecruit) || (unitOfPos(p.pos) === 'defense' && c.job?.authority.defenseRecruit);
  const act = (r: { ok: boolean; msg: string }) => { toast(r.msg, r.ok); bump(); };
  const roster = w.programs[sid].roster.map((id) => w.players[id]).filter(Boolean).map((p) => ({ p, d: computeDissatisfaction(w, p) })).sort((a, b) => b.d.value - a.d.value);
  const portal = Object.values(w.players).filter((p) => p.portal === 'entered' || (p.portal === 'committed' && p.portalDest)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 200);
  const rs = rulesetFor(w);
  const proms = Object.values(w.promises).filter((x) => x.schoolId === sid).sort((a, b) => b.made - a.made);
  return (
    <div>
      <h2>Transfer portal & retention</h2>
      <p className="muted" style={{ fontSize: 13 }}>Portal window: {rs.portal.windows.map(([a, b]) => `${dateLabel(a)} – ${dateLabel(b)}`).join('; ')}. Players decide based on playing time, development, promises, money and fit.</p>
      <div className="tabs">{(['retention', 'portal', 'promises'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'retention' ? 'My roster risk' : t === 'portal' ? `In the portal (${portal.length})` : `Promises (${proms.filter((x) => x.status === 'open').length} open)`}</button>)}</div>
      {tab === 'retention' && <div className="card">
        <div className="row" style={{ marginBottom: 8 }}><span style={{ fontSize: 13 }}>Retention offer amount</span><input type="number" step={5000} min={0} value={amt} onChange={(e) => setAmt(+e.target.value)} style={{ width: 110 }} /><span className="muted" style={{ fontSize: 12 }}>Institutional payments are binding commitments against your allocation.</span></div>
        <table><thead><tr><th>Player</th><th>Pos</th><th>Class</th><th className="num">OVR</th><th className="num">Risk</th><th>Why</th><th>NIL est.</th><th /></tr></thead><tbody>
          {roster.slice(0, 40).map(({ p, d }) => { const nil = nilEstimate(w, p.id); return <tr key={p.id}><td><PlayerLink id={p.id} /></td><td>{p.pos}</td><td>{classLabel(p)}</td><td className="num">{ovr(p)}</td>
            <td className="num"><span className={`pill ${d.value >= 60 ? 'bad' : d.value >= 35 ? 'warn' : 'good'}`}>{d.value}</span></td><td style={{ fontSize: 12 }}>{d.reasons.join('; ') || '—'}{p.portal !== 'none' && <b> · {p.portal}</b>}</td>
            <td style={{ fontSize: 12 }}>{nil[1] ? `${money(nil[0])}–${money(nil[1])}` : '—'}{p.nilAnnual ? ` · inst. ${money(p.nilAnnual)}` : ''}</td>
            <td>{can(p) ? <div className="row" style={{ gap: 4 }}><button className="small" onClick={() => act(talk(w, p.id, 'development'))}>Talk</button><button className="small" onClick={() => act(talk(w, p.id, 'depth'))}>Compete</button><button className="small" onClick={() => act(talk(w, p.id, 'starter'))}>Promise start</button><button className="small" onClick={() => act(retentionComp(w, p.id, amt, 1))}>Pay</button></div> : <span className="muted">🔒</span>}</td></tr>; })}
        </tbody></table></div>}
      {tab === 'portal' && <div className="card">
        {portal.length === 0 && <p className="muted">The portal is quiet right now.</p>}
        {portal.length > 0 && <div className="grid2" style={{ gridTemplateColumns: sel ? '1.2fr 1fr' : '1fr' }}><div><table><thead><tr><th>Player</th><th>Pos</th><th className="num">OVR</th><th>From</th><th>His list</th><th>Decides</th></tr></thead><tbody>
          {portal.map((p) => <tr key={p.id} className={sel === p.id ? 'me' : ''} onClick={() => setSel(p.id)} style={{ cursor: 'pointer' }}><td><b>{p.first} {p.last}</b>{!can(p) && ' 🔒'}</td><td>{p.pos}</td><td className="num">{ovr(p)}</td><td>{p.schoolId ? w.schools[p.schoolId].abbr : '—'}</td>
            <td>{p.portalList ? <span className="listlogos">{p.portalList.length <= 3 && <b>Top 3</b>}{p.portalList.map((s) => <span key={s} className={s === sid ? 'mine' : ''}><Logo id={s} sm /></span>)}</span> : 'Available'}</td><td className="muted small">{p.portalDecide ? dateLabel(p.portalDecide) : ''}</td></tr>)}
        </tbody></table>
        <p className="muted" style={{ fontSize: 12 }}>Each player names his Top 5 schools when he enters, cuts to a Top 3 near his decision and commits during the window. Click a player to offer him a spot and pitch him. ({fullName(c)})</p></div>
        {sel && w.players[sel]?.portal === 'entered' && (can(w.players[sel]) ? <PortalPitch key={sel} pid={sel} act={act} /> : <div className="card warnbox">Recruiting {w.players[sel].pos}s belongs to the {unitOfPos(w.players[sel].pos)} staff.</div>)}</div>}</div>}
      {tab === 'promises' && <div className="card"><table><thead><tr><th>Made</th><th>To</th><th>Promise</th><th>Season</th><th>Status</th></tr></thead><tbody>
        {proms.map((x) => { const who = w.players[x.playerId] ?? w.prospects[x.playerId]; return <tr key={x.id}><td>{dateLabel(x.made)}</td><td>{who ? `${who.first} ${who.last}` : 'departed'}</td><td>{x.text}</td><td>{x.season}</td><td><span className={`pill ${x.status === 'kept' ? 'good' : x.status === 'broken' ? 'bad' : ''}`}>{x.status}</span></td></tr>; })}
        {proms.length === 0 && <tr><td colSpan={5} className="muted">No promises on record.</td></tr>}</tbody></table></div>}
    </div>
  );
}
