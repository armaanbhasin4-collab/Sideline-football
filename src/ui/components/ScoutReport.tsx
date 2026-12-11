import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { scoutEst } from '../../sim/recruiting';
import { SCOUT_LEVELS, scoutLevel, hsStats, keyTraits, otherPositions, verdict } from '../../sim/scouting';
import type { Prospect } from '../../sim/types';

/** Gem / bust badge, shown only once the staff's full report is in. */
export function VerdictTag({ p }: { p: Prospect }) {
  const { w } = useW();
  const sid = userSchool(w); if (!sid) return null;
  if (scoutLevel(scoutEst(w, p, sid).acc) < 3) return null;
  const v = verdict(w, p);
  return v.tag === 'as-rated' ? null : <span className={`vtag ${v.tag}`} title={v.text}>{v.tag === 'gem' ? '💎 Gem' : '⚠ Bust'}</span>;
}

export function ScoutReport({ p }: { p: Prospect }) {
  const { w } = useW();
  const sid = userSchool(w)!;
  const acc = scoutEst(w, p, sid).acc, lvl = scoutLevel(acc);
  const v = verdict(w, p), alts = otherPositions(p);
  return <div className="scoutrep">
    <div className="row"><span className="eyebrow">Scouting report</span><span className="grow" />
      <div className="sl-steps">{SCOUT_LEVELS.map((l, i) => <span key={l.label} className={lvl > i ? 'on' : ''} title={`Unlocks at ${l.acc}% confidence`}>{l.label}</span>)}</div></div>
    {lvl === 0 && <p className="muted small">Scout his film to unlock his senior-season stats (at {SCOUT_LEVELS[0].acc}% confidence; you're at {Math.round(acc)}%).</p>}
    {lvl >= 1 && <div className="hsstats"><span className="muted small">{p.kind === 'JUCO' ? 'Last JUCO season' : 'Senior season'} · {p.hs}</span><div>{hsStats(p).map((s) => <span key={s.label}><b>{s.v}</b>{s.label}</span>)}</div></div>}
    {lvl >= 2 ? <>
      <div className="traits">{keyTraits(p, acc).map((t) => <div key={t.k}><span>{t.name}</span><i><i style={{ width: `${t.v}%` }} /></i><b>{t.v}<small> ±{t.pm}</small></b></div>)}</div>
      <p className="small" style={{ margin: '6px 0' }}><b>Could also play:</b> {alts.length ? alts.map((a) => `${a.pos} (${a.ovr})`).join(', ') : `projects only at ${p.pos}`}</p>
    </> : lvl >= 1 && <p className="muted small">Keep scouting: at {SCOUT_LEVELS[1].acc}% you get his traits and other positions he could play.</p>}
    {lvl >= 3 ? <div className={`verdict ${v.tag}`}>{v.tag === 'gem' ? '💎 ' : v.tag === 'bust' ? '⚠ ' : ''}{v.text}</div>
      : lvl >= 2 && <p className="muted small">At {SCOUT_LEVELS[2].acc}% the staff will tell you whether he's a gem or a bust.</p>}
  </div>;
}
