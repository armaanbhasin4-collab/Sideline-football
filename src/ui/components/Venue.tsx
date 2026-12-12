// Crowd noise, facilities and rivalry pieces of the UI.
import { useState } from 'react';
import { useW } from '../state';
import { Grade } from './Pitch';
import { catScore, letter } from '../../sim/pitch';
import { userSchool, userCoach } from '../../sim/world';
import { COMMS, crowdLevel, crowdLabel, liveNoise, noiseRisk, setComms, rivalry, pregameOdds, PROJECTS, canBuild, startProject, capitalCampaign, moveBoosterMoney, venueOf, fmtMoney, type Comms, type Project } from '../../sim/venue';
import type { GameRef } from '../../sim/types';

/** Small flame pill on schedules: hover shows the series and the upset factor. */
export function RivalryTag({ a, b }: { a: string; b: string }) {
  const { w } = useW();
  const r = rivalry(w, a, b);
  if (!r.on) return null;
  return <span className="pill rivalry" title={`${r.label}: series ${w.schools[a].abbr} ${r.series.a}-${r.series.b}${r.series.t ? `-${r.series.t}` : ''} · upset factor +${Math.round(r.upset * 100)}%`}>🔥 {r.label}</span>;
}

/** Pregame rivalry panel: series, streak, upset factor and the adjusted odds. */
export function RivalryCard({ gameId }: { gameId: string }) {
  const { w } = useW();
  const g = w.games[gameId]; if (!g) return null;
  const o = pregameOdds(w, g), r = o.rivalry;
  if (!r.on) return null;
  const H = w.schools[g.homeId], A = w.schools[g.awayId];
  const fav = o.base >= 0.5 ? H : A, favP = Math.max(o.base, 1 - o.base), favAdj = o.base >= 0.5 ? o.adj : 1 - o.adj;
  const ser = rivalry(w, g.awayId, g.homeId).series;
  return <div className="rivalrycard">
    <div className="row"><b>🔥 {r.label}</b><span className="grow" /><span className="muted small">Throw out the records</span></div>
    <div className="row" style={{ gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
      <span>Series in this career: <b>{A.abbr} {ser.a} – {ser.b} {H.abbr}</b>{ser.t ? ` (${ser.t} tie${ser.t > 1 ? 's' : ''})` : ''}</span>
      {r.streak && r.streak.n >= 2 && <span>{w.schools[r.streak.id].abbr} has won {r.streak.n} straight</span>}
      <span>Upset factor <b>+{Math.round(r.upset * 100)}%</b></span>
      <span>{fav.abbr} {Math.round(favP * 100)}% on paper → <b>{Math.round(favAdj * 100)}%</b> in this rivalry</span>
    </div>
  </div>;
}

const meterColor = (x: number) => (x >= 0.75 ? 'var(--bad, #dc2626)' : x >= 0.5 ? '#f59e0b' : '#16a34a');

/** Comms picker used pregame and live. */
function CommsPicker({ value, onPick }: { value: Comms; onPick: (c: Comms) => void }) {
  return <div className="seg" style={{ flexWrap: 'wrap' }}>{(Object.keys(COMMS) as Comms[]).map((c) => <button key={c} title={COMMS[c].desc} className={value === c ? 'on' : ''} onClick={() => onPick(c)}>{COMMS[c].label}</button>)}</div>;
}

/** Game Day before kickoff: how loud it will be and how your offense gets the call in. */
export function CrowdPreview({ g }: { g: GameRef }) {
  const { w, toast, bump } = useW();
  const sid = userSchool(w); if (!sid) return null;
  const crowd = crowdLevel(w, g), away = g.awayId === sid || g.neutral;
  const mine = w.programs[sid].comms ?? 'verbal';
  const qb = w.players[w.programs[sid].depth.QB?.[0] ?? ''];
  const risk = noiseRisk(liveNoise(crowd, 0, 1), mine, qb?.r.iq ?? 65, w.programs[sid].practice.offense.emphasis.includes('crowd_noise'));
  return <div className="crowdcard">
    <div className="row"><b>📣 Crowd: {g.neutral ? 'Neutral site' : crowdLabel(crowd)}</b><span className="grow" /><span className="muted small">{w.schools[g.homeId].stadium}</span></div>
    {!g.neutral && <div className="nmeter"><i style={{ width: `${Math.min(100, crowd * 100)}%`, background: meterColor(crowd) }} /></div>}
    {g.homeId === sid ? <p className="muted small">Home game: the noise works on their offense. Expect them to fight it with signals or a silent count.</p>
      : <><p className="muted small">On the road your offense faces it: about {(risk.bust * 100).toFixed(1)}% of snaps a busted call (wrong route or missed block) and {(risk.falseStart * 100).toFixed(1)}% extra false starts with {COMMS[mine].label.toLowerCase()}. Practicing crowd noise this week and a smart QB help; nothing makes it zero.</p>
        {away && <CommsPicker value={mine} onPick={(c) => { const r = setComms(w, c); toast(r.msg, r.ok); bump(); }} />}</>}
  </div>;
}

/** Live: loudness right now, busts so far, and the switch for how calls get in. */
export function CrowdLive() {
  const { w, toast, bump } = useW();
  const L = w.live; if (!L) return null;
  const crowd = L.ctx.home.crowd ?? 0;
  if (!crowd) return null;
  const noise = liveNoise(crowd, L.score.home - L.score.away, L.quarter);
  const busts = (id: string) => L.events.filter((e) => e.noiseBust && e.offense === id).length;
  const fs = L.events.filter((e) => e.penalty?.name === 'False start' && e.offense === L.awayId).length;
  const sid = L.userTeam;
  const myCtx = sid === L.homeId ? L.ctx.home : sid === L.awayId ? L.ctx.away : null;
  return <div className="card crowdcard">
    <div className="row"><h3 style={{ margin: 0 }}>📣 Crowd noise</h3><span className="grow" /><b style={{ color: meterColor(noise) }}>{crowdLabel(noise)}</b></div>
    <div className="nmeter"><i style={{ width: `${Math.min(100, noise * 100)}%`, background: meterColor(noise) }} /></div>
    <p className="muted small">{L.ctx.away.abbr} offense ({COMMS[(L.ctx.away.comms ?? 'verbal') as Comms].label.toLowerCase()}): {busts(L.awayId)} busted call{busts(L.awayId) === 1 ? '' : 's'}, {fs} false start{fs === 1 ? '' : 's'}.</p>
    {myCtx && sid === L.awayId && <><span className="eyebrow">Getting the call in</span><CommsPicker value={(myCtx.comms ?? 'verbal') as Comms} onPick={(c) => { const r = setComms(w, c); toast(r.msg, r.ok); bump(); }} /><p className="muted small">{COMMS[(myCtx.comms ?? 'verbal') as Comms].desc}</p></>}
  </div>;
}

/** Finances: the facilities fund, the capital campaign and construction projects. */
export function Facilities() {
  const { w, toast, bump } = useW();
  const sid = userSchool(w); if (!sid) return null;
  const pr = w.programs[sid], f = pr.finances, v = venueOf(pr);
  const hc = userCoach(w).job?.role === 'HC';
  const [move, setMove] = useState(0);
  const st = catScore(w, sid, 'stadium'), fa = catScore(w, sid, 'facilities');
  const after = (p: Project) => {
    const cap = w.schools[sid].capacity;
    const s2 = Math.min(99, st + (p.stadium ?? 0) + (p.fans ?? 0) * 0.3 + (p.capacity ? (Math.sqrt(cap * (1 + p.capacity) / 110000) - Math.sqrt(cap / 110000)) * 70 : 0));
    const f2 = Math.min(99, fa + (p.facilities ?? 0));
    return { s2, f2 };
  };
  const act = (r: { ok: boolean; msg: string }) => { toast(r.msg, r.ok); bump(); };
  return <div className="card facilities">
    <div className="row"><h3 style={{ margin: 0 }}>🏟️ Facilities</h3><span className="grow" />
      <span className="rc-cell"><Grade g={letter(st)} /><span>Stadium</span></span><span className="rc-cell"><Grade g={letter(fa)} /><span>Facilities</span></span><span className="rc-cell"><b>{crowdLabel(Math.min(1, Math.sqrt(w.schools[sid].capacity / 110000) * 0.6 + pr.fanSupport / 100 * 0.3 + v.crowd))}</b><span>Home crowd</span></span></div>
    <p className="muted small">These are the grades recruits see in your pitch. Boosters pay for new buildings; better buildings raise the grades and make the stadium louder.</p>
    <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
      <div className="tile"><span className="eyebrow">Facilities fund</span><b>{fmtMoney(f.facilityFund ?? 0)}</b></div>
      <button className="primary" disabled={!hc} onClick={() => act(capitalCampaign(w))}>Run a capital campaign</button>
      {(f.boosterPool ?? 0) > 0 && <span className="row" style={{ gap: 6 }}><input type="number" step={50000} min={0} max={f.boosterPool} value={move} onChange={(e) => setMove(Number(e.target.value))} style={{ width: 120 }} /><button disabled={!hc} onClick={() => { act(moveBoosterMoney(w, move)); setMove(0); }}>Move from NIL booster reserve ({fmtMoney(f.boosterPool ?? 0)})</button></span>}
    </div>
    {!hc && <p className="muted small">Only the head coach can raise money and start projects.</p>}
    {v.active.length > 0 && <><h4>Under construction</h4>{v.active.map((a) => { const p = PROJECTS.find((x) => x.id === a.id)!; const total = p.days, left = Math.max(0, a.done - w.day); return <div key={a.id + a.level} className="buildrow"><b>{p.label}{p.max > 1 ? ` (phase ${a.level})` : ''}</b><div className="nmeter"><i style={{ width: `${(1 - left / total) * 100}%`, background: '#2563eb' }} /></div><span className="muted small">{Math.ceil(left / 7)} weeks left</span></div>; })}</>}
    <table className="projects"><thead><tr><th>Project</th><th>Effect</th><th className="num">Cost</th><th>Time</th><th>Recruits see</th><th /></tr></thead><tbody>
      {PROJECTS.map((p) => { const b = canBuild(w, sid, p.id), a = after(p); const stadiumish = !!(p.stadium || p.capacity || p.fans);
        return <tr key={p.id} className={b.maxed ? 'muted' : ''}><td><b>{p.label}</b>{p.max > 1 && <small className="muted"> · built {v.built[p.id] ?? 0}/{p.max}</small>}</td><td className="small">{p.effect}</td><td className="num">{b.maxed ? '—' : fmtMoney(b.cost)}</td><td>{Math.round(p.days / 7)} wk</td>
          <td>{b.maxed ? 'Done' : stadiumish ? <span className="gradeshift"><Grade g={letter(st)} /> → <Grade g={letter(a.s2)} /></span> : p.facilities ? <span className="gradeshift"><Grade g={letter(fa)} /> → <Grade g={letter(a.f2)} /></span> : (p.crowd ? 'Louder crowd' : '')}</td>
          <td><button className="small" disabled={!hc || b.maxed || b.busy || (f.facilityFund ?? 0) < b.cost} onClick={() => act(startProject(w, p.id))}>Build</button></td></tr>; })}
    </tbody></table>
    {(f.campaignLog ?? []).length > 0 && <p className="muted small">Recent: {(f.campaignLog ?? []).slice(-3).reverse().map((l) => l.text).join(' · ')}</p>}
  </div>;
}
