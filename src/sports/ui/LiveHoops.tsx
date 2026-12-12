import { useEffect, useRef, useState } from 'react';
import { useS, TeamLogo } from './ctx';
import { hoopsSimTo, hoopsSub, hoopsTimeout, hoopsOvr, OFF_LABEL, DEF_LABEL, type HoopsLive, type HTeam, type OffCall, type DefCall, type Tempo } from '../hoops/engine';
import { finishLive } from '../world';
import { isLight } from '../../ui/components/common';

const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.round(s)) % 60).padStart(2, '0')}`;
const OFF_HELP: Record<OffCall, string> = { auto: 'Your staff picks from personnel each trip.', pnr: 'Guard and big: good passers create easy looks.', post: 'Feed the bigs inside; draws fouls.', iso: 'Clear out for your best scorer.', drive: 'Attack the rim, kick to shooters.', three: 'Five out, hunt threes.', motion: 'Screens and cuts: fewer turnovers, better shots for high-IQ teams.' };
const DEF_HELP: Record<DefCall, string> = { man: 'Contest everything.', zone: 'Protect the paint, give up threes.', press: 'Force turnovers and speed up the game; tires your legs.' };

export function LiveHoops({ L }: { L: HoopsLive }) {
  const { w, bump, save, go, toast, openBox } = useS();
  const me: HTeam = L.home.id === w.user.schoolId ? L.home : L.away;
  const opp: HTeam = me === L.home ? L.away : L.home;
  const mySide = me === L.home ? 'home' : 'away';
  const [banner, setBanner] = useState<{ t: string; good: boolean } | null>(null);
  const [pickOut, setPickOut] = useState<string | null>(null);
  const lastN = useRef(L.events.length);
  const showBanner = () => {
    const fresh = L.events.filter((e) => e.n >= lastN.current && e.big);
    const ev = fresh[fresh.length - 1];
    if (ev) { setBanner({ t: ev.big!, good: ev.team === me.id }); setTimeout(() => setBanner(null), 2100); }
    lastN.current = L.events.length ? L.events[L.events.length - 1].n + 1 : 0;
  };
  const act = (f: () => void) => { f(); showBanner(); bump(); };
  useEffect(() => { lastN.current = L.events.length ? L.events[L.events.length - 1].n + 1 : 0; }, []); // eslint-disable-line
  const margin = L.score[mySide] - L.score[mySide === 'home' ? 'away' : 'home'];
  const finish = async () => { finishLive(w); await save('auto'); bump(); toast('Final recorded.'); go('schedule'); };
  const half = L.period === 1 ? '1st half' : L.period === 2 ? '2nd half' : `OT${L.period > 3 ? L.period - 2 : ''}`;
  const Team = ({ t, side }: { t: HTeam; side: 'home' | 'away' }) => <div className="team" style={{ background: t.color, color: isLight(t.color) ? '#121a16' : '#fff' }}>
    <TeamLogo id={t.id} /><div><b>{w.schools[t.id].name}</b><div className="muted">Fouls {t.fouls}{t.fouls >= 10 ? ' · double bonus' : t.fouls >= 7 ? ' · bonus' : ''} · TO {t.timeouts}</div></div>
    <span className="grow" /><span className="score">{L.score[side]}</span></div>;
  return <div className="live hoops">
    <div className="scorebug-sticky"><div className="scorebug"><Team t={L.away} side="away" /><div className="mid"><b>{L.final ? 'FINAL' : clock(L.clock)}</b><div className="muted">{L.final ? (L.period > 2 ? 'OT' : '') : half}{!L.final && L.poss ? ` · ${L.poss === mySide ? 'your ball' : 'their ball'}` : ''}</div></div><Team t={L.home} side="home" /></div></div>
    <div className="banner-wrap">{banner && <div className={`playbanner ${banner.good ? 'good' : 'bad'}`}><b>{banner.t}</b></div>}</div>
    {L.final ? <div className="card" style={{ marginTop: 12 }}><h3>{margin > 0 ? 'Win!' : 'Loss'} {Math.max(L.score.home, L.score.away)}-{Math.min(L.score.home, L.score.away)}</h3>
      <div className="row"><button className="go" onClick={finish}>Record the result</button><button onClick={() => openBox({ id: 'live', gameId: L.gameId, home: L.home.id, away: L.away.id, lines: L.stats, teams: {}, byPeriod: { [L.home.id]: L.byPeriod.home, [L.away.id]: L.byPeriod.away }, notes: [] } as any)}>Box score</button></div></div>
      : <div className="grid2" style={{ marginTop: 12 }}>
        <div className="card">
          <h3>Offense</h3>
          <div className="seg wrap">{(Object.keys(OFF_LABEL) as OffCall[]).map((k) => <button key={k} className={me.off === k ? 'on' : ''} title={OFF_HELP[k]} onClick={() => { me.off = k; bump(); }}>{OFF_LABEL[k]}</button>)}</div>
          <p className="muted small">{OFF_HELP[me.off]}</p>
          <h3 style={{ marginTop: 10 }}>Defense</h3>
          <div className="seg">{(Object.keys(DEF_LABEL) as DefCall[]).map((k) => <button key={k} className={me.def === k ? 'on' : ''} onClick={() => { me.def = k; bump(); }}>{DEF_LABEL[k]}</button>)}</div>
          <p className="muted small">{DEF_HELP[me.def]}</p>
          <h3 style={{ marginTop: 10 }}>Tempo</h3>
          <div className="seg">{(['push', 'normal', 'slow'] as Tempo[]).map((k) => <button key={k} className={me.tempo === k ? 'on' : ''} onClick={() => { me.tempo = k; bump(); }}>{k === 'push' ? 'Push it' : k === 'slow' ? 'Milk the clock' : 'Normal'}</button>)}</div>
          <div className="row" style={{ marginTop: 12 }}>
            <button onClick={() => act(() => toast(hoopsTimeout(L, me.id)))} disabled={me.timeouts <= 0}>Timeout ({me.timeouts})</button>
            <label className="small"><input type="checkbox" checked={!!me.foulLate} onChange={(e) => { me.foulLate = e.target.checked; bump(); }} /> Foul on purpose when trailing</label>
            <label className="small"><input type="checkbox" checked={me.autoSubs} onChange={(e) => { me.autoSubs = e.target.checked; bump(); }} /> Staff handles subs</label>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="go" onClick={() => act(() => hoopsSimTo(L, 'poss'))}>Next possession ▸</button>
            <button onClick={() => act(() => hoopsSimTo(L, 'media'))}>To media timeout ▸▸</button>
            <button onClick={() => act(() => hoopsSimTo(L, 'half'))}>To end of half</button>
            <button onClick={() => act(() => hoopsSimTo(L, 'end'))}>Sim to final</button>
          </div>
          {margin < 0 && L.period >= 2 && L.clock < 90 && !me.foulLate && <div className="warnbox" style={{ marginTop: 10 }}>Down {-margin} late. Think about fouling to stop the clock.</div>}
        </div>
        <div className="card">
          <h3>On the floor <span className="muted small">click a player, then a bench player to sub</span></h3>
          <Players t={me} L={L} floor pickOut={pickOut} onPick={(id) => setPickOut(pickOut === id ? null : id)} />
          <h3 style={{ marginTop: 8 }}>Bench</h3>
          <Players t={me} L={L} pickOut={pickOut} onPick={(id) => { if (pickOut) { act(() => toast(hoopsSub(L, me.id, pickOut, id))); setPickOut(null); } }} />
        </div>
      </div>}
    <div className="grid2" style={{ marginTop: 12 }}>
      <div className="card"><h3>Play-by-play</h3><div className="pbp">{L.events.slice(-40).reverse().map((e) => <div key={e.n} className={`ev ${e.team === me.id ? 'mine' : ''} ${e.big ? 'big' : ''} ${e.kind}`}><span className="t">{e.period > 2 ? 'OT' : e.period === 1 ? '1H' : '2H'} {clock(e.clock)}</span><span>{e.text}</span><span className="sc">{e.score.away}-{e.score.home}</span></div>)}</div></div>
      <div className="card"><h3>{w.schools[opp.id].name} on the floor</h3><Players t={opp} L={L} floor /><MiniBox L={L} /></div>
    </div>
  </div>;
}

function Players({ t, L, floor, pickOut, onPick }: { t: HTeam; L: HoopsLive; floor?: boolean; pickOut?: string | null; onPick?: (id: string) => void }) {
  const ids = floor ? t.floor : t.avail.filter((x) => !t.floor.includes(x));
  return <div className="hplayers">{ids.map((id) => { const p = t.pl[id], s = L.stats[id] ?? {}, fat = t.fat[id] ?? 0, pf = t.pf[id] ?? 0;
    return <button key={id} className={`hp ${pickOut === id ? 'on' : ''} ${pf >= 5 ? 'out' : ''}`} onClick={() => onPick?.(id)} disabled={!onPick || pf >= 5}>
      <b>{p.pos}</b><span className="nm">{p.name}</span><span className="ovr">{hoopsOvr(p.pos, p.r)}</span>
      <span className="ln">{s.pts ?? 0} pts · {s.reb ?? 0} reb · {s.ast ?? 0} ast</span>
      <span className={`pf ${pf >= 4 ? 'bad' : pf >= 3 ? 'warn' : ''}`}>{pf} PF</span>
      <i className="fat"><i style={{ width: `${100 - Math.min(100, fat)}%`, background: fat > 55 ? '#c0261c' : fat > 35 ? '#d97706' : '#15803d' }} /></i>
    </button>; })}</div>;
}

function MiniBox({ L }: { L: HoopsLive }) {
  const t = (side: 'home' | 'away') => { const T = L[side]; const s = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, to: 0 } as Record<string, number>; for (const id of Object.keys(T.pl)) for (const k of Object.keys(s)) s[k] += L.stats[id]?.[k] ?? 0; return s; };
  const a = t('away'), h = t('home');
  const row = (lab: string, f: (s: Record<string, number>) => string) => <tr><td>{lab}</td><td className="num">{f(a)}</td><td className="num">{f(h)}</td></tr>;
  return <table style={{ marginTop: 10 }}><thead><tr><th></th><th className="num">{L.away.abbr}</th><th className="num">{L.home.abbr}</th></tr></thead><tbody>
    {row('FG', (s) => `${s.fgm}-${s.fga}`)}{row('3PT', (s) => `${s.tpm}-${s.tpa}`)}{row('FT', (s) => `${s.ftm}-${s.fta}`)}{row('Rebounds', (s) => `${s.reb}`)}{row('Turnovers', (s) => `${s.to}`)}
  </tbody></table>;
}
