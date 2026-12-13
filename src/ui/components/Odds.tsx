// The line and the expert picks for a game, shared by football and the basketball/baseball careers.
import { mlText, spreadText, type GameLine, type LineSport, type Pick } from '../../sim/picks';

export interface OddsProps {
  sport: LineSport; line: GameLine; picks: Pick[]; panel: string; show?: boolean;
  home: string; away: string; me?: string;
  abbr: (id: string) => string; color?: (id: string) => string;
}

export function OddsCard(p: OddsProps) {
  const { line, picks } = p;
  const forHome = picks.filter((x) => x.team === p.home).length;
  const split = [{ id: p.away, n: picks.length - forHome }, { id: p.home, n: forHome }];
  const meAgainst = p.me ? picks.filter((x) => x.team !== p.me).length : 0;
  const pct = Math.round(line.pHome * 100);
  return <div className={`odds ${p.show ? 'onshow' : ''}`}>
    <div className="row"><b>The line</b><span className="grow" /><span className="muted small">Win chance {p.abbr(p.away)} {100 - pct}% · {p.abbr(p.home)} {pct}%</span></div>
    <div className="oddsrow">
      <div><small>{p.sport === 'base' ? 'Run line' : 'Spread'}</small><b>{spreadText(line, p.abbr, p.sport)}</b></div>
      <div><small>Moneyline</small><b>{p.abbr(p.away)} {mlText(line.ml[p.away])}</b><b>{p.abbr(p.home)} {mlText(line.ml[p.home])}</b></div>
      <div><small>Over/under</small><b>{line.total}</b></div>
    </div>
    <div className="row" style={{ marginTop: 6 }}><b>{p.panel} picks</b><span className="grow" />
      {p.me && <span className={`pill ${meAgainst * 2 > picks.length ? 'bad' : 'good'}`}>{meAgainst === 0 ? 'Every pick is with you' : meAgainst === picks.length ? 'Nobody is picking you' : `${meAgainst} of ${picks.length} picked against you`}</span>}</div>
    <div className="pickbar">{split.map((s) => s.n > 0 && <span key={s.id} style={{ flex: s.n, background: p.color?.(s.id) ?? '#64748b' }}>{p.abbr(s.id)} {s.n}</span>)}</div>
    <div className="picks">{picks.map((x) => <div key={x.who + x.role} className={`pick ${x.guest ? 'guest' : ''}`}>
      <div><b>{x.who}</b><div className="muted small">{x.role}</div></div>
      <span className="pickteam" style={{ background: p.color?.(x.team) ?? '#334155' }}>{p.abbr(x.team)}</span>
    </div>)}</div>
    {picks.some((x) => x.guest) && <p className="muted small" style={{ margin: 0 }}>{picks.find((x) => x.guest)!.note}</p>}
  </div>;
}
