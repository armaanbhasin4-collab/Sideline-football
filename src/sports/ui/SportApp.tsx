import { Fragment, useCallback, useMemo, useRef, useState } from 'react';
import type { SportWorld, SBox, SPlayer, Slot, DoubleElim, Series, SGame } from '../types';
import { SPORT_LABEL } from '../types';
import { SportCtx, useS, TeamLogo, TeamName, pct, letter, type SScreen } from './ctx';
import { runDay, userGameToday, startLive, simGame, userSchedule, nextUserGame, standingsFor, netRanks, rank, power, teamOvr, rosterOf, expectation, seasonSummary, startNextSeason, acceptOffer, openSlots, weeklyPoints, recruitFit, visitRecruit, rotationOf, teamFor, leaders, fmtDay, calendar, sportBookingSeason, sportSlots, sportBookingCheck, sportBook, sportCancel, sportAcceptInvite, sportDeclineInvite } from '../world';
import type { Site as BookSite } from '../../sim/booking';
import { ovrOf } from '../gen';
import { HOOPS_LABEL } from '../hoops/engine';
import { BASE_LABEL, PITCHES, FIELD_POS, autoOrder, baseOvr } from '../base/engine';
import { LiveHoops } from './LiveHoops';
import { LiveBase } from './LiveBase';
import { saveWorld, exportWorld } from '../../store/db';
import { Modal, Table, Bar, isLight } from '../../ui/components/common';
import { H2HCard, seriesLabel } from '../../ui/components/H2H';
import { OddsCard } from '../../ui/components/Odds';
import { sportLine } from '../../sim/picks';

const NAV: { s: SScreen; label: string; icon: string }[] = [
  { s: 'home', label: 'Home & Inbox', icon: '⌂' }, { s: 'schedule', label: 'Schedule', icon: '▦' }, { s: 'game', label: 'Game Day', icon: '◉' },
  { s: 'roster', label: 'Roster & Lineup', icon: '☰' }, { s: 'recruiting', label: 'Recruiting', icon: '★' }, { s: 'rankings', label: 'Polls & Standings', icon: '#' },
  { s: 'bracket', label: 'Postseason', icon: '⧉' }, { s: 'history', label: 'History', icon: '⟲' }, { s: 'saves', label: 'Saves & Settings', icon: '⚙' },
];
const sportWord = (w: SportWorld) => (w.sport === 'hoops' ? 'basketball' : 'baseball');

export function SportApp({ world, saveId, onExit }: { world: SportWorld; saveId: string; onExit: () => void }) {
  const w = world;
  const [, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);
  const [screen, setScreen] = useState<SScreen>(w.live ? 'game' : 'home');
  const [toastMsg, setToast] = useState<{ m: string; ok: boolean } | null>(null);
  const [box, setBox] = useState<SBox | null>(null);
  const [player, setPlayer] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const stop = useRef(false);
  const toast = useCallback((m: string, ok = true) => { setToast({ m, ok }); setTimeout(() => setToast(null), 4000); }, []);
  const coach = w.coaches[w.user.coachId];
  const save = useCallback(async (kind: 'auto' | 'manual') => {
    const id = kind === 'auto' ? `${saveId}:auto` : `${saveId}:${Date.now()}`;
    try { await saveWorld(w as any, id, `${coach.first} ${coach.last} — ${SPORT_LABEL[w.sport]} ${w.season}`, kind, w.schools[w.user.schoolId].name, `HC · ${SPORT_LABEL[w.sport]}`); if (kind === 'manual') toast('Saved.'); }
    catch (e) { if (kind === 'manual') toast(`Saving failed: ${String((e as Error)?.message ?? e).slice(0, 80)}`, false); }
  }, [w, saveId, coach, toast]);
  const go = (s: SScreen) => { setScreen(s); setMenu(false); window.scrollTo(0, 0); };
  const ctx = { w, bump, go, toast, save, openBox: (b: SBox | string) => setBox(typeof b === 'string' ? w.boxes[b] ?? null : b), openPlayer: setPlayer, exit: onExit };
  const sid = w.user.schoolId, s = w.schools[sid], t = w.table[sid];

  const run = async (mode: 'day' | 'week' | 'game') => {
    if (w.live) { go('game'); toast('Finish the game in progress first.', false); return; }
    if (w.phase === 'offseason') { go('home'); toast('The season is over: start the next one from Home.'); return; }
    stop.current = false; setBusy(0);
    const max = mode === 'day' ? 1 : mode === 'week' ? 7 : 60;
    let note = '';
    for (let i = 0; i < max; i++) {
      if (stop.current) break;
      if (userGameToday(w)) { note = 'Game day!'; break; }
      runDay(w);
      setBusy((i + 1) / max);
      if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
      if ((w.phase as string) === 'offseason') { note = 'The season is over.'; break; }
      if (userGameToday(w)) { note = 'Game day!'; break; }
    }
    setBusy(null); await save('auto'); bump();
    if (note) toast(note);
    if (userGameToday(w)) go('game'); else if ((w.phase as string) === 'offseason') go('home');
  };

  const Screen = { home: Home, schedule: Schedule, game: GameScreen, roster: Roster, recruiting: Recruiting, rankings: Rankings, bracket: Bracket, history: History, saves: Saves }[screen];
  const unread = w.inbox.filter((m) => !m.read).length;
  return <SportCtx.Provider value={ctx}>
    <div className="app sportapp" style={{ ['--school' as any]: s.colors[0], ['--school2' as any]: s.colors[1], ['--schoolInk' as any]: isLight(s.colors[0]) ? '#121a16' : '#ffffff' }}>
      {busy !== null && <div className="progress" aria-label="Simulating"><i style={{ width: `${busy * 100}%` }} /></div>}
      <aside className={`side ${menu ? 'open' : ''}`}>
        <div className="brand"><b>SIDELINE</b><small>College {sportWord(w) === 'basketball' ? 'Basketball' : 'Baseball'} Career</small></div>
        <nav className="nav" aria-label="Main">{NAV.map((n) => <button key={n.s} className={screen === n.s ? 'on' : ''} onClick={() => go(n.s)}><span className="sicon">{n.icon}</span>{n.label}{n.s === 'home' && unread > 0 && <span className="k">{unread}</span>}</button>)}</nav>
        <p className="meta">{SPORT_LABEL[w.sport]} · {w.sport === 'hoops' ? `${w.season - 1}-${String(w.season).slice(2)}` : w.season} season<br />Seasons after the first are alternate history.</p>
      </aside>
      <main className="main">
        <div className="topbar">
          <div className="idbadge team"><TeamLogo id={sid} /><div><b>{s.name}</b><div className="sub">HC · {t?.w ?? 0}-{t?.l ?? 0} · {rank(w, sid) ? `No. ${rank(w, sid)}` : `NET ${netRanks(w).indexOf(sid) + 1}`} · {w.confs[s.conf].short}</div></div></div>
          <div className="clock">{fmtDay(w.day)}<small>{SPORT_LABEL[w.sport]} · {w.phase === 'ctourn' ? 'conference tournaments' : w.phase}</small></div>
          <div className="grow" />
          <button onClick={() => run('day')} disabled={busy !== null}>+1 day</button>
          <button onClick={() => run('week')} disabled={busy !== null}>+1 week</button>
          <button className="go" onClick={() => run('game')} disabled={busy !== null}>To next game ▸▸</button>
          {busy !== null && <button onClick={() => { stop.current = true; }}>Stop</button>}
        </div>
        <div className="screen" key={screen}><Screen /></div>
      </main>
      <nav className="tabbar" aria-label="Quick">{(['home', 'game', 'roster', 'bracket'] as SScreen[]).map((x) => <button key={x} className={screen === x && !menu ? 'on' : ''} onClick={() => go(x)}>{NAV.find((n) => n.s === x)!.label.split(' ')[0]}</button>)}<button className={menu ? 'on' : ''} onClick={() => setMenu(!menu)}>More</button></nav>
    </div>
    {box && <Modal title="Box score" onClose={() => setBox(null)}><BoxScore b={box} /></Modal>}
    {player && <Modal title="Player" onClose={() => setPlayer(null)}><PlayerCard id={player} /></Modal>}
    {toastMsg && <div className={`toast ${toastMsg.ok ? '' : 'bad'}`} role="status">{toastMsg.m}</div>}
  </SportCtx.Provider>;
}

// ---------------------------------------------------------------- Home
function Home() {
  const { w, go, bump, save, toast } = useS();
  const sid = w.user.schoolId, s = w.schools[sid], t = w.table[sid] ?? { w: 0, l: 0, cw: 0, cl: 0, streak: 0, last: [] };
  const nx = nextUserGame(w);
  const exp = expectation(w);
  const net = netRanks(w).indexOf(sid) + 1;
  const conf = standingsFor(w, s.conf);
  const confPos = conf.findIndex((x) => x.id === sid) + 1;
  const [notes, setNotes] = useState<string[] | null>(null);
  const summary = seasonSummary(w);
  const next = async () => { const n = startNextSeason(w); setNotes(n); await save('auto'); bump(); };
  return <>
    <div className="shero" style={{ background: `linear-gradient(120deg, ${s.colors[0]}, ${s.colors[0]}dd 55%, ${s.colors[1]})`, color: isLight(s.colors[0]) ? '#121a16' : '#fff' }}>
      <TeamLogo id={sid} size="xl" />
      <div><div className="eyebrow" style={{ color: 'inherit', opacity: 0.85 }}>{SPORT_LABEL[w.sport]} · {w.confs[s.conf].name}</div>
        <h1>{s.name} {s.nickname}</h1>
        <div className="row" style={{ gap: 8 }}><span className="pill">{t.w}-{t.l} ({t.cw}-{t.cl} conf)</span>{rank(w, sid) && <span className="pill good">No. {rank(w, sid)} in the poll</span>}<span className="pill">NET {net}</span><span className="pill">{s.venue} · {s.capacity.toLocaleString()}</span></div>
      </div>
    </div>
    <div className="tiles" style={{ marginTop: 14 }}>
      <div className="tile"><small>Record</small><b>{t.w}-{t.l}</b><small>{t.streak > 0 ? `Won ${t.streak}` : t.streak < 0 ? `Lost ${-t.streak}` : 'No games yet'}</small></div>
      <div className="tile"><small>Conference</small><b>{confPos ? `${confPos}${['st', 'nd', 'rd'][confPos - 1] ?? 'th'}` : '—'}</b><small>{t.cw}-{t.cl} in the {w.confs[s.conf].short}</small></div>
      <div className="tile"><small>Team rating</small><b>{teamOvr(w, sid)}</b><small>Program prestige {w.programs[sid].prestige}</small><span className="meter"><i style={{ width: `${w.programs[sid].prestige}%` }} /></span></div>
      <div className={`tile ${w.user.security < 35 ? 'bad' : w.user.security < 55 ? 'warn' : ''}`}><small>Job security</small><b>{w.user.security}</b><small>Goal: {exp.goal}</small><span className="meter"><i style={{ width: `${w.user.security}%` }} /></span></div>
    </div>
    {w.phase === 'offseason' && <div className="card champion" style={{ marginTop: 14 }}>
      <h3>Season complete</h3>
      {w.post.champion && <p><b>{w.schools[w.post.champion].name}</b> {w.sport === 'hoops' ? 'won the national championship' : "won the Men's College World Series"}{w.post.runnerUp ? `, beating ${w.schools[w.post.runnerUp].name}` : ''}.</p>}
      <p>{s.name}: <b>{summary.w}-{summary.l}</b>{summary.post ? ` · ${summary.post}` : ' · no NCAA bid'}.</p>
      {w.user.offers.length > 0 && <><h3>Job offers</h3>{w.user.offers.map((o) => <div key={o.schoolId} className="row" style={{ padding: '4px 0' }}><TeamName id={o.schoolId} /><span className="muted small">prestige {w.programs[o.schoolId].prestige} · ${(o.salary / 1e6).toFixed(2)}M</span><span className="grow" /><button onClick={() => { acceptOffer(w, o.schoolId); bump(); toast(`You are the new head coach at ${w.schools[o.schoolId].name}.`); }}>Accept</button></div>)}</>}
      {w.user.security <= 0 && w.user.offers.length > 0 ? <div className="warnbox">You were fired. Accept an offer to keep coaching.</div> : null}
      <div className="row" style={{ marginTop: 10 }}><button className="go" disabled={w.user.security <= 0 && w.user.offers.length > 0} onClick={next}>Start the {w.season + 1} season ▸</button><span className="muted small">Seniors graduate, players develop, your class signs, and the new schedule is built.</span></div>
    </div>}
    {notes && <div className="card" style={{ marginTop: 14 }}><h3>Offseason report</h3><ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="card">
        <h3>Next game</h3>
        {nx ? <NextGame g={nx} /> : <p className="muted">{w.phase === 'offseason' ? 'Season over.' : 'No game scheduled yet. Postseason games appear as teams advance.'}</p>}
        <div className="row" style={{ marginTop: 8 }}><button className="go" onClick={() => go('game')}>Game Day ▸</button><button onClick={() => go('schedule')}>Full schedule</button></div>
      </div>
      <div className="card"><h3>{w.confs[s.conf].short} standings</h3>
        <table><thead><tr><th>#</th><th>Team</th><th className="num">Conf</th><th className="num">All</th></tr></thead><tbody>{conf.slice(0, 10).map((x, i) => <tr key={x.id} className={x.id === sid ? 'me' : ''}><td>{i + 1}</td><td><TeamName id={x.id} /></td><td className="num">{x.cw}-{x.cl}</td><td className="num">{x.w}-{x.l}</td></tr>)}</tbody></table>
      </div>
    </div>
    <div className="grid2" style={{ marginTop: 14 }}>
      <div className="card"><h3>Inbox</h3>{w.inbox.slice(0, 8).map((m) => <details key={m.id} className={`msg ${m.read ? '' : 'unread'}`} onToggle={() => { if (!m.read) { m.read = true; bump(); } }}><summary><b>{m.subject}</b> <span className="muted small">· {m.from} · {fmtDay(m.day)}</span></summary><p>{m.body}</p></details>)}</div>
      <div className="card"><h3>Around the country</h3><div className="feed">{w.news.slice(0, 14).map((n, i) => <div key={i} className="post"><span className="muted small">{fmtDay(n.day)}</span><div>{n.text}</div></div>)}</div></div>
    </div>
  </>;
}
function NextGame({ g }: { g: SGame }) {
  const { w } = useS();
  const sid = w.user.schoolId, opp = g.homeId === sid ? g.awayId : g.homeId;
  const where = g.neutral ? 'Neutral site' : g.homeId === sid ? 'Home' : 'Away';
  return <div className="matchup">
    <div className="row"><TeamLogo id={sid} size="lg" /><div className="vs">{g.homeId === sid ? 'vs' : '@'}</div><TeamLogo id={opp} size="lg" />
      <div><b style={{ fontSize: 18 }}><TeamName id={opp} logo={false} /></b><div className="muted small">{fmtDay(g.day)} · {where}{g.site ? ` · ${g.site}` : g.homeId !== sid ? '' : ` · ${w.schools[sid].venue}`}</div>
        <div className="small">{g.round ?? (g.conf ? 'Conference game' : 'Non-conference')}{w.schools[sid].rivals.includes(opp) ? <span className="pill bad" style={{ marginLeft: 6 }}>Rivalry</span> : null}</div>
        <div className="small">Their record {w.table[opp]?.w ?? 0}-{w.table[opp]?.l ?? 0} · team rating {teamOvr(w, opp)} vs your {teamOvr(w, sid)}</div></div></div>
    {(() => { const o = sportLine(w.sport, w.seed, g.id, g.homeId, g.awayId, w.programs[g.homeId].elo, w.programs[g.awayId].elo, g.neutral);
      return <OddsCard sport={w.sport} line={o.line} picks={o.picks} panel={o.panel} home={g.homeId} away={g.awayId} me={sid} abbr={(id) => w.schools[id]?.abbr ?? id} color={(id) => w.schools[id]?.colors[0] ?? '#334155'} />; })()}
    <H2HCard book={w.h2h} me={sid} opp={opp} myCoach={w.user.coachId} oppCoach={w.programs[opp]?.coachId}
      school={(id) => w.schools[id]?.abbr ?? id} coach={(id) => { const c = w.coaches[id]; return c ? `${c.first[0]}. ${c.last}` : 'Coach'; }} date={fmtDay} />
  </div>;
}

// ---------------------------------------------------------------- Game day
function GameScreen() {
  const { w, bump, save, toast, go } = useS();
  if (w.live) return w.sport === 'hoops' ? <LiveHoops L={w.live} /> : <LiveBase L={w.live} />;
  const g = userGameToday(w);
  if (!g) { const nx = nextUserGame(w); return <div className="card"><h3>No game today</h3>{nx ? <><p>Next up:</p><NextGame g={nx} /></> : <p className="muted">{w.phase === 'offseason' ? 'The season is over.' : 'Your next postseason game will appear once the bracket advances.'}</p>}</div>; }
  const sid = w.user.schoolId, opp = g.homeId === sid ? g.awayId : g.homeId;
  const mine = rosterOf(w, sid).filter((p) => !p.injury).sort((a, b) => ovrOf(w.sport, b) - ovrOf(w.sport, a)).slice(0, 4);
  const theirs = rosterOf(w, opp).filter((p) => !p.injury).sort((a, b) => ovrOf(w.sport, b) - ovrOf(w.sport, a)).slice(0, 4);
  const sp = w.sport === 'base' ? (teamFor(w, sid, g.homeId === sid, g.day) as any) : null;
  const osp = w.sport === 'base' ? (teamFor(w, opp, g.homeId === opp, g.day) as any) : null;
  const quick = async () => { simGame(w, g); await save('auto'); bump(); const r = g.result!; const won = (g.homeId === sid) === (r.home > r.away); toast(`${won ? 'Win' : 'Loss'}: ${Math.max(r.home, r.away)}-${Math.min(r.home, r.away)}`, won); go('schedule'); };
  return <>
    <div className="card pregame"><div className="eyebrow">{g.round ?? (g.conf ? 'Conference game' : 'Non-conference')} · {fmtDay(g.day)}</div>
      <NextGame g={g} />
      <div className="grid2" style={{ marginTop: 12 }}>
        {[{ id: sid, ps: mine, sp }, { id: opp, ps: theirs, sp: osp }].map((x) => <div key={x.id}><b>{w.schools[x.id].name}</b> <span className="muted small">key players</span>
          {x.ps.map((p) => <div key={p.id} className="row small" style={{ padding: '2px 0' }}><span className="pill">{p.pos}</span>{p.first} {p.last}<span className="grow" /><b>{ovrOf(w.sport, p)}</b></div>)}
          {x.sp && <div className="small" style={{ marginTop: 4 }}>Starting pitcher: <b>{x.sp.pl[x.sp.pitcher]?.name}</b> ({baseOvr('SP', x.sp.pl[x.sp.pitcher].r)})</div>}</div>)}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="go" onClick={() => { startLive(w, g.id); bump(); }}>Coach it live ▸</button>
        <button onClick={quick}>Quick sim (staff coaches)</button>
      </div>
      <p className="muted small">{w.sport === 'hoops' ? 'Live: call offense and defense, set the tempo, use timeouts, sub players and foul late.' : 'Live: call pitches (or let the catcher call some or all), set the offense, send or hold runners, and run the bullpen.'}</p>
    </div>
  </>;
}

// ---------------------------------------------------------------- Schedule
function Schedule() {
  const { w, openBox } = useS();
  const sid = w.user.schoolId;
  const games = userSchedule(w);
  return <><div className="card"><h3>{w.schools[sid].name} schedule</h3>
    <table className="sched"><thead><tr><th>Date</th><th>Opponent</th><th>Type</th><th>Result</th><th></th></tr></thead><tbody>{games.map((g) => {
      const opp = g.homeId === sid ? g.awayId : g.homeId, r = g.result;
      const won = r ? (g.homeId === sid) === (r.home > r.away) : null;
      return <tr key={g.id}><td className="small">{fmtDay(g.day)}</td><td><span className="muted small">{g.neutral ? 'vs (N)' : g.homeId === sid ? 'vs' : '@'}</span> <TeamName id={opp} />{seriesLabel(w.h2h, sid, opp) && <div className="muted small">{seriesLabel(w.h2h, sid, opp)}</div>}</td><td className="small">{g.round ?? (g.conf ? 'Conf' : g.name ?? 'Non-conf')}{g.neutral && g.site && g.site !== 'Holiday tournament (neutral site)' && <div className="muted">{g.site}</div>}</td>
        <td>{r ? <b className={won ? 'good' : 'bad'}>{won ? 'W' : 'L'} {Math.max(r.home, r.away)}-{Math.min(r.home, r.away)}{r.extra ? (w.sport === 'hoops' ? ' OT' : ` (${9 + r.extra})`) : ''}</b> : <span className="muted">—</span>}</td>
        <td>{r?.boxId && w.boxes[r.boxId] && <button className="small" onClick={() => openBox(r.boxId)}>Box</button>}</td></tr>; })}</tbody></table>
    {Object.values(w.events ?? {}).filter((ev) => Object.values(ev.slots).some((x) => x.a === sid || x.b === sid)).map((ev) => <p key={ev.name} className="small"><b>{ev.name}</b> · {ev.site} · {fmtDay(Math.min(...Object.values(ev.slots).map((x) => x.day)))}: every team plays {Object.values(ev.slots).length > 4 ? 'three' : 'two'} games; later matchups depend on results.</p>)}
    </div>
    <FutureSchedule />
  </>;
}
function FutureSchedule() {
  const { w, bump, toast } = useS();
  const sid = w.user.schoolId, season = sportBookingSeason(w);
  const plan = w.sched?.season === season ? w.sched : { season, picks: [] as NonNullable<SportWorld['sched']>['picks'], invites: [] as NonNullable<SportWorld['sched']>['invites'] };
  const [opp, setOpp] = useState(''); const [site, setSite] = useState<BookSite>('home'); const [q, setQ] = useState('');
  const me = w.schools[sid];
  const opts = Object.values(w.schools).filter((o) => o.id !== sid && o.conf !== me.conf && (!q || o.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => w.programs[b.id].prestige - w.programs[a.id].prestige).slice(0, 60);
  const check = opp ? sportBookingCheck(w, opp, site) : null;
  const label = w.sport === 'hoops' ? `${season - 1}-${String(season).slice(2)}` : String(season);
  const say = (m: string) => { toast(m); bump(); };
  return <div className="card" style={{ marginTop: 14 }}><h3>{label} non-conference scheduling</h3>
    <p className="muted small">Conference opponents and dates are drawn fresh each season. You choose up to {sportSlots(w)} non-conference {w.sport === 'hoops' ? 'games' : 'weekend series'}, plus any marquee invitations; the athletic department fills the rest.</p>
    <table><tbody>{plan.picks.map((p, i) => <tr key={i}><td>{p.event ? <b>{p.venue}</b> : p.site === 'away' ? '@' : 'vs'} {p.opp ? <TeamName id={p.opp} /> : <span className="muted">field to be announced</span>}</td><td className="small">{p.event ? 'Marquee event' : p.site === 'home' ? 'Home' : p.site === 'away' ? 'Away' : 'Neutral'}{p.contract ? ' · contract' : ''}</td><td>{!p.contract && <button className="small" onClick={() => { sportCancel(w, i); say('Cancelled.'); }}>Cancel</button>}</td></tr>)}
      {Array.from({ length: Math.max(0, sportSlots(w) - plan.picks.length) }, (_, i) => <tr key={`o${i}`}><td className="muted" colSpan={3}>Open slot</td></tr>)}</tbody></table>
    {plan.invites.length > 0 && <><b>Invitations</b>{plan.invites.map((inv, i) => <div key={i} className="row" style={{ gap: 8, margin: '6px 0' }}><b>{inv.name}</b><span className="muted small">{inv.venue}</span>{inv.opp && <span>vs <TeamName id={inv.opp} /></span>}<span className="grow" /><button className="small primary" onClick={() => say(sportAcceptInvite(w, i))}>Accept</button><button className="small" onClick={() => { sportDeclineInvite(w, i); say('Declined.'); }}>Decline</button></div>)}</>}
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
      <input placeholder="Search schools…" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={opp} onChange={(e) => setOpp(e.target.value)}><option value="">Choose an opponent</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.name} ({w.confs[o.conf]?.short}, prestige {Math.round(w.programs[o.id].prestige)})</option>)}</select>
      <select value={site} onChange={(e) => setSite(e.target.value as BookSite)}><option value="home">Home</option><option value="away">Away</option>{w.sport === 'hoops' && <option value="neutral">Neutral site</option>}</select>
      <button className="primary" disabled={!opp || plan.picks.length >= sportSlots(w)} onClick={() => { say(sportBook(w, opp, site)); setOpp(''); }}>Offer contract</button>
    </div>
    {check && <p className="small" style={{ color: check.ok ? '#16a34a' : '#dc2626' }}>{check.ok ? 'Likely yes: ' : 'Likely no: '}{check.why}</p>}
  </div>;
}

// ---------------------------------------------------------------- Box scores
function BoxScore({ b }: { b: SBox }) {
  const { w, openPlayer } = useS();
  const nameOf = (pid: string) => { const p = w.players[pid]; if (p) return `${p.first[0]}. ${p.last}`; const n = b.names?.[pid]?.split('|')[0]; return n ?? '—'; };
  const teamOf = (pid: string) => w.players[pid]?.schoolId ?? b.names?.[pid]?.split('|')[2];
  const posOf = (pid: string) => w.players[pid]?.pos ?? b.names?.[pid]?.split('|')[1] ?? '';
  const sides = [b.away, b.home];
  const periods = b.byPeriod;
  return <div>
    <table className="linescore"><thead><tr><th></th>{(periods[b.home] ?? []).map((_, i) => <th key={i} className="num">{w.sport === 'hoops' ? (i < 2 ? `${i + 1}H` : `OT${i - 1}`) : i + 1}</th>)}<th className="num">T</th></tr></thead>
      <tbody>{sides.map((id) => <tr key={id}><td><TeamName id={id} short /></td>{(periods[b.home] ?? []).map((_, i) => <td key={i} className="num">{periods[id]?.[i] ?? ''}</td>)}<td className="num b">{(periods[id] ?? []).reduce((a, x) => a + (x ?? 0), 0)}</td></tr>)}</tbody></table>
    {sides.map((id) => { const ids = Object.keys(b.lines).filter((pid) => teamOf(pid) === id);
      if (w.sport === 'hoops') return <div key={id} style={{ marginTop: 12 }}><b>{w.schools[id]?.name}</b><table className="box"><thead><tr><th>Player</th><th className="num">MIN</th><th className="num">PTS</th><th className="num">FG</th><th className="num">3PT</th><th className="num">FT</th><th className="num">REB</th><th className="num">AST</th><th className="num">STL</th><th className="num">BLK</th><th className="num">TO</th><th className="num">PF</th></tr></thead>
        <tbody>{ids.sort((a, c) => (b.lines[c].sec ?? 0) - (b.lines[a].sec ?? 0)).map((pid) => { const s = b.lines[pid]; const v = (k: string) => s[k] ?? 0; return <tr key={pid}><td><a onClick={() => w.players[pid] && openPlayer(pid)}>{nameOf(pid)}</a> <span className="muted small">{posOf(pid)}</span></td><td className="num">{Math.round(v('sec') / 60)}</td><td className="num b">{v('pts')}</td><td className="num">{v('fgm')}-{v('fga')}</td><td className="num">{v('tpm')}-{v('tpa')}</td><td className="num">{v('ftm')}-{v('fta')}</td><td className="num">{v('reb')}</td><td className="num">{v('ast')}</td><td className="num">{v('stl')}</td><td className="num">{v('blk')}</td><td className="num">{v('to')}</td><td className="num">{v('pf')}</td></tr>; })}</tbody></table></div>;
      const hitters = ids.filter((pid) => (b.lines[pid].pa ?? 0) > 0), pitchers = ids.filter((pid) => (b.lines[pid].pc ?? 0) > 0 || (b.lines[pid].outs ?? 0) > 0);
      return <div key={id} style={{ marginTop: 12 }}><b>{w.schools[id]?.name}</b>
        <table className="box"><thead><tr><th>Batter</th><th className="num">AB</th><th className="num">R</th><th className="num">H</th><th className="num">HR</th><th className="num">RBI</th><th className="num">BB</th><th className="num">K</th><th className="num">SB</th></tr></thead>
          <tbody>{hitters.map((pid) => { const s = b.lines[pid]; const v = (k: string) => s[k] ?? 0; return <tr key={pid}><td><a onClick={() => w.players[pid] && openPlayer(pid)}>{nameOf(pid)}</a> <span className="muted small">{posOf(pid)}</span></td><td className="num">{v('ab')}</td><td className="num">{v('r')}</td><td className="num b">{v('h')}</td><td className="num">{v('hr')}</td><td className="num">{v('rbi')}</td><td className="num">{v('bb')}</td><td className="num">{v('k')}</td><td className="num">{v('sb')}</td></tr>; })}</tbody></table>
        <table className="box" style={{ marginTop: 6 }}><thead><tr><th>Pitcher</th><th className="num">IP</th><th className="num">H</th><th className="num">R</th><th className="num">BB</th><th className="num">K</th><th className="num">HR</th><th className="num">PC</th><th></th></tr></thead>
          <tbody>{pitchers.map((pid) => { const s = b.lines[pid]; const v = (k: string) => s[k] ?? 0; return <tr key={pid}><td><a onClick={() => w.players[pid] && openPlayer(pid)}>{nameOf(pid)}</a></td><td className="num">{Math.floor(v('outs') / 3)}.{v('outs') % 3}</td><td className="num">{v('ha')}</td><td className="num">{v('ra')}</td><td className="num">{v('bb') && posOf(pid).endsWith('P') ? v('bb') : v('bb')}</td><td className="num">{v('k')}</td><td className="num">{v('hra')}</td><td className="num">{v('pc')}</td><td>{v('w') ? <span className="pill good">W</span> : v('l') ? <span className="pill bad">L</span> : v('sv') ? <span className="pill blue">SV</span> : null}</td></tr>; })}</tbody></table></div>; })}
    {b.notes.length > 0 && <div style={{ marginTop: 10 }}><b>Big moments</b><ul className="small">{b.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
  </div>;
}

// ---------------------------------------------------------------- Players
export function statLine(sport: SportWorld['sport'], p: SPlayer): string {
  const s = p.stats, g = s.g ?? 0, v = (k: string) => s[k] ?? 0;
  if (!g) return 'No games yet';
  if (sport === 'hoops') return `${(v('pts') / g).toFixed(1)} ppg · ${(v('reb') / g).toFixed(1)} rpg · ${(v('ast') / g).toFixed(1)} apg · ${v('fga') ? ((v('fgm') / v('fga')) * 100).toFixed(0) : 0}% FG · ${v('tpa') ? ((v('tpm') / v('tpa')) * 100).toFixed(0) : 0}% 3PT`;
  if (p.pos === 'SP' || p.pos === 'RP') { const ip = v('outs') / 3; return `${v('w')}-${v('l')}${v('sv') ? `, ${v('sv')} SV` : ''} · ${ip ? ((v('ra') * 9) / ip).toFixed(2) : '0.00'} RA9 · ${Math.floor(ip)}.${v('outs') % 3} IP · ${v('k')} K · ${v('bb')} BB`; }
  const ab = v('ab'); const obp = (v('h') + v('bb') + v('hbp')) / Math.max(1, ab + v('bb') + v('hbp') + v('sf')); const slg = (v('h') + v('2b') + 2 * v('3b') + 3 * v('hr')) / Math.max(1, ab);
  return `${ab ? (v('h') / ab).toFixed(3).replace(/^0/, '') : '.000'} AVG · ${v('hr')} HR · ${v('rbi')} RBI · ${(obp + slg).toFixed(3).replace(/^0/, '')} OPS · ${v('sb')} SB`;
}
function PlayerCard({ id }: { id: string }) {
  const { w } = useS(); const p = w.players[id]; if (!p) return <p>Player has left the program.</p>;
  const o = ovrOf(w.sport, p);
  const keys = Object.keys(p.r).filter((k) => p.r[k] > 0 && (w.sport === 'hoops' || ((p.pos === 'SP' || p.pos === 'RP') ? ['velo', 'ctl', 'stf', 'sta', ...PITCHES].includes(k) : !(PITCHES as readonly string[]).includes(k) && !['velo', 'ctl', 'stf', 'sta'].includes(k))));
  const label = w.sport === 'hoops' ? HOOPS_LABEL : BASE_LABEL;
  return <div>
    <div className="row"><TeamLogo id={p.schoolId ?? ''} size="lg" /><div><h2 style={{ margin: 0 }}>{p.first} {p.last}</h2><div className="muted">{p.pos} · {['', 'Freshman', 'Sophomore', 'Junior', 'Senior', 'Graduate'][p.year]} · {p.height ?? ''}{p.bats ? ` · B/T ${p.bats}/${p.throws}` : ''} · {p.state} · {'★'.repeat(p.stars)}</div></div><span className="grow" /><div className="kpi">{o}<small>Potential {letter(p.pot)}</small></div></div>
    {p.injury ? <div className="warnbox" style={{ marginTop: 8 }}>Injured: out about {p.injury} days.</div> : null}
    <div className="ratings" style={{ marginTop: 10 }}>{keys.map((k) => <div key={k} className="rt"><span>{label[k] ?? k}</span><Bar v={p.r[k]} color={p.r[k] >= 75 ? '#15803d' : p.r[k] >= 60 ? '#65a30d' : p.r[k] >= 45 ? '#d97706' : '#c0261c'} /><b>{p.r[k]}</b></div>)}</div>
    <p style={{ marginTop: 10 }}><b>This season:</b> {statLine(w.sport, p)}</p>
    {p.history.length > 0 && <p className="small muted">{p.history.slice(-4).join(' · ')}</p>}
  </div>;
}

// ---------------------------------------------------------------- Roster & lineup
function Roster() {
  const { w, bump, openPlayer, toast } = useS();
  const sid = w.user.schoolId, pr = w.programs[sid];
  const ps = rosterOf(w, sid);
  const [tab, setTab] = useState<'all' | 'hit' | 'pit' | 'lineup'>(w.sport === 'hoops' ? 'all' : 'hit');
  const label = w.sport === 'hoops' ? HOOPS_LABEL : BASE_LABEL;
  const cols = (keys: string[]) => keys.map((k) => ({ k, label: label[k] ?? k, get: (p: SPlayer) => <span className={p.r[k] >= 75 ? 'good' : p.r[k] < 45 ? 'bad' : ''}>{p.r[k] || '—'}</span>, sort: (p: SPlayer) => p.r[k], num: true }));
  const base = [
    { k: 'name', label: 'Player', get: (p: SPlayer) => <a onClick={() => openPlayer(p.id)}>{p.first} {p.last}{p.injury ? ' 🩹' : ''}</a>, sort: (p: SPlayer) => p.last },
    { k: 'pos', label: 'Pos', get: (p: SPlayer) => p.pos, sort: (p: SPlayer) => p.pos },
    { k: 'yr', label: 'Yr', get: (p: SPlayer) => ['', 'FR', 'SO', 'JR', 'SR', 'GR'][p.year], sort: (p: SPlayer) => p.year },
    { k: 'ovr', label: 'OVR', get: (p: SPlayer) => <b>{ovrOf(w.sport, p)}</b>, sort: (p: SPlayer) => ovrOf(w.sport, p), num: true },
    { k: 'pot', label: 'POT', get: (p: SPlayer) => letter(p.pot), sort: (p: SPlayer) => p.pot, num: true },
  ];
  const stat = { k: 'stat', label: 'Season', get: (p: SPlayer) => <span className="small">{statLine(w.sport, p)}</span> };
  if (w.sport === 'hoops') {
    const starters = pr.hoops?.starters ?? [];
    const toggle = (id: string) => { pr.hoops ??= { starters: [], rotation: [] }; const s = pr.hoops.starters; if (s.includes(id)) pr.hoops.starters = s.filter((x) => x !== id); else if (s.length < 5) s.push(id); else { toast('You already have five starters. Remove one first.', false); return; } bump(); };
    const auto = (teamFor(w, sid, true, w.day) as any).floor as string[];
    return <div className="card"><div className="row"><h3 style={{ margin: 0 }}>Roster</h3><span className="grow" /><span className="small muted">Starters: {starters.length ? `${starters.length}/5 picked by you` : 'staff picks'}</span>{starters.length > 0 && <button className="small" onClick={() => { pr.hoops!.starters = []; bump(); }}>Let the staff pick</button>}</div>
      <Table rows={ps} rowKey={(p) => p.id} initialSort="ovr" highlight={(p) => (starters.length ? starters : auto).includes(p.id)} cols={[
        { k: 'st', label: 'Start', get: (p: SPlayer) => <input type="checkbox" aria-label="Starter" checked={starters.includes(p.id)} onChange={() => toggle(p.id)} /> },
        ...base, { k: 'ht', label: 'Ht', get: (p: SPlayer) => p.height ?? '' }, ...cols(['sht3', 'mid', 'ins', 'pas', 'hnd', 'reb', 'pdef', 'idef', 'ath']), stat] as any} />
      <p className="muted small">Highlighted rows start. Bench minutes follow overall rating and fatigue; in live games you can sub anyone.</p></div>;
  }
  // baseball
  pr.base ??= { order: [], field: {}, rotation: [], bullpen: [], closer: null, nextSP: 0 };
  const B = pr.base;
  const team = teamFor(w, sid, true, w.day) as any;
  const hitters = ps.filter((p) => p.pos !== 'SP' && p.pos !== 'RP'), pitchers = ps.filter((p) => p.pos === 'SP' || p.pos === 'RP');
  const rot = rotationOf(w, sid);
  const closer = B.closer ?? team.closer;
  const order: string[] = team.order;
  const move = (i: number, d: number) => { const o = [...order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; B.order = o; bump(); };
  const setPos = (pos: string, id: string) => { const f = { ...team.field }; for (const [k, v] of Object.entries(f)) if (v === id) delete f[k]; f[pos] = id; B.field = f; B.order = order.map((x) => (x === team.field[pos] ? id : x)).filter((x, i, a) => a.indexOf(x) === i); bump(); };
  const toggleRot = (id: string) => { const r = B.rotation.length ? [...B.rotation] : [...rot]; if (r.includes(id)) B.rotation = r.filter((x) => x !== id); else if (r.length < 5) B.rotation = [...r, id]; else { toast('Five starters max. Remove one first.', false); return; } bump(); };
  return <div className="card">
    <div className="tabs">{([['hit', 'Hitters'], ['pit', 'Pitchers'], ['lineup', 'Lineup & rotation']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'hit' && <Table rows={hitters} rowKey={(p) => p.id} initialSort="ovr" highlight={(p) => order.includes(p.id)} cols={[...base, { k: 'bt', label: 'B/T', get: (p: SPlayer) => `${p.bats}/${p.throws}` }, ...cols(['con', 'pow', 'eye', 'spd', 'fld', 'arm']), stat] as any} />}
    {tab === 'pit' && <Table rows={pitchers} rowKey={(p) => p.id} initialSort="ovr" highlight={(p) => rot.includes(p.id)} cols={[...base, { k: 't', label: 'T', get: (p: SPlayer) => p.throws ?? 'R' }, ...cols(['velo', 'ctl', 'stf', 'sta', ...PITCHES]), stat] as any} />}
    {tab === 'lineup' && <div className="grid2">
      <div><h3>Batting order</h3>{order.map((id, i) => { const p = w.players[id]; const pos = Object.entries(team.field).find(([, v]) => v === id)?.[0];
        return <div key={id} className="row lineup"><b className="num" style={{ width: 18 }}>{i + 1}</b><span className="pill">{pos}</span><a onClick={() => openPlayer(id)}>{p.first} {p.last}</a><span className="muted small">{p.bats} · {baseOvr(pos ?? 'DH', p.r)}</span><span className="grow" /><button className="small" onClick={() => move(i, -1)} aria-label="Move up">▲</button><button className="small" onClick={() => move(i, 1)} aria-label="Move down">▼</button></div>; })}
        <div className="row" style={{ marginTop: 6 }}><button className="small" onClick={() => { B.order = autoOrder(order.map((id) => ({ id, r: w.players[id].r }))); bump(); }}>Staff batting order</button><button className="small" onClick={() => { B.order = []; B.field = {}; bump(); }}>Reset lineup</button></div>
        <h3 style={{ marginTop: 12 }}>Positions</h3>{[...FIELD_POS, 'DH'].map((pos) => <div key={pos} className="row lineup"><span className="pill" style={{ width: 34, textAlign: 'center' }}>{pos}</span><select value={team.field[pos] ?? ''} onChange={(e) => setPos(pos, e.target.value)}>{hitters.filter((p) => !p.injury).sort((a, b) => baseOvr(pos, b.r) - baseOvr(pos, a.r)).map((p) => <option key={p.id} value={p.id}>{p.first} {p.last} ({p.pos}, {baseOvr(pos, p.r)})</option>)}</select></div>)}
      </div>
      <div><h3>Weekend rotation</h3><p className="muted small">Friday, Saturday, Sunday starters, then two midweek starters. Postseason uses the top four.</p>
        {pitchers.filter((p) => !p.injury).sort((a, b) => baseOvr('SP', b.r) - baseOvr('SP', a.r)).map((p) => { const i = rot.indexOf(p.id); return <div key={p.id} className="row lineup"><input type="checkbox" checked={i >= 0} onChange={() => toggleRot(p.id)} aria-label="In rotation" /><b style={{ width: 70 }}>{i >= 0 ? ['Friday', 'Saturday', 'Sunday', 'Midweek', 'Midweek'][i] : ''}</b><a onClick={() => openPlayer(p.id)}>{p.first} {p.last}</a><span className="muted small">{p.pos} · {p.throws}HP · SP {baseOvr('SP', p.r)} / RP {baseOvr('RP', p.r)}</span><span className="grow" /><label className="small"><input type="radio" name="closer" checked={closer === p.id} onChange={() => { B.closer = p.id; bump(); }} /> Closer</label></div>; })}
      </div>
    </div>}
  </div>;
}

// ---------------------------------------------------------------- Recruiting
function Recruiting() {
  const { w, bump, toast } = useS();
  const sid = w.user.schoolId;
  const [pos, setPos] = useState('all'), [stars, setStars] = useState(0), [near, setNear] = useState(false);
  const pool = Object.values(w.recruits).filter((r) => !r.committed && (pos === 'all' || r.pos === pos) && r.stars >= stars && (!near || r.state === w.schools[sid].state)).sort((a, b) => b.stars - a.stars || b.pot - a.pot);
  const board = w.user.board.map((id) => w.recruits[id]).filter(Boolean);
  const commits = Object.values(w.recruits).filter((r) => r.committed === sid);
  const slots = openSlots(w);
  const visits = 8 - (w.counters[`visits-${w.season}`] ?? 0);
  const positions = [...new Set(Object.values(w.recruits).map((r) => r.pos))].sort();
  const add = (id: string) => { if (w.user.board.length >= 12) { toast('Your board holds 12 recruits.', false); return; } if (!w.user.board.includes(id)) w.user.board.push(id); bump(); };
  return <>
    <div className="tiles">
      <div className="tile"><small>Open scholarships</small><b>{slots}</b><small>after seniors leave</small></div>
      <div className="tile"><small>Weekly points</small><b>{weeklyPoints(w)}</b><small>split across your board</small></div>
      <div className="tile"><small>Official visits left</small><b>{visits}</b><small>this cycle</small></div>
      <div className="tile"><small>Committed</small><b>{commits.length}</b><small>{commits.map((r) => `${r.stars}★ ${r.pos}`).join(', ') || 'none yet'}</small></div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><h3>Your board ({board.length}/12)</h3>
      {!board.length && <p className="muted">Add recruits from the pool below. Interest grows every Monday; an offered recruit who reaches 100 interest, ahead of the rival school, commits.</p>}
      <div className="rboard">{board.map((r) => { const mine = Math.round(r.interest[sid] ?? 0), theirs = Math.round(r.interest[r.rival!] ?? 0); return <div key={r.id} className={`rcard ${r.committed ? (r.committed === sid ? 'won' : 'lost') : ''}`}>
        <div className="row"><b>{r.first} {r.last}</b><span className="stars">{'★'.repeat(r.stars)}</span><span className="grow" /><span className="pill">{r.pos}</span></div>
        <div className="muted small">{r.state} · OVR {ovrOf(w.sport, r as any)} · POT {letter(r.pot)} · fit ×{recruitFit(w, r).toFixed(2)}</div>
        <div className="ibar"><span>You</span><Bar v={mine} color="var(--school)" /><b>{mine}</b></div>
        <div className="ibar"><span>{w.schools[r.rival!].abbr}</span><Bar v={theirs} color="#8b8f94" /><b>{theirs}</b></div>
        {r.committed ? <b className={r.committed === sid ? 'good' : 'bad'}>{r.committed === sid ? 'Committed to you!' : `Committed to ${w.schools[r.committed].name}`}</b> : <div className="row">
          <button className="small" disabled={r.offered} onClick={() => { r.offered = true; bump(); }}>{r.offered ? 'Offered' : 'Offer scholarship'}</button>
          <button className="small" disabled={r.visited || visits <= 0} onClick={() => { toast(visitRecruit(w, r.id)); bump(); }}>{r.visited ? 'Visited' : 'Official visit'}</button>
          <button className="small" onClick={() => { w.user.board = w.user.board.filter((x) => x !== r.id); bump(); }}>Remove</button></div>}
      </div>; })}</div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><div className="row"><h3 style={{ margin: 0 }}>Recruiting pool</h3><span className="grow" />
      <select value={pos} onChange={(e) => setPos(e.target.value)}><option value="all">All positions</option>{positions.map((p) => <option key={p}>{p}</option>)}</select>
      <select value={stars} onChange={(e) => setStars(+e.target.value)}><option value={0}>Any stars</option>{[2, 3, 4, 5].map((s) => <option key={s} value={s}>{s}★ and up</option>)}</select>
      <label className="small"><input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} /> In-state</label></div>
      <Table rows={pool} rowKey={(r) => r.id} max={150} cols={[
        { k: 'n', label: 'Recruit', get: (r) => `${r.first} ${r.last}`, sort: (r) => r.last }, { k: 'p', label: 'Pos', get: (r) => r.pos }, { k: 's', label: 'Stars', get: (r) => '★'.repeat(r.stars), sort: (r) => r.stars },
        { k: 'st', label: 'State', get: (r) => r.state }, { k: 'o', label: 'OVR', get: (r) => ovrOf(w.sport, r as any), sort: (r) => ovrOf(w.sport, r as any), num: true }, { k: 'pot', label: 'POT', get: (r) => letter(r.pot), sort: (r) => r.pot, num: true },
        { k: 'f', label: 'Fit', get: (r) => `×${recruitFit(w, r).toFixed(2)}`, sort: (r) => recruitFit(w, r), num: true }, { k: 'rv', label: 'Leader', get: (r) => w.schools[r.rival!]?.abbr },
        { k: 'a', label: '', get: (r) => w.user.board.includes(r.id) ? <span className="pill">On board</span> : <button className="small" onClick={() => add(r.id)}>Add</button> },
      ]} />
    </div>
  </>;
}

// ---------------------------------------------------------------- Polls, standings, leaders
function Rankings() {
  const { w } = useS();
  const [tab, setTab] = useState<'poll' | 'conf' | 'net' | 'leaders'>('poll');
  const [conf, setConf] = useState(w.schools[w.user.schoolId].conf);
  const net = useMemo(() => netRanks(w), [w, w.day]); // eslint-disable-line
  return <div className="card">
    <div className="tabs">{([['poll', 'Top 25'], ['conf', 'Conference standings'], ['net', 'NET-style ratings'], ['leaders', 'Stat leaders']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'poll' && <table><thead><tr><th>#</th><th>Team</th><th className="num">Record</th><th className="num">Prev</th><th>Conf</th></tr></thead><tbody>{w.rankings.top25.map((id, i) => { const pv = w.rankings.prev.indexOf(id) + 1; return <tr key={id} className={id === w.user.schoolId ? 'me' : ''}><td><b>{i + 1}</b></td><td><TeamName id={id} logo /></td><td className="num">{w.table[id]?.w ?? 0}-{w.table[id]?.l ?? 0}</td><td className="num">{pv ? (pv === i + 1 ? '–' : pv > i + 1 ? <span className="good">▲{pv - i - 1}</span> : <span className="bad">▼{i + 1 - pv}</span>) : <span className="muted">NR</span>}</td><td className="small">{w.confs[w.schools[id].conf].short}</td></tr>; })}</tbody></table>}
    {tab === 'conf' && <><select value={conf} onChange={(e) => setConf(e.target.value)}>{Object.values(w.confs).sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <table style={{ marginTop: 8 }}><thead><tr><th>#</th><th>Team</th><th className="num">Conf</th><th className="num">Pct</th><th className="num">Overall</th><th className="num">Streak</th><th className="num">NET</th></tr></thead><tbody>{standingsFor(w, conf).map((x, i) => <tr key={x.id} className={x.id === w.user.schoolId ? 'me' : ''}><td>{i + 1}</td><td><TeamName id={x.id} /></td><td className="num">{x.cw}-{x.cl}</td><td className="num">{pct(x.cw, x.cl)}</td><td className="num">{x.w}-{x.l}</td><td className="num">{x.streak > 0 ? `W${x.streak}` : x.streak < 0 ? `L${-x.streak}` : '–'}</td><td className="num">{net.indexOf(x.id) + 1}</td></tr>)}</tbody></table></>}
    {tab === 'net' && <table><thead><tr><th>#</th><th>Team</th><th className="num">Record</th><th className="num">Rating</th><th>Conf</th></tr></thead><tbody>{net.slice(0, 100).map((id, i) => <tr key={id} className={id === w.user.schoolId ? 'me' : ''}><td>{i + 1}</td><td><TeamName id={id} /></td><td className="num">{w.table[id]?.w ?? 0}-{w.table[id]?.l ?? 0}</td><td className="num">{Math.round(power(w, id))}</td><td className="small">{w.confs[w.schools[id].conf].short}</td></tr>)}</tbody></table>}
    {tab === 'leaders' && <Leaders />}
  </div>;
}
function Leaders() {
  const { w, openPlayer } = useS();
  const per = (k: string) => (p: SPlayer) => (p.stats.g ?? 0) >= 5 ? (p.stats[k] ?? 0) / p.stats.g : -1;
  const lists: { t: string; rows: { p: SPlayer; v: number }[]; f: (v: number) => string }[] = w.sport === 'hoops' ? [
    { t: 'Points per game', rows: leaders(w, per('pts')), f: (v) => v.toFixed(1) }, { t: 'Rebounds per game', rows: leaders(w, per('reb')), f: (v) => v.toFixed(1) },
    { t: 'Assists per game', rows: leaders(w, per('ast')), f: (v) => v.toFixed(1) }, { t: 'Blocks per game', rows: leaders(w, per('blk')), f: (v) => v.toFixed(1) },
  ] : [
    { t: 'Batting average', rows: leaders(w, (p) => (p.stats.ab ?? 0) >= 60 ? p.stats.h / p.stats.ab : -1), f: (v) => v.toFixed(3).replace(/^0/, '') },
    { t: 'Home runs', rows: leaders(w, (p) => p.stats.hr ?? 0, (p) => p.pos !== 'SP' && p.pos !== 'RP'), f: (v) => String(v) },
    { t: 'Runs allowed per 9 (min 30 IP)', rows: leaders(w, (p) => (p.stats.outs ?? 0) >= 90 ? -(p.stats.ra * 27) / p.stats.outs : -99), f: (v) => (-v).toFixed(2) },
    { t: 'Strikeouts (pitching)', rows: leaders(w, (p) => (p.pos === 'SP' || p.pos === 'RP' ? p.stats.k ?? 0 : -1)), f: (v) => String(v) },
  ];
  return <div className="grid2">{lists.map((l) => <div key={l.t}><b>{l.t}</b><table><tbody>{l.rows.filter((r) => r.v > -90 && r.v !== -1).map((r, i) => <tr key={r.p.id} className={r.p.schoolId === w.user.schoolId ? 'me' : ''}><td>{i + 1}</td><td><a onClick={() => openPlayer(r.p.id)}>{r.p.first} {r.p.last}</a> <span className="muted small">{r.p.pos}</span></td><td><TeamName id={r.p.schoolId!} short /></td><td className="num b">{l.f(r.v)}</td></tr>)}</tbody></table></div>)}</div>;
}

// ---------------------------------------------------------------- Postseason
function Bracket() {
  const { w } = useS();
  const P = w.post;
  const cts = Object.entries(P.ctourn);
  return <>
    {w.sport === 'hoops' ? <HoopsBracket /> : <BaseBracket />}
    {cts.length > 0 && <CTView />}
  </>;
}
function CTView() {
  const { w } = useS();
  const cts = Object.entries(w.post.ctourn);
  const mine = w.schools[w.user.schoolId].conf;
  const [sel, setSel] = useState(w.post.ctourn[mine] ? mine : cts[0][0]);
  const ct = w.post.ctourn[sel] ?? cts[0][1];
  const c = w.confs[sel];
  const slots = Object.values(ct.slots);
  const R = Math.max(...slots.map((x) => x.round)) + 1;
  const roundName = (r: number) => (r === R - 1 ? 'Final' : r === R - 2 ? 'Semifinals' : r === R - 3 ? 'Quarterfinals' : `Round ${r + 1}`);
  return <>
    <div className="card" style={{ marginTop: 14 }}><h3>Conference tournaments</h3><p className="muted small">Pick a conference to see its bracket.</p>
      <div className="ctgrid">{cts.map(([cid, x]) => { const fin = Object.values(x.slots).find((s) => !s.next); return <div key={cid} onClick={() => setSel(cid)} style={{ cursor: 'pointer' }} className={`ct ${cid === mine ? 'me' : ''} ${cid === sel ? 'sel' : ''}`}><b>{w.confs[cid].short}</b>{x.champion ? <TeamName id={x.champion} /> : <span className="muted small">{fin?.a && fin?.b ? `Final: ${w.schools[fin.a].abbr} vs ${w.schools[fin.b].abbr}` : 'In progress'}</span>}</div>; })}</div></div>
    <div className="card hbracket ctb" style={{ marginTop: 14 }}>
      <div className="row"><h3 style={{ margin: 0 }}>{c.name} tournament</h3><span className="grow" />{ct.champion && <span className="pill good">Champion: {w.schools[ct.champion].name}</span>}</div>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>{ct.campus ? 'Campus sites (higher seed hosts)' : `${ct.site}${ct.city ? `, ${ct.city}` : ''}`} · {fmtDay(Math.min(...[...slots.map((x) => x.day), ...(ct.pools?.map((p) => p.days[0]) ?? [])]))} to {fmtDay(Math.max(...slots.map((x) => x.day)))} · {ct.format}{ct.est ? ' · format estimated' : ''}</p>
      {ct.pools && <div className="grid2" style={{ marginBottom: 12 }}>{ct.pools.map((p, i) => <DEView key={i} de={p.de} />)}</div>}
      <div className="rounds">{Array.from({ length: R }, (_, r) => <div key={r} className="round"><span className="muted small">{roundName(r)} · {fmtDay(slots.find((x) => x.round === r)!.day)}</span>{slots.filter((x) => x.round === r).sort((x, y) => +x.key.split('-').pop()! - +y.key.split('-').pop()!).map((x) => <SlotBox key={x.key} s={x} />)}</div>)}</div>
      <p className="small muted">Seeds: {ct.teams.map((id, i) => `${i + 1} ${w.schools[id].abbr}`).join(' · ')}</p>
    </div>
  </>;
}
function SlotBox({ s }: { s: Slot }) {
  const { w, openBox } = useS();
  const g = s.gameId ? w.games[s.gameId] : null;
  const sc = (id?: string) => (g?.result && id ? (g.homeId === id ? g.result.home : g.result.away) : '');
  const row = (id: string | undefined, seed?: number) => <div className={`sl ${s.winner && s.winner === id ? 'win' : s.winner ? 'lose' : ''} ${id === w.user.schoolId ? 'me' : ''}`}><span className="sd">{seed ?? ''}</span>{id ? <><TeamLogo id={id} size="sm" /><span className="nm">{w.schools[id].abbr}</span></> : <span className="muted">TBD</span>}<span className="sc">{sc(id)}</span></div>;
  return <div className="slot" onClick={() => g?.result?.boxId && w.boxes[g.result.boxId] && openBox(g.result.boxId)}>{row(s.a, s.seedA)}{row(s.b, s.seedB)}</div>;
}
function HoopsBracket() {
  const { w } = useS();
  const b = w.post.bracket;
  if (!b) {
    const cal = calendar('hoops', w.season) as any;
    const proj = netRanks(w).slice(0, 16);
    return <div className="card"><h3>Bracketology</h3><p>Selection Sunday is {fmtDay(cal.selection)}. The 2027 tournament has <b>76 teams</b>: 12 Opening Round games in Dayton and Wichita, then 64 teams. First and second rounds are at eight neutral sites (Fort Worth, Omaha, Pittsburgh, Spokane, Charlotte, Louisville, Minneapolis, Sacramento), with top seeds sent to the site nearest home. Regionals are in San Antonio, Los Angeles, New York and Kansas City, and the Final Four is at Ford Field in Detroit.</p>
      <b>Projected top four seed lines</b><div className="seedgrid">{proj.map((id, i) => <div key={id} className={id === w.user.schoolId ? 'me' : ''}><span className="sd">{Math.floor(i / 4) + 1}</span><TeamName id={id} /></div>)}</div>
      <p className="muted small">Projection by the NET-style rating; automatic bids come from conference tournament champions.</p></div>;
  }
  // regions in Final Four order (semifinal 1 pairs, then semifinal 2)
  const tops = Object.values(b).filter((s) => s.round === 3);
  const regions = ['F4-0', 'F4-1'].flatMap((k) => tops.filter((s) => s.next === k).sort((x, y) => (x.side === 'a' ? 0 : 1) - (y.side === 'a' ? 0 : 1)).map((s) => s.region!));
  const short = (site?: string) => site?.split(', ').pop() ?? '';
  const field = w.post.field!;
  const me = field.seeds.find((s) => s.id === w.user.schoolId);
  return <>
    <div className="card"><div className="row"><h3 style={{ margin: 0 }}>March Madness</h3><span className="grow" />{w.post.champion && <span className="pill good">Champion: {w.schools[w.post.champion].name}</span>}{me && <span className="pill blue">You: No. {me.seed} seed, {me.region}</span>}</div>
      <p className="small muted">Last four in: {field.lastFour.map((id) => w.schools[id].abbr).join(', ')} · First four out: {field.firstOut.map((id) => w.schools[id].abbr).join(', ')}</p>
      <b>Opening Round (Dayton and Wichita)</b><div className="orgrid">{Object.values(b).filter((s) => s.round === -1).sort((x, y) => x.day - y.day).map((s) => <div key={s.key}><span className="muted small">{s.region} {s.seedA} · {short(s.site)} · {fmtDay(s.day)}</span><SlotBox s={s} /></div>)}</div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><b>Final Four · Ford Field, Detroit</b><div className="f4">{['F4-0', 'F4-1', 'CH'].map((k) => <div key={k}><span className="muted small">{b[k].label}</span><SlotBox s={b[k]} /></div>)}</div></div>
    {regions.map((reg) => <div key={reg} className="card hbracket" style={{ marginTop: 14 }}><div className="row"><h3 style={{ margin: 0 }}>{reg} region</h3><span className="grow" /><span className="muted small">Regional: {b[`R-${reg}-2-0`]?.site} · {fmtDay(b[`R-${reg}-2-0`].day)} and {fmtDay(b[`R-${reg}-3-0`].day)}</span></div><div className="rounds">{[0, 1, 2, 3].map((r) => <div key={r} className="round"><span className="muted small">{['First round', 'Second round', 'Sweet 16', 'Elite Eight'][r]}</span>{Object.values(b).filter((s) => s.region === reg && s.round === r).sort((x, y) => +x.key.split('-').pop()! - +y.key.split('-').pop()!).map((s, i) => <Fragment key={s.key}>{r === 0 && i % 2 === 0 && <span className="podsite">{short(s.site)} · {fmtDay(s.day)}</span>}{r === 1 && <span className="podsite">{short(s.site)}</span>}<SlotBox s={s} /></Fragment>)}</div>)}</div></div>)}
  </>;
}
function DEView({ de, host }: { de: DoubleElim; host?: string }) {
  const { w } = useS();
  return <div className={`de ${de.teams.includes(w.user.schoolId) ? 'me' : ''}`}><div className="row"><b>{de.label}</b><span className="grow" />{de.champion && <span className="pill good">{w.schools[de.champion].abbr} advances</span>}</div>
    <div className="small">{de.teams.map((id, i) => <span key={id} className="seedrow"><span className="sd">{i + 1}</span><TeamName id={id} short />{id === host ? <span className="muted"> (host)</span> : null}</span>)}</div>
    <div className="small muted">{de.games.map((g, i) => { const x = g.gameId ? w.games[g.gameId] : null; return <div key={i}>{g.label}: {w.schools[g.a].abbr} vs {w.schools[g.b].abbr}{x?.result ? ` · ${w.schools[g.winner!]?.abbr ?? ''} ${Math.max(x.result.home, x.result.away)}-${Math.min(x.result.home, x.result.away)}` : ''}</div>; })}</div></div>;
}
function SeriesView({ s }: { s: Series }) {
  const { w } = useS();
  return <div className={`de ${s.a === w.user.schoolId || s.b === w.user.schoolId ? 'me' : ''}`}><b>{s.label}</b><div className="row"><TeamName id={s.a} short /><b>{s.wins[s.a] ?? 0}</b><span>–</span><b>{s.wins[s.b] ?? 0}</b><TeamName id={s.b} short />{s.winner && <span className="pill good">{w.schools[s.winner].abbr} wins</span>}</div></div>;
}
function BaseBracket() {
  const { w } = useS();
  const P = w.post;
  if (!P.regionals) {
    const cal = calendar('base', w.season) as any;
    const proj = netRanks(w).slice(0, 16);
    return <div className="card"><h3>Road to Omaha</h3><p>Selection Monday is {fmtDay(cal.selection)}. 64 teams, sixteen four-team double-elimination regionals hosted by the national seeds, eight best-of-three super regionals, then the Men's College World Series in Omaha: two four-team double-elimination brackets and a best-of-three final.</p>
      <b>Projected national seeds</b><div className="seedgrid">{proj.map((id, i) => <div key={id} className={id === w.user.schoolId ? 'me' : ''}><span className="sd">{i + 1}</span><TeamName id={id} /></div>)}</div></div>;
  }
  return <>
    {P.cws && <div className="card"><div className="row"><h3 style={{ margin: 0 }}>Men's College World Series · Omaha</h3><span className="grow" />{P.champion && <span className="pill good">Champion: {w.schools[P.champion].name}</span>}</div>
      <div className="grid2" style={{ marginTop: 8 }}>{P.cws.brackets.map((b, i) => <DEView key={i} de={b.de} />)}</div>
      {P.cws.final && <div style={{ marginTop: 8 }}><SeriesView s={P.cws.final} /></div>}</div>}
    {P.supers && <div className="card" style={{ marginTop: 14 }}><h3>Super regionals</h3><div className="grid2">{P.supers.map((s, i) => <SeriesView key={i} s={s} />)}</div></div>}
    <div className="card" style={{ marginTop: 14 }}><h3>Regionals</h3><div className="grid2">{P.regionals.map((r, i) => <DEView key={i} de={r.de} host={r.host} />)}</div></div>
  </>;
}

// ---------------------------------------------------------------- History & saves
function History() {
  const { w } = useS();
  const pr = w.programs[w.user.schoolId];
  const c = w.coaches[w.user.coachId];
  return <div className="grid2">
    <div className="card"><h3>National champions</h3>{!w.archive.length && <p className="muted">Finish a season to start the record book.</p>}
      <table><tbody>{[...w.archive].reverse().map((a) => <tr key={a.season}><td>{w.sport === 'hoops' ? `${a.season - 1}-${String(a.season).slice(2)}` : a.season}</td><td>{a.champion ? <TeamName id={a.champion} /> : '—'}</td><td className="small muted">over {a.runnerUp ? w.schools[a.runnerUp]?.abbr : '—'}</td><td className="small">You: {a.user.w}-{a.user.l}{a.user.post ? `, ${a.user.post}` : ''}</td></tr>)}</tbody></table></div>
    <div className="card"><h3>{c.first} {c.last}</h3><p>Career record: <b>{c.w}-{c.l}</b></p><ul className="small">{c.history.map((h, i) => <li key={i}>{h}</li>)}</ul>
      <h3>{w.schools[w.user.schoolId].name} by season</h3><table><tbody>{[...pr.history].reverse().map((h) => <tr key={h.season}><td>{h.season}</td><td className="num">{h.w}-{h.l}</td><td className="num">{h.cw}-{h.cl}</td><td className="small">{h.post ?? ''}</td><td className="small">{h.rank ? `No. ${h.rank}` : ''}</td></tr>)}</tbody></table></div>
  </div>;
}
function Saves() {
  const { w, save, exit, bump } = useS();
  return <div className="card"><h3>Saves & settings</h3>
    <div className="row"><button className="go" onClick={() => save('manual')}>Save now</button>
      <button onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(exportWorld(w as any)); a.download = `sideline-${w.sport}-${w.season}.json`; a.click(); }}>Export save file</button>
      <button onClick={async () => { await save('auto'); exit(); }}>Main menu</button></div>
    {w.sport === 'base' && <div style={{ marginTop: 12 }}>
      <label><input type="checkbox" checked={w.user.sendPrompts} onChange={(e) => { w.user.sendPrompts = e.target.checked; bump(); }} /> Ask me to send or hold runners on close plays at the plate</label><br />
      <label><input type="checkbox" checked={w.user.autoPitch} onChange={(e) => { w.user.autoPitch = e.target.checked; bump(); }} /> Let the catcher call pitches by default (you can still call any pitch)</label>
    </div>}
    <p className="muted small" style={{ marginTop: 12 }}>The game autosaves after every sim. Football careers are separate saves: use Main menu to start or load one.</p>
  </div>;
}
