import { fbLine } from '../../sim/picksfb';
import { spreadText } from '../../sim/picks';
import { seriesLabel } from '../components/H2H';
import { useState } from 'react';
import { RivalryTag } from '../components/Venue';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink } from '../components/common';
import { bookingSeason, nonConfSlots, canSchedule, bookingCheck, bookGame, cancelPick, acceptInvite, declineInvite, fbEventById } from '../../sim/marquee';
import type { Site } from '../../sim/booking';

export function CalendarScreen() {
  const { w, go } = useW();
  const sid = userSchool(w);
  const [show, setShow] = useState<'mine' | 'events' | 'future'>('mine');
  const games = Object.values(w.games).filter((g) => g.season === w.season && (!sid || g.homeId === sid || g.awayId === sid)).sort((a, b) => a.day - b.day);
  const events = w.calendar.filter((e) => e.day >= w.day - 14).sort((a, b) => a.day - b.day).slice(0, 80);
  return (
    <div>
      <h2>Calendar — {w.season}</h2>
      <div className="tabs"><button className={show === 'mine' ? 'on' : ''} onClick={() => setShow('mine')}>My schedule</button><button className={show === 'events' ? 'on' : ''} onClick={() => setShow('events')}>Key dates</button>{sid && <button className={show === 'future' ? 'on' : ''} onClick={() => setShow('future')}>Future schedule</button>}</div>
      {show === 'future' && sid && <FutureSchedule sid={sid} />}
      {show === 'future' ? null : show === 'mine' ? <div className="card"><table><thead><tr><th>Date</th><th>Wk</th><th>Opponent</th><th>Type</th><th className="num">Result</th><th /></tr></thead><tbody>
        {games.map((g) => { const home = g.homeId === sid; const opp = home ? g.awayId : g.homeId; const r = g.result; const mine = r ? (home ? r.home : r.away) : 0, th = r ? (home ? r.away : r.home) : 0;
          return <tr key={g.id} className={g.day === w.day ? 'me' : ''}><td>{dateLabel(g.day)}</td><td>{g.week}</td><td>{g.neutral ? 'vs ' : home ? 'vs ' : '@ '}<SchoolLink id={opp} rank /> <RivalryTag a={sid!} b={opp} />{seriesLabel(w.h2h, sid!, opp) && <div className="muted small">{seriesLabel(w.h2h, sid!, opp)}</div>}</td><td>{g.name ?? (g.confGame ? 'Conference' : 'Non-conference')}{g.status !== 'final' && g.day - w.day <= 7 && <div className="muted small">Line: {spreadText(fbLine(w, g), (id) => w.schools[id].abbr, 'fb')} · O/U {fbLine(w, g).total}</div>}{g.neutral && g.site && g.kind === 'regular' && <div className="muted small">{g.site}</div>}</td>
            <td className="num">{r ? <b style={{ color: mine > th ? '#16a34a' : '#dc2626' }}>{mine > th ? 'W' : 'L'} {mine}-{th}{r.ot ? ` (${r.ot}OT)` : ''}</b> : g.day < w.day ? '—' : ''}</td>
            <td>{r && <button className="small" onClick={() => go('world', `box:${r.boxId}`)}>Box</button>}</td></tr>; })}
        {games.length === 0 && <tr><td colSpan={6} className="muted">No games scheduled.</td></tr>}
      </tbody></table></div>
        : <div className="card"><table><thead><tr><th>Date</th><th>Event</th><th /></tr></thead><tbody>{events.map((e) => <tr key={e.id} className={e.done ? '' : e.day === w.day ? 'me' : ''}><td>{dateLabel(e.day)}</td><td>{e.label}</td><td>{e.done ? <span className="pill good">done</span> : <span className="pill">{e.day - w.day} days</span>}</td></tr>)}</tbody></table></div>}
    </div>
  );
}

function FutureSchedule({ sid }: { sid: string }) {
  const { w, bump, toast } = useW();
  const season = bookingSeason(w);
  const plan = w.sched?.season === season ? w.sched : { season, picks: [], invites: [] };
  const slots = nonConfSlots(w, sid);
  const me = w.schools[sid];
  const [opp, setOpp] = useState('');
  const [site, setSite] = useState<Site>('home');
  const [q, setQ] = useState('');
  const can = canSchedule(w);
  const opts = Object.values(w.schools).filter((o) => o.id !== sid && o.conference !== me.conference && (!q || o.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => w.programs[b.id].prestige - w.programs[a.id].prestige).slice(0, 60);
  const check = opp ? bookingCheck(w, opp, site) : null;
  return <div className="card">
    <h3 style={{ marginTop: 0 }}>{season} non-conference schedule</h3>
    <p className="muted small">Conference games are set by the league ({w.conferences[me.conference].confGames} this year, opponents and dates drawn fresh each season). You fill {slots.total} non-conference slot{slots.total === 1 ? '' : 's'}{slots.rivals.length ? `; ${slots.rivals.map((r) => w.schools[r].name).join(' and ')} ${slots.rivals.length > 1 ? 'are' : 'is'} a protected rivalry and stays on` : ''}. Open slots are filled by the athletic department.</p>
    {!can && <p className="pill">Scheduling belongs to the head coach. You can see what is booked.</p>}
    <table><thead><tr><th>Opponent</th><th>Site</th><th>Event</th><th /></tr></thead><tbody>
      {plan.picks.map((p) => <tr key={p.opp}><td>{p.site === 'away' ? '@ ' : 'vs '}<SchoolLink id={p.opp} /></td><td>{p.site === 'neutral' ? (p.venue ?? 'Neutral site') : p.site === 'home' ? me.stadium : w.schools[p.opp].stadium}</td><td>{p.event ? fbEventById(p.event)?.name : ''}{p.contract && <span className="pill" style={{ marginLeft: 6 }}>contract</span>}</td><td>{can && !p.contract && <button className="small" onClick={() => { cancelPick(w, p.opp); bump(); }}>Cancel</button>}</td></tr>)}
      {Array.from({ length: Math.max(0, slots.total - plan.picks.length) }, (_, i) => <tr key={`o${i}`}><td className="muted" colSpan={4}>Open slot</td></tr>)}
    </tbody></table>
    {plan.invites.length > 0 && <><h4>Marquee invitations</h4>{plan.invites.map((inv, i) => <div key={i} className="row" style={{ gap: 8, margin: '6px 0' }}><b>{inv.name}</b><span>vs <SchoolLink id={inv.opp} /></span><span className="muted small">{inv.venue}</span><span className="grow" />{can && <><button className="small primary" onClick={() => { toast(acceptInvite(w, i)); bump(); }}>Accept</button><button className="small" onClick={() => { declineInvite(w, i); bump(); }}>Decline</button></>}</div>)}</>}
    {can && <><h4>Book a game</h4>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <input placeholder="Search schools…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={opp} onChange={(e) => setOpp(e.target.value)}><option value="">Choose an opponent</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.name} ({w.conferences[o.conference]?.short ?? o.conference}, prestige {Math.round(w.programs[o.id].prestige)})</option>)}</select>
        <select value={site} onChange={(e) => setSite(e.target.value as Site)}><option value="home">Home</option><option value="away">Away</option><option value="neutral">Neutral site</option></select>
        <button className="primary" disabled={!opp || plan.picks.length >= slots.total} onClick={() => { toast(bookGame(w, opp, site), check?.ok); setOpp(''); bump(); }}>Offer contract</button>
      </div>
      {check && <p className={`small ${check.ok ? 'good' : 'bad'}`} style={{ color: check.ok ? '#16a34a' : '#dc2626' }}>{check.ok ? 'Likely yes: ' : 'Likely no: '}{check.why}</p>}</>}
  </div>;
}
