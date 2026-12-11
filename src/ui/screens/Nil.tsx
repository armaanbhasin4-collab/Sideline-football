import { useMemo, useState } from 'react';
import { useW, money } from '../state';
import { userSchool, userCoach } from '../../sim/world';
import { footballAllocation, committedPeak, available, unitAllocation } from '../../sim/finance';
import { nilStatus, brandDeals, offerNil, collectiveEvent } from '../../sim/nil';
import { ovr, fullName } from '../../sim/players';
import { unitOfPos, type Player } from '../../sim/types';

const MOOD: Record<string, [string, string]> = { underpaid: ['Underpaid', 'bad'], fair: ['Fair', 'warn'], happy: ['Happy', 'good'], none: ['—', ''] };

export function NilScreen() {
  const { w, bump, toast, openPlayer } = useW();
  const sid = userSchool(w), c = userCoach(w);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'underpaid' | 'mine'>('all');
  const [amt, setAmt] = useState(0), [yrs, setYrs] = useState(2);
  const rows = useMemo(() => sid ? w.programs[sid].roster.map((id) => w.players[id]).filter(Boolean).map((p) => ({ p, ...nilStatus(w, p) })).sort((a, b) => b.value - a.value) : [], [w, sid, w.counters.finals, sel]);
  if (!sid) return <div><h2>NIL</h2><p className="muted">You are not currently employed.</p></div>;
  const f = w.programs[sid].finances, a = c.job!.authority;
  const myUnits = a.budget ? null : [a.offenseRecruit && 'offense', a.defenseRecruit && 'defense'].filter(Boolean) as ('offense' | 'defense')[];
  const canPay = (p: Player) => f.participatesRevShare && (a.budget || (myUnits ?? []).includes(unitOfPos(p.pos) as 'offense'));
  const total = footballAllocation(w, sid), used = committedPeak(w, sid, 'all');
  const under = rows.filter((r) => r.mood === 'underpaid' && r.value > 60_000);
  const shown = rows.filter((r) => filter === 'all' || (filter === 'underpaid' ? r.mood === 'underpaid' : canPay(r.p)));
  const pick = rows.find((r) => r.p.id === sel);
  const room = a.budget ? total - used : (myUnits ?? []).reduce((s, u) => s + available(w, sid, u), 0);
  const choose = (id: string) => { const r = rows.find((x) => x.p.id === id)!; setSel(id); setAmt(Math.max(10_000, Math.round(Math.max(r.gap, r.value * 0.3) / 5000) * 5000)); };
  return <div>
    <h2>NIL & revenue share</h2>
    <div className="statgrid">
      <div className="tile"><span className="eyebrow">Revenue share budget</span><b>{money(total)}</b><small>{f.participatesRevShare ? 'Football allocation this year' : 'School does not pay athletes'}</small><i className="meter"><i style={{ width: `${Math.min(100, (used / Math.max(1, total)) * 100)}%` }} /></i></div>
      <div className="tile"><span className="eyebrow">Room to spend</span><b>{money(Math.max(0, room))}</b><small>{a.budget ? 'Whole program' : `Your ${(myUnits ?? []).join(' & ')} allocation`}</small></div>
      <div className="tile"><span className="eyebrow">Collective strength</span><b>{Math.round(f.nilMarket)}</b><small>Drives outside brand deals</small><i className="meter"><i style={{ width: `${f.nilMarket}%` }} /></i></div>
      <div className={`tile ${under.length ? 'bad' : ''}`}><span className="eyebrow">Underpaid players</span><b>{under.length}</b><small>{under.length ? 'Morale drops; portal risk rises' : 'Locker room is happy'}</small></div>
      <div className="tile"><span className="eyebrow">Team NIL earnings</span><b>{money(rows.reduce((s, r) => s + r.total, 0))}</b><small>School deals + brand deals</small></div>
    </div>
    <div className="row" style={{ marginTop: 14 }}>
      <div className="tabs" style={{ margin: 0 }}>{(['all', 'underpaid', 'mine'] as const).map((k) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{k === 'all' ? 'Whole roster' : k === 'underpaid' ? `Underpaid (${rows.filter((r) => r.mood === 'underpaid').length})` : 'Players I can pay'}</button>)}</div>
      <span className="grow" />
      {c.job?.role === 'HC' && <button className="go" onClick={() => { const r = collectiveEvent(w); toast(r.msg, r.ok); bump(); }}>Host collective fundraiser</button>}
    </div>
    <div className="grid2" style={{ gridTemplateColumns: pick ? 'minmax(0, 1.5fr) minmax(300px, 1fr)' : '1fr', marginTop: 12 }}>
      <div className="card" style={{ maxHeight: 640, overflow: 'auto' }}><table><thead><tr><th>Player</th><th>Pos</th><th className="num">OVR</th><th className="num">Market value</th><th className="num">School deal</th><th className="num">Brand deals</th><th className="num">Total</th><th>Status</th></tr></thead><tbody>
        {shown.map((r) => <tr key={r.p.id} className={sel === r.p.id ? 'me' : ''} onClick={() => choose(r.p.id)} style={{ cursor: 'pointer' }}>
          <td><b>{fullName(r.p)}</b></td><td>{r.p.pos}</td><td className="num">{ovr(r.p)}</td><td className="num">{money(r.value)}</td><td className="num">{r.school ? money(r.school) : '—'}</td><td className="num">{r.brands ? money(r.brands) : '—'}</td>
          <td className="num"><b>{money(r.total)}</b></td><td><span className={`pill ${MOOD[r.mood][1]}`}>{MOOD[r.mood][0]}</span></td></tr>)}
      </tbody></table></div>
      {pick && <div className="card nilcard">
        <div className="row"><h3 style={{ margin: 0 }}>{fullName(pick.p)}</h3><span className="grow" /><button className="small" onClick={() => setSel(null)}>Close</button></div>
        <p className="muted" style={{ margin: '4px 0 10px', fontSize: 13 }}>{pick.p.pos} · OVR {ovr(pick.p)} · morale {Math.round(pick.p.morale)} · <button className="link" onClick={() => openPlayer(pick.p.id)}>profile</button></p>
        <div className="nilbar"><i className="s" style={{ width: `${Math.min(100, (pick.school / Math.max(1, pick.value)) * 100)}%` }} /><i className="b" style={{ width: `${Math.min(100, (pick.brands / Math.max(1, pick.value)) * 100)}%` }} /></div>
        <div className="row" style={{ fontSize: 12, marginTop: 4 }}><span><span className="sw s" /> School {money(pick.school)}</span><span><span className="sw b" /> Brands {money(pick.brands)}</span><span className="grow" /><span>Worth {money(pick.value)}</span></div>
        {brandDeals(w, pick.p).deals.length > 0 && <><span className="eyebrow" style={{ marginTop: 12 }}>Brand deals</span><ul className="deals">{brandDeals(w, pick.p).deals.map((d, i) => <li key={i}>{d.brand}<b>{money(d.annual)}</b></li>)}</ul></>}
        {canPay(pick.p) ? <>
          <span className="eyebrow" style={{ marginTop: 12 }}>Offer a revenue-share deal</span>
          <div className="slider" style={{ gridTemplateColumns: '70px 1fr 90px' }}><span>Per year</span><input type="range" min={5000} max={Math.max(20_000, Math.round(pick.value * 1.5 / 5000) * 5000)} step={5000} value={amt} onChange={(e) => setAmt(+e.target.value)} /><b>{money(amt)}</b></div>
          <div className="row" style={{ marginTop: 6 }}><span>Seasons</span><div className="seg">{[1, 2, 3, 4].map((n) => <button key={n} className={yrs === n ? 'on' : ''} onClick={() => setYrs(n)}>{n}</button>)}</div><span className="grow" />
            <button className="primary" onClick={() => { const r = offerNil(w, pick.p.id, amt, yrs); toast(r.msg, r.ok); bump(); }}>Offer {money(amt)}</button></div>
          <p className="muted" style={{ fontSize: 12 }}>A deal replaces any current school deal. It counts against your allocation every season it runs, so it shrinks what's left for recruits.</p>
        </> : <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>{f.participatesRevShare ? `Payments for ${unitOfPos(pick.p.pos)} players are approved by another coach.` : 'This school does not make revenue-share payments.'}</p>}
      </div>}
    </div>
    <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Market values and brand deals are game estimates, not real figures. Offense {money(unitAllocation(w, sid, 'offense'))} · defense {money(unitAllocation(w, sid, 'defense'))} allocations.</p>
  </div>;
}
