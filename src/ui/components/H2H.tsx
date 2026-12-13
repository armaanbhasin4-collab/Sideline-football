// Head-to-head panel shared by football and the basketball/baseball careers.
// Records start when the save starts: nothing before it is invented.
import { teamVsTeam, coachVsSchool, coachVsCoach, recordText, type H2HBook, type H2HView } from '../../sim/h2h';

export interface H2HProps {
  book: H2HBook | undefined;
  me: string; opp: string;
  /** the user's coach and the opposing head coach (if any) */
  myCoach?: string; oppCoach?: string;
  school: (id: string) => string;
  coach: (id: string) => string;
  date: (day: number) => string;
}

function Tile({ title, v, sub }: { title: string; v: H2HView | null; sub?: string }) {
  const tone = !v || v.w === v.l ? '' : v.w > v.l ? 'good' : 'bad';
  return <div className={`tile ${tone === 'bad' ? 'warn' : ''}`}>
    <small>{title}</small>
    <b className={tone}>{recordText(v)}</b>
    <small>{v ? (v.streak ? `Current streak ${v.streak}` : 'Series level') : sub ?? 'First meeting'}</small>
  </div>;
}

export function H2HCard(p: H2HProps) {
  const series = teamVsTeam(p.book, p.me, p.opp);
  const cs = p.myCoach ? coachVsSchool(p.book, p.myCoach, p.opp) : null;
  const cc = p.myCoach && p.oppCoach && p.oppCoach !== p.myCoach ? coachVsCoach(p.book, p.myCoach, p.oppCoach) : null;
  const theirs = p.oppCoach ? coachVsSchool(p.book, p.oppCoach, p.me) : null;
  const meA = p.school(p.me), opA = p.school(p.opp);
  const oppName = p.oppCoach ? p.coach(p.oppCoach) : '';
  return <div className="h2h">
    <div className="row"><b>Head to head</b><span className="grow" /><span className="muted small">Since this save began</span></div>
    <div className="tiles h2htiles">
      <Tile title={`${meA} vs ${opA}`} v={series} />
      {p.myCoach && <Tile title={`You vs ${opA}`} v={cs} sub="You have not faced them" />}
      {p.myCoach && p.oppCoach && <Tile title={`You vs ${oppName}`} v={cc} sub="You have not faced this coach" />}
      {p.oppCoach && <Tile title={`${oppName} vs ${meA}`} v={theirs} sub={`Has not faced ${meA}`} />}
    </div>
    {series && series.rows.length > 0 ? <table className="h2hrows"><tbody>{series.rows.slice(0, 5).map((r, i) => {
      const res = r.mine > r.theirs ? 'W' : r.mine < r.theirs ? 'L' : 'T';
      return <tr key={i}>
        <td className="small muted">{r.season} · {p.date(r.day)}</td>
        <td><b className={res === 'W' ? 'good' : res === 'L' ? 'bad' : ''}>{res} {r.mine}-{r.theirs}</b></td>
        <td className="small">{r.site === 'neutral' ? 'Neutral site' : r.site === 'home' ? 'Home' : 'Away'}{r.name ? ` · ${r.name}` : ''}</td>
      </tr>;
    })}</tbody></table> : <p className="muted small">No meetings yet in this save. This will be the first.</p>}
  </div>;
}

/** Compact "Series 3-1" text for schedule rows; empty before the first meeting. */
export function seriesLabel(book: H2HBook | undefined, me: string, opp: string) {
  const v = teamVsTeam(book, me, opp);
  return v ? `Series ${recordText(v)}${v.streak ? ` (${v.streak})` : ''}` : '';
}
