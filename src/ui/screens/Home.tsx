import { useState } from 'react';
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

export function Home() {
  const { w, go, bump, watch } = useW();
  const c = userCoach(w), sid = userSchool(w);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread' | 'action'>('all');
  const ds = pendingDecisions(w);
  const inbox = [...w.inbox].reverse().filter((m) => filter === 'all' || (filter === 'unread' ? !m.read : m.action && !m.action.resolved)).slice(0, 80);
  const upcoming = sid ? Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === sid || g.awayId === sid)).sort((a, b) => a.day - b.day) : [];
  const nextG = upcoming.find((g) => g.status !== 'final');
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
                {today ? <button className="go" onClick={() => go('game')}>Play the game</button> : <span className="when">{nextG.day - w.day} day{nextG.day - w.day === 1 ? '' : 's'} away</span>}</div>
              <Logo id={nextG.homeId} size="lg" />
            </div> : <div className="matchup"><span className="when">No game scheduled</span></div>}
          </div>
        </div>;
      })()}
      <div className="grid3">
        <div className="card"><div className="kpi">{rec ? `${rec.w}-${rec.l}` : '—'}<small>Record · #{sid ? rankOf(w, sid) : '—'} {sid && w.schools[sid].subdivision}</small></div></div>
        <div className="card"><div className="kpi">{Math.round(c.security)}<small>Job security (0–100)</small></div><Bar v={c.security} color={c.security < 35 ? '#c0261c' : c.security < 60 ? '#d97706' : '#1d8a3d'} /></div>
        {sid && myUnit && <div className="card"><div className="kpi">{money(available(w, sid, myUnit))}<small>Uncommitted {myUnit} allocation</small></div></div>}
        {sid && !myUnit && <div className="card"><div className="kpi">{money(available(w, sid, 'offense') + available(w, sid, 'defense'))}<small>Uncommitted athlete-comp allocation</small></div></div>}
      </div>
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
