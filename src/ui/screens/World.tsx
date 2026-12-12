import { useState } from 'react';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { allRecords, confStandings, rankOf } from '../../sim/season';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink, Logo } from '../components/common';
import { BoxView } from './GameDay';
import type { GameRef, RealignMove } from '../../sim/types';
import { realignment } from '../../sim/realign';
import { toggleWatch } from '../../sim/actions';
import { Commissioner } from '../components/Commissioner';

type Tab = 'rankings' | 'standings' | 'scores' | 'postseason' | 'news' | 'history' | 'records' | 'realignment' | 'schools' | 'commissioner';

export function WorldScreen() {
  const { w, arg, go, openSchool, spectate, toast, bump } = useW();
  const sid = userSchool(w);
  const [tab, setTab] = useState<Tab>(arg?.startsWith('commissioner') ? 'commissioner' : 'rankings');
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
    {g.result && <button className="small ghost" onClick={() => go('world', `box:${g.result!.boxId}`)}>box</button>}
    {!g.result && g.status === 'scheduled' && g.homeId !== sid && g.awayId !== sid && (g.day === w.day ? <button className="small go" onClick={() => spectate(g.id)}>Watch</button> : <button className={`small ${w.user.watch?.includes(g.id) ? 'primary' : 'ghost'}`} onClick={() => { const r = toggleWatch(w, g.id); toast(r.msg, r.ok); bump(); }}>{w.user.watch?.includes(g.id) ? '✓ watching' : '+ watch'}</button>)}</div>;
  const confs = Object.values(w.conferences).filter((c) => !c.id.startsWith('ind')).sort((a, b) => (a.subdivision === b.subdivision ? a.name.localeCompare(b.name) : a.subdivision === 'FBS' ? -1 : 1));
  const ps = w.postseason;
  const pgames = (ids: string[] | undefined) => (ids ?? []).map((id) => w.games[id]).filter(Boolean);
  const arch = w.archive.seasons[w.archive.seasons.length - 1 - hist];
  return (
    <div>
      <h2>National world — {w.season}</h2>
      <div className="tabs">{(['rankings', 'standings', 'scores', 'postseason', 'news', 'history', 'records', 'realignment', 'schools', 'commissioner'] as Tab[]).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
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
      {tab === 'records' && <RecordBook />}
      {tab === 'realignment' && <Realignment />}
      {tab === 'commissioner' && <Commissioner key={arg ?? ''} initial={arg?.startsWith('commissioner:') ? arg.slice(13) : undefined} />}
      {tab === 'schools' && <div className="card"><input placeholder={`Search all ${Object.keys(w.schools).length} programs…`} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 300 }} />
        <div className="grid3" style={{ marginTop: 10 }}>{Object.values(w.schools).filter((s) => (s.name + s.nickname + s.state).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60).map((s) => <button key={s.id} className="row" style={{ justifyContent: 'flex-start' }} onClick={() => openSchool(s.id)}><Logo id={s.id} sm /> {s.name} <span className="muted" style={{ fontSize: 12 }}>{recs[s.id].w}-{recs[s.id].l}</span></button>)}</div></div>}
    </div>
  );
}

/** All-time records across every archived season of this career. */
function RecordBook() {
  const { w } = useW();
  const sid = userSchool(w);
  const seasons = w.archive.seasons;
  if (!seasons.length) return <div className="card"><p className="muted">The record book fills in after your first completed season.</p></div>;
  const rows = Object.values(w.schools).map((s) => {
    const h = w.programs[s.id].history.filter((r) => seasons.some((a) => a.season === r.season));
    const wins = h.reduce((a, r) => a + r.w, 0), losses = h.reduce((a, r) => a + r.l, 0);
    const titles = seasons.filter((a) => a.champions.cfp === s.id || a.champions.fcs === s.id).map((a) => a.season);
    const conf = seasons.filter((a) => Object.values(a.champions.conf).includes(s.id)).length;
    const top25 = seasons.filter((a) => a.finalTop25.includes(s.id)).length;
    return { s, wins, losses, titles, conf, top25 };
  }).filter((r) => r.wins + r.losses > 0);
  const best = [...rows].sort((a, b) => b.titles.length - a.titles.length || b.conf - a.conf || b.wins - a.wins).slice(0, 25);
  const mine = rows.find((r) => r.s.id === sid);
  return <div className="grid2">
    <div className="card" style={{ gridColumn: '1 / -1' }}><h3>Dynasties since {seasons[0].season}</h3>
      <table><thead><tr><th>#</th><th>Program</th><th className="num">W-L</th><th className="num">Win %</th><th className="num">Conf titles</th><th className="num">Final top 25</th><th>National titles</th></tr></thead><tbody>
        {best.map((r, i) => <tr key={r.s.id} className={r.s.id === sid ? 'me' : ''}><td>{i + 1}</td><td><SchoolLink id={r.s.id} /></td><td className="num">{r.wins}-{r.losses}</td><td className="num">{(r.wins / Math.max(1, r.wins + r.losses)).toFixed(3).replace(/^0/, '')}</td><td className="num">{r.conf}</td><td className="num">{r.top25}</td><td>{r.titles.length ? `${r.titles.length} (${r.titles.join(', ')})` : ''}</td></tr>)}
      </tbody></table></div>
    {mine && <div className="card"><h3>{mine.s.name}</h3><p>{mine.wins}-{mine.losses} over {seasons.length} season{seasons.length === 1 ? '' : 's'} · {mine.conf} conference title{mine.conf === 1 ? '' : 's'} · {mine.titles.length} national title{mine.titles.length === 1 ? '' : 's'}</p>
      <table><thead><tr><th>Season</th><th className="num">W-L</th><th className="num">Conf</th><th>Finish</th></tr></thead><tbody>{w.programs[mine.s.id].history.slice(-12).reverse().map((r) => <tr key={r.season}><td>{r.season}</td><td className="num">{r.w}-{r.l}</td><td className="num">{r.cw}-{r.cl}</td><td className="muted">{r.rank ? `#${r.rank}` : ''}{r.postseason ? ` · ${r.postseason}` : ''}</td></tr>)}</tbody></table></div>}
    <div className="card"><h3>National champions</h3><table><thead><tr><th>Season</th><th>CFP</th><th>FCS</th></tr></thead><tbody>{[...seasons].reverse().map((a) => <tr key={a.season}><td>{a.season}</td><td>{a.champions.cfp ? <SchoolLink id={a.champions.cfp} /> : '—'}</td><td>{a.champions.fcs ? <SchoolLink id={a.champions.fcs} /> : '—'}</td></tr>)}</tbody></table></div>
  </div>;
}

/** Conference moves: FCS schools reclassifying to FBS and Group of Five programs moving up. */
function Realignment() {
  const { w } = useW();
  const ra = realignment(w);
  const conf = (id: string) => w.conferences[id]?.short ?? id;
  const row = (m: RealignMove, i: number) => <div key={i} className="move"><Logo id={m.schoolId} /><div><b><SchoolLink id={m.schoolId} logo={false} /></b>
    <small>{conf(m.from)} ({m.fromSub}) → {conf(m.to)} ({m.toSub}) · announced {m.announced}, effective {m.effective}</small></div>
    <span className={`pill ${m.kind === 'power' ? 'warn' : 'good'}`}>{m.kind === 'power' ? 'Power move' : m.kind === 'custom' ? 'Commissioner' : 'FCS → FBS'}</span></div>;
  const fbs = Object.values(w.schools).filter((s) => s.subdivision === 'FBS').length;
  return <div className="grid2">
    <div className="card"><h3>Announced moves</h3>{ra.pending.length ? <div className="moves">{ra.pending.map(row)}</div> : <p className="muted">No moves pending. Strong FCS programs with big stadiums and winning records get FBS invitations. Schools only move up: nobody drops from FBS to FCS.</p>}</div>
    <div className="card"><h3>Completed moves</h3>{ra.history.length ? <div className="moves">{[...ra.history].reverse().map(row)}</div> : <p className="muted">None yet. FBS has {fbs} programs.</p>}
      <p className="muted" style={{ fontSize: 12 }}>Moves after 2026 are alternate history and don't predict real decisions. FBS now has {fbs} programs.</p></div>
  </div>;
}
