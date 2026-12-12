// TV windows, the Game of the Week, the booth and the traveling pregame show.
import { useState } from 'react';
import { useW } from '../state';
import { SchoolLink } from './common';
import { SHOW_NAME, SLOT_LABEL, answerShow, boothLines, crewOf, showFor, showQuestions, tvSlot } from '../../sim/tv';
import { dateLabel } from '../../data/ruleset2026';

export function TvBadge({ gameId }: { gameId: string }) {
  const { w } = useW();
  const t = tvSlot(w, gameId); if (!t) return null;
  const c = crewOf(w, t.crew);
  const show = showFor(w, gameId);
  return <span className="tvbadge-wrap">
    <span className={`tvbadge ${t.slot}`}>📺 {SLOT_LABEL[t.slot]} · {t.time}</span>
    {c && t.slot !== 'stream' && t.slot !== 'regional' && <span className="muted" style={{ fontSize: 12 }}>{c.pbp} & {c.analyst}{c.sideline ? `, ${c.sideline} on the sideline` : ''}</span>}
    {show && <span className="tvbadge show">🎙 {SHOW_NAME} is here</span>}
  </span>;
}

export function RoadShowCard({ gameId }: { gameId: string }) {
  const { w, bump, toast } = useW();
  const [, force] = useState(0);
  const sh = showFor(w, gameId);
  const sid = w.coaches[w.user.coachId].job?.schoolId;
  const g = w.games[gameId];
  if (!sh || !sid || !g || (g.homeId !== sid && g.awayId !== sid)) return null;
  const qs = showQuestions(w, gameId);
  return <div className="roadshow">
    <div className="row"><span className="live-dot">ON SET</span><b>{SHOW_NAME}</b><span className="muted" style={{ fontSize: 12 }}>live from {w.schools[g.homeId].city} · the crowd behind the desk is packed</span></div>
    {qs.map((q) => { const a = sh.answers?.[q.id]; return <div key={q.id} className="press-q"><p><b>Host:</b> {q.q}</p>
      {a ? <p className="press-a">{q.options.find((o) => o.key === a)?.label}</p>
        : <div className="press-opts">{q.options.map((o) => <button key={o.key} onClick={() => { toast(answerShow(w, gameId, q.id, o.key), true); force((n) => n + 1); bump(); }}>{o.label}<span>{o.effect}</span></button>)}</div>}</div>; })}
  </div>;
}

export function Booth() {
  const { w } = useW();
  const g = w.live; if (!g) return null;
  const t = tvSlot(w, g.gameId);
  if (!t || t.slot === 'stream') return null;
  const crew = crewOf(w, t.crew)!;
  const lines = g.events.slice(-40).flatMap((e) => boothLines(w, e, crew).map((l, i) => ({ ...l, k: `${e.n}:${i}`, q: e.quarter }))).slice(-6).reverse();
  return <div className="card booth">
    <div className="row"><h3 style={{ margin: 0 }}>In the booth</h3><span className={`tvbadge ${t.slot}`}>{SLOT_LABEL[t.slot]}</span><span className="muted" style={{ fontSize: 12 }}>{crew.pbp} (play-by-play) · {crew.analyst} (analyst){crew.sideline ? ` · ${crew.sideline} (sideline)` : ''}</span></div>
    {lines.length ? <ul className="boothlines">{lines.map((l) => <li key={l.k}><b>{l.who.split(' ')[1]}:</b> {l.text}</li>)}</ul> : <p className="muted" style={{ fontSize: 13 }}>{crew.pbp}: "Welcome in to {w.schools[g.homeId].stadium}. What a setting for college football."</p>}
  </div>;
}

export function TvSchedule() {
  const { w } = useW();
  const slots = w.tv?.slots ?? {};
  const games = Object.entries(slots).map(([id, s]) => ({ g: w.games[id], s })).filter((x) => x.g && x.g.status !== 'final' && x.s.slot !== 'stream' && x.s.slot !== 'regional' && x.g.day >= w.day).sort((a, b) => (a.s.slot === 'gotw' ? -1 : 0) - (b.s.slot === 'gotw' ? -1 : 0) || a.g.day - b.g.day).slice(0, 8);
  const show = (w.tv?.shows ?? []).filter((s) => s.day >= w.day).slice(-1)[0];
  if (!games.length && !show) return null;
  return <div className="card"><h3>On TV this week</h3>
    {show && w.games[show.gameId] && <div className="roadshow mini"><b>🎙 {SHOW_NAME}</b> sets up at {w.schools[w.games[show.gameId].homeId].stadium} ({dateLabel(show.day)}) for <SchoolLink id={w.games[show.gameId].awayId} rank /> at <SchoolLink id={w.games[show.gameId].homeId} rank /></div>}
    <table><tbody>{games.map(({ g, s }) => <tr key={g.id}><td><span className={`tvbadge ${s.slot}`}>{s.slot === 'gotw' ? '★ Game of the Week' : SLOT_LABEL[s.slot]}</span></td><td><SchoolLink id={g.awayId} rank /> <span className="muted">at</span> <SchoolLink id={g.homeId} rank /></td><td className="muted" style={{ fontSize: 12 }}>{dateLabel(g.day).slice(5)} · {s.time}</td></tr>)}</tbody></table>
  </div>;
}
