import { useState } from 'react';
import { RivalryTag } from '../components/Venue';
import { useW } from '../state';
import { userSchool } from '../../sim/world';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink } from '../components/common';

export function CalendarScreen() {
  const { w, go } = useW();
  const sid = userSchool(w);
  const [show, setShow] = useState<'mine' | 'events'>('mine');
  const games = Object.values(w.games).filter((g) => g.season === w.season && (!sid || g.homeId === sid || g.awayId === sid)).sort((a, b) => a.day - b.day);
  const events = w.calendar.filter((e) => e.day >= w.day - 14).sort((a, b) => a.day - b.day).slice(0, 80);
  return (
    <div>
      <h2>Calendar — {w.season}</h2>
      <div className="tabs"><button className={show === 'mine' ? 'on' : ''} onClick={() => setShow('mine')}>My schedule</button><button className={show === 'events' ? 'on' : ''} onClick={() => setShow('events')}>Key dates</button></div>
      {show === 'mine' ? <div className="card"><table><thead><tr><th>Date</th><th>Wk</th><th>Opponent</th><th>Type</th><th className="num">Result</th><th /></tr></thead><tbody>
        {games.map((g) => { const home = g.homeId === sid; const opp = home ? g.awayId : g.homeId; const r = g.result; const mine = r ? (home ? r.home : r.away) : 0, th = r ? (home ? r.away : r.home) : 0;
          return <tr key={g.id} className={g.day === w.day ? 'me' : ''}><td>{dateLabel(g.day)}</td><td>{g.week}</td><td>{g.neutral ? 'vs ' : home ? 'vs ' : '@ '}<SchoolLink id={opp} rank /> <RivalryTag a={sid!} b={opp} /></td><td>{g.name ?? (g.confGame ? 'Conference' : 'Non-conference')}</td>
            <td className="num">{r ? <b style={{ color: mine > th ? '#16a34a' : '#dc2626' }}>{mine > th ? 'W' : 'L'} {mine}-{th}{r.ot ? ` (${r.ot}OT)` : ''}</b> : g.day < w.day ? '—' : ''}</td>
            <td>{r && <button className="small" onClick={() => go('world', `box:${r.boxId}`)}>Box</button>}</td></tr>; })}
        {games.length === 0 && <tr><td colSpan={6} className="muted">No games scheduled.</td></tr>}
      </tbody></table></div>
        : <div className="card"><table><thead><tr><th>Date</th><th>Event</th><th /></tr></thead><tbody>{events.map((e) => <tr key={e.id} className={e.done ? '' : e.day === w.day ? 'me' : ''}><td>{dateLabel(e.day)}</td><td>{e.label}</td><td>{e.done ? <span className="pill good">done</span> : <span className="pill">{e.day - w.day} days</span>}</td></tr>)}</tbody></table></div>}
    </div>
  );
}
