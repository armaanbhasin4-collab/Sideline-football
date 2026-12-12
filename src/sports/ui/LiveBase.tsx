import { useRef, useState } from 'react';
import { useS, TeamLogo } from './ctx';
import { basePitch, baseDecide, baseSimTo, baseChangePitcher, intentionalWalk, arsenal, aiPitch, pitcherFatigue, baseOvr, currentBatter, battingTeam, fieldingTeam, inningOrd, PITCH_NAME, LOCS, LOC_LABEL, OFFCALL_LABEL, mph, type BaseLive, type BTeam, type PitchType, type Loc, type OffCall, type PitchCall } from '../base/engine';
import { finishLive } from '../world';
import { Rng } from '../../sim/rng';
import { isLight } from '../../ui/components/common';

type AutoMode = 'off' | 'ab' | 'inning' | 'key' | 'game';
const AUTO_LABEL: Record<AutoMode, string> = { off: 'I call every pitch', ab: 'Catcher: rest of this at-bat', inning: 'Catcher: rest of the inning', key: 'Only big spots', game: 'Catcher calls the game' };

export function LiveBase({ L }: { L: BaseLive }) {
  const { w, bump, save, go, toast, openBox } = useS();
  const me: BTeam = L.home.id === w.user.schoolId ? L.home : L.away;
  const mySide = me === L.home ? 'home' : 'away';
  const fielding = fieldingTeam(L) === me;
  const [type0, setType] = useState<PitchType>('FB');
  const [loc, setLoc] = useState<Loc>('down-away');
  const [off, setOff] = useState<OffCall>('auto');
  const [auto, setAuto] = useState<AutoMode>(w.user.autoPitch ? 'game' : 'off');
  const autoUntil = useRef<{ batter?: string; half?: string }>({});
  const [banner, setBanner] = useState<{ t: string; good: boolean } | null>(null);
  const lastN = useRef(L.events.length ? L.events[L.events.length - 1].n + 1 : 0);
  const showBanner = () => {
    const ev = L.events.filter((e) => e.n >= lastN.current && e.big).pop();
    if (ev) { setBanner({ t: ev.big!, good: ev.team === me.id ? true : false }); setTimeout(() => setBanner(null), 2100); }
    lastN.current = L.events.length ? L.events[L.events.length - 1].n + 1 : 0;
  };
  const act = (f: () => void) => { f(); showBanner(); bump(); };

  const bat = battingTeam(L), fld = fieldingTeam(L);
  const bid = currentBatter(L), B = bat.pl[bid], pit = fld.pl[fld.pitcher];
  const ars = arsenal(pit);
  const type: PitchType = ars.includes(type0) ? type0 : ars[0];
  const half = `${L.inning}${L.half}`;
  const risp = !!(L.bases[1] || L.bases[2]);
  const keySpot = risp || (L.inning >= 7 && Math.abs(L.score.home - L.score.away) <= 2) || L.count.s === 2 && L.count.b === 3;
  /** Is the catcher calling this pitch? */
  const catcherCalls = () => auto === 'game' || (auto === 'key' && !keySpot) || (auto === 'ab' && autoUntil.current.batter === bid) || (auto === 'inning' && autoUntil.current.half === half);
  const throwPitch = (call: PitchCall | null) => act(() => basePitch(L, call, 'auto'));
  const batPitch = () => act(() => { basePitch(L, null, off); if (off !== 'take' && off !== 'swing' && off !== 'auto') setOff('auto'); else if (L.count.b === 0 && L.count.s === 0) setOff('auto'); });
  const setAutoMode = (m: AutoMode) => { setAuto(m); autoUntil.current = { batter: bid, half }; w.user.autoPitch = m === 'game'; bump(); };
  const nextPitch = () => { if (fielding) throwPitch(catcherCalls() ? null : { type, loc }); else batPitch(); };
  const finish = async () => { finishLive(w); await save('auto'); bump(); toast('Final recorded.'); go('schedule'); };
  const recentPitches = (() => { const out = []; for (let i = L.events.length - 1; i >= 0; i--) { const e = L.events[i]; if (e.kind === 'pa' || e.kind === 'change' && out.length) break; if (e.pitch) out.unshift(e); } return out; })();
  const lastPA = [...L.events].reverse().find((e) => e.kind === 'pa');
  const preview = (() => { const r = new Rng(L.rng); return aiPitch(L, r); })();
  const fat = pitcherFatigue(fld);

  const lineRow = (side: 'home' | 'away') => { const t = L[side]; const n = Math.max(9, L.inning);
    return <tr className={t === me ? 'me' : ''}><td><TeamLogo id={t.id} size="sm" /> {t.abbr}</td>{Array.from({ length: n }, (_, i) => <td key={i} className="num">{L.line[side][i] ?? (i < L.inning - 1 || (i === L.inning - 1 && (side === 'away' || L.half === 'bot')) ? '' : '')}</td>)}<td className="num b">{L.score[side]}</td><td className="num">{L.hits[side]}</td><td className="num">{L.errors[side]}</td></tr>; };

  return <div className="live base">
    <div className="scorebug-sticky"><div className="scorebug">
      {(['away', 'home'] as const).map((side, i) => { const t = L[side]; return <div key={side} className="team" style={{ background: t.color, color: isLight(t.color) ? '#121a16' : '#fff', order: i === 0 ? 0 : 2 }}><TeamLogo id={t.id} /><div><b>{w.schools[t.id].name}</b><div className="muted">{L.hits[side]} H · {L.errors[side]} E</div></div><span className="grow" /><span className="score">{L.score[side]}</span></div>; })}
      <div className="mid" style={{ order: 1 }}><b>{L.final ? 'FINAL' : `${L.half === 'top' ? '▲' : '▼'} ${inningOrd(L.inning)}`}</b>{!L.final && <div className="muted">{L.outs} out · {L.count.b}-{L.count.s}</div>}{!L.final && <Diamond bases={L.bases} />}</div>
    </div></div>
    <div className="banner-wrap">{banner && <div className={`playbanner ${banner.good ? 'good' : 'bad'}`}><b>{banner.t}</b></div>}</div>
    <div className="card" style={{ marginTop: 10, overflowX: 'auto' }}><table className="linescore"><thead><tr><th></th>{Array.from({ length: Math.max(9, L.inning) }, (_, i) => <th key={i} className="num">{i + 1}</th>)}<th className="num">R</th><th className="num">H</th><th className="num">E</th></tr></thead><tbody>{lineRow('away')}{lineRow('home')}</tbody></table></div>

    {L.final ? <div className="card" style={{ marginTop: 12 }}><h3>{L.score[mySide] > L.score[mySide === 'home' ? 'away' : 'home'] ? 'Win!' : 'Loss'} {Math.max(L.score.home, L.score.away)}-{Math.min(L.score.home, L.score.away)}</h3>
      <div className="row"><button className="go" onClick={finish}>Record the result</button><button onClick={() => openBox({ id: 'live', gameId: L.gameId, home: L.home.id, away: L.away.id, lines: L.stats, teams: { [L.home.id]: { r: L.score.home, h: L.hits.home, e: L.errors.home }, [L.away.id]: { r: L.score.away, h: L.hits.away, e: L.errors.away } }, byPeriod: { [L.home.id]: L.line.home, [L.away.id]: L.line.away }, notes: [] } as any)}>Box score</button></div></div>
      : L.pending ? <div className="card sendcall" style={{ marginTop: 12 }}>
        <div className="eyebrow">Third-base coach</div><h3>{L.pending.why}</h3>
        <p>Throw from the outfield is coming. Safe chance about <b>{Math.round(L.pending.safeP * 100)}%</b>. {L.outs === 2 ? 'Two outs: an out ends the inning.' : L.outs === 1 ? 'One out.' : 'Nobody out: a runner on third is valuable.'}</p>
        <div className="row"><button className="go" onClick={() => act(() => baseDecide(L, true))}>Send him!</button><button onClick={() => act(() => baseDecide(L, false))}>Hold at third</button></div>
      </div>
      : <div className="grid2" style={{ marginTop: 12 }}>
        <div className="card">
          <div className="row"><div><div className="eyebrow">{fielding ? 'You are pitching' : 'You are batting'}</div>
            <b>{B.name}</b> <span className="muted small">bats {B.bats} · CON {B.r.con} · POW {B.r.pow} · EYE {B.r.eye} · SPD {B.r.spd}</span><br />
            <span className="muted small">vs {pit.name} ({pit.throws}HP) · {fld.pc[fld.pitcher] ?? 0} pitches{fat > 0.05 ? ` · tiring ${Math.round(fat * 100)}%` : ''}</span></div></div>
          {lastPA && <p className="small" style={{ margin: '6px 0' }}><b>Last:</b> {lastPA.text}</p>}
          {fielding ? <>
            <h3 style={{ marginTop: 8 }}>Call the pitch</h3>
            <div className="seg wrap">{ars.map((t) => <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{PITCH_NAME[t]} <small>{pit.r[t]}</small></button>)}</div>
            <div className="locgrid">{(LOCS as readonly Loc[]).map((l) => <button key={l} className={`${l} ${loc === l ? 'on' : ''}`} onClick={() => setLoc(l)}>{LOC_LABEL[l]}</button>)}</div>
            <p className="muted small">About {mph(type, pit.r.velo) - Math.round(fat * 3)} mph. Catcher would call: {PITCH_NAME[preview.type]}, {LOC_LABEL[preview.loc].toLowerCase()}.</p>
            <div className="row"><button className="go" onClick={() => throwPitch({ type, loc })}>Throw it ▸</button><button onClick={() => throwPitch(null)}>Let the catcher call this one</button><button onClick={() => act(() => intentionalWalk(L))}>Intentional walk</button></div>
            <div className="row" style={{ marginTop: 8 }}><span className="small muted">Skip calls:</span><select value={auto} onChange={(e) => setAutoMode(e.target.value as AutoMode)}>{(Object.keys(AUTO_LABEL) as AutoMode[]).map((m) => <option key={m} value={m}>{AUTO_LABEL[m]}</option>)}</select></div>
            {catcherCalls() && <div className="warnbox" style={{ marginTop: 8 }}>The catcher is calling pitches right now ({AUTO_LABEL[auto].toLowerCase()}). Use “Next pitch” or change the setting.</div>}
          </> : <>
            <h3 style={{ marginTop: 8 }}>Offense</h3>
            <div className="seg wrap">{(Object.keys(OFFCALL_LABEL) as OffCall[]).filter((k) => (k !== 'squeeze' || L.bases[2]) && (k !== 'steal2' && k !== 'hitrun' || (L.bases[0] && !L.bases[1])) && (k !== 'steal3' || (L.bases[1] && !L.bases[2])) && (k !== 'bunt' || L.outs < 2)).map((k) => <button key={k} className={off === k ? 'on' : ''} onClick={() => setOff(k)}>{OFFCALL_LABEL[k]}</button>)}</div>
            <div className="row" style={{ marginTop: 8 }}><span className="small muted">Baserunning:</span><div className="seg">{(['cons', 'normal', 'aggr'] as const).map((a) => <button key={a} className={me.aggr === a ? 'on' : ''} onClick={() => { me.aggr = a; bump(); }}>{a === 'cons' ? 'Safe' : a === 'aggr' ? 'Aggressive' : 'Normal'}</button>)}</div>
              <label className="small"><input type="checkbox" checked={L.sendPrompts !== false} onChange={(e) => { L.sendPrompts = e.target.checked; w.user.sendPrompts = e.target.checked; bump(); }} /> Ask me on close plays at the plate</label></div>
          </>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="go" onClick={nextPitch}>Next pitch ▸</button>
            <button onClick={() => act(() => baseSimTo(L, 'pa'))}>End of at-bat ▸</button>
            <button onClick={() => act(() => baseSimTo(L, 'half'))}>End of half-inning ▸▸</button>
            <button onClick={() => act(() => baseSimTo(L, 'end'))}>Sim to final</button>
          </div>
        </div>
        <div className="card">
          <h3>Strike zone <span className="muted small">this at-bat</span></h3>
          <Zone pitches={recentPitches.map((e) => e.pitch!)} />
          {fielding && <><h3 style={{ marginTop: 10 }}>Bullpen</h3>
            <div className="pen">{me.bullpen.filter((id) => me.pl[id]).map((id) => { const p = me.pl[id], used = me.used.includes(id); return <button key={id} disabled={used} onClick={() => act(() => toast(baseChangePitcher(L, me.id, id)))}><b>{p.name}</b> <span className="muted small">{p.pos} · {baseOvr('RP', p.r)} · {arsenal(p).join('/')}{id === me.closer ? ' · closer' : ''}{used ? ' · used' : ''}</span></button>; })}</div></>}
        </div>
      </div>}
    <div className="card" style={{ marginTop: 12 }}><h3>Play-by-play</h3><div className="pbp">{L.events.slice(-50).reverse().map((e) => <div key={e.n} className={`ev ${e.team === me.id ? 'mine' : ''} ${e.big ? 'big' : ''} ${e.kind}`}><span className="t">{e.half === 'top' ? '▲' : '▼'}{e.inning}</span><span>{e.text}</span><span className="sc">{e.score.away}-{e.score.home}</span></div>)}</div></div>
  </div>;
}

function Diamond({ bases }: { bases: (string | null)[] }) {
  const b = (on: unknown, x: number, y: number) => <rect x={x} y={y} width="12" height="12" transform={`rotate(45 ${x + 6} ${y + 6})`} fill={on ? '#ffd23f' : 'transparent'} stroke="#46524b" strokeWidth="2" />;
  return <svg width="64" height="40" viewBox="0 0 64 40" aria-label="Bases">{b(bases[1], 26, 4)}{b(bases[2], 10, 18)}{b(bases[0], 42, 18)}</svg>;
}
function Zone({ pitches }: { pitches: { type: PitchType; x: number; y: number; result: string; mph: number }[] }) {
  const X = (x: number) => 100 + x * 52, Y = (y: number) => 110 - y * 62;
  return <svg viewBox="0 0 200 230" className="zone" aria-label="Strike zone">
    <rect x={X(-1)} y={Y(1)} width={104} height={124} fill="#f4f7f5" stroke="#121a16" strokeWidth="2" />
    {[-1 / 3, 1 / 3].map((f) => <line key={f} x1={X(f * 3 - 0)} x2={X(f * 3 - 0)} y1={Y(1)} y2={Y(-1)} stroke="#cbd5cf" />)}
    <polygon points="78,212 122,212 126,220 100,228 74,220" fill="#fff" stroke="#46524b" />
    {pitches.map((p, i) => <g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r="9" fill={/strike|foul/.test(p.result) ? '#c0261c' : /play|bunt|sacrifice/.test(p.result) ? '#1d4ed8' : '#15803d'} stroke="#fff" strokeWidth="1.5" /><text x={X(p.x)} y={Y(p.y) + 4} textAnchor="middle" fontSize="10" fill="#fff" fontWeight="800">{i + 1}</text></g>)}
    {pitches.length > 0 && <text x="100" y="16" textAnchor="middle" fontSize="11" fontWeight="700">{pitches.map((p, i) => `${i + 1} ${p.type} ${p.mph}`).slice(-4).join(' · ')}</text>}
  </svg>;
}
