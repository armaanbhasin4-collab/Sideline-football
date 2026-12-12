import { useW, money } from '../state';
import { Facilities } from '../components/Venue';
import { userSchool, userCoach } from '../../sim/world';
import { footballAllocation, committed, committedPeak, unitAllocation, available } from '../../sim/finance';
import { rulesetFor } from '../../sim/season';
import { Bar } from '../components/common';

export function FinanceScreen() {
  const { w } = useW();
  const sid = userSchool(w);
  if (!sid) return <div><h2>Finances</h2><p className="muted">You are not currently employed.</p></div>;
  const f = w.programs[sid].finances, rs = rulesetFor(w), c = userCoach(w);
  const total = footballAllocation(w, sid);
  const s = w.schools[sid];
  const cs = f.commitments.filter((x) => x.active).sort((a, b) => b.annual - a.annual);
  return (
    <div>
      <h2>Finances — {s.name}</h2>
      {!f.participatesRevShare && <div className="warnbox" style={{ marginBottom: 12 }}>{s.aid === 'need-based' ? 'Ivy League: no athletic scholarships and no institutional athlete payments. Admission and need-based aid are decided by the university. Third-party NIL may still exist but is not yours to spend.' : 'This school does not participate in institutional revenue sharing. You cannot commit athlete payments.'}</div>}
      <div className="grid3">
        <div className="card"><div className="kpi">{money(f.athleteCompPool)}<small>Institution athlete-comp pool (cap ≈ {money(rs.finance.revShareCapPerInstitution)}, {rs.finance.capConfidence})</small></div></div>
        <div className="card"><div className="kpi">{money(total)}<small>Football allocation ({Math.round(f.footballShare * 100)}%)</small></div></div>
        <div className="card"><div className="kpi">{money(committed(w, sid, 'all'))}<small>Committed for {w.season} · {money(committed(w, sid, 'all', w.season + 1))} already committed for {w.season + 1}</small></div><Bar v={committed(w, sid, 'all')} max={Math.max(1, total)} /></div>
        <div className="card"><div className="kpi">{Math.round(f.nilMarket)}<small>Third-party NIL market index (not spendable; external collectives/brands, deals reviewed via {rs.finance.thirdPartyClearinghouse.split(' ')[0]} {rs.finance.thirdPartyClearinghouse.split(' ')[1]})</small></div></div>
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card"><h3>Unit allocations</h3>
          {(['offense', 'defense', 'special'] as const).map((u) => <div key={u} className="slider" style={{ gridTemplateColumns: '90px 1fr 170px' }}><span>{u}</span><Bar v={committedPeak(w, sid, u)} max={Math.max(1, unitAllocation(w, sid, u))} /><span>{money(committedPeak(w, sid, u))} / {money(unitAllocation(w, sid, u))}</span></div>)}
          <p className="muted" style={{ fontSize: 12 }}>You direct {Math.round((c.job?.authority.unitAllocation ?? 0) * 100)}% of the football allocation. Bars show the peak year of obligations (this season or a future one). Every commitment reduces what's available for future recruits and retention — they carry into future seasons.</p>
          <p style={{ fontSize: 13 }}>Available to you: <b>{money(c.job?.role === 'OC' ? available(w, sid, 'offense') : c.job?.role === 'DC' ? available(w, sid, 'defense') : available(w, sid, 'offense') + available(w, sid, 'defense'))}</b></p>
          <h3>Program budgets</h3>
          <div style={{ fontSize: 13 }}>Operating {money(f.operating)} · Recruiting {money(f.recruitingBudget)} · Staff pool {money(f.staffPool)} · Donor enthusiasm {Math.round(f.donorEnthusiasm)}</div></div>
        <div className="card"><h3>Commitments ({cs.length})</h3><div style={{ maxHeight: 420, overflow: 'auto' }}><table><thead><tr><th>Player</th><th>Unit</th><th>Kind</th><th className="num">Annual</th><th>Seasons</th></tr></thead><tbody>
          {cs.map((x) => { const p = w.players[x.playerId] ?? w.prospects[x.playerId]; return <tr key={x.id}><td>{p ? `${p.first} ${p.last}` : x.playerId}</td><td>{x.unit}</td><td>{x.kind}</td><td className="num">{money(x.annual)}</td><td>{x.startSeason}–{x.endSeason}</td></tr>; })}
          {cs.length === 0 && <tr><td colSpan={5} className="muted">No active commitments.</td></tr>}</tbody></table></div></div>
      </div>
      <div style={{ marginTop: 16 }}><Facilities /></div>
      <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Revenue-sharing figures are game estimates based on the reported ~$20.5M first-year cap with annual growth; actual school budgets vary and aren't public in detail.</p>
    </div>
  );
}
