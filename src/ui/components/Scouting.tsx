// Tendencies as percentages for any program: what they run, what they play, when they blitz.
import { useW } from '../state';
import { scoutReport, type Pct } from '../../sim/scout';
import { Logo } from './common';

function Bars({ rows, max = 6, color }: { rows: Pct[]; max?: number; color: string }) {
  if (!rows.length) return <p className="muted" style={{ fontSize: 12 }}>No snaps charted yet.</p>;
  return <div className="sbars">{rows.slice(0, max).map((r) => <div key={r.key} className="sbar"><span>{r.label}</span><i><b style={{ width: `${Math.round(r.pct * 100)}%`, background: color }} /></i><em>{Math.round(r.pct * 100)}%</em></div>)}</div>;
}

export function ScoutReport({ id, compact = false }: { id: string; compact?: boolean }) {
  const { w } = useW();
  const r = scoutReport(w, id);
  const sc = w.schools[id];
  return <div className="card scoutrep" style={{ ['--tc' as any]: sc.colors[0] }}>
    <div className="row"><Logo id={id} sm /><h3 style={{ margin: 0 }}>Tendencies: {sc.name}</h3><span className="muted" style={{ fontSize: 12 }}>{r.games} game{r.games === 1 ? '' : 's'} charted this season · {r.offScheme} offense · {r.defScheme} defense</span></div>
    {r.games === 0 ? <p className="muted">Nothing charted yet this season. Numbers fill in after their first game.</p> : <>
      <div className={compact ? 'grid2' : 'grid3'} style={{ marginTop: 8 }}>
        <div><span className="eyebrow">Offense · run rate by situation</span>
          <div className="sbars">{r.situations.filter((s) => s.n > 0).map((s) => <div key={s.key} className="sbar"><span>{s.label}</span><i className="split"><b style={{ width: `${Math.round(s.run * 100)}%` }} /></i><em>{Math.round(s.run * 100)}% run</em></div>)}</div>
          <span className="eyebrow" style={{ marginTop: 8, display: 'block' }}>Play types</span><Bars rows={r.cats} color="#16a34a" /></div>
        <div><span className="eyebrow">Defense · coverages</span><Bars rows={r.covs} color="#2563eb" />
          <span className="eyebrow" style={{ marginTop: 8, display: 'block' }}>On 2nd/3rd & long</span><Bars rows={r.longCovs} max={4} color="#7c3aed" /></div>
        {!compact && <div><span className="eyebrow">Fronts</span><Bars rows={r.fronts} max={4} color="#0891b2" />
          <span className="eyebrow" style={{ marginTop: 8, display: 'block' }}>Pressure · blitz on {Math.round(r.blitz * 100)}% of snaps</span><Bars rows={r.press} max={4} color="#dc2626" />
          <span className="eyebrow" style={{ marginTop: 8, display: 'block' }}>Formations</span><Bars rows={r.forms} max={4} color="#ea580c" /></div>}
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>Their staff can read these numbers too. A sharp coordinator may play away from a heavy tendency for one game.</p>
    </>}
  </div>;
}

/** The user's next opponent, for Home and Game Day. */
export function NextOpponentScout() {
  const { w } = useW();
  const c = w.coaches[w.user.coachId], sid = c.job?.schoolId;
  if (!sid) return null;
  const next = Object.values(w.games).filter((g) => g.status === 'scheduled' && (g.homeId === sid || g.awayId === sid) && g.day >= w.day).sort((a, b) => a.day - b.day)[0];
  if (!next) return null;
  return <ScoutReport id={next.homeId === sid ? next.awayId : next.homeId} />;
}
