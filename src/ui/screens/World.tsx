import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { allRecords, confStandings, rankOf } from '../../sim/season';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink, Logo } from '../components/common';
import { BoxView } from './GameDay';
import type { GameRef } from '../../sim/types';

type Tab = 'rankings' | 'standings' | 'scores' | 'postseason' | 'news' | 'history' | 'schools';

export function WorldScreen() {
  const { w, arg, go, openSchool } = useW();
  const sid = userSchool(w);
  const [tab, setTab] = useState<Tab>('rankings');
  const [sub, setSub] = useState<'fbs' | 'fcs'>(sid && w.schools[sid].subdivision === 'FCS' ? 'fcs' : 'fbs');
  const [conf, setConf] = useState(sid ? w.schools[sid].conference : 'sec');
  const games = Object.values(w.games).filter((g) => g.season === w.season);
  const weeks = [...new Set(games.map((g) => g.week))].sort((a, b) => a - b);
  const lastWeek = games.filter((g) => g.status === 'final').reduce((m, g) => Math.max(m, g.week), weeks[0] ?? 1);
  const [week, setWeek] = useState(lastWeek);
  const [q, setQ] = useState(''), [newsQ, setNewsQ] = useState('');
  const [hist, setHist] = useState(0);
  if (arg?.startsWith('box:')) return <div><button className="small" onClick={() => go('world')}>← Back</button><BoxView boxId={arg.slice(4)} /></div>;
  const recs = allRecords(w);
  const score = (g: GameRef) => <div key={g.id} className="row" style={{ fontSize: 13, padding: '3px 0', borderBottom: '1px solid #f1f5f9' }}>
    <span style={{ minWidth: 200 }}><SchoolLink id={g.awayId} rank /></span><b style={{ minWidth: 24 }} className="num">{g.result?.away ?? ''}</b>
    <span className="muted">{g.neutral ? 'vs' : '@'}</span>
    <span style={{ minWidth: 200 }}><SchoolLink id={g.homeId} rank /></span><b style={{ minWidth: 24 }} className="num">{g.result?.home ?? ''}</b>
    <span className="muted" style={{ fontSize: 11 }}>{g.result?.ot ? `${g.result.ot}OT · ` : ''}{g.name ?? (g.round ?? '')}{!g.result ? dateLabel(g.day) : ''}</span>
    {g.result && <button className="small ghost" onClick={() => go('world', `box:${g.result!.boxId}`)}>box</button>}</div>;
  const confs = Object.values(w.conferences).filter((c) => !c.id.startsWith('ind')).sort((a, b) => (a.subdivision === b.subdivision ? a.name.localeCompare(b.name) : a.subdivision === 'FBS' ? -1 : 1));
  const ps = w.postseason;
  const pgames = (ids: string[] | undefined) => (ids ?? []).map((id) => w.games[id]).filter(Boolean);
  const arch = w.archive.seasons[w.archive.seasons.length - 1 - hist];
  return (
    <div>
      <h2>National world — {w.season}</h2>
      <div className="tabs">{(['rankings', 'standings', 'scores', 'postseason', 'news', 'history', 'schools'] as Tab[]).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'rankings' && <div className="card">
        <div className="tabs"><button className={sub === 'fbs' ? 'on' : ''} onClick={() => setSub('fbs')}>FBS Top 25</button><button className={sub === 'fcs' ? 'on' : ''} onClick={() => setSub('fcs')}>FCS Top 25</button></div>
        <table><thead><tr><th>#</th><th>Team</th><th>Conf</th><th className="num">Record</th><th className="num">PF</th><th className="num">PA</th></tr></thead><tbody>
          {w.rankings[sub].slice(0, 25).map((id, i) => <tr key={id} className={id === sid ? 'me' : ''}><td>{i + 1}</td><td><SchoolLink id={id} /></td><td>{w.conferences[w.schools[id].conference].short}</td><td className="num">{recs[id].w}-{recs[id].l}</td><td className="num">{recs[id].pf}</td><td className="num">{recs[id].pa}</td></tr>)}
        </tbody></table><p className="muted" style={{ fontSize: 12 }}>Simulated poll based on results, schedule strength and margin. Updated weekly.</p></div>}
      {tab === 'standings' && <div className="card">
        <select value={conf} onChange={(e) => setConf(e.target.value)}>{confs.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.subdivision})</option>)}</select>
        <table style={{ marginTop: 8 }}><thead><tr><th>Team</th><th className="num">Conf</th><th className="num">Overall</th><th className="num">PF</th><th className="num">PA</th><th>Note</th></tr></thead><tbody>
          {confStandings(w, conf).map((r) => <tr key={r.id} className={r.id === sid ? 'me' : ''}><td><SchoolLink id={r.id} rank /></td><td className="num">{r.cw}-{r.cl}</td><td className="num">{r.w}-{r.l}</td><td className="num">{r.pf}</td><td className="num">{r.pa}</td><td className="muted" style={{ fontSize: 12 }}>{r.tiebreak ?? ''}{ps.confChamps[conf] === r.id ? ' 🏆 champion' : ''}</td></tr>)}
        </tbody></table></div>}
      {tab === 'scores' && <div className="card">
        <div className="row"><span>Week</span><select value={week} onChange={(e) => setWeek(+e.target.value)}>{weeks.map((x) => <option key={x} value={x}>{x}</option>)}</select>
          <div className="tabs" style={{ margin: 0 }}><button className={sub === 'fbs' ? 'on' : ''} onClick={() => setSub('fbs')}>FBS</button><button className={sub === 'fcs' ? 'on' : ''} onClick={() => setSub('fcs')}>FCS</button></div></div>
        <div style={{ marginTop: 8 }}>{games.filter((g) => g.week === week && (w.schools[g.homeId].subdivision.toLowerCase() === sub || w.schools[g.awayId].subdivision.toLowerCase() === sub)).sort((a, b) => Math.min(rankOf(w, a.homeId), rankOf(w, a.awayId)) - Math.min(rankOf(w, b.homeId), rankOf(w, b.awayId))).map(score)}</div></div>}
      {tab === 'postseason' && <div className="grid2">
        <div className="card"><h3>College Football Playoff (12 teams){ps.cfp?.champion && <> — 🏆 <SchoolLink id={ps.cfp.champion} /></>}</h3>
          {ps.cfp ? <><div style={{ fontSize: 13 }}>Seeds: {ps.cfp.seeds.map((id, i) => <span key={id}>{i + 1}. {w.schools[id].abbr}{i < ps.cfp!.seeds.length - 1 ? ' · ' : ''}</span>)}</div>{pgames(ps.cfp.games).map(score)}</> : <p className="muted">Field selected after conference championship weekend.</p>}</div>
        <div className="card"><h3>FCS Playoffs (24 teams){ps.fcs?.champion && <> — 🏆 <SchoolLink id={ps.fcs.champion} /></>}</h3>
          {ps.fcs ? <>{pgames(ps.fcs.games).map(score)}</> : <p className="muted">Field selected after the FCS regular season.</p>}</div>
        <div className="card" style={{ gridColumn: '1 / -1' }}><h3>Bowls ({ps.bowls.length}) & Celebration Bowl</h3>
          {ps.bowls.length > 0 && <table style={{ marginBottom: 8 }}><thead><tr><th>Bowl</th><th>Date</th><th>Matchup</th><th>Selected via</th><th className="num">Score</th><th /></tr></thead><tbody>
            {pgames(ps.bowls).sort((a, b) => a.day - b.day).map((g) => <tr key={g.id} className={g.homeId === sid || g.awayId === sid ? 'me' : ''}><td><b>{g.name}</b><div className="muted" style={{ fontSize: 11 }}>{g.site}</div></td><td>{dateLabel(g.day)}</td>
              <td><SchoolLink id={g.homeId} rank /> vs <SchoolLink id={g.awayId} rank /></td><td className="muted" style={{ fontSize: 12 }}>{g.selection ? `${g.selection[0]} · ${g.selection[1]}` : ''}</td>
              <td className="num">{g.result ? `${g.result.home}-${g.result.away}` : ''}</td><td>{g.result && <button className="small ghost" onClick={() => go('world', `box:${g.result!.boxId}`)}>box</button>}</td></tr>)}
          </tbody></table>}{games.filter((g) => g.kind === 'celebration').map(score)}{ps.bowls.length === 0 && <p className="muted">Bowl matchups are set after the regular season.</p>}</div>
        <div className="card"><h3>Conference champions</h3>{Object.entries(ps.confChamps).map(([cid, id]) => <div key={cid} style={{ fontSize: 13 }}>{w.conferences[cid]?.short}: <SchoolLink id={id} /></div>)}{Object.keys(ps.confChamps).length === 0 && <p className="muted">Not decided yet.</p>}</div>
      </div>}
      {tab === 'news' && <div className="card"><input placeholder="Filter news…" value={newsQ} onChange={(e) => setNewsQ(e.target.value)} style={{ marginBottom: 8, width: 300 }} />
        {[...w.news].reverse().filter((n) => n.text.toLowerCase().includes(newsQ.toLowerCase())).slice(0, 200).map((n) => <div key={n.id} style={{ fontSize: 13, padding: '4px 0', borderBottom: '1px solid #f1f5f9' }}><span className="muted">{dateLabel(n.day)}</span> <span className="pill">{n.kind}</span> {n.text}</div>)}</div>}
      {tab === 'history' && <div className="card">
        {w.archive.seasons.length === 0 ? <p className="muted">History builds after your first completed season.</p> : <>
          <select value={hist} onChange={(e) => setHist(+e.target.value)}>{w.archive.seasons.map((s, i) => <option key={s.season} value={w.archive.seasons.length - 1 - i}>{s.season}</option>).reverse()}</select>
          {arch && <div className="grid2" style={{ marginTop: 10 }}>
            <div><h3>Champions</h3><div style={{ fontSize: 13 }}>CFP: {arch.champions.cfp ? <SchoolLink id={arch.champions.cfp} /> : '—'}<br />FCS: {arch.champions.fcs ? <SchoolLink id={arch.champions.fcs} /> : '—'}</div>
              <h3 style={{ marginTop: 10 }}>Final FBS Top 25</h3><ol style={{ fontSize: 13 }}>{arch.finalTop25.map((id) => <li key={id}><SchoolLink id={id} /></li>)}</ol></div>
            <div><h3>Awards</h3><ul style={{ fontSize: 13 }}>{arch.awards.map((a, i) => <li key={i}>{a}</li>)}</ul><h3>Coaching changes</h3><ul style={{ fontSize: 13, maxHeight: 300, overflow: 'auto' }}>{arch.coachingChanges.map((a, i) => <li key={i}>{a}</li>)}</ul></div>
          </div>}</>}</div>}
      {tab === 'schools' && <div className="card"><input placeholder="Search all 266 programs…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 300 }} />
        <div className="grid3" style={{ marginTop: 10 }}>{Object.values(w.schools).filter((s) => (s.name + s.nickname + s.state).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60).map((s) => <button key={s.id} className="row" style={{ justifyContent: 'flex-start' }} onClick={() => openSchool(s.id)}><Logo id={s.id} sm /> {s.name} <span className="muted" style={{ fontSize: 12 }}>{recs[s.id].w}-{recs[s.id].l}</span></button>)}</div></div>}
    </div>
  );
}
