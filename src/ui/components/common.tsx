import { useState, type ReactNode } from 'react';
import { RivalryTag } from './Venue';
import { useW, money } from '../state';
import type { Player, WorldState } from '../../sim/types';
import { ovr, fullName, classLabel } from '../../sim/players';
import { allRecords, rankOf, teamRecord } from '../../sim/season';
import { dateLabel } from '../../data/ruleset2026';
import { nilEstimate } from '../../sim/finance';
import { potCeiling, potRead } from '../dash';
import { PlayerStories } from './Stories';
import { DevFocus, SkillTree } from './Skills';
import { CoachBanners, SchoolBanners, SchoolRecords } from './Trophies';
import { ScoutReport } from './Scouting';

export function Logo({ id, sm, size }: { id: string; sm?: boolean; size?: 'lg' | 'xl' }) {
  const { w } = useW();
  const s = w.schools[id];
  if (!s) return null;
  return <Shield c1={s.colors[0]} c2={s.colors[1]} abbr={s.abbr} cls={sm ? 'sm' : size ?? ''} />;
}
/** Team shield: secondary-colour rim, primary field, varsity lettering. */
export function Shield({ c1, c2, abbr, cls = '' }: { c1: string; c2: string; abbr: string; cls?: string }) {
  const rim = c2.toLowerCase() === c1.toLowerCase() ? (isLight(c1) ? '#121a16' : '#ffffff') : c2;
  const inset = cls === 'sm' ? 1.5 : cls === 'xl' ? 5 : cls === 'lg' ? 4 : 2.5;
  return <span className={`logo ${cls}`} style={{ background: rim, color: isLight(c1) ? '#121a16' : '#fff' }} aria-hidden>
    <i style={{ position: 'absolute', inset, background: c1, clipPath: 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)' }} />
    <span style={{ position: 'relative' }}>{abbr.slice(0, 4)}</span>
  </span>;
}
export function isLight(hex: string) { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r * 0.299 + g * 0.587 + b * 0.114 > 170; }

export function SchoolLink({ id, rank = false, logo = true }: { id: string; rank?: boolean; logo?: boolean }) {
  const { w, openSchool } = useW();
  const s = w.schools[id]; if (!s) return <span>—</span>;
  const r = rankOf(w, id);
  return <span className="row" style={{ gap: 6, display: 'inline-flex' }}>{logo && <Logo id={id} sm />}<button className="link" onClick={() => openSchool(id)}>{rank && r <= 25 ? <small className="muted">#{r} </small> : null}{s.name}</button></span>;
}
export function PlayerLink({ id }: { id: string }) {
  const { w, openPlayer } = useW();
  const p = w.players[id] ?? (w.prospects[id] as any);
  if (!p) return <span className="muted">{w.archive.departedPlayers[id]?.name ?? 'Former player'}</span>;
  return <button className="link" onClick={() => openPlayer(id)}>{p.first} {p.last}</button>;
}
export function CoachLink({ id }: { id: string | null | undefined }) {
  const { w, openCoach } = useW();
  if (!id || !w.coaches[id]) return <span className="muted">Vacant</span>;
  const c = w.coaches[id];
  return <button className="link" onClick={() => openCoach(id)}>{c.first} {c.last}{c.isUser ? ' (you)' : ''}</button>;
}

export function Bar({ v, max = 100, color }: { v: number; max?: number; color?: string }) {
  return <div className="bar" role="meter" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, background: color }} /></div>;
}

export interface Col<T> { k: string; label: string; get: (r: T) => ReactNode; sort?: (r: T) => number | string; num?: boolean; title?: string }
export function Table<T>({ rows, cols, rowKey, highlight, initialSort, max = 400 }: { rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; highlight?: (r: T) => boolean; initialSort?: string; max?: number }) {
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(initialSort ? { k: initialSort, dir: -1 } : null);
  let data = rows;
  if (sort) { const c = cols.find((x) => x.k === sort.k); if (c?.sort) data = [...rows].sort((a, b) => { const x = c.sort!(a), y = c.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; }); }
  return (
    <div style={{ overflow: 'auto', maxHeight: 560 }}>
      <table>
        <thead><tr>{cols.map((c) => <th key={c.k} title={c.title} className={(c.sort ? 'sortable ' : '') + (c.num ? 'num' : '')} onClick={() => c.sort && setSort({ k: c.k, dir: sort?.k === c.k ? (-sort.dir as 1 | -1) : -1 })} aria-sort={sort?.k === c.k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>{c.label}{sort?.k === c.k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>)}</tr></thead>
        <tbody>{data.slice(0, max).map((r) => <tr key={rowKey(r)} className={highlight?.(r) ? 'me' : ''}>{cols.map((c) => <td key={c.k} className={c.num ? 'num' : ''}>{c.get(r)}</td>)}</tr>)}</tbody>
      </table>
      {data.length > max && <div className="muted" style={{ fontSize: 12, padding: 6 }}>Showing {max} of {data.length}. Use filters to narrow.</div>}
    </div>
  );
}

export function Modal({ onClose, children, title }: { onClose: () => void; children: ReactNode; title: string }) {
  return (
    <div className="modal-bg" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="row"><h2 style={{ margin: 0 }}>{title}</h2><span className="grow" /><button onClick={onClose} autoFocus aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export const R_LABEL: Record<string, string> = { spd: 'Speed', str: 'Strength', agi: 'Agility', iq: 'Football IQ', thp: 'Throw power', tha: 'Throw accuracy', car: 'Carrying', cth: 'Catching', rte: 'Route running', pbk: 'Pass block', rbk: 'Run block', prs: 'Pass rush', rsd: 'Run defense', tak: 'Tackling', cov: 'Coverage', kpw: 'Kick power', kac: 'Kick accuracy' };

export function PlayerProfile({ id }: { id: string }) {
  const { w } = useW();
  const p = w.players[id];
  if (!p) {
    const pr = w.prospects[id];
    if (pr) return <div><p>{pr.stars}★ {pr.pos} prospect from {pr.hs}, {pr.hometown}, {pr.state}. Status: <b>{pr.status}</b>{pr.committedTo ? ` (${w.schools[pr.committedTo].name})` : ''}. Generated prospect.</p></div>;
    const d = w.archive.departedPlayers[id];
    return <p>{d ? `${d.name} (${d.pos}) — ${d.reason}. Last school: ${w.schools[d.lastSchool]?.name ?? '—'}.` : 'No record.'}</p>;
  }
  const nil = nilEstimate(w, id);
  const s = p.stats;
  return (
    <div>
      <div className="row"><span className="pill blue">{p.pos}</span><b>{classLabel(p)}</b><span>OVR <b>{ovr(p)}</b></span><span title="Staff estimate of the OVR this player reaches if fully developed">Potential <b>{potRead(p)}</b> <span className="muted">(peak ≈{potCeiling(p)})</span></span>{p.schoolId && <SchoolLink id={p.schoolId} />}<span className="muted">{p.hometown}, {p.state}</span><span className="pill">generated</span>{p.injury && <span className="pill bad">Injured: {p.injury.desc} ({p.injury.weeks} wk)</span>}{p.portal !== 'none' && <span className="pill warn">Portal: {p.portal}</span>}</div>
      <div className="grid2" style={{ marginTop: 12 }}>
        <div className="card"><h3>Ratings</h3>
          {Object.entries(p.r).map(([k, v]) => <div key={k} className="slider" style={{ gridTemplateColumns: '110px 1fr 30px' }}><span className="muted">{R_LABEL[k]}</span><Bar v={v} /><span className="num">{v}</span></div>)}
        </div>
        <div className="card"><h3>Profile</h3>
          <table><tbody>
            <tr><td>Eligibility used</td><td className="num">{p.eligUsed} / 4{p.redshirtUsed ? ' (redshirt used)' : ''}</td></tr>
            <tr><td>Games this season</td><td className="num">{p.gamesThisSeason} {p.gamesThisSeason <= 4 && !p.redshirtUsed ? '(redshirt still possible)' : ''}</td></tr>
            <tr><td>Morale / Fatigue</td><td className="num">{p.morale} / {p.fatigue}</td></tr>
            <tr><td>Familiarity with scheme</td><td className="num">{Math.round(p.familiarity)}</td></tr>
            <tr><td>Leadership / Work ethic</td><td className="num">{p.leadership} / {p.work}</td></tr>
            <tr><td>Academics</td><td className="num">{p.academics}</td></tr>
            <tr><td>Durability</td><td className="num">{p.durability}</td></tr>
            <tr><td>Dissatisfaction</td><td className="num">{Math.round(p.dissatisfaction)}</td></tr>
            <tr><td>Institutional comp (committed)</td><td className="num">{p.nilAnnual ? money(p.nilAnnual) + '/yr' : '—'}</td></tr>
            <tr><td title="Third-party NIL interest is an uncertain market estimate, not school money">Third-party NIL interest (est.)</td><td className="num">{nil[1] ? `${money(nil[0])}–${money(nil[1])}` : '—'}</td></tr>
            <tr><td>Potential</td><td className="num muted">hidden (staff: {p.pot >= ovr(p) + 15 ? 'high ceiling' : p.pot >= ovr(p) + 6 ? 'room to grow' : 'near ceiling'})</td></tr>
          </tbody></table>
        </div>
      </div>
      <div className="card" style={{ marginTop: 12 }}><h3>Season stats</h3>
        <div className="row" style={{ fontSize: 13 }}>
          <span>GP {s.gp}</span>
          {s.passAtt > 0 && <span>Pass {s.passCmp}/{s.passAtt}, {s.passYds} yds, {s.passTd} TD, {s.passInt} INT</span>}
          {s.rushAtt > 0 && <span>Rush {s.rushAtt}-{s.rushYds}, {s.rushTd} TD</span>}
          {s.rec > 0 && <span>Rec {s.rec}-{s.recYds}, {s.recTd} TD</span>}
          {(s.tkl > 0 || s.sacks > 0) && <span>Tkl {s.tkl}, Sacks {s.sacks}, INT {s.ints}, PBU {s.pbu}</span>}
          {s.fga > 0 && <span>FG {s.fgm}/{s.fga}</span>}
        </div>
        {p.career.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Career: {p.career.map((c) => `${c.season} ${w.schools[c.schoolId]?.abbr}: ${c.stats.gp} GP`).join(' · ')}</div>}
        {p.history.length > 0 && <ul style={{ fontSize: 12 }}>{p.history.map((h, i) => <li key={i}>{h}</li>)}</ul>}
        <DevFocus playerId={p.id} />
        <PlayerStories playerId={p.id} />
        {p.promises.length > 0 && <div style={{ fontSize: 12 }}>Promises: {p.promises.map((pid) => w.promises[pid] ? `${w.promises[pid].text} (${w.promises[pid].status})` : '').join('; ')}</div>}
      </div>
    </div>
  );
}

export function CoachProfile({ id }: { id: string }) {
  const { w } = useW();
  const c = w.coaches[id];
  return (
    <div>
      <div className="row"><b>{c.first} {c.last}</b><span className="muted">age {c.age}</span>{c.job ? <><span className="pill blue">{c.job.role}</span><SchoolLink id={c.job.schoolId} /></> : <span className="pill warn">Unemployed</span>}{c.generated && <span className="pill">generated</span>}</div>
      <div className="grid2" style={{ marginTop: 10 }}>
        <div className="card"><h3>Attributes</h3>{Object.entries(c.attrs).map(([k, v]) => <div key={k} className="slider"><span className="muted">{k}</span><Bar v={v} /><span className="num">{v}</span></div>)}
          <div className="slider"><span className="muted">reputation</span><Bar v={c.reputation} color="#0ea5e9" /><span className="num">{c.reputation}</span></div>
          <p className="muted" style={{ fontSize: 12 }}>Schemes: {c.offScheme} offense / {c.defScheme} defense. Home region: {c.homeState}.</p></div>
        <div className="card"><h3>Career</h3>
          <table><thead><tr><th>Season</th><th>School</th><th>Role</th><th className="num">W-L</th><th className="num">Unit eval</th><th>Note</th></tr></thead><tbody>
            {c.history.map((h, i) => <tr key={i}><td>{h.season}</td><td>{w.schools[h.schoolId]?.abbr}</td><td>{h.role}</td><td className="num">{h.w}-{h.l}</td><td className="num">{h.unitScore ?? '—'}</td><td className="muted">{h.note}</td></tr>)}
          </tbody></table>
          {c.awards.length > 0 && <p>🏆 {c.awards.join(', ')}</p>}
          <CoachBanners id={c.id} />
          {c.lastEval && <div className="muted" style={{ fontSize: 12 }}><b>Latest evaluation {c.lastEval.score}/100</b><ul>{c.lastEval.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
        </div>
      </div>
      <div style={{ marginTop: 12 }}><SkillTree coachId={c.id} /></div>
    </div>
  );
}

export function SchoolProfile({ id }: { id: string }) {
  const { w, go } = useW();
  const s = w.schools[id], pr = w.programs[id];
  const rec = teamRecord(w, id);
  const games = Object.values(w.games).filter((g) => g.season === w.season && (g.homeId === id || g.awayId === id)).sort((a, b) => a.day - b.day);
  const top = pr.roster.map((pid) => w.players[pid]).filter(Boolean).sort((a, b) => ovr(b) - ovr(a)).slice(0, 12);
  return (
    <div>
      <div className="row"><Logo id={id} /><div><b>{s.fullName}</b> {s.nickname}<div className="muted">{s.city}, {s.state} · {w.conferences[s.conference]?.name} ({s.subdivision}) · {s.stadium} ({s.capacity.toLocaleString()})</div></div></div>
      <div className="row" style={{ marginTop: 8 }}>
        <span className="pill">Record {rec.w}-{rec.l} ({rec.cw}-{rec.cl} conf)</span><span className="pill">Rank #{rankOf(w, id)}</span>
        <span className="pill" title="Simulation estimate">Prestige {pr.prestige}</span><span className="pill">Momentum {pr.momentum}</span><span className="pill">Facilities {pr.facilities}</span><span className="pill">Academics {s.academic}</span>
        <span className="pill">{s.aid === 'need-based' ? 'Need-based aid (Ivy)' : s.aid === 'non-scholarship' ? 'Non-scholarship' : 'Scholarship'}</span>
        <span className="pill">Data confidence: {s.confidence}</span>
        <button className="small ghost" onClick={() => go('world', `commissioner:${id}`)}>✎ Edit team</button>
      </div>
      <div className="grid2" style={{ marginTop: 10 }}>
        <div className="card"><h3>Staff</h3>
          <div>HC: <CoachLink id={pr.staff.HC} /></div><div>OC: <CoachLink id={pr.staff.OC} /> <span className="muted">({pr.offScheme})</span></div><div>DC: <CoachLink id={pr.staff.DC} /> <span className="muted">({pr.defScheme})</span></div><div>ST: <CoachLink id={pr.staff.ST} /></div>
          {pr.vacancy.length > 0 && <div className="warnbox" style={{ marginTop: 8 }}>Open: {pr.vacancy.map((v) => v.role).join(', ')} {pr.vacancy.some((v) => v.interim) ? '(interim in place)' : ''}</div>}
          <h3 style={{ marginTop: 12 }}>History</h3>
          <table><tbody>{pr.history.slice(-8).reverse().map((h) => <tr key={h.season}><td>{h.season}</td><td className="num">{h.w}-{h.l}</td><td>{h.postseason ?? ''}</td><td className="muted">#{h.rank}</td></tr>)}</tbody></table>
          {!pr.history.length && <p className="muted">History begins with the {w.season} season (earlier records not modeled).</p>}
        </div>
        <div className="card"><h3>Schedule</h3>
          <table><tbody>{games.map((g) => { const home = g.homeId === id; const opp = home ? g.awayId : g.homeId; const r = g.result; const res = r ? ((home ? r.home > r.away : r.away > r.home) ? 'W' : 'L') + ` ${home ? r.home : r.away}-${home ? r.away : r.home}` : dateLabel(g.day).slice(5); return <tr key={g.id}><td>{g.week < 99 ? `Wk ${g.week}` : g.name}</td><td>{home ? 'vs' : '@'} <SchoolLink id={opp} /> <RivalryTag a={id} b={opp} /></td><td className="num">{res}</td></tr>; })}</tbody></table>
        </div>
      </div>
      <div className="card" style={{ marginTop: 10 }}><h3>Banners</h3><SchoolBanners id={id} /></div>
      <div className="card" style={{ marginTop: 10 }}><h3>Top players</h3><div className="row" style={{ fontSize: 13 }}>{top.map((p) => <span key={p.id}><PlayerLink id={p.id} /> <span className="muted">{p.pos} {ovr(p)}</span></span>)}</div>
        <button className="small" style={{ marginTop: 8 }} onClick={() => go('roster', id)}>View full roster</button></div>
      <div style={{ marginTop: 10 }}><ScoutReport id={id} /></div>
      <SchoolRecords id={id} />
    </div>
  );
}

export function recordStr(w: WorldState, id: string) { const r = allRecords(w)[id]; return `${r.w}-${r.l}`; }
export type { Player };
export { fullName };
