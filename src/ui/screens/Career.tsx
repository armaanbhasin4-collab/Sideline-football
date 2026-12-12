import { SkillTree, Departures } from '../components/Skills';
import { RingCase } from '../components/Trophies';
import { MyContract, NegotiationTable } from '../components/Contract';
import { hcWins } from '../../sim/trophies';

function Milestones() {
  const { w } = useW();
  const c = w.coaches[w.user.coachId];
  const n = hcWins(w, c.id), next = [1, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400].find((m) => m > n);
  const got = c.awards.filter((a) => /career win/.test(a));
  return <div className="card" style={{ marginTop: 10 }}><h3>Milestones</h3><p><b>{n}</b> career wins as a head coach{next ? <span className="muted"> · next milestone: {next} ({next - n} to go)</span> : null}</p>{got.length > 0 && <ul style={{ fontSize: 13 }}>{got.map((a, i) => <li key={i}>{a}</li>)}</ul>}</div>;
}
import { useState } from 'react';
import { useW, money } from '../state';
import { userSchool, userCoach } from '../../sim/world';
import { respondJob, interest, askSupport, unitAuthority } from '../../sim/actions';
import { describeAuthority, evaluateCoach, qualifies, unitMetrics, ladderBlock } from '../../sim/career';
import { dateLabel } from '../../data/ruleset2026';
import { SchoolLink, CoachLink, Bar } from '../components/common';
import type { Role } from '../../sim/types';
import { passTheWhistle, legacyStart, fastForward } from '../../sim/legacy';
import { FutureStart } from './NewCareer';
import type { WorldState } from '../../sim/types';
import { staffPool, staffBudget, staffSpend, fireStaff, hireStaff, acceptChance, MAX_ASSISTANTS, type StaffRole } from '../../sim/staff';

export function CareerScreen() {
  const { w, bump, toast, go, save } = useW();
  const [tab, setTab] = useState<'offers' | 'job' | 'skills' | 'staff' | 'board' | 'history' | 'legacy'>('offers');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const c = userCoach(w), sid = userSchool(w);
  const act = (r: { ok: boolean; msg: string }) => { toast(r.msg, r.ok); bump(); };
  const open = w.user.offers.filter((o) => o.status === 'open');
  const past = w.user.offers.filter((o) => o.status !== 'open').slice(-10).reverse();
  const ev = c.job ? evaluateCoach(w, c, unitMetrics(w)) : null;
  const vacancies = Object.values(w.programs).flatMap((p) => p.vacancy.map((v) => ({ sid: p.id, ...v }))).filter((v) => v.role === 'HC' || v.role === 'OC' || v.role === 'DC');
  const pr = sid ? w.programs[sid] : null;
  return (
    <div>
      <h2>Staff & career — {c.first} {c.last}</h2>
      <div className="grid3">
        <div className="card"><div className="kpi">{Math.round(c.reputation)}<small>Reputation</small></div><Bar v={c.reputation} /></div>
        <div className="card"><div className="kpi">{Math.round(c.security)}<small>Job security</small></div><Bar v={c.security} color={c.security < 35 ? '#dc2626' : '#16a34a'} /></div>
        <div className="card"><div className="kpi">{c.job ? money(c.job.salary) : '—'}<small>{c.job ? `${c.job.role} · ${c.job.years} yrs left · buyout ${money(c.job.buyout)}` : 'Unemployed'}</small></div></div>
        <div className="card"><div className="kpi">{c.age}<small>Age · Tactics {c.attrs.tactics} · Recruiting {c.attrs.recruiting} · Teaching {c.attrs.teaching}</small></div></div>
      </div>
      <Departures />
      <div className="tabs">{(['offers', 'job', 'skills', 'staff', 'board', 'history', 'legacy'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'offers' ? `Offers (${open.length})` : t === 'job' ? 'My job & evaluation' : t === 'skills' ? `Skills${(c.skillPts ?? 0) > 0 ? ` (${c.skillPts})` : ''}` : t === 'staff' ? 'Staff' : t === 'board' ? `Openings (${vacancies.length})` : t === 'history' ? 'History' : 'Retire & legacy'}</button>)}</div>
      {tab === 'skills' && <SkillTree coachId={c.id} />}
      {tab === 'job' && <div style={{ marginBottom: 10 }}><MyContract /></div>}
      {tab === 'history' && <div style={{ marginBottom: 10 }}><RingCase coachId={c.id} /><Milestones /></div>}
      {tab === 'legacy' && <LegacyTab onDone={() => { bump(); save('auto'); go('home'); }} />}
      {tab === 'offers' && <>
        {w.user.pendingMove && <div className="okbox" style={{ marginBottom: 10 }}>Accepted move takes effect {dateLabel(w.user.pendingMove.effectiveDay)}.</div>}
        {open.length === 0 && <div className="card"><p className="muted">No open offers. Offers arrive when programs with openings rate you highly — usually after strong evaluations, and mostly late in the season and during the carousel. Express interest in openings to get on shortlists.</p></div>}
        {open.map((o) => <div key={o.id} className="card decision" style={{ marginBottom: 10 }}>
          <div className="row"><h3 style={{ margin: 0 }}>{o.role} — <SchoolLink id={o.schoolId} /></h3><span className="pill warn">expires {dateLabel(o.deadline)}</span><span className="grow" /><b>{money(o.salary)}/yr × {o.years}</b></div>
          <p style={{ fontSize: 13 }}>Authority: {describeAuthority(o.authority)}.<br />Head coach: {o.hcId ? <CoachLink id={o.hcId} /> : o.role === 'HC' ? 'you' : 'to be hired'} · Buyout {money(o.buyout)} · Starts {dateLabel(o.effectiveDay)}{o.counter ? ` · current school counter-offer: ${money(o.counter)}` : ''}</p>
          {o.notes.length > 0 && <ul style={{ fontSize: 13, margin: '0 0 8px', paddingLeft: 18 }}>{o.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <NegotiationTable o={o} />
          {confirmId === o.id ? <div className="row"><span className="warnbox">Accepting leaves {sid ? w.schools[sid].name : 'your current status'}; recruits and players may react. Confirm?</span><button className="primary" onClick={() => { act(respondJob(w, o.id, true)); setConfirmId(null); }}>Accept</button><button onClick={() => setConfirmId(null)}>Cancel</button></div>
            : <div className="row"><button className="primary" onClick={() => setConfirmId(o.id)}>Accept…</button><button onClick={() => act(respondJob(w, o.id, false))}>Decline</button></div>}
        </div>)}
        {past.length > 0 && <div className="card"><h3>Past offers</h3>{past.map((o) => <div key={o.id} style={{ fontSize: 13 }}>{o.role} at {w.schools[o.schoolId].name} — {o.status}</div>)}</div>}
      </>}
      {tab === 'job' && <div className="grid2">
        <div className="card"><h3>Authority</h3>{c.job ? <p style={{ fontSize: 13 }}>{describeAuthority(c.job.authority)}.</p> : <p className="muted">—</p>}
          {c.job && (c.job.role === 'OC' || c.job.role === 'DC') && <button className="small" onClick={() => act(askSupport(w))}>Ask head coach for more resources</button>}
          <p className="muted" style={{ fontSize: 12 }}>Controls you don't have are enforced by the engine: e.g. a DC cannot change the offense's depth chart or call offensive plays.</p>
          <p style={{ fontSize: 13 }}>Units you control: {(['offense', 'defense', 'special'] as const).filter((u) => unitAuthority(w, u)).join(', ') || 'none'}</p></div>
        <div className="card"><h3>Current evaluation</h3>
          {ev ? <><div className="kpi">{Math.round(ev.score)}<small>Personal score (0–100){ev.unitRankPct !== undefined ? ` · unit ${ev.unitRankPct}th percentile (opponent-adjusted)` : ''}</small></div>
            <ul style={{ fontSize: 13, paddingLeft: 18 }}>{ev.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></> : <p className="muted">Not enough games yet.</p>}
          <p className="muted" style={{ fontSize: 12 }}>Coordinators are judged on their unit relative to talent and opponents, plus a smaller team-results component. A great defense on a team with a bad offense still gets credit.</p>
          {c.securityNotes.length > 0 && <><h3>Security notes</h3><ul style={{ fontSize: 13, paddingLeft: 18 }}>{c.securityNotes.slice(-8).map((n, i) => <li key={i}>{n}</li>)}</ul></>}</div>
      </div>}
      {tab === 'staff' && pr && sid && <StaffTab sid={sid} />}
      {tab === 'board' && <div className="card"><p className="muted" style={{ fontSize: 13 }}>Current openings across Division I. Expressing interest puts you on the shortlist if you meet the program's bar — it does not guarantee an interview or offer.</p>
        <table><thead><tr><th>School</th><th>Role</th><th>Open since</th><th>Candidates</th><th /></tr></thead><tbody>
          {vacancies.slice(0, 120).map((v, i) => { const qual = qualifies(w, c, v.sid, v.role as Role); return <tr key={i}><td><SchoolLink id={v.sid} /></td><td>{v.role}{v.interim ? ' (interim)' : ''}</td><td>{dateLabel(v.since)}</td><td>{v.candidates.includes(c.id) ? <span className="pill blue">You're on the list</span> : v.candidates.length}</td>
            <td>{v.sid !== sid && (() => { const block = ladderBlock(w, c, v.sid, v.role as Role); return block ? <span className="muted" style={{ fontSize: 12 }} title={block}>Out of reach · {block}</span> : <button className="small" disabled={v.candidates.includes(c.id)} title={qual ? '' : 'Your reputation is below what this program expects'} onClick={() => act(interest(w, v.sid))}>{qual ? 'Express interest' : 'Express interest (long shot)'}</button>; })()}</td></tr>; })}
          {vacancies.length === 0 && <tr><td colSpan={5} className="muted">No openings right now.</td></tr>}</tbody></table></div>}
      {tab === 'history' && <div className="card"><table><thead><tr><th>Season</th><th>School</th><th>Role</th><th>Record</th><th>Unit</th><th>Note</th></tr></thead><tbody>
        {c.history.map((h, i) => <tr key={i}><td>{h.season}</td><td><SchoolLink id={h.schoolId} /></td><td>{h.role}</td><td>{h.w}-{h.l}</td><td>{h.unitRank !== undefined ? `${h.unitRank}th pct` : ''}</td><td>{h.note ?? ''}{h.postseason ? ` · ${h.postseason}` : ''}</td></tr>)}
        {c.history.length === 0 && <tr><td colSpan={6} className="muted">Your first season is underway.</td></tr>}</tbody></table>
        {c.awards.length > 0 && <p>Awards: {c.awards.join(', ')}</p>}</div>}
    </div>
  );
}

function StaffTab({ sid }: { sid: string }) {
  const { w, bump, toast } = useW();
  const c = userCoach(w), pr = w.programs[sid];
  const canHire = !!c.job?.authority.staffHiring;
  const [confirmFire, setConfirmFire] = useState<string | null>(null);
  const openRoles: StaffRole[] = [...(['OC', 'DC', 'ST'] as const).filter((r) => !pr.staff[r]), ...(pr.staff.assistants.length < MAX_ASSISTANTS ? ['POS' as const] : [])];
  const [role, setRole] = useState<StaffRole | null>(null);
  const active = role && openRoles.includes(role) ? role : openRoles[0] ?? null;
  const [pct, setPct] = useState(100);
  const act = (r: { ok: boolean; msg: string }) => { toast(r.msg, r.ok); bump(); };
  const budget = staffBudget(w, sid), spend = staffSpend(w, sid);
  const pool = canHire && active ? staffPool(w, sid, active) : [];
  const rows: { label: string; id: string | null; role: StaffRole | 'HC' }[] = [
    { label: 'Head coach', id: pr.staff.HC, role: 'HC' }, { label: 'Offensive coordinator', id: pr.staff.OC, role: 'OC' },
    { label: 'Defensive coordinator', id: pr.staff.DC, role: 'DC' }, { label: 'Special teams coordinator', id: pr.staff.ST, role: 'ST' },
    ...pr.staff.assistants.map((id) => ({ label: 'Position coach', id, role: 'POS' as const })),
  ];
  const roleName = (r: StaffRole) => (r === 'POS' ? 'Position coach' : r === 'ST' ? 'Special teams coordinator' : r === 'OC' ? 'Offensive coordinator' : 'Defensive coordinator');
  return <div className="grid2" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)' }}>
    <div className="card"><h3>Current staff</h3>
      {canHire && <div style={{ marginBottom: 10 }}><div className="row" style={{ fontSize: 13 }}><span>Staff pool</span><span className="grow" /><b>{money(spend)}</b><span className="muted">of {money(budget)}</span></div><Bar v={Math.min(100, (spend / budget) * 100)} color={spend > budget * 0.95 ? '#dc2626' : '#2563eb'} />
        {w.user.staffDeadMoney?.season === w.season && w.user.staffDeadMoney.amount > 0 && <div className="muted" style={{ fontSize: 11 }}>Includes {money(w.user.staffDeadMoney.amount)} in buyouts this season.</div>}</div>}
      <table><thead><tr><th>Role</th><th>Coach</th><th className="num">Rep</th><th className="num">Tac</th><th className="num">Tch</th><th className="num">Rec</th><th className="num">Salary</th>{canHire && <th />}</tr></thead><tbody>
        {rows.map((r, i) => { const co = r.id ? w.coaches[r.id] : null; return <tr key={i} className={r.id === c.id ? 'me' : ''}>
          <td style={{ fontSize: 12 }}>{r.label}{co && (r.role === 'OC' || r.role === 'DC') ? <div className="muted">{r.role === 'OC' ? co.offScheme : co.defScheme}</div> : null}</td>
          <td>{r.id ? <CoachLink id={r.id} /> : <span className="pill warn">Vacant{pr.vacancy.find((v) => v.role === r.role)?.interim ? ' (interim)' : ''}</span>}</td>
          <td className="num">{co ? Math.round(co.reputation) : ''}</td><td className="num">{co?.attrs.tactics ?? ''}</td><td className="num">{co?.attrs.teaching ?? ''}</td><td className="num">{co?.attrs.recruiting ?? ''}</td>
          <td className="num" style={{ fontSize: 12 }}>{co?.job ? money(co.job.salary) : ''}</td>
          {canHire && <td>{co && !co.isUser && r.role !== 'HC' && (confirmFire === co.id
            ? <span className="row" style={{ gap: 4 }}><button className="small danger" onClick={() => { act(fireStaff(w, co.id)); setConfirmFire(null); }}>Confirm</button><button className="small" onClick={() => setConfirmFire(null)}>×</button></span>
            : <button className="small ghost" onClick={() => setConfirmFire(co.id)}>Dismiss</button>)}</td>}
        </tr>; })}
      </tbody></table>
      {!canHire && <p className="muted" style={{ fontSize: 13 }}>Only the head coach hires and fires staff.</p>}
      {canHire && <p className="muted" style={{ fontSize: 12 }}>Coordinators bring their scheme (a scheme change resets part of practice familiarity) and drive playcalling quality when you delegate. Teaching drives practice gains, recruiting drives recruiting, and the special teams coordinator's teaching moves kick and punt returns and coverage. Dismissing a coach costs a settlement of half a year's salary from this season's pool. If a job stays empty for five weeks, the athletic director fills it.</p>}
    </div>
    {canHire && <div className="card"><h3>Hire</h3>
      {openRoles.length === 0 ? <p className="muted">Every staff job is filled. Dismiss someone to open a job.</p> : <>
        <div className="row" style={{ gap: 4, marginBottom: 8 }}>{openRoles.map((r) => <button key={r} className={`small ${active === r ? 'primary' : ''}`} onClick={() => setRole(r)}>{roleName(r)}</button>)}</div>
        <div className="slider" style={{ fontSize: 13 }}><span>Offer</span><input type="range" min={70} max={160} step={5} value={pct} onChange={(e) => setPct(+e.target.value)} /><span>{pct}% of market</span></div>
        <table><thead><tr><th>Candidate</th><th>Now</th><th className="num">Rep</th><th className="num">Tac</th><th className="num">Tch</th><th className="num">Rec</th><th>Fit</th><th className="num">Offer</th><th className="num">Yes %</th><th /></tr></thead><tbody>
          {pool.map((x) => { const co = w.coaches[x.id]; const sal = Math.round((x.market * pct) / 100 / 5000) * 5000; const p = acceptChance(w, co, sid, active!, sal); const over = spend + sal > budget;
            return <tr key={x.id}><td><CoachLink id={x.id} /><div className="muted" style={{ fontSize: 11 }}>age {co.age}</div></td><td style={{ fontSize: 12 }}>{x.currentJob}</td>
              <td className="num">{Math.round(co.reputation)}</td><td className="num">{co.attrs.tactics}</td><td className="num">{co.attrs.teaching}</td><td className="num">{co.attrs.recruiting}</td>
              <td style={{ fontSize: 12 }}>{x.fit}</td><td className="num" style={{ fontSize: 12 }}>{money(sal)}</td><td className="num">{Math.round(p * 100)}%</td>
              <td><button className="small primary" disabled={over} title={over ? 'Over the staff pool' : 'He decides immediately. A refusal rules him out for the season.'} onClick={() => act(hireStaff(w, active!, x.id, sal))}>Offer</button></td></tr>; })}
          {pool.length === 0 && <tr><td colSpan={10} className="muted">No candidates right now. Check back in a few days.</td></tr>}
        </tbody></table>
        <p className="muted" style={{ fontSize: 12 }}>Coaches already employed move only for a better job or more money. Each coach answers once per season.</p>
      </>}
    </div>}
  </div>;
}

/** Retire and hand the career to your son or daughter: now, or after skipping ahead 20-30 years. */
function LegacyTab({ onDone }: { onDone: () => void }) {
  const { w, toast } = useW();
  const c = userCoach(w);
  const [name, setName] = useState('Jordan'), [years, setYears] = useState(25);
  const [ff, setFf] = useState<{ season: number; done: number; finished: boolean; parent: string } | null>(null);
  const [sure, setSure] = useState<'now' | 'later' | null>(null);
  if (ff?.finished) return <FutureStart w={w as WorldState} legacy first={name} age={30} parentId={ff.parent} onStart={() => { toast(`${name} ${c.last}'s career begins.`); onDone(); }} />;
  const now = () => {
    const old = c, { sid, role } = passTheWhistle(w, name, 30);
    if (sid && (role === 'HC' || role === 'OC' || role === 'DC')) legacyStart(w, sid, role);
    toast(`${old.first} ${old.last} retires. ${name} ${old.last} ${sid ? `takes over at ${w.schools[sid].name}` : 'starts out looking for a job'}.`);
    onDone();
  };
  const later = () => {
    const parent = c.id;
    passTheWhistle(w, name, 30);
    const it = fastForward(w, years);
    const tick = () => {
      const t0 = performance.now(); let res = it.next();
      while (!res.done && performance.now() - t0 < 120) res = it.next();
      if (res.done) { setFf({ season: w.season, done: 1, finished: true, parent }); return; }
      setFf({ season: res.value.season, done: res.value.done, finished: false, parent }); setTimeout(tick, 0);
    };
    tick();
  };
  return <div className="grid2">
    <div className="card"><h3>Pass the whistle</h3>
      <p>After {c.history.length} season{c.history.length === 1 ? '' : 's'}, {c.first} {c.last} can retire and hand the career to a son or daughter. They keep the {c.last} name, inherit part of your feel for the game, and start with some name recognition.</p>
      <label className="row">First name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="row" style={{ marginTop: 12 }}>
        <button onClick={() => setSure('now')}>Retire now: {name} {c.job ? `takes over as ${w.schools[c.job.schoolId].abbr} ${c.job.role}` : 'enters the job market'}</button>
      </div>
      <div className="row" style={{ marginTop: 10 }}><input type="range" min={20} max={30} value={years} onChange={(e) => setYears(+e.target.value)} aria-label="Years to skip" /><b>{years} years</b>
        <button className="go" onClick={() => setSure('later')}>Retire and skip ahead to {w.season + years}</button></div>
      {sure && <div className="warnbox" style={{ marginTop: 12 }}>This ends {c.first} {c.last}'s career{sure === 'later' ? ` and simulates ${years} seasons (about a minute)` : ''}. Save first if you might want to come back.
        <div className="row" style={{ marginTop: 8 }}><button className="primary" onClick={() => { setSure(null); sure === 'now' ? now() : later(); }}>Yes, retire</button><button onClick={() => setSure(null)}>Cancel</button></div></div>}
    </div>
    {ff && !ff.finished && <div className="card ffbox"><div className="row"><span className="live-dot">SIMULATING</span><b style={{ font: '400 26px/1 var(--display)' }}>{ff.season} season</b><span className="grow" /><span className="muted">{Math.round(ff.done * 100)}%</span></div>
      <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${ff.done * 100}%` }} /></div></div>}
  </div>;
}
