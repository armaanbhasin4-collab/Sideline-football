import { useState } from 'react';
import { RivalryTag } from '../components/Venue';
import { useW, money, type Screen } from '../state';
import { userCoach, userSchool } from '../../sim/world';
import { pendingDecisions } from '../../sim/decisions';
import { teamRecord, rankOf, userGameToday, confStandings } from '../../sim/season';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink, Bar, Logo } from '../components/common';
import { Stadium } from '../components/art';
import { available } from '../../sim/finance';
import { unseenCeremonies } from '../../sim/honors';
import { seedNote } from '../components/honors';
import { unitTalent, grade, leaders, LEADER_CATS, recentRanked } from '../dash';
import type { GameRef } from '../../sim/types';
import { TodaysGames } from '../components/Watch';
import { LockerRoom } from '../components/Stories';
import { Feed, GameplanCard } from '../components/Media';
import { TvSchedule } from '../components/Tv';

function Tile({ label, v, sub, meter, tone }: { label: string; v: string | number; sub?: string; meter?: number; tone?: 'good' | 'warn' | 'bad' }) {
  return <div className={`tile ${tone ?? ''}`}><span className="eyebrow">{label}</span><b>{v}</b>{sub && <small>{sub}</small>}
    {meter !== undefined && <i className="meter"><i style={{ width: `${Math.max(3, Math.min(100, meter))}%` }} /></i>}</div>;
}

/** Team-coloured result or preview card. */
function GameCard({ g, me, label }: { g: GameRef; me: string; label: string }) {
  const { w, go } = useW();
  const opp = g.homeId === me ? g.awayId : g.homeId, o = w.schools[opp], m = w.schools[me];
  const r = g.result, mine = r ? (g.homeId === me ? r.home : r.away) : 0, theirs = r ? (g.homeId === me ? r.away : r.home) : 0;
  const rk = rankOf(w, opp), orec = teamRecord(w, opp);
  return <button className="gcard" onClick={() => go(r ? 'calendar' : 'game')} style={{ ['--c1' as any]: m.colors[0], ['--c2' as any]: o.colors[0] }}>
    <span className="eyebrow">{label} · {g.name ?? `Week ${g.week}`} · {dateLabel(g.day)}</span>
    <div className="gc-row"><Logo id={me} /><b>{m.abbr}</b>{r && <span className={`gc-score ${mine > theirs ? 'w' : ''}`}>{mine}</span>}</div>
    <div className="gc-row"><Logo id={opp} /><b>{rk <= 25 ? <small>#{rk} </small> : null}{o.abbr} <small className="muted">{orec.w}-{orec.l}</small></b>{r && <span className={`gc-score ${theirs > mine ? 'w' : ''}`}>{theirs}</span>}</div>
    <span className="gc-foot">{r ? <><span className={`pill ${mine > theirs ? 'good' : 'bad'}`}>{mine > theirs ? 'W' : 'L'}{r.ot ? ` · ${r.ot}OT` : ''}</span> {g.homeId === me ? 'Home' : g.neutral ? 'Neutral' : 'Away'}</> : <>{g.homeId === me ? 'Home' : g.neutral ? 'Neutral site' : `at ${o.name}`} · {g.day - w.day <= 0 ? 'kickoff today' : `${g.day - w.day} days`}</>}</span>
  </button>;
}

/** Scores from the latest week involving ranked teams, as a swipeable strip. */
function Top25Strip() {
  const { w, openSchool } = useW();
  const sid = userSchool(w);
  const sub = sid && w.schools[sid].subdivision === 'FCS' ? 'fcs' : 'fbs';
  const { week, games } = recentRanked(w, sub);
  if (!games.length) return null;
  const top = w.rankings[sub];
  const line = (id: string, pts: number, win: boolean) => { const i = top.indexOf(id); return <div className={`ts-line ${win ? 'w' : ''}`}><Logo id={id} sm /><button className="link" onClick={() => openSchool(id)}>{i >= 0 && i < 25 && <small>{i + 1} </small>}{w.schools[id].abbr}</button><b>{pts}</b></div>; };
  return <section className="sect"><div className="sect-h"><h3>Top 25 results</h3><span className="muted">Week {week}</span></div>
    <div className="hscroll">{games.map((g) => <div key={g.id} className="tscore">{line(g.awayId, g.result!.away, g.result!.away > g.result!.home)}{line(g.homeId, g.result!.home, g.result!.home > g.result!.away)}<span className="muted">Final{g.result!.ot ? ` · ${g.result!.ot}OT` : ''}</span></div>)}</div></section>;
}

/** League leaders carousel: one card per stat. */
function Leaders() {
  const { w, openPlayer } = useW();
  const sid = userSchool(w);
  const sub = sid ? w.schools[sid].subdivision : 'FBS';
  const cats = LEADER_CATS.map((c) => ({ c, top: leaders(w, c.stat, sub) })).filter((x) => x.top.length);
  if (!cats.length) return null;
  return <section className="sect"><div className="sect-h"><h3>League leaders</h3><span className="muted">{sub} · {w.season}</span></div>
    <div className="hscroll snap">{cats.map(({ c, top }) => { const p0 = w.players[top[0].id], s0 = w.schools[p0.schoolId!];
      return <div key={c.key} className="leadcard" style={{ ['--tc' as any]: s0.colors[0] }}>
        <span className="eyebrow">{c.label}</span>
        <button className="lc-top" onClick={() => openPlayer(p0.id)}><Logo id={s0.id} size="lg" /><div><b>{p0.first} {p0.last}</b><small>{p0.pos} · {s0.name}</small><strong>{top[0].v.toLocaleString()}</strong><small>{c.fmt?.(p0.stats)}</small></div></button>
        <ol start={2}>{top.slice(1).map((t) => { const p = w.players[t.id]; return <li key={t.id} className={p.schoolId === sid ? 'me' : ''}><button className="link" onClick={() => openPlayer(p.id)}>{p.first[0]}. {p.last}</button><span className="muted">{w.schools[p.schoolId!].abbr}</span><b>{t.v.toLocaleString()}</b></li>; })}</ol>
      </div>; })}</div></section>;
}

export function Home() {
  const { w, go, bump, watch } = useW();
  const c = userCoach(w), sid = userSchool(w);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread' | 'action'>('all');
  const ds = pendingDecisions(w);
  const inbox = [...w.inbox].reverse().filter((m) => filter === 'all' || (filter === 'unread' ? !m.read : m.action && !m.action.resolved)).slice(0, 80);
  const upcoming = sid ? Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === sid || g.awayId === sid)).sort((a, b) => a.day - b.day) : [];
  const nextG = upcoming.find((g) => g.status !== 'final');
  const lastG = [...upcoming].reverse().find((g) => g.status === 'final');
  const rec = sid ? teamRecord(w, sid) : null;
  const pr = sid ? w.programs[sid] : null;
  const myUnit = c.job?.role === 'OC' ? 'offense' : c.job?.role === 'DC' ? 'defense' : null;
  return (
    <div>
      {(() => {
        const school = sid ? w.schools[sid] : null;
        const opp = nextG && sid ? (nextG.homeId === sid ? nextG.awayId : nextG.homeId) : null;
        const today = !!userGameToday(w);
        return <div className="hero">
          <Stadium c1={school?.colors[0] ?? '#1d8a3d'} c2={school?.colors[1] ?? '#ffffff'} name={(school?.name ?? 'Sideline').toUpperCase()} seed={(sid ?? 'x').length * 13 + w.season} />
          <div className="over">
            <div className="plate">
              <h2>Good {['morning', 'afternoon', 'evening'][w.day % 3]}, Coach {c.last}</h2>
              <div className="muted" style={{ fontWeight: 600 }}>{school ? `${c.job?.role === 'HC' ? 'Head coach' : c.job?.role === 'OC' ? 'Offensive coordinator' : 'Defensive coordinator'}, ${school.name} ${school.nickname}` : 'Between jobs: watch Staff & Career for openings'}</div>
              <div className="row" style={{ marginTop: 8 }}>{ds.length > 0 ? <><span className="pill warn">{ds.length} to handle</span><span style={{ fontSize: 14 }}>{ds[0].text}</span></> : <span className="pill good">All clear</span>}</div>
            </div>
            {nextG && opp && sid ? <div className="matchup">
              <Logo id={nextG.awayId} size="lg" />
              <div style={{ display: 'grid', gap: 6, justifyItems: 'center' }}><span className="vs">{nextG.neutral ? 'VS' : 'AT'}</span><span className="when">{nextG.name ?? `Week ${nextG.week}`}<br />{dateLabel(nextG.day)}</span>
                <RivalryTag a={nextG.homeId} b={nextG.awayId} />
                {today ? <button className="go" onClick={() => go('game')}>Play the game</button> : <span className="when">{nextG.day - w.day} day{nextG.day - w.day === 1 ? '' : 's'} away</span>}</div>
              <Logo id={nextG.homeId} size="lg" />
            </div> : <div className="matchup"><span className="when">No game scheduled</span></div>}
          </div>
        </div>;
      })()}
      {sid && pr && <div className="statgrid">
        <Tile label="Record" v={rec ? `${rec.w}-${rec.l}` : '—'} sub={`${rankOf(w, sid) <= 25 ? `#${rankOf(w, sid)} in ${w.schools[sid].subdivision}` : 'Unranked'}`} />
        <Tile label="Prestige" v={Math.round(pr.prestige)} sub={grade(pr.prestige)} meter={pr.prestige} />
        <Tile label="Offense talent" v={unitTalent(w, sid, 'offense')} sub={grade(unitTalent(w, sid, 'offense'))} meter={unitTalent(w, sid, 'offense')} />
        <Tile label="Defense talent" v={unitTalent(w, sid, 'defense')} sub={grade(unitTalent(w, sid, 'defense'))} meter={unitTalent(w, sid, 'defense')} />
        <Tile label="Job security" v={Math.round(c.security)} sub={c.security < 35 ? 'Hot seat' : c.security < 60 ? 'Under watch' : 'Secure'} meter={c.security} tone={c.security < 35 ? 'bad' : c.security < 60 ? 'warn' : 'good'} />
        <Tile label={myUnit ? `Open ${myUnit} NIL` : 'Open NIL pool'} v={money(myUnit ? available(w, sid, myUnit) : available(w, sid, 'offense') + available(w, sid, 'defense'))} sub="Uncommitted athlete comp" />
      </div>}
      {sid && <div className="gamecards">
        {lastG ? <GameCard g={lastG} me={sid} label="Last game" /> : <div className="gcard empty"><span className="eyebrow">Last game</span><p className="muted">Season opener ahead.</p></div>}
        {nextG ? <GameCard g={nextG} me={sid} label={userGameToday(w) ? 'Today' : 'Next game'} /> : <div className="gcard empty"><span className="eyebrow">Next game</span><p className="muted">No game scheduled.</p></div>}
      </div>}
      <Top25Strip />
      <LockerRoom />
      {sid && <div className="grid2" style={{ marginTop: 16 }}><Feed /><div><GameplanCard /><div style={{ marginTop: 12 }}><TvSchedule /></div></div></div>}
      <Leaders />
      <div style={{ marginTop: 16 }}><TodaysGames compact /></div>
      {(() => {
        const h = w.honors && w.honors.season === w.season ? w.honors : undefined;
        const rv = h?.reveals[h.reveals.length - 1];
        const un = unseenCeremonies(w);
        const last = h?.ceremonies[h.ceremonies.length - 1];
        if (!rv && !last) return null;
        return <div className="card picture" style={{ marginTop: 16 }}>
          <div className="row"><h3 style={{ margin: 0 }}>{rv ? `Playoff picture · CFP rankings ${rv.final ? '(final)' : `#${rv.n}`}` : 'Season honors'}</h3>
            {sid && rv && <span className="pill warn">{rv.top25.includes(sid) ? `You: #${rv.top25.indexOf(sid) + 1}${rv.seeds.includes(sid) ? ` · ${seedNote(rv, sid)}` : ''}` : rv.seeds.includes(sid) ? seedNote(rv, sid) : 'You: unranked'}</span>}
            <span className="grow" />
            {(un[0] ?? last) && <button className="go small" onClick={() => watch((un[0] ?? last)!)}>{un.length ? '▶ Watch' : '▶ Replay'}: {(un[0] ?? last)!.title}</button>}
            <button className="small" onClick={() => go('playoff')}>CFP & Awards</button></div>
          {rv && <div className="seedstrip">{rv.seeds.map((id, i) => <button key={id} className={id === sid ? 'mine' : ''} style={{ ['--tc' as any]: w.schools[id].colors[0] }} onClick={() => go('playoff')} title={w.schools[id].name}><span>{i + 1}</span><Logo id={id} sm /><b>{w.schools[id].abbr}</b></button>)}</div>}
        </div>;
      })()}
      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card decision">
          <h3>Decisions & alerts</h3>
          {ds.length === 0 && <p className="muted">Nothing needs you right now. Advance time from the top bar.</p>}
          {ds.map((d, i) => <div key={i} className="row" style={{ padding: '4px 0' }}>{d.blocking && <span className="pill bad">now</span>}<span>{d.text}</span><span className="grow" /><button className="small" onClick={() => go(d.screen as Screen)}>Open</button></div>)}
          {c.securityNotes.length > 0 && <><h3 style={{ marginTop: 12 }}>Evaluation notes</h3><ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>{c.securityNotes.slice(-5).map((n, i) => <li key={i}>{n}</li>)}</ul></>}
        </div>
        {sid && pr && <div className="card">
          <h3>{w.conferences[w.schools[sid].conference].name}</h3>
          <table><thead><tr><th>Team</th><th className="num">Conf</th><th className="num">All</th></tr></thead><tbody>
            {confStandings(w, w.schools[sid].conference).slice(0, 18).map((r) => <tr key={r.id} className={r.id === sid ? 'me' : ''}><td><SchoolLink id={r.id} rank /></td><td className="num">{r.cw}-{r.cl}</td><td className="num">{r.w}-{r.l}</td></tr>)}
          </tbody></table>
        </div>}
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="row"><h3 style={{ margin: 0 }}>Inbox</h3><span className="pill blue">{w.inbox.filter((m) => !m.read).length} unread</span><span className="grow" />
          <div className="tabs" style={{ margin: 0 }}>{(['all', 'unread', 'action'] as const).map((f) => <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div>
          <button className="small" onClick={() => { w.inbox.forEach((m) => (m.read = true)); bump(); }}>Mark all read</button></div>
        {inbox.length === 0 && <p className="muted">No messages.</p>}
        {inbox.map((m) => <div key={m.id} style={{ borderBottom: '1px solid #f1f5f9', padding: '6px 0' }}>
          <div className="row" style={{ cursor: 'pointer' }} onClick={() => { setOpen(open === m.id ? null : m.id); if (!m.read) { m.read = true; bump(); } }}>
            {!m.read && <span className="pill blue">new</span>}<b style={{ fontWeight: m.read ? 500 : 700 }}>{m.subject}</b><span className="muted" style={{ fontSize: 12 }}>{m.from} · {dateLabel(m.day)}</span>
            {m.action && !m.action.resolved && <span className="pill warn">action</span>}</div>
          {open === m.id && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, padding: '6px 0 2px' }}>{m.body}{m.action?.type === 'job-offer' && <div><button className="small primary" onClick={() => go('career')}>Review offer</button></div>}</div>}
        </div>)}
      </div>
    </div>
  );
}
