import { useMemo, useState } from 'react';
import { useW, money } from '../state';
import { userSchool, userCoach } from '../../sim/world';
import { setAutoRecruit, boardAdd, boardRemove, scout, offer, promise, compOffer, seedBoard } from '../../sim/actions';
import { ProspectPitch, ReportCard } from '../components/Pitch';
import { ScoutReport, VerdictTag } from '../components/ScoutReport';
import { scoutEst, classLimit, positionNeeds, classSummary, classRankings, userControls } from '../../sim/recruiting';
import { rulesetFor } from '../../sim/season';
import { available } from '../../sim/finance';
import { dateLabel } from '../../data/ruleset2026';
import { unitOfPos, type Pos, type Prospect } from '../../sim/types';
import { SchoolLink } from '../components/common';
import { grade, gradeClass } from '../dash';

const POSS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} stars`}>{'★'.repeat(n)}<i>{'★'.repeat(Math.max(0, 5 - n))}</i></span>;
/** Scouted potential: the true ceiling blurred by how well your staff knows the player. */
function potGrade(p: Prospect, acc: number) {
  let h = 0; for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const noise = ((((h >>> 0) % 1000) / 1000) * 2 - 1) * (100 - acc) / 5;
  return grade(p.pot + noise);
}

export function Recruiting() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w);
  const [tab, setTab] = useState<'board' | 'search' | 'class' | 'national' | 'pitch'>('board');
  const [pos, setPos] = useState<Pos | 'all'>('all'), [st, setSt] = useState(''), [minStars, setMin] = useState(0), [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [comp, setComp] = useState(25000);
  const classYear = w.season + 1;
  const pool = useMemo(() => Object.values(w.prospects).filter((p) => p.classYear === classYear), [w.prospects, classYear]);
  if (!sid) return <div><h2>Recruiting</h2><p className="muted">You are not currently employed.</p></div>;
  const rs = rulesetFor(w);
  const c = userCoach(w);
  const act = (r: { ok: boolean; msg: string }) => { toast(r.msg, r.ok); bump(); };
  const sum = classSummary(w, sid), lim = classLimit(w, sid), needs = positionNeeds(w, sid);
  const myUnit = c.job?.role === 'OC' ? 'offense' : c.job?.role === 'DC' ? 'defense' : null;
  const topSchools = (p: Prospect, n = 3) => (p.list ? p.list.map((s) => [s, p.interest[s] ?? 0] as [string, number]) : Object.entries(p.interest).sort((a, b) => b[1] - a[1]).slice(0, n));
  const status = (p: Prospect) => p.status === 'signed' ? <span className="pill good">Signed {w.schools[p.signedWith!]?.abbr}</span> : p.status === 'committed' ? <span className={`pill ${p.committedTo === sid ? 'good' : 'warn'}`}>Committed {w.schools[p.committedTo!]?.abbr}</span> : <span className="pill">Open</span>;
  const row = (p: Prospect) => { const e = scoutEst(w, p, sid); return <tr key={p.id} className={sel === p.id ? 'me' : ''} onClick={() => setSel(p.id)} style={{ cursor: 'pointer' }}>
    <td><b>{p.first} {p.last}</b>{!userControls(w, p.pos) && ' 🔒'} <VerdictTag p={p} /></td><td>{p.pos}</td><td><Stars n={p.stars} /></td><td>{p.hometown}, {p.state}</td>
    <td className="num">{e.est}<span className="muted" style={{ fontSize: 11 }}> ±{Math.round((100 - e.acc) / 8)}</span></td><td>{(() => { const g = potGrade(p, e.acc); return <span className={`grade ${gradeClass(g)}`} title="Scouted potential; sharper as you scout">{g}</span>; })()}</td>
    <td className="num">{Math.round(p.interest[sid] ?? 0)}</td><td>{p.list && <span className={`toplist ${p.list.includes(sid) ? 'in' : 'out'}`}>Top {p.listSize}</span>} {topSchools(p).slice(0, 3).map(([s]) => w.schools[s]?.abbr).join(', ')}{p.list && p.list.length > 3 ? '…' : ''}</td><td>{status(p)}</td></tr>; };
  const filtered = tab === 'search' ? pool.filter((p) => (pos === 'all' || p.pos === pos) && (!st || p.state === st) && p.stars >= minStars && (`${p.first} ${p.last} ${p.hometown}`).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.stars - a.stars || scoutEst(w, b, sid).est - scoutEst(w, a, sid).est).slice(0, 150) : [];
  const auto = !!w.user.autoRecruit;
  const board = [...new Set([...w.user.board, ...(auto ? w.programs[sid].board : [])])].map((id) => w.prospects[id]).filter((x) => x && (!auto || userControls(w, x.pos)));
  const mine = pool.filter((p) => p.committedTo === sid || p.signedWith === sid);
  const p = sel ? w.prospects[sel] : null;
  return (
    <div>
      <h2>Recruiting — class of {classYear}</h2>
      <div className={`card autorec ${auto ? 'on' : ''}`}>
        <label className="switch"><input type="checkbox" checked={auto} onChange={(e) => act(setAutoRecruit(w, e.target.checked))} aria-label="Assistants handle recruiting" /><i /></label>
        <div><b>{auto ? 'Your assistants are running recruiting' : 'Let your assistants handle recruiting'}</b>
          <span className="muted">{auto ? 'Each week they target needs, scout, call and offer at your positions, the same way every AI staff does. Their targets show on the staff board; you can still visit, promise or offer anyone yourself.' : 'Turn this on and your staff build the board, use the weekly calls and make scholarship offers for you. Better recruiters on staff get better results.'}</span></div>
      </div>
      <div className="grid3">
        <div className="card"><div className="kpi">{sum.count}/{lim}<small>Commits / class space</small></div></div>
        <div className="card"><div className="kpi">{w.user.recruitHours - w.user.weeklyHoursUsed}<small>Hours left this week (of {w.user.recruitHours})</small></div></div>
        <div className="card"><div className="kpi">#{classRankings(w).findIndex((r) => r.id === sid) + 1}<small>National class rank · {sum.five}×5★ {sum.four}×4★ {sum.three}×3★</small></div></div>
        <div className="card"><div className="kpi" style={{ fontSize: 16 }}>{dateLabel(rs.recruiting.earlySigningDay)}<small>Early signing · NSD {dateLabel(rs.recruiting.nationalSigningDay)}</small></div></div>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>You recruit {c.job?.authority.offenseRecruit && c.job?.authority.defenseRecruit ? 'all positions' : c.job?.authority.offenseRecruit ? 'offensive positions' : 'defensive positions'}. Other schools recruit the same players every week.</p>
      <span className="eyebrow">Current needs</span><div className="needs">{POSS.filter((x) => (needs[x] ?? 0) > 0 && userControls(w, x)).map((x) => <span key={x} className="need">{x}<b>{needs[x]}</b></span>)}{!POSS.some((x) => (needs[x] ?? 0) > 0 && userControls(w, x)) && <span className="muted">No needs at your positions.</span>}</div>
      <div className="tabs">{(['board', 'search', 'pitch', 'class', 'national'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'board' ? `${auto ? 'Staff board' : 'My board'} (${board.length})` : t === 'search' ? 'Find prospects' : t === 'pitch' ? 'Our pitch' : t === 'class' ? `My class (${mine.length})` : 'National class rankings'}</button>)}</div>
      {tab === 'search' && <div className="row" style={{ marginBottom: 8 }}><input placeholder="Name or town" value={q} onChange={(e) => setQ(e.target.value)} /><select value={pos} onChange={(e) => setPos(e.target.value as any)}><option value="all">All positions</option>{POSS.map((x) => <option key={x}>{x}</option>)}</select>
        <input placeholder="State (e.g. TX)" value={st} maxLength={2} onChange={(e) => setSt(e.target.value.toUpperCase())} style={{ width: 110 }} /><select value={minStars} onChange={(e) => setMin(+e.target.value)}>{[0, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n ? `${n}★+` : 'Any stars'}</option>)}</select><span className="muted" style={{ fontSize: 12 }}>{filtered.length} shown</span></div>}
      <div className="grid2" style={{ gridTemplateColumns: p && tab !== 'national' && tab !== 'pitch' ? '1.2fr 1fr' : '1fr' }}>
        {tab === 'pitch' ? <ReportCard /> : tab !== 'national' ? <div className="card" style={{ maxHeight: 620, overflow: 'auto' }}><table><thead><tr><th>Name</th><th>Pos</th><th>Stars</th><th>Home</th><th className="num">Est OVR</th><th>Pot</th><th className="num">Interest</th><th>Leaders</th><th>Status</th></tr></thead>
          <tbody>{(tab === 'board' ? board : tab === 'class' ? mine : filtered).map(row)}</tbody></table>
          {tab === 'board' && board.length === 0 && <div className="muted" style={{ padding: 8 }}>Your board is empty. <button className="small primary" onClick={() => act(seedBoard(w))}>{c.job?.role === 'HC' ? 'Load the staff’s top targets' : 'Get the head coach’s target list'}</button> or use “Find prospects”.</div>}</div>
          : <div className="card"><table><thead><tr><th>#</th><th>School</th><th className="num">Commits</th><th className="num">Points</th></tr></thead><tbody>{classRankings(w).slice(0, 50).map((r, i) => <tr key={r.id} className={r.id === sid ? 'me' : ''}><td>{i + 1}</td><td><SchoolLink id={r.id} /></td><td className="num">{r.count}</td><td className="num">{r.points}</td></tr>)}</tbody></table></div>}
        {p && tab !== 'national' && tab !== 'pitch' && <div className="card">
          <div className="row"><h3 style={{ margin: 0 }}>{p.first} {p.last}</h3><span className="grow" /><button className="small" onClick={() => setSel(null)}>Close</button></div>
          <p className="muted" style={{ fontSize: 13, margin: '4px 0' }}>{p.pos} · {p.kind} · {p.hs}, {p.hometown}, {p.state} · <span style={{ color: '#d97706' }}>{stars(p.stars)}</span> · academics {p.academics}</p>
          <p style={{ fontSize: 13 }}>Your estimate: <b>{scoutEst(w, p, sid).est}</b> OVR (confidence {Math.round(scoutEst(w, p, sid).acc)}%). Decision expected around {dateLabel(p.decisionDay)}.</p>
          <ScoutReport p={p} />
          <h3>{p.list ? <>His Top {p.listSize}{!p.list.includes(sid) && <span className="pill bad" style={{ marginLeft: 8 }}>You were cut</span>}</> : 'Interest'}</h3>
          {topSchools(p, 5).map(([s, v]) => <div key={s} className="slider"><span><SchoolLink id={s} logo={false} /></span><div className="bar"><i style={{ width: `${Math.min(100, v)}%`, background: s === sid ? '#2563eb' : '#94a3b8' }} /></div><span>{Math.round(v)}</span></div>)}
          {!topSchools(p).some(([s]) => s === sid) && <div className="slider"><span>You</span><div className="bar"><i style={{ width: `${Math.min(100, p.interest[sid] ?? 0)}%` }} /></div><span>{Math.round(p.interest[sid] ?? 0)}</span></div>}
          <p className="muted" style={{ fontSize: 12 }}>Offers from: {p.offers.map((o) => w.schools[o]?.abbr).join(', ') || 'none'} · Visits: {p.visits.map((v) => `${w.schools[v.schoolId]?.abbr}${v.done ? '' : ' (planned)'}`).join(', ') || 'none'}</p>
          {userControls(w, p.pos) && p.status !== 'signed' ? <>
            <div className="row" style={{ marginTop: 6 }}>
              {w.user.board.includes(p.id) ? <button className="small" onClick={() => act(boardRemove(w, p.id))}>Remove from board</button> : <button className="small" onClick={() => act(boardAdd(w, p.id))}>Add to board</button>}
              <button className="small" onClick={() => act(scout(w, p.id))}>Scout film (2h)</button>
              <button className="small primary" disabled={p.offers.includes(sid)} onClick={() => act(offer(w, p.id))}>{w.schools[sid].aid === 'scholarship' ? 'Offer scholarship' : 'Extend offer'}</button>
            </div>
            <ProspectPitch key={p.id} p={p} act={act} />
            <div className="row" style={{ marginTop: 6 }}>
              <button className="small" onClick={() => act(promise(w, p.id, 'playing-time'))}>Promise playing time</button>
              <button className="small" onClick={() => act(promise(w, p.id, 'starter'))}>Promise starting job</button>
            </div>
            {w.programs[sid].finances.participatesRevShare && <div className="row" style={{ marginTop: 6 }}>
              <span style={{ fontSize: 13 }}>Institutional comp:</span><input type="number" step={5000} min={0} value={comp} onChange={(e) => setComp(+e.target.value)} style={{ width: 110 }} />
              <button className="small" onClick={() => act(compOffer(w, p.id, comp, 1))}>Commit /yr ×1</button>
              <span className="muted" style={{ fontSize: 12 }}>Ask ≈ {money(p.nilAsk)} · available {myUnit ? money(available(w, sid, myUnit)) : money(available(w, sid, unitOfPos(p.pos)))}</span>
            </div>}
          </> : <p className="warnbox">{p.status === 'signed' ? 'Signed — recruitment is over.' : `Recruiting ${p.pos}s belongs to the ${unitOfPos(p.pos)} staff.`}</p>}
        </div>}
      </div>
    </div>
  );
}
