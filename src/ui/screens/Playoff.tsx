import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { allRecords, rankingRevealDays, rulesetFor } from '../../sim/season';
import { cfpField, heismanRace, statLine } from '../../sim/honors';
import { dateLabel } from '../../data/ruleset2026';
import { Logo, SchoolLink, PlayerLink } from '../components/common';
import { DraftTab } from '../components/Draft';
import { AllAmerica } from '../components/Trophies';
import { Bracket, HeismanShow, AwardsShow, moveOf, seedNote } from '../components/honors';

type Tab = 'rankings' | 'bracket' | 'heisman' | 'awards' | 'draft';

export function PlayoffScreen() {
  const { w, openSchool } = useW();
  const sid = userSchool(w);
  const h = w.honors && w.honors.season === w.season ? w.honors : undefined;
  const reveals = h?.reveals ?? [];
  const [tab, setTab] = useState<Tab>(w.postseason.cfp ? 'bracket' : 'rankings');
  const [pick, setPick] = useState(Math.max(0, reveals.length - 1));
  const recs = allRecords(w);
  const days = rankingRevealDays(w);
  const rv = reveals[pick];
  const nextReveal = days.find((d) => d > w.day);
  const heis = h?.heisman;

  return <div>
    <div className="playoff-hero">
      <div><span className="ph-kicker">{w.season} season</span><h2>College Football Playoff & Awards</h2>
        <p>{reveals.length ? `${reveals.length} committee ranking${reveals.length > 1 ? 's' : ''} released.` : `The committee's first ranking comes out ${dateLabel(days[0] ?? w.day)}, after week 9.`} {nextReveal ? `Next reveal: ${dateLabel(nextReveal)}.` : ''}</p></div>
      {w.postseason.cfp?.champion ? <div className="ph-champ"><Logo id={w.postseason.cfp.champion} size="lg" /><span>National champion<b>{w.schools[w.postseason.cfp.champion].name}</b></span></div>
        : heis?.winner ? <div className="ph-champ"><Logo id={heis.votes[0].schoolId} size="lg" /><span>Heisman winner<b>{w.players[heis.winner]?.first} {w.players[heis.winner]?.last}</b></span></div> : null}
    </div>
    <div className="tabs">{([['rankings', 'CFP rankings'], ['bracket', 'Bracket'], ['heisman', 'Heisman'], ['awards', 'Awards'], ['draft', 'NFL Draft']] as [Tab, string][]).map(([t, l]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>)}</div>

    {tab === 'rankings' && (rv ? <div className="card">
      <div className="row"><b>Ranking</b><select value={pick} onChange={(e) => setPick(+e.target.value)}>{reveals.map((r, i) => <option key={i} value={i}>{r.final ? 'Final' : `#${r.n}`} · {dateLabel(r.day)}</option>)}</select>
        <span className="muted" style={{ fontSize: 13 }}>Movement compares with the previous release.</span></div>
      <table style={{ marginTop: 8 }}><thead><tr><th>#</th><th /><th>Team</th><th>Conf</th><th className="num">Record</th><th>Playoff picture</th></tr></thead><tbody>
        {rv.top25.map((id, i) => { const mv = moveOf(rv, id); const inField = rv.seeds.includes(id); return <tr key={id} className={`${id === sid ? 'me' : ''} ${inField ? 'infield' : ''}`}>
          <td><b>{i + 1}</b></td><td><span className={`mv ${mv.cls}`}>{mv.txt}</span></td><td><SchoolLink id={id} /></td><td>{w.conferences[w.schools[id].conference].short}</td><td className="num">{rv.recs?.[id] ?? `${recs[id].w}-${recs[id].l}`}</td>
          <td style={{ fontSize: 12 }}>{inField ? <span className={`pill ${rv.seeds.indexOf(id) < 4 ? 'blue' : 'good'}`}>{seedNote(rv, id)}</span> : <span className="muted">{seedNote(rv, id)}</span>}</td></tr>; })}
      </tbody></table>
      {rv.seeds.filter((id) => !rv.top25.includes(id)).map((id) => <p key={id} className="muted" style={{ fontSize: 13 }}>Outside the top 25 but in the field as a conference champion: <SchoolLink id={id} /> (No. {rv.seeds.indexOf(id) + 1} seed).</p>)}
    </div> : <div className="card"><p>No committee rankings yet this season. Until then, the weekly poll on National World is the best guide.</p>
      <p className="muted">2026 reveal dates: {days.map((d) => dateLabel(d)).join(' · ')}; the final ranking and the field come on selection day.</p></div>)}

    {tab === 'bracket' && <div className="card">
      {w.postseason.cfp ? <><h3>{w.season} College Football Playoff</h3><Bracket seeds={w.postseason.cfp.seeds} games={w.postseason.cfp.games} /></>
        : rv ? <><h3>Projected bracket <span className="muted" style={{ font: '500 14px var(--body, inherit)' }}>from ranking {rv.final ? 'final' : `#${rv.n}`}</span></h3><Bracket seeds={rv.seeds} /></>
          : (() => { const f = cfpField(w, rulesetFor(w), w.rankings.fbs); return <><h3>Projected bracket <span className="muted" style={{ fontSize: 14 }}>from this week's poll (the committee has not ranked yet)</span></h3><Bracket seeds={f.seeds} /></>; })()}
    </div>}

    {tab === 'heisman' && (heis ? <div className="card"><HeismanShow stage={heis.winner ? 'ceremony' : 'finalists'} instant /></div> : <div className="card">
      <h3>Heisman watch</h3><p className="muted" style={{ marginTop: -4 }}>Production plus team success, the way voters lean. Finalists are announced the Monday after championship weekend; the trophy is presented that Saturday.</p>
      <table><thead><tr><th>#</th><th>Player</th><th>Pos</th><th>School</th><th>Season</th><th className="num">Index</th></tr></thead><tbody>
        {heismanRace(w, 12).map((c, i) => <tr key={c.p.id} className={c.p.schoolId === sid ? 'me' : ''}><td>{i + 1}</td><td><PlayerLink id={c.p.id} /></td><td>{c.p.pos}</td><td>{c.p.schoolId && <button className="link" onClick={() => openSchool(c.p.schoolId!)}>{w.schools[c.p.schoolId].abbr}</button>}</td><td style={{ fontSize: 12 }}>{statLine(c.p)}</td><td className="num">{Math.round(c.score)}</td></tr>)}
      </tbody></table></div>)}

    {tab === 'draft' && <DraftTab />}
    {tab === 'awards' && <><div className="card"><h3>National awards</h3><AwardsShow instant /></div><div className="card" style={{ marginTop: 10 }}><AllAmerica /></div></>}
  </div>;
}
