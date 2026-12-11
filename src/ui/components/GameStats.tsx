// Game stats shared by the live game, the spectator view and box scores: drive-by-drive log,
// player box score by team, and team efficiency. Built only from recorded play events and stats.
import { useState, type ReactNode } from 'react';
import { useW } from '../state';
import { Logo } from './common';
import type { PlayEvent, SeasonStats, TeamGameStats, WorldState } from '../../sim/types';

const SCRIM = new Set(['run', 'pass', 'sack', 'scramble', 'kneel', 'spike', 'punt', 'fg', 'penalty']);
const PLAYS = new Set(['run', 'pass', 'sack', 'scramble']);
const qLabel = (q: number) => (q <= 4 ? `Q${q}` : `OT${q - 4}`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;

export function pname(w: WorldState, id?: string) {
  if (!id) return '';
  const p = w.players[id]; if (p) return `${p.first[0]}. ${p.last}`;
  return w.archive.departedPlayers[id]?.name ?? '';
}
/** Play description with player names in bold. */
export function Described({ text }: { text: string }) {
  const parts = text.split(/(\b[A-Z]\. [A-Z][A-Za-z'’-]+(?: [A-Z][a-z]+\.?)?)/g);
  return <>{parts.map((s, i) => (i % 2 ? <b key={i} className="pname">{s}</b> : s))}</>;
}

export interface Drive { team: string; plays: PlayEvent[]; result: string; yards: number; secs: number; start: number; quarter: number; clockStart: number; points: number; redZone: boolean }
export function drivesOf(events: PlayEvent[]): Drive[] {
  const out: Drive[] = [];
  let cur: Drive | null = null, closed = true;
  const close = (why?: string) => { if (cur && !cur.result) cur.result = why ?? 'End of half'; closed = true; };
  for (const e of events) {
    if (e.kind === 'end') { if (cur && !closed) close(e.quarter >= 4 ? 'End of game' : 'End of half'); continue; }
    if (e.kind === 'xp' || e.kind === 'two') { if (cur && e.score && e.offense === cur.team) cur.points += e.score.pts; continue; }
    if (!SCRIM.has(e.kind)) { if (e.kind === 'kickoff') close(); continue; }
    if (!cur || closed || e.offense !== cur.team) { if (cur && !closed) close(); cur = { team: e.offense, plays: [], result: '', yards: 0, secs: 0, start: e.ballOn, quarter: e.quarter, clockStart: e.clockBefore, points: 0, redZone: false }; out.push(cur); closed = false; }
    cur.plays.push(e);
    cur.secs += Math.max(0, e.clockBefore - e.clockAfter);
    if (e.ballOn >= 80) cur.redZone = true;
    const done = (r: string, spot: number) => { cur!.result = r; cur!.yards = spot - cur!.start; closed = true; };
    if (e.score && e.score.team === e.offense) { if (e.score.type === 'FG') { cur.points += 3; done('Field goal', e.ballOn); } else if (e.score.type === 'TD') { cur.points += 6; done('Touchdown', 100); } else done(e.score.type, e.ballOn); }
    else if (e.score && e.score.team !== e.offense) done(e.score.type === 'Safety' ? 'Safety' : e.score.type, e.ballOn);
    else if (e.kind === 'punt') done(e.result.toLowerCase().includes('block') ? 'Blocked punt' : 'Punt', e.ballOn);
    else if (e.kind === 'fg') done('Missed FG', e.ballOn);
    else if (e.turnover) done(e.turnover === 'int' ? 'Interception' : e.turnover === 'fumble' ? 'Fumble' : 'Downs', e.ballOn + (e.turnover === 'downs' ? e.yards : 0));
    else cur.yards = (e.newPossession === cur.team ? e.newBallOn : e.ballOn + e.yards) - cur.start;
  }
  return out;
}
const RES_CLS: Record<string, string> = { Touchdown: 'good', 'Field goal': 'good', Punt: '', Interception: 'bad', Fumble: 'bad', Downs: 'bad', 'Missed FG': 'warn', Safety: 'bad' };
const spot = (b: number) => (b === 50 ? '50' : b < 50 ? `own ${b}` : `opp ${100 - b}`);

/** Every drive, newest first; click one to see its plays. */
export function DrivesPanel({ events, live }: { events: PlayEvent[]; live?: boolean }) {
  const { w } = useW();
  const ds = drivesOf(events);
  const [open, setOpen] = useState<number | null>(live ? ds.length - 1 : null);
  if (!ds.length) return <p className="muted">No drives yet.</p>;
  return <div className="drives">{ds.map((d, i) => ({ d, i })).reverse().map(({ d, i }) => <div key={i} className={`drive ${open === i ? 'open' : ''}`} style={{ ['--tc' as any]: w.schools[d.team]?.colors[0] }}>
    <button className="drive-h" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
      <Logo id={d.team} sm /><b>{w.schools[d.team]?.abbr}</b>
      <span className="muted">{qLabel(d.quarter)} {d.quarter <= 4 ? clock(d.clockStart) : ''} · from {spot(d.start)}</span>
      <span className="grow" /><span className="dstat">{d.plays.length} plays · {d.yards} yds · {clock(d.secs)}</span>
      <span className={`pill ${RES_CLS[d.result] ?? (d.result.includes('TD') ? 'bad' : '')}`}>{d.result || (live ? 'In progress' : '—')}</span><span className="chev">{open === i ? '▾' : '▸'}</span></button>
    {open === i && <ol className="drive-plays">{d.plays.map((e) => <li key={e.n}><span className="muted">{e.down ? `${['', '1st', '2nd', '3rd', '4th'][e.down]} & ${e.distance}` : ''} · {spot(e.ballOn)}</span><span><Described text={e.result} /></span></li>)}</ol>}
  </div>)}</div>;
}

type Stat = Partial<SeasonStats>;
/** Player box score for one team: passing, rushing, receiving, defense, kicking. */
export function PlayerBox({ stats, teamId }: { stats: Record<string, Stat>; teamId: string }) {
  const { w, openPlayer } = useW();
  const mine = Object.entries(stats).filter(([id]) => w.players[id]?.schoolId === teamId || (!w.players[id] && false));
  const by = (k: keyof SeasonStats) => mine.filter(([, s]) => (s[k] ?? 0) > 0).sort((a, b) => (b[1][k] ?? 0) - (a[1][k] ?? 0));
  const nm = (id: string) => { const p = w.players[id]; return <button className="link pname" onClick={() => openPlayer(id)}>{p ? `${p.first} ${p.last}` : '—'}<small>{p?.pos}</small></button>; };
  const sec = (title: string, head: string[], rows: [string, Stat][], cells: (s: Stat) => ReactNode[]) => rows.length > 0 && <div className="pbox"><span className="eyebrow">{title}</span>
    <table><thead><tr><th>Player</th>{head.map((h) => <th key={h} className="num">{h}</th>)}</tr></thead><tbody>{rows.map(([id, s]) => <tr key={id}><td>{nm(id)}</td>{cells(s).map((c, i) => <td key={i} className="num">{c}</td>)}</tr>)}</tbody></table></div>;
  const n = (v?: number) => v ?? 0;
  return <div className="pboxes">
    {sec('Passing', ['C/ATT', 'YDS', 'TD', 'INT', 'SCK'], by('passAtt'), (s) => [`${n(s.passCmp)}/${n(s.passAtt)}`, n(s.passYds), n(s.passTd), n(s.passInt), n(s.sacked)])}
    {sec('Rushing', ['CAR', 'YDS', 'AVG', 'TD'], by('rushAtt'), (s) => [n(s.rushAtt), n(s.rushYds), (n(s.rushYds) / Math.max(1, n(s.rushAtt))).toFixed(1), n(s.rushTd)])}
    {sec('Receiving', ['REC', 'YDS', 'TD', 'TGT'], by('rec').length ? by('recYds') : by('tgt'), (s) => [n(s.rec), n(s.recYds), n(s.recTd), n(s.tgt)])}
    {sec('Defense', ['TKL', 'SACK', 'INT', 'PBU', 'FF'], [...by('tkl'), ...by('sacks'), ...by('ints'), ...by('pbu')].filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i).sort((a, b) => n(b[1].tkl) - n(a[1].tkl)).slice(0, 10), (s) => [n(s.tkl), n(s.sacks), n(s.ints), n(s.pbu), n(s.ff)])}
    {sec('Kicking', ['FG', 'XP', 'PUNTS', 'AVG'], [...by('fga'), ...by('xpa'), ...by('punts')].filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i), (s) => [`${n(s.fgm)}/${n(s.fga)}`, `${n(s.xpm)}/${n(s.xpa)}`, n(s.punts), n(s.punts) ? (n(s.puntYds) / n(s.punts)).toFixed(1) : '—'])}
    {mine.length === 0 && <p className="muted">No stats yet.</p>}
  </div>;
}

/** Team efficiency from the play log (plus team totals). */
export function efficiency(events: PlayEvent[], team: string, ts: TeamGameStats) {
  const plays = events.filter((e) => e.offense === team && PLAYS.has(e.kind));
  const yds = plays.reduce((a, e) => a + e.yards, 0);
  const success = plays.filter((e) => e.score?.type === 'TD' || e.firstDown || (e.down === 1 && e.yards >= e.distance * 0.4) || (e.down === 2 && e.yards >= e.distance * 0.6)).length;
  const explosive = plays.filter((e) => (e.kind === 'pass' && e.yards >= 16) || (e.kind !== 'pass' && e.yards >= 12)).length;
  const ds = drivesOf(events).filter((d) => d.team === team);
  const rz = ds.filter((d) => d.redZone), rzTd = rz.filter((d) => d.result === 'Touchdown').length;
  const pass = plays.filter((e) => e.kind === 'pass' || e.kind === 'sack'), run = plays.filter((e) => e.kind === 'run' || e.kind === 'scramble');
  return {
    plays: plays.length, ypp: plays.length ? yds / plays.length : 0, success: plays.length ? success / plays.length : 0, explosive,
    third: ts.thirdAtt ? `${ts.thirdConv}/${ts.thirdAtt}` : '0/0', thirdPct: ts.thirdAtt ? ts.thirdConv / ts.thirdAtt : 0,
    redzone: `${rzTd}/${rz.length}`, ppd: ds.length ? ds.reduce((a, d) => a + d.points, 0) / ds.length : 0, drives: ds.length,
    start: ds.length ? ds.reduce((a, d) => a + d.start, 0) / ds.length : 0, ypa: pass.length ? pass.reduce((a, e) => a + e.yards, 0) / pass.length : 0,
    ypc: run.length ? run.reduce((a, e) => a + e.yards, 0) / run.length : 0, turnovers: ts.turnovers, top: ts.top,
  };
}
export function EfficiencyPanel({ events, homeId, awayId, team }: { events: PlayEvent[]; homeId: string; awayId: string; team: { home: TeamGameStats; away: TeamGameStats } }) {
  const { w } = useW();
  const a = efficiency(events, awayId, team.away), h = efficiency(events, homeId, team.home);
  const row = (label: string, av: number | string, hv: number | string, better?: 'hi' | 'lo', fmt = (v: number) => String(v)) => {
    const an = typeof av === 'number' ? av : NaN, hn = typeof hv === 'number' ? hv : NaN;
    const win = better && !isNaN(an) && an !== hn ? ((better === 'hi') === (an > hn) ? 'a' : 'h') : '';
    const tot = !isNaN(an) && an + hn > 0 ? (an / (an + hn)) * 100 : 50;
    return <div className="eff-row" key={label}><b className={win === 'a' ? 'lead' : ''}>{typeof av === 'number' ? fmt(av) : av}</b>
      <div><span>{label}</span>{!isNaN(an) && <i className="eff-bar"><i style={{ width: `${tot}%`, background: w.schools[awayId].colors[0] }} /><i style={{ width: `${100 - tot}%`, background: w.schools[homeId].colors[0] }} /></i>}</div>
      <b className={win === 'h' ? 'lead' : ''}>{typeof hv === 'number' ? fmt(hv) : hv}</b></div>;
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`, f1 = (v: number) => v.toFixed(1), f2 = (v: number) => v.toFixed(2);
  return <div className="eff">
    <div className="eff-head"><span><Logo id={awayId} sm /> {w.schools[awayId].abbr}</span><span className="grow" /><span>{w.schools[homeId].abbr} <Logo id={homeId} sm /></span></div>
    {row('Yards per play', a.ypp, h.ypp, 'hi', f1)}
    {row('Success rate', a.success, h.success, 'hi', pct)}
    {row('Points per drive', a.ppd, h.ppd, 'hi', f2)}
    {row('Explosive plays', a.explosive, h.explosive, 'hi')}
    {row('3rd down', a.third, h.third)}
    {row('Red zone TDs', a.redzone, h.redzone)}
    {row('Yards per pass', a.ypa, h.ypa, 'hi', f1)}
    {row('Yards per carry', a.ypc, h.ypc, 'hi', f1)}
    {row('Total yards', team.away.yds, team.home.yds, 'hi')}
    {row('First downs', team.away.firstDowns, team.home.firstDowns, 'hi')}
    {row('Turnovers', a.turnovers, h.turnovers, 'lo')}
    {row('Avg drive start', a.start ? spot(Math.round(a.start)) : '—', h.start ? spot(Math.round(h.start)) : '—')}
    {row('Time of possession', clock(Math.round(team.away.top)), clock(Math.round(team.home.top)))}
  </div>;
}

/** Tabbed stats block: drives, each team's box score, efficiency. */
export function GameStatsTabs({ events, stats, homeId, awayId, team, live, initial = 'drives' }: { events: PlayEvent[]; stats: Record<string, Stat>; homeId: string; awayId: string; team: { home: TeamGameStats; away: TeamGameStats }; live?: boolean; initial?: 'drives' | 'away' | 'home' | 'eff' }) {
  const { w } = useW();
  const [tab, setTab] = useState(initial);
  return <div className="card gstats">
    <div className="seg big">{([['drives', 'Drives'], ['away', `${w.schools[awayId].abbr} players`], ['home', `${w.schools[homeId].abbr} players`], ['eff', 'Team efficiency']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div style={{ marginTop: 12 }}>
      {tab === 'drives' && <DrivesPanel events={events} live={live} />}
      {tab === 'away' && <PlayerBox stats={stats} teamId={awayId} />}
      {tab === 'home' && <PlayerBox stats={stats} teamId={homeId} />}
      {tab === 'eff' && <EfficiencyPanel events={events} homeId={homeId} awayId={awayId} team={team} />}
    </div>
  </div>;
}
