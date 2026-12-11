// Watching other games: today's slate with Watch buttons, a watch list for later days, and a
// spectator view that plays any game snap by snap on the field (same engine as every other game).
import { useEffect, useRef, useState } from 'react';
import { useW } from '../state';
import { Field } from './Field';
import { Logo, isLight } from './common';
import { spectate, finishWatched, toggleWatch } from '../../sim/actions';
import { step, dirFor, absX } from '../../sim/engine/game';
import { rulesetFor, rankOf } from '../../sim/season';
import { userSchool } from '../../sim/world';
import { dateLabel } from '../../data/ruleset2026';
import type { GameRef, LiveGameState, PlayEvent } from '../../sim/types';

const clockStr = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
const qLabel = (q: number) => (q <= 4 ? `Q${q}` : `OT${q - 4}`);

/** Interest of a matchup: both ranked and close beats everything. */
function hype(w: ReturnType<typeof useW>['w'], g: GameRef) {
  const a = rankOf(w, g.homeId), b = rankOf(w, g.awayId);
  const sid = userSchool(w), sub = sid ? w.schools[sid].subdivision : 'FBS';
  return (w.schools[g.homeId].subdivision === sub ? 40 : 0) + (a <= 25 ? 30 - a : 0) + (b <= 25 ? 30 - b : 0) + (a <= 25 && b <= 25 ? 20 : 0) + (g.kind !== 'regular' ? 25 : 0);
}

export function MatchLine({ g }: { g: GameRef }) {
  const { w } = useW();
  const nm = (id: string) => { const r = rankOf(w, id); return <span className="ml-team"><Logo id={id} sm /><b>{r <= 25 && <small>{r} </small>}{w.schools[id].abbr}</b></span>; };
  return <span className="ml">{nm(g.awayId)}<span className="muted">{g.neutral ? 'vs' : 'at'}</span>{nm(g.homeId)}</span>;
}

/** Today's other games, plus the week's best matchups to add to the watch list. */
export function TodaysGames({ compact }: { compact?: boolean }) {
  const { w, bump, toast, spectate: open } = useW();
  const sid = userSchool(w);
  const notMine = (g: GameRef) => !sid || (g.homeId !== sid && g.awayId !== sid);
  const today = Object.values(w.games).filter((g) => g.day === w.day && g.status === 'scheduled' && notMine(g)).sort((a, b) => hype(w, b) - hype(w, a));
  const soon = Object.values(w.games).filter((g) => g.day > w.day && g.day <= w.day + 7 && g.status === 'scheduled' && notMine(g)).sort((a, b) => hype(w, b) - hype(w, a)).slice(0, 4);
  if (!today.length && !soon.length) return null;
  const watching = new Set(w.user.watch ?? []);
  return <div className="card">
    <h3>📺 Watch games</h3>
    {today.length > 0 && <><span className="eyebrow">Kicking off today</span>
      <div className="watchlist">{today.slice(0, compact ? 5 : 8).map((g) => <div key={g.id} className="wl-row"><MatchLine g={g} /><span className="grow" /><button className="small go" onClick={() => open(g.id)}>Watch</button></div>)}</div></>}
    {soon.length > 0 && <><span className="eyebrow" style={{ marginTop: 10 }}>This week · add to your watch list and advancing stops that day</span>
      <div className="watchlist">{soon.map((g) => <div key={g.id} className="wl-row"><MatchLine g={g} /><span className="muted" style={{ fontSize: 12 }}>{dateLabel(g.day)}</span><span className="grow" />
        <button className={`small ${watching.has(g.id) ? 'primary' : ''}`} onClick={() => { const r = toggleWatch(w, g.id); toast(r.msg, r.ok); bump(); }}>{watching.has(g.id) ? '✓ On watch list' : '+ Watch list'}</button></div>)}</div></>}
  </div>;
}

/** Full-screen spectator view of one game. Closing early sims the rest so the result still counts. */
export function Spectator({ gameId, onClose }: { gameId: string; onClose: () => void }) {
  const { w, bump, toast, prefs, setPrefs } = useW();
  const ref = useRef<LiveGameState | null>(null);
  if (!ref.current) { const r = spectate(w, gameId); if (r.live) ref.current = r.live; }
  const g = ref.current;
  const [ev, setEv] = useState<PlayEvent | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [paused, setPaused] = useState(false);
  const [, force] = useState(0);
  const rules = rulesetFor(w);
  useEffect(() => {
    if (!g || animating || paused || g.phase === 'final') return;
    const id = setTimeout(() => {
      const e = step(g, {}, g.events.length, rules);
      if (e) { setEv(e); setPlayKey((k) => k + 1); setAnimating(!prefs.reducedMotion); } else force((x) => x + 1);
    }, prefs.reducedMotion ? 60 : 420 / prefs.animSpeed);
    return () => clearTimeout(id);
  }, [animating, paused, ev, g?.events.length]);
  if (!g) { onClose(); return null; }
  const home = w.schools[g.homeId], away = w.schools[g.awayId];
  const final = g.phase === 'final';
  const close = () => { const r = finishWatched(w, g); if (!final) toast(`${r.msg} The rest of the game was simulated.`); bump(); onClose(); };
  const skip = () => { const r = finishWatched(w, g); toast(r.msg, r.ok); bump(); force((x) => x + 1); };
  const dir = dirFor(g, g.possession), los = absX(g.ballOn, dir);
  const fd = g.phase === 'scrimmage' ? absX(Math.min(100, g.ballOn + g.distance), dir) : null;
  const tc = (id: string) => w.schools[id].colors;
  const offId = ev && animating ? ev.offense : g.possession, defId = offId === g.homeId ? g.awayId : g.homeId;
  const evQ = ev && animating ? ev.quarter : g.quarter; const homeLeft = (evQ > 4 ? 1 : evQ % 2 === 1 ? 1 : -1) === 1; const L = homeLeft ? home : away, R = homeLeft ? away : home;
  const scores = g.events.filter((e) => e.score).slice(-6).reverse();
  return <div className="spect-bg" role="dialog" aria-label="Watching a game">
    <div className="spect">
      <div className="spect-head"><span className="live-dot">{final ? 'FINAL' : 'LIVE'}</span><b>{w.games[gameId].name ?? `Week ${w.games[gameId].week}`} · {home.stadium}</b><span className="grow" />
        <div className="seg">{[1, 2, 4].map((x) => <button key={x} className={prefs.animSpeed === x ? 'on' : ''} onClick={() => setPrefs({ ...prefs, animSpeed: x })}>{x}×</button>)}</div>
        {!final && <button className="small" onClick={() => setPaused(!paused)}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>}
        {!final && <button className="small" onClick={skip}>Skip to final</button>}
        <button className="small primary" onClick={close}>{final ? 'Done' : 'Leave'}</button></div>
      <div className="scorebug">
        <div className="team" style={{ background: away.colors[0], color: isLight(away.colors[0]) ? '#121a16' : '#fff' }}><Logo id={g.awayId} /><div><b>{away.name}</b><div className="muted">{g.possession === g.awayId && !final ? <span className="poss">BALL</span> : ''}</div></div><span className="grow" /><span className="score">{g.score.away}</span></div>
        <div className="mid"><div style={{ font: '800 24px/1 var(--cond)' }}>{final ? 'FINAL' : `${qLabel(g.quarter)} ${g.quarter <= 4 ? clockStr(g.clock) : ''}`}</div>
          <div className="muted" style={{ fontSize: 13 }}>{g.phase === 'scrimmage' && !final ? `${['', '1st', '2nd', '3rd', '4th'][g.down]} & ${g.ballOn + g.distance >= 100 ? 'Goal' : g.distance}` : g.phase === 'kickoff' ? 'Kickoff' : g.phase === 'pat' ? 'Try' : ''}</div></div>
        <div className="team" style={{ flexDirection: 'row-reverse', background: home.colors[0], color: isLight(home.colors[0]) ? '#121a16' : '#fff' }}><Logo id={g.homeId} /><div style={{ textAlign: 'right' }}><b>{home.name}</b><div className="muted">{g.possession === g.homeId && !final ? <span className="poss">BALL</span> : ''}</div></div><span className="grow" /><span className="score">{g.score.home}</span></div>
      </div>
      <div className="spect-body">
        <div><Field ev={ev} losX={los} firstDownX={fd} dir={dir} offColor={tc(offId)[0]} offColor2={tc(offId)[1]} defColor={tc(defId)[0]} defColor2={tc(defId)[1]}
          preview={null} speed={prefs.animSpeed} reduced={prefs.reducedMotion} playKey={playKey} onDone={() => setAnimating(false)}
          leftAbbr={L.abbr} rightAbbr={R.abbr} leftColor={L.colors[0]} rightColor={R.colors[0]} />
          {ev && <div className="lastplay"><b>{ev.result}</b></div>}</div>
        <div className="card"><h3>Scoring</h3>{scores.length ? scores.map((e) => <div key={e.n} className="pbp-s"><span className="muted">{qLabel(e.quarter)} {w.schools[e.score!.team].abbr}</span> {e.result}</div>) : <p className="muted">No score yet.</p>}
          <h3 style={{ marginTop: 12 }}>Team stats</h3><table><thead><tr><th /><th className="num">{away.abbr}</th><th className="num">{home.abbr}</th></tr></thead><tbody>
            {([['Yards', 'yds'], ['Passing', 'passYds'], ['Rushing', 'rushYds'], ['Turnovers', 'turnovers']] as const).map(([l, k]) => <tr key={k}><td>{l}</td><td className="num">{g.team.away[k]}</td><td className="num">{g.team.home[k]}</td></tr>)}</tbody></table></div>
      </div>
    </div>
  </div>;
}
