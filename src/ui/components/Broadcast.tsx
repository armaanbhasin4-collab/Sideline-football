// Broadcast touches for the live game: pregame show, big-play banners, momentum meter, press conference.
import { SpeechPicker } from './Media';
import { SeniorDayCard } from './Trophies';
import { RoadShowCard, TvBadge } from './Tv';
import { RivalryCard } from './Venue';
import { pregameOdds } from '../../sim/venue';
import { useState } from 'react';
import { useW } from '../state';
import { Logo } from './common';
import { pname } from './GameStats';
import { rankOf, teamRecord } from '../../sim/season';
import { ovr } from '../../sim/players';
import { unitTalent } from '../dash';
import { pressQuestions, pressAnswer } from '../../sim/press';
import type { PlayEvent, WorldState } from '../../sim/types';

/** Splash text for the plays that deserve one. Tone is from the user's side of the ball. */
export function bannerFor(w: WorldState, e: PlayEvent, user: string): { text: string; sub?: string; tone: 'good' | 'bad' | 'neutral' } | null {
  const ab = (id: string) => w.schools[id]?.abbr ?? '';
  const mine = (team: string) => (team === user ? 'good' : 'bad') as 'good' | 'bad';
  const who = pname(w, e.target ?? e.rusher ?? e.returner ?? e.passer);
  if (e.score) {
    const t = e.score.type;
    if (t === 'TD') return { text: 'TOUCHDOWN', sub: `${ab(e.score.team)} · ${who}`, tone: mine(e.score.team) };
    if (t === 'INT TD') return { text: 'PICK SIX!', sub: `${ab(e.score.team)} · ${pname(w, e.defender)}`, tone: mine(e.score.team) };
    if (t === 'Fumble TD') return { text: 'SCOOP AND SCORE!', sub: ab(e.score.team), tone: mine(e.score.team) };
    if (t === 'KR TD' || t === 'PR TD') return { text: 'RETURN TOUCHDOWN', sub: `${ab(e.score.team)} · ${pname(w, e.returner)}`, tone: mine(e.score.team) };
    if (t === 'FG') return { text: 'FIELD GOAL IS GOOD', sub: `${ab(e.score.team)} · ${pname(w, e.kicker)}`, tone: mine(e.score.team) };
    if (t === 'Safety') return { text: 'SAFETY', sub: ab(e.score.team), tone: mine(e.score.team) };
    if (t === '2PT') return { text: 'TWO-POINT CONVERSION', sub: ab(e.score.team), tone: mine(e.score.team) };
    return null;
  }
  if (e.turnover === 'int') return { text: 'INTERCEPTED!', sub: `${ab(e.defense)} · ${pname(w, e.defender)}`, tone: mine(e.defense) };
  if (e.turnover === 'fumble') return { text: 'FUMBLE!', sub: `${ab(e.defense)} ball`, tone: mine(e.defense) };
  if (e.turnover === 'downs') return { text: 'STOPPED ON 4TH DOWN', sub: `${ab(e.defense)} ball`, tone: mine(e.defense) };
  if (e.noiseBust && !e.penalty) return { text: 'MISCOMMUNICATION', sub: `${ab(e.offense)} · the call got lost in the noise`, tone: mine(e.defense) };
  if (e.kind === 'fg') return { text: 'NO GOOD', sub: ab(e.offense), tone: mine(e.defense) };
  if (e.kind === 'sack') return { text: 'SACK!', sub: `${ab(e.defense)} · ${pname(w, e.tackler)}`, tone: mine(e.defense) };
  if (e.yards >= 25 && ['run', 'pass', 'scramble'].includes(e.kind)) return { text: `BIG PLAY +${e.yards}`, sub: `${ab(e.offense)} · ${who}`, tone: mine(e.offense) };
  if (e.firstDown && e.down >= 3) return { text: e.down === 4 ? 'CONVERTS ON 4TH!' : 'MOVE THE CHAINS', sub: `${ab(e.offense)} · ${e.down === 3 ? '3rd' : '4th'} & ${e.distance}`, tone: mine(e.offense) };
  return null;
}

/** Momentum from the last dozen snaps, recent ones weighted most. Display only: the engine doesn't read it. */
export function Momentum() {
  const { w } = useW();
  const g = w.live!;
  let m = 0, wt = 1;
  const evs = g.events.filter((e) => e.kind !== 'timeout' && e.kind !== 'end').slice(-12).reverse();
  for (const e of evs) {
    let v = 0;
    if (e.score) v = e.score.type.includes('TD') ? 3 : e.score.type === 'FG' ? 1.5 : 1;
    const sign = e.score ? (e.score.team === g.homeId ? 1 : -1) : e.offense === g.homeId ? 1 : -1;
    if (!e.score) {
      if (e.turnover) v = -3; else if (e.kind === 'sack') v = -1.2; else if (e.yards >= 15) v = 1.2; else if (e.firstDown) v = 0.7;
      else if (e.down === 3 && !e.firstDown && ['run', 'pass', 'scramble'].includes(e.kind)) v = -0.6; else if (e.kind === 'punt') v = -0.4;
    }
    m += v * sign * wt; wt *= 0.82;
  }
  const pct = Math.max(-1, Math.min(1, m / 6));
  const home = w.schools[g.homeId], away = w.schools[g.awayId];
  const lead = Math.abs(pct) < 0.12 ? 'Even' : pct > 0 ? home.abbr : away.abbr;
  return <div className="momentum" title="Momentum from recent plays (display only)">
    <span>{away.abbr}</span>
    <div className="mbar"><i className="mid" />{pct < 0 && <i style={{ right: '50%', width: `${-pct * 50}%`, background: away.colors[0] }} />}{pct > 0 && <i style={{ left: '50%', width: `${pct * 50}%`, background: home.colors[0] }} />}</div>
    <span>{home.abbr}</span><em>Momentum: {lead}</em>
  </div>;
}

/** Pregame show: matchup, line, stadium, weather and players to watch. */
export function Pregame() {
  const { w, openPlayer } = useW();
  const g = w.live!;
  const H = w.schools[g.homeId], A = w.schools[g.awayId];
  const spread = (w.programs[g.homeId].elo + (w.games[g.gameId]?.neutral ? 0 : 55) - w.programs[g.awayId].elo) / 25;
  const odds = w.games[g.gameId] ? pregameOdds(w, w.games[g.gameId]) : null;
  const winP = odds ? odds.adj : 1 / (1 + Math.pow(10, -(spread * 25) / 400));
  const line = Math.abs(spread) < 1 ? 'Pick’em' : `${spread > 0 ? H.abbr : A.abbr} −${(Math.round(Math.abs(spread) * 2) / 2).toFixed(1)}`;
  const rival = H.rivals?.includes(A.id) || A.rivals?.includes(H.id);
  const team = (id: string) => { const r = teamRecord(w, id), rk = rankOf(w, id); return <div className="pg-team"><Logo id={id} /><div><b>{rk && rk <= 25 ? <small>#{rk} </small> : null}{w.schools[id].name}</b><span className="muted">{r.w}-{r.l} · Off {Math.round(unitTalent(w, id, 'offense'))} · Def {Math.round(unitTalent(w, id, 'defense'))}</span></div></div>; };
  const watch = (id: string) => w.programs[id].roster.map((x) => w.players[x]).filter((p) => p && !p.injury && p.pos !== 'K' && p.pos !== 'P').sort((a, b) => ovr(b) + (b.pos === 'QB' ? 6 : 0) - ovr(a) - (a.pos === 'QB' ? 6 : 0)).slice(0, 3);
  const gm = w.games[g.gameId];
  return <div className="card pregame">
    <div className="row"><span className="live-dot">PREGAME</span>{rival && <span className="pill rivalry">🔥 {odds?.rivalry.label || 'Rivalry game'}</span>}{gm?.kind !== 'regular' && gm?.name && <span className="pill good">{gm.name}</span>}<span className="grow" /><span className="muted small">{gm?.neutral ? 'Neutral site' : H.stadium} · {H.capacity.toLocaleString()} seats · {g.weather.temp}°F, wind {g.weather.wind} mph{g.weather.rain ? ', rain' : ''}</span></div>
    <div className="pg-match">{team(g.awayId)}<span className="pg-at">{gm?.neutral ? 'vs' : 'at'}</span>{team(g.homeId)}</div>
    <div className="pg-line"><span>Line <b>{line}</b></span><span>Win probability <b>{H.abbr} {Math.round(winP * 100)}%</b> · {A.abbr} {Math.round((1 - winP) * 100)}%</span></div>
    <RivalryCard gameId={g.gameId} />
    <div style={{ margin: '6px 0' }}><TvBadge gameId={g.gameId} /></div>
    <RoadShowCard gameId={g.gameId} />
    <SeniorDayCard />
    <SpeechPicker when="pregame" />
    <div className="pg-watch">{[g.awayId, g.homeId].map((id) => <div key={id}><span className="eyebrow">{w.schools[id].abbr} players to watch</span>{watch(id).map((p) => <button key={p.id} className="link pname" onClick={() => openPlayer(p.id)}>{p.first} {p.last}<small>{p.pos} · {ovr(p)}</small></button>)}</div>)}</div>
  </div>;
}

/** After the final whistle: the media room. */
export function PressConference() {
  const { w, bump, toast } = useW();
  const g = w.live!;
  const [, force] = useState(0);
  const qs = pressQuestions(w, g);
  if (!qs.length) return null;
  const done = new Map((g.press ?? []).map((x) => x.split(':') as [string, string]));
  return <div className="press">
    <span className="eyebrow">Press conference</span>
    {qs.map((q) => <div key={q.id} className="press-q"><p><b>Q:</b> {q.q}</p>
      {done.has(q.id) ? <p className="press-a">{q.options.find((o) => o.key === done.get(q.id))?.label}</p>
        : <div className="press-opts">{q.options.map((o) => <button key={o.key} onClick={() => { const r = pressAnswer(w, q.id, o.key); toast(r, true); force((n) => n + 1); bump(); }}>{o.label}<span>{o.effect}</span></button>)}</div>}
    </div>)}
  </div>;
}
