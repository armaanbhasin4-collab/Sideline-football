import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { bigBoard, pitchStay, STAY_PITCHES } from '../../sim/draft';
import { ovr } from '../../sim/players';
import { PlayerLink, SchoolLink } from './common';

/** NFL Draft tab: your players weighing the draft, the big board, and results. */
export function DraftTab() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w);
  const seasons = Object.keys(w.drafts ?? {}).map(Number).sort((a, b) => b - a);
  const [view, setView] = useState<'board' | number>(w.drafts?.[w.season] ? w.season : 'board');
  const weighing = sid ? w.programs[sid].roster.map((id) => w.players[id]).filter((p) => p?.draftDecision) : [];
  const board = view === 'board' ? bigBoard(w).slice(0, 120) : [];
  const cls = view !== 'board' ? w.drafts?.[view] : undefined;
  return <div>
    {weighing.length > 0 && <div className="card decision" style={{ marginBottom: 12 }}><h3>Your players weighing the draft</h3>
      {weighing.map((p) => { const d = p.draftDecision!; return <div key={p.id} className="draftrow">
        <div className="row"><PlayerLink id={p.id} /><span className="muted">{p.pos} · OVR {ovr(p)}</span><span className="grow" /><span className={`pill ${d.leaning > 0.6 ? 'bad' : d.leaning > 0.35 ? 'warn' : 'good'}`}>{Math.round(d.leaning * 100)}% leaning to declare</span></div>
        {p.stayPitched ? <p className="muted small">You made your pitch. Decision at the deadline.</p>
          : <div className="press-opts">{STAY_PITCHES.map((s) => <button key={s.key} onClick={() => { const r = pitchStay(w, p.id, s.key); toast(r.msg, r.ok); bump(); }}>{s.label}<span>{s.hint}</span></button>)}</div>}
      </div>; })}</div>}
    <div className="tabs">{['board' as const, ...seasons].map((s) => <button key={s} className={view === s ? 'on' : ''} onClick={() => setView(s)}>{s === 'board' ? 'Big board (projection)' : `${(s as number) + 1} draft`}</button>)}</div>
    {view === 'board' ? <div className="card"><p className="muted small" style={{ marginTop: 0 }}>Draft-eligible players: seniors out of eligibility plus underclassmen three years out of high school. Stock comes from ratings, position value, production, awards and team success. Underclassmen marked “early” still have to declare.</p>
      <table><thead><tr><th>#</th><th>Player</th><th>Pos</th><th>School</th><th className="num">OVR</th><th>Proj.</th><th /></tr></thead><tbody>
        {board.map((r, i) => <tr key={r.p.id} className={r.p.schoolId === sid ? 'me' : ''}><td>{i + 1}</td><td><PlayerLink id={r.p.id} /></td><td>{r.p.pos}</td><td>{r.p.schoolId && <SchoolLink id={r.p.schoolId} />}</td><td className="num">{ovr(r.p)}</td><td>{r.round ? `Round ${r.round}` : 'UDFA'}</td><td className="muted small">{r.p.declared ? 'declared' : r.early ? 'early' : 'senior'}</td></tr>)}
      </tbody></table></div>
      : cls && <div className="card"><h3>{cls.season + 1} NFL Draft</h3><p className="muted small" style={{ marginTop: -4 }}>{cls.picks.length} picks · {cls.undrafted} draft-eligible players went undrafted · pick order is simulated.</p>
        <table><thead><tr><th className="num">Pick</th><th>Rd</th><th>Team</th><th>Player</th><th>Pos</th><th>School</th></tr></thead><tbody>
          {cls.picks.map((pk) => <tr key={pk.overall} className={pk.schoolId === sid ? 'me' : ''}><td className="num">{pk.overall}</td><td>{pk.round}</td><td>{pk.team}</td><td>{w.players[pk.playerId] ? <PlayerLink id={pk.playerId} /> : pk.name}{pk.early ? <small className="muted"> (early)</small> : null}</td><td>{pk.pos}</td><td><SchoolLink id={pk.schoolId} /></td></tr>)}
        </tbody></table></div>}
  </div>;
}
