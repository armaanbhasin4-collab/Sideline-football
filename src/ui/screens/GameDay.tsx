import { useEffect, useMemo, useState } from 'react';
import { useW, ls } from '../state';
import { Field } from '../components/Field';
import { Logo, SchoolLink, PlayerLink, Table, isLight } from '../components/common';
import { SpeechPicker, GameplanCard } from '../components/Media';
import { userNeed, userSnap, simLive, startUserGame, finishUserGame, simUserGame, prepareSnap, setRotation, setSTPlan, watchUserGame, takeControl, reviewable, challengePlay, declinePenalty, declinePreview, setQuarterPlan, liveSub } from '../../sim/actions';
import { TodaysGames } from '../components/Watch';
import { GameStatsTabs, Described, pname } from '../components/GameStats';
import { StoryChips } from '../components/Stories';
import { ScoutReport } from '../components/Scouting';
import { Booth, RoadShowCard, TvBadge } from '../components/Tv';
import { CrowdPreview, CrowdLive, RivalryCard } from '../components/Venue';
import { H2HCard } from '../components/H2H';
import { OddsCard } from '../components/Odds';
import { fbLine, fbPicks } from '../../sim/picksfb';
import { Pregame, PressConference, Momentum, bannerFor } from '../components/Broadcast';
import { userGameToday, rulesetFor, rankOf } from '../../sim/season';
import { BASIC_OFF, CONCEPTS, DEF_PRESETS, FORMATIONS, OFF_SCHEMES, DEF_SCHEMES, COVERAGES, FRONTS, conceptFor, formationFor } from '../../sim/engine/playbook';
import { dirFor, absX } from '../../sim/engine/game';
import type { DefCall, OffCall, OffCategory, PlayEvent, STPlan, PuntType, Pos } from '../../sim/types';
import { DEFAULT_ST_PLAN } from '../../sim/types';
import { userCoach, userSchool } from '../../sim/world';
import { dateLabel } from '../../data/ruleset2026';

const clockStr = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
const qLabel = (q: number) => (q <= 4 ? `Q${q}` : `OT${q - 4}`);
const ord = (n: number) => ['', '1st', '2nd', '3rd', '4th'][n] ?? `${n}th`;

/** Head-to-head history for the next opponent: school, your coach, and the opposing head coach. */
export function FbH2H({ me, opp }: { me: string; opp: string }) {
  const { w } = useW();
  const cname = (id: string) => { const c = w.coaches[id]; return c ? `${c.first[0]}. ${c.last}` : 'Coach'; };
  return <H2HCard book={w.h2h} me={me} opp={opp} myCoach={w.user.coachId} oppCoach={w.programs[opp]?.staff.HC ?? undefined}
    school={(id) => w.schools[id]?.abbr ?? id} coach={cname} date={dateLabel} />;
}

/** The line and the expert picks (the road show's desk and guest picker when it is in town). */
export function FbOdds({ gameId, me }: { gameId: string; me?: string }) {
  const { w } = useW();
  const g = w.games[gameId]; if (!g) return null;
  const { panel, picks, show } = fbPicks(w, g);
  return <OddsCard sport="fb" line={fbLine(w, g)} picks={picks} panel={panel} show={show} home={g.homeId} away={g.awayId} me={me}
    abbr={(id) => w.schools[id]?.abbr ?? id} color={(id) => w.schools[id]?.colors[0] ?? '#334155'} />;
}

export function GameDay() {
  const { w, bump, toast, prefs, save, go } = useW();
  const g = w.live;
  const today = userGameToday(w);
  const sid = userSchool(w);
  if (!sid) return <div className="card"><h3>Game Day</h3><p>You are not currently employed. Watch the Career screen for opportunities.</p></div>;
  if (!g) {
    const next = Object.values(w.games).filter((x) => x.status !== 'final' && (x.homeId === sid || x.awayId === sid)).sort((a, b) => a.day - b.day)[0];
    const last = Object.values(w.games).filter((x) => x.status === 'final' && (x.homeId === sid || x.awayId === sid) && x.season === w.season).sort((a, b) => b.day - a.day)[0];
    return (
      <div className="grid2">
        <div className="card">
          <h3>{today ? 'Game day!' : 'Next game'}</h3>
          {next ? <>
            <div className="row"><SchoolLink id={next.awayId} rank /> <span className="muted">at</span> <SchoolLink id={next.homeId} rank /></div>
            <p className="muted">{next.name ?? `Week ${next.week}`} · {dateLabel(next.day)} · {w.schools[next.homeId].stadium}{next.neutral ? ' (neutral site)' : ''}</p>
            {today ? <div className="row">
              <button className="primary" onClick={() => { const r = startUserGame(w); toast(r.msg, r.ok); bump(); }}>Coach the game</button>
              <button onClick={() => { const r = watchUserGame(w); toast(r.msg, r.ok); bump(); }}>📺 Watch the sim</button>
              <button onClick={() => { const r = simUserGame(w); toast(r.msg, r.ok); save('auto'); bump(); }}>Sim to final</button>
            </div> : <p>Advance the calendar to game day ({next.day - w.day} days).</p>}
            <div style={{ marginTop: 6 }}><TvBadge gameId={next.id} /></div>
            <RivalryCard gameId={next.id} />
            <FbOdds gameId={next.id} me={sid} />
            <FbH2H me={sid} opp={next.homeId === sid ? next.awayId : next.homeId} />
            <CrowdPreview g={next} />
            {today && <RoadShowCard gameId={next.id} />}
            <RoleSummary />
            <div className="row" style={{ marginTop: 8 }}><button className="small" onClick={() => go('roster')}>Adjust depth chart & lineup</button></div>
          </> : <p>No remaining games this season.</p>}
        </div>
        {next && <div style={{ gridColumn: '1 / -1' }}><ScoutReport id={next.homeId === sid ? next.awayId : next.homeId} /></div>}
        <STPlanCard />
        <TodaysGames />
        {last && <div className="card"><h3>Last game</h3><BoxView boxId={last.result!.boxId} /><button className="small" onClick={() => go('world', 'box:' + last.result!.boxId)}>Full box score</button></div>}
      </div>
    );
  }
  return <LiveGame key={g.gameId} />;
}

function RoleSummary() {
  const { w } = useW();
  const c = userCoach(w);
  if (!c.job) return null;
  const a = c.job.authority;
  const you = [a.callOffense && w.user.callOffense && 'offensive calls', a.callDefense && w.user.callDefense && 'defensive calls', a.gameManagement && '4th downs/timeouts/fakes/onside kicks', a.specialTeams && 'kickoff, punt and return calls'].filter(Boolean);
  return <div className="okbox" style={{ marginTop: 10 }}>You control: <b>{you.join(', ') || 'nothing on game day (fully delegated)'}</b>. {!a.gameManagement && 'The head coach owns fourth downs, timeouts and kicking decisions — you can recommend.'} Your AI staff handles everything else.</div>;
}

const ST_LABEL: Record<string, string> = {
  deep: 'Deep kick', squib: 'Squib', normal: 'Standard', directional: 'Directional (coffin corner)', rugby: 'Rugby roll',
  return: 'Return', safe: 'Safe (fair catch / hands)', fair: 'Fair catch', block: 'Block rush',
};
const ST_HELP: Record<string, string> = {
  deep: 'Touchback chance from kicker power; returns ~21 yds with big-play risk.',
  squib: 'No touchback; receiver starts ~25-35, but the long-return threat is nearly gone.',
  normal: 'Max distance, ~40% fair catches.', directional: 'Inside midfield: aims for the corner and goes out of bounds, usually inside the 10. Longer fields: ~4 yds shorter, more fair catches.',
  rugby: 'Rolls on landing, half the block risk, few fair catches but short returns.',
  return: 'Normal return team.', safe: 'Fair catch anything short; fewer big returns and fumbles; better onside recovery defense.',
  fair: 'Fair catch nearly every punt.', block: '~3.5% block chance, but roughing risk, shorter returns and fakes work better against you.',
};

/** Standing special teams plan: applies to every kick in the game, including simulated snaps. */
export function STPlanCard() {
  const { w, bump, toast } = useW();
  const c = userCoach(w);
  if (!c.job?.authority.specialTeams) return null;
  const plan: STPlan = { ...DEFAULT_ST_PLAN, ...(w.user.stPlan ?? {}) };
  const set = (p: Partial<STPlan>) => { const r = setSTPlan(w, p); if (!r.ok) toast(r.msg, false); bump(); };
  const Row = <K extends keyof STPlan>({ k, label, opts }: { k: K; label: string; opts: STPlan[K][] }) => (
    <div style={{ marginBottom: 8 }}><div style={{ fontSize: 12, fontWeight: 600 }}>{label}</div>
      <div className="row" style={{ gap: 4 }}>{opts.map((o) => <button key={o} className={`small ${plan[k] === o ? 'primary' : ''}`} title={ST_HELP[o]} onClick={() => set({ [k]: o } as Partial<STPlan>)}>{ST_LABEL[o]}</button>)}</div>
      <div className="muted" style={{ fontSize: 11 }}>{ST_HELP[plan[k] as string]}</div></div>
  );
  return <div className="card"><h3>Special teams plan</h3>
    <p className="muted" style={{ fontSize: 12 }}>Your standing calls. They apply to every kick, including simulated snaps; you can still override each kickoff and punt live.</p>
    <Row k="kick" label="Kickoff" opts={['deep', 'squib']} />
    <Row k="punt" label="Punt" opts={['normal', 'directional', 'rugby']} />
    <Row k="kr" label="Kick return" opts={['return', 'safe']} />
    <Row k="pr" label="Punt return" opts={['return', 'fair', 'block']} />
  </div>;
}

function LiveGame() {
  const { w, bump, toast, prefs, save, openPlayer } = useW();
  const g = w.live!;
  const r = rulesetFor(w);
  const [lastEv, setLastEv] = useState<PlayEvent | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [offSel, setOffSel] = useState<OffCall | null>(null);
  const [defSel, setDefSel] = useState<DefCall | null>(null);
  const [tempo, setTempo] = useState<OffCall['tempo']>('normal');
  const [autoOpp, setAutoOpp] = useState(true);
  const [favorites, setFavorites] = useState<string[]>(() => JSON.parse(ls.get('sideline-favs') ?? '[]'));
  const need = userNeed(w);
  const home = w.schools[g.homeId], away = w.schools[g.awayId];
  const user = g.userTeam!;
  const userCtx = user === g.homeId ? g.ctx.home : g.ctx.away;
  const read = useMemo(() => (need.kind === 'offense' || need.kind === 'defense') ? prepareSnap(w) : null, [g.events.length, need.kind]);
  useEffect(() => { setOffSel(null); setDefSel(null); }, [g.events.length]);
  const dir = dirFor(g, g.possession);
  const los = absX(g.ballOn, dir);
  const fd = g.phase === 'scrimmage' && !g.ot.twoPtShootout ? absX(Math.min(100, g.ballOn + g.distance), dir) : null;
  const offAbbr = w.schools[g.possession].abbr, defAbbr = w.schools[g.possession === g.homeId ? g.awayId : g.homeId].abbr;
  const downTxt = g.phase === 'scrimmage' ? (g.ot.twoPtShootout ? '2-PT TRY' : `${ord(g.down)} & ${g.ballOn + g.distance >= 100 ? 'Goal' : g.distance}`) : g.phase === 'pat' ? 'PAT' : g.phase === 'kickoff' ? 'KICKOFF' : '';
  const spotTxt = g.phase === 'scrimmage' ? (g.ballOn === 50 ? 'at midfield' : g.ballOn > 50 ? `at ${defAbbr} ${100 - g.ballOn}` : `at ${offAbbr} ${g.ballOn}`) : '';
  const sitTag = g.phase !== 'scrimmage' ? '' : g.ballOn >= 80 ? 'Red zone' : (g.quarter === 2 || g.quarter === 4) && g.clock <= 120 ? 'Two-minute drill' : g.down === 4 ? 'Fourth down' : g.down === 3 && g.distance >= 8 ? '3rd & long' : g.down === 3 && g.distance <= 2 ? 'Short yardage' : '';
  const [banner, setBanner] = useState<{ text: string; sub?: string; tone: 'good' | 'bad' | 'neutral'; key: number } | null>(null);
  useEffect(() => {
    if (animating || !lastEv) return;
    const b = bannerFor(w, lastEv, g.userTeam!);
    if (!b) return;
    setBanner({ ...b, key: lastEv.n });
    const id = setTimeout(() => setBanner(null), 2200);
    return () => clearTimeout(id);
  }, [animating, lastEv?.n]);
  useEffect(() => { const tb = document.querySelector('.topbar') as HTMLElement | null; document.documentElement.style.setProperty('--topbar-h', `${tb && getComputedStyle(tb).position === 'sticky' ? tb.offsetHeight : 0}px`); });
  const offCtx = g.possession === g.homeId ? g.ctx.home : g.ctx.away, defCtx = g.possession === g.homeId ? g.ctx.away : g.ctx.home;

  const play = (ev: PlayEvent | null | undefined) => { if (ev) { setLastEv(ev); setPlayKey((k) => k + 1); setAnimating(true); } bump(); };
  const snap = (req: Parameters<typeof userSnap>[1]) => {
    const res = userSnap(w, req, g.events.length);
    if (!res.ok) { toast(res.msg, false); return; }
    play(res.event);
  };
  const [oppMode, setOppModeS] = useState<'watch' | 'skip'>(() => (ls.get('sideline-oppmode') as 'watch' | 'skip') ?? 'watch');
  const setOppMode = (m: 'watch' | 'skip') => { setOppModeS(m); ls.set('sideline-oppmode', m); };
  const [recap, setRecap] = useState<PlayEvent[] | null>(null);
  const auto = (until: Parameters<typeof simLive>[1]) => {
    const before = g.events.length;
    simLive(w, until);
    play(g.events[g.events.length - 1] ?? null);
    if (until !== 'snap' && g.events.length - before > 1) { setAnimating(false); setRecap(g.events.slice(before)); }
  };
  // automatically run the opposite unit when it is not ours (coordinator spectating option)
  const rv = !animating ? reviewable(w) : null;
  const [letGo, setLetGo] = useState(-1);
  const reviewOpen = !!rv && letGo !== rv.ev.n && (rv.canChallenge || rv.canDecline);
  useEffect(() => {
    if (animating || g.phase === 'final' || reviewOpen) return;
    // the other unit's snaps play out on the field one by one (or all at once, with a recap, in skip mode)
    if (need.kind === 'auto' && (autoOpp || g.watchMode)) { const snapByStep = g.watchMode || oppMode === 'watch'; const id = setTimeout(() => auto(snapByStep ? 'snap' : 'my-unit'), prefs.reducedMotion ? 10 : snapByStep ? 450 / prefs.animSpeed : 350); return () => clearTimeout(id); }
  }, [need.kind, animating, autoOpp, g.events.length, g.watchMode, oppMode, reviewOpen]);
  useEffect(() => { if (need.kind === 'offense' || need.kind === 'defense') return; setRecap(null); }, [g.possession]);

  const scheme = OFF_SCHEMES[userCtx.offScheme];
  const defScheme = DEF_SCHEMES[userCtx.defScheme];
  const pickOffCat = (cat: OffCategory) => {
    const rnd = (arr: string[]) => arr[(g.events.length * 7 + arr.length) % arr.length];
    const concept = conceptFor(userCtx.offScheme, cat, rnd);
    setOffSel({ concept, formation: formationFor(userCtx.offScheme, concept, rnd), tempo });
  };
  const final = g.phase === 'final';
  const ev = lastEv;
  const drive = g.events.filter((e) => e.offense === g.possession).slice(-12);
  return (
    <div>
      <div className="scorebug-sticky">
        <div className="scorebug">
          <div className="team" style={{ background: away.colors[0], color: isLight(away.colors[0]) ? '#121a16' : '#fff' }}><Logo id={g.awayId} /><div><b>{away.name}</b><div className="muted">TO {'●'.repeat(g.timeouts.away)}{'○'.repeat(Math.max(0, 3 - g.timeouts.away))}{g.possession === g.awayId ? <span className="poss">BALL</span> : ''}</div></div><span className="grow" /><span className="score">{g.score.away}</span></div>
          <div className="mid"><div style={{ font: '800 24px/1 var(--cond)' }}>{final ? 'FINAL' : `${qLabel(g.quarter)} ${g.quarter <= 4 ? clockStr(g.clock) : ''}`}</div>
            {!final && downTxt && <div className="sb-down"><b>{downTxt}</b> <span>{spotTxt}</span></div>}
            <div className="muted" style={{ fontSize: 12 }}>{g.weather.temp}°F · wind {g.weather.wind} mph{g.weather.rain ? ' · rain' : ''}</div></div>
          <div className="team" style={{ flexDirection: 'row-reverse', background: home.colors[0], color: isLight(home.colors[0]) ? '#121a16' : '#fff' }}><Logo id={g.homeId} /><div style={{ textAlign: 'right' }}><b>{home.name}</b><div className="muted">{g.possession === g.homeId ? <span className="poss">BALL</span> : ''}TO {'●'.repeat(g.timeouts.home)}{'○'.repeat(Math.max(0, 3 - g.timeouts.home))}</div></div><span className="grow" /><span className="score">{g.score.home}</span></div>
        </div>
        <Momentum />
      </div>
      {!final && !g.events.some((e) => ['run', 'pass', 'sack', 'scramble', 'punt', 'fg', 'kneel'].includes(e.kind)) && <Pregame />}
      <div className="gamegrid" style={{ marginTop: 12 }}>
        <div>
          <Field situation={!final && downTxt && !(animating) ? { down: downTxt, spot: spotTxt, tag: sitTag } : null} banner={banner} ev={animating || !(need.kind === 'offense' || need.kind === 'defense') ? ev : null} losX={los} firstDownX={fd} dir={dir}
            offColor={w.schools[ev && animating ? ev.offense : g.possession].colors[0]} offColor2={w.schools[ev && animating ? ev.offense : g.possession].colors[1]}
            defColor={w.schools[ev && animating ? ev.defense : (g.possession === g.homeId ? g.awayId : g.homeId)].colors[0]} defColor2={w.schools[ev && animating ? ev.defense : (g.possession === g.homeId ? g.awayId : g.homeId)].colors[1]}
            preview={!animating && (need.kind === 'offense' || need.kind === 'defense') ? { off: offSel ?? undefined, def: defSel ?? undefined } : null}
            speed={prefs.animSpeed} reduced={prefs.reducedMotion} playKey={playKey} onDone={() => setAnimating(false)}
            names={ev ? { passer: pname(w, ev.passer), rusher: pname(w, ev.rusher), target: pname(w, ev.target), returner: pname(w, ev.returner), kicker: pname(w, ev.kicker) } : undefined}
            {...(() => { const evQ = ev && animating ? ev.quarter : g.quarter; const homeLeft = (evQ > 4 ? 1 : evQ % 2 === 1 ? 1 : -1) === 1; const L = homeLeft ? home : away, R = homeLeft ? away : home; return { leftAbbr: L.abbr, rightAbbr: R.abbr, leftColor: L.colors[0], rightColor: R.colors[0] }; })()} />
          {ev && <div className="card" style={{ marginTop: 10 }}>
            <div className="row"><span className="playline"><Described text={ev.result} /></span><span className="grow" /><button className="small" onClick={() => { setPlayKey((k) => k + 1); setAnimating(true); }} title="Replays the recorded animation; does not re-resolve the play">Replay</button></div>
            {ev.offCall && <div className="muted" style={{ fontSize: 12 }}>Offense: {CONCEPTS[ev.offCall.concept]?.name} from {FORMATIONS[ev.offCall.formation]?.name}{ev.offCaller === 'user' ? ' (your call)' : ''} · Defense: {ev.defCall ? `${FRONTS[ev.defCall.front]?.name ?? 'Base'} ${COVERAGES[ev.defCall.coverage]?.name}, ${ev.defCall.pressure === 'none' ? 'no pressure' : ev.defCall.pressure + ' pressure'}, ${ev.defCall.emphasis} emphasis${ev.defCall.contain ? ', contain' : ''}` : '—'}{ev.defCaller === 'user' ? ' (your call)' : ''}</div>}
            {ev.factors.length > 0 && <div className="factors">Why: {ev.factors.join(' · ')}</div>}
          </div>}
        </div>
        <div>
          {recap && recap.length > 1 && !final && <div className="card recap"><div className="row"><h3 style={{ margin: 0 }}>While you were off the field</h3><span className="grow" /><button className="small" onClick={() => setRecap(null)}>Got it</button></div>
            <ol className="drive-plays">{recap.filter((e) => e.kind !== 'timeout').map((e) => <li key={e.n}><span className="muted">{w.schools[e.offense]?.abbr} {e.down ? `${ord(e.down)} & ${e.distance}` : ''}</span><span><Described text={e.result} /></span></li>)}</ol></div>}
          {final ? <div className="card finalcard"><span className="eyebrow">Final{g.quarter > 4 ? ` · ${g.quarter - 4}OT` : ''}</span><h3 style={{ fontSize: 28 }}>{g.score.home === g.score.away ? 'Tie' : `${w.schools[g.score.home > g.score.away ? g.homeId : g.awayId].name} wins`} {Math.max(g.score.home, g.score.away)}-{Math.min(g.score.home, g.score.away)}</h3>
            <p className="muted" style={{ fontSize: 13 }}>The full game report (player stats, drives, efficiency) is below.</p>
            <PressConference />
            <button className="primary" onClick={() => { const r = finishUserGame(w); toast(r.msg, r.ok); save('auto'); bump(); }}>Record result & continue</button></div>
            : g.watchMode ? <div className="card watchcard"><span className="live-dot">WATCHING</span><h3 style={{ marginTop: 8 }}>Your staff has the call</h3>
              <p className="muted" style={{ fontSize: 13 }}>Every snap plays out on the field. Take the headset back whenever you want.</p>
              <div className="row"><button className="primary" onClick={() => { const r = takeControl(w); toast(r.msg, r.ok); bump(); }}>Take control</button>
                <SpeedPicker /></div></div>
            : <>{reviewOpen && rv && <ReviewCard />}<CallPanel /></>}
          <div className="card" style={{ marginTop: 10 }}>
            <h3>Simulation</h3>
            <label className="row" style={{ fontSize: 13 }}><input type="checkbox" checked={autoOpp} onChange={(e) => setAutoOpp(e.target.checked)} /> Auto-run plays I don't control (return control when my unit is up)</label>
            <div className="row" style={{ marginTop: 6, fontSize: 13 }}><span>When the other unit is on the field:</span><div className="seg"><button className={oppMode === 'watch' ? 'on' : ''} onClick={() => setOppMode('watch')}>Watch each play</button><button className={oppMode === 'skip' ? 'on' : ''} onClick={() => setOppMode('skip')}>Skip ahead + recap</button></div><SpeedPicker /></div>
            <div className="row" style={{ marginTop: 6 }}>
              <button className="small" disabled={final} onClick={() => auto('snap')}>Next play (AI)</button>
              <button className="small" disabled={final} onClick={() => auto('my-unit')} title="The staff calls everything until your unit is back on the field">To my next snap</button>
              <button className="small" disabled={final} onClick={() => auto('possession')}>Sim possession</button>
              <button className="small" disabled={final} onClick={() => auto('quarter')}>End of quarter</button>
              <button className="small" disabled={final} onClick={() => auto('half')}>{g.quarter <= 2 ? 'To halftime' : 'End of regulation'}</button>
              <button className="small" disabled={final || g.quarter > 4} onClick={() => auto('two-min')}>To the 2:00 mark</button>
              <button className="small" disabled={final} onClick={() => auto('game')}>Sim to end</button>
              <button className="small" onClick={() => save('manual', 'Midgame save')}>Save midgame</button>
            </div>
            <div className="row qplan" style={{ marginTop: 8, fontSize: 13 }}><span>I call:</span>{[1, 2, 3, 4, 5].map((q) => { const on = !g.userQuarters || g.userQuarters.includes(q); return <button key={q} className={`small ${on ? 'primary' : ''}`} disabled={final || g.watchMode} onClick={() => { const cur = g.userQuarters ?? [1, 2, 3, 4, 5]; const r = setQuarterPlan(w, on ? cur.filter((x) => x !== q) : [...cur, q]); toast(r.msg, r.ok); bump(); }}>{q === 5 ? 'OT' : `Q${q}`}</button>; })}
              <span className="muted" style={{ fontSize: 12 }}>Quarters you switch off are called by your staff, then the headset comes back.</span></div>
            <p className="muted" style={{ fontSize: 12 }}>Simulated snaps use the same engine; your units are delegated to AI staff for those snaps.</p>
          </div>
          <GameplanCard />
          <CrowdLive />
          <Booth />
          <Subs />
          <LiveLeaders />
          <StoryChips playerIds={Object.keys(g.stats)} schoolIds={[g.homeId, g.awayId]} />
          {g.halftimeDone === false && g.quarter === 3 && g.clock === 900 && <Halftime />}
          {(() => { const opp = g.userTeam === g.homeId ? g.awayId : g.homeId; const op = g.stPlan?.[opp]; if (!op) return null;
            const kr = { return: 'returns kicks', safe: 'plays kick returns safe' }[op.kr], pr = { return: 'returns punts', fair: 'fair-catches punts', block: 'rushes punts for blocks' }[op.pr];
            return <div className="card" style={{ marginTop: 10, fontSize: 13 }}><h3>Scouting: {w.schools[opp].abbr} special teams</h3>{op.kick === 'squib' ? 'Squib kicks' : 'Deep kickoffs'} · {ST_LABEL[op.punt].split(' (')[0].toLowerCase()} punts · {kr} · {pr}.
              {op.pr === 'block' && <div className="muted" style={{ fontSize: 12 }}>A fake punt is more likely to work against this rush.</div>}</div>; })()}
          {g.userControls!.special && <div style={{ marginTop: 10 }}><STPlanCard /></div>}
        </div>
      </div>
      {final && <h2 className="report-h">Game report</h2>}
      <div className="gamegrid" style={{ marginTop: 12 }}>
        <GameStatsTabs key={final ? 'final' : 'live'} events={g.events} stats={g.stats} homeId={g.homeId} awayId={g.awayId} team={g.team} live={!final} initial={final ? 'eff' : 'drives'} />
        <div className="card"><h3>Play-by-play</h3><div className="pbp">{[...g.events].reverse().slice(0, 80).map((e) => <div key={e.n}><span className="muted">{qLabel(e.quarter)} {e.quarter <= 4 ? clockStr(e.clockBefore) : ''} {w.schools[e.offense]?.abbr}</span> <Described text={e.result} />{e.factors.length ? <div className="factors">{e.factors.join(' · ')}</div> : null}</div>)}</div></div>
      </div>
    </div>
  );

  function CallPanel() {
    if (need.kind === 'auto') return <div className="card"><h3>Waiting</h3><p className="muted">{autoOpp ? 'Staff is running this snap…' : 'This snap belongs to the AI staff. Use "Next play" or a sim option.'}</p><button className="small" onClick={() => auto('snap')}>Run it</button></div>;
    if (need.kind === 'mgmt-pat') return <div className="card decision"><h3>Try after touchdown</h3><div className="row"><button className="primary" onClick={() => snap({ mgmt: { pat: 'kick' } })}>Kick extra point</button><button onClick={() => snap({ mgmt: { pat: 'two' } })}>Go for two</button></div></div>;
    if (need.kind === 'special-kickoff') {
      const margin = (user === g.homeId ? g.score.away - g.score.home : g.score.home - g.score.away);
      const obvious = g.quarter >= 4 && g.clock < 300 && margin > 0 && margin <= 16;
      return <div className="card decision"><h3>Kickoff</h3><p className="muted" style={{ fontSize: 13 }}>Special teams call. {g.safetyKick ? 'Free kick after a safety (from the 20).' : ''}</p>
        <div className="row"><button className="primary" onClick={() => snap({ mgmt: { kick: 'deep' } })}>Kick it deep</button><button onClick={() => snap({ mgmt: { kick: 'squib' } })}>Squib it</button>
          {need.onsideAllowed && <button onClick={() => snap({ mgmt: { kick: 'onside' } })}>{obvious ? 'Onside (expected)' : 'Surprise onside'}</button>}</div>
        <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>{need.onsideAllowed ? (obvious ? 'They will expect an onside kick here: ~13% recovery.' : 'A surprise onside recovers far more often (~40%) but gives them a short field if it fails.') : 'Onside kicks are the head coach\'s decision.'}</p></div>;
    }
    if (need.kind === 'mgmt-fourth') {
      const fgDist = 117 - g.ballOn;
      const style: PuntType = (w.user.stPlan?.punt ?? 'normal');
      return <div className="card decision"><h3>4th & {g.distance} at the {g.ballOn >= 50 ? `opp ${100 - g.ballOn}` : `own ${g.ballOn}`}</h3><p className="muted" style={{ fontSize: 13 }}>Head coach decision. FG would be {fgDist} yards.</p>
        <div className="row"><button onClick={() => snap({ mgmt: { fourth: 'punt', punt: style } })} disabled={g.ot.period > 0}>Punt ({ST_LABEL[style].split(' ')[0].toLowerCase()})</button>
          <button onClick={() => snap({ mgmt: { fourth: 'fg' } })}>Field goal</button>
          <button className="primary" onClick={() => { const off = { concept: conceptFor(userCtx.offScheme, g.distance <= 2 ? 'inside_run' : 'quick_pass', (a) => a[0]), formation: 'gun11', tempo } as OffCall; off.formation = formationFor(userCtx.offScheme, off.concept, (a) => a[0]); snap({ mgmt: { fourth: 'go' }, off: w.live!.userControls!.offense ? off : undefined }); }}>Go for it</button></div>
        <div className="row" style={{ marginTop: 6, fontSize: 12 }}><span className="muted">Punt style:</span>{(['normal', 'directional', 'rugby'] as const).filter((x) => x !== style).map((x) => <button key={x} className="small" disabled={g.ot.period > 0} onClick={() => snap({ mgmt: { fourth: 'punt', punt: x } })} title={ST_HELP[x]}>{ST_LABEL[x]}</button>)}</div>
        <div className="row" style={{ marginTop: 6, fontSize: 12 }}><span className="muted">Trick:</span><button className="small" disabled={g.ot.period > 0} onClick={() => snap({ mgmt: { fourth: 'punt', fake: true } })}>Fake punt</button><button className="small" onClick={() => snap({ mgmt: { fourth: 'fg', fake: true } })}>Fake field goal</button>
          <span className="muted">Best on short yardage when they don't expect it.</span></div></div>;
    }
    if (need.kind === 'final') return null;
    const isOff = need.kind === 'offense';
    const coordRecommend = need.fourth && !g.userControls!.gameMgmt;
    if (need.kind !== 'offense' && need.kind !== 'defense') return null;
    return (
      <div className="card decision">
        <SituationHeader isOff={isOff} />
        <h3>{isOff ? 'Offensive call' : 'Defensive call'} {need.fourth ? '(4th down)' : ''}</h3>
        {read && <div className="warnbox" style={{ marginBottom: 8 }}><b>Pre-snap read:</b> {read.look.join(' · ')}<div className="muted" style={{ marginTop: 4 }}>Staff suggestion: {read.recommendation}</div></div>}
        {isOff ? <>
          <div className="row" style={{ marginBottom: 6, fontSize: 13 }}>Tempo: {(['normal', 'hurry', 'milk'] as const).map((t) => <button key={t} className={`small ${tempo === t ? 'primary' : ''}`} onClick={() => setTempo(t)}>{t}</button>)}
            {g.clock < 40 && <button className="small" onClick={() => snap({ off: { concept: 'slant_flat', formation: 'gun11', tempo: 'hurry', special: 'spike' } })}>Spike</button>}
            <button className="small" onClick={() => snap({ off: { concept: 'inside_zone', formation: 'single12', tempo: 'milk', special: 'kneel' } })}>Kneel</button></div>
          {prefs.detail === 'basic' ? <div className="callgrid">{BASIC_OFF.map((b) => { const avail = scheme.concepts.some((c) => CONCEPTS[c].cat === b.cat); return <button key={b.cat} className={offSel && CONCEPTS[offSel.concept].cat === b.cat ? 'sel' : read?.recommendation.startsWith(b.cat.replace('_', ' ')) ? 'rec' : ''} onClick={() => pickOffCat(b.cat)}><b>{b.name}</b><span>{avail ? b.desc : 'Not in playbook (unfamiliar)'}</span></button>; })}</div>
            : <AdvancedOff />}
          {prefs.detail === 'basic' && offSel && <PlayList cat={CONCEPTS[offSel.concept].cat} />}
          {favorites.length > 0 && <div className="row" style={{ marginTop: 6, fontSize: 12 }}>★ {favorites.map((f) => <button key={f} className="small" onClick={() => setOffSel({ concept: f, formation: formationFor(userCtx.offScheme, f, (a) => a[0]), tempo })}>{CONCEPTS[f].name}</button>)}</div>}
          {offSel && <div className="row" style={{ marginTop: 8 }}><span style={{ fontSize: 13 }}>Selected: <b>{CONCEPTS[offSel.concept].name}</b> from {FORMATIONS[offSel.formation].name}</span>
            <button className="small ghost" onClick={() => { const f = favorites.includes(offSel.concept) ? favorites.filter((x) => x !== offSel.concept) : [...favorites, offSel.concept].slice(-8); setFavorites(f); ls.set('sideline-favs', JSON.stringify(f)); }}>{favorites.includes(offSel.concept) ? '★ unfavorite' : '☆ favorite'}</button></div>}
          {coordRecommend && <div className="row" style={{ marginTop: 6, fontSize: 12 }}>Recommend to HC: {(['go', 'punt', 'fg'] as const).map((x) => <button key={x} className="small" onClick={() => snap({ off: offSel ?? undefined, recommendFourth: x })}>{x}</button>)}</div>}
          <button className="primary" style={{ marginTop: 10, width: '100%' }} disabled={!offSel} onClick={() => snap({ off: { ...offSel!, tempo } })}>Snap it</button>
        </> : <>
          {prefs.detail === 'basic' ? <div className="callgrid">{DEF_PRESETS.map((p) => <button key={p.id} className={defSel && JSON.stringify(defSel) === JSON.stringify(p.call) ? 'sel' : read?.recommendation.startsWith(p.id) ? 'rec' : ''} onClick={() => setDefSel(p.call)}><b>{p.name}</b><span>{p.desc}</span></button>)}</div> : <AdvancedDef />}
          <button className="primary" style={{ marginTop: 10, width: '100%' }} disabled={!defSel} onClick={() => snap({ def: defSel! })}>Set the defense</button>
        </>}
      </div>
    );
  }
  function ReviewCard() {
    const r = rv!; const e = r.ev;
    const preview = r.canDecline ? declinePreview(w) : null;
    const mine = e.review && e.review.benefits === user;
    return <div className="card reviewcard">
      <span className="eyebrow">{r.canDecline ? 'Penalty' : 'Close call'}</span>
      {r.canDecline && e.penalty && <><h3 style={{ margin: '4px 0' }}>{e.penalty.name} on {w.schools[e.penalty.on].abbr}</h3>
        <p style={{ fontSize: 13, margin: '4px 0' }}><b>Accept:</b> {e.penalty.yards > 0 ? `${e.penalty.yards} yards` : `${-e.penalty.yards} yards back`} — the play is wiped out.</p>
        {preview && <p style={{ fontSize: 13, margin: '4px 0' }}><b>Decline:</b> <Described text={preview} /></p>}
        <div className="row"><button className="primary small" onClick={() => setLetGo(e.n)}>Accept the penalty</button><button className="small" onClick={() => { const res = declinePenalty(w); toast(res.msg, res.ok); setLetGo(-1); play(res.event); }}>Decline</button></div></>}
      {mine && e.review && <div style={{ marginTop: r.canDecline ? 10 : 0 }}><h3 style={{ margin: '4px 0' }}>{e.review.label}</h3>
        <p className="muted" style={{ fontSize: 13, margin: '4px 0' }}>Replay angle from the booth: <i>{e.review.hint}</i></p>
        {r.canChallenge ? <div className="row"><button className="primary small" onClick={() => { const res = challengePlay(w); toast(res.msg, res.ok); setLetGo(e.n); play(res.event ?? null); }}>{g.userControls!.gameMgmt ? 'Throw the challenge flag' : 'Ask the head coach to challenge'}</button><button className="small" onClick={() => setLetGo(e.n)}>Let it go</button>
          <span className="muted" style={{ fontSize: 12 }}>{(g.challenges ?? { home: 1, away: 1 })[user === g.homeId ? 'home' : 'away']} challenge left · losing costs a timeout</span></div>
          : <p className="muted" style={{ fontSize: 12 }}>{r.why} <button className="small" onClick={() => setLetGo(e.n)}>OK</button></p>}</div>}
    </div>;
  }
  function PlayList({ cat }: { cat: OffCategory }) {
    const list = Object.values(CONCEPTS).filter((c) => c.cat === cat).sort((a, b) => +scheme.concepts.includes(b.id) - +scheme.concepts.includes(a.id));
    return <div className="playlist"><span className="eyebrow">{BASIC_OFF.find((b) => b.cat === cat)?.name} plays</span>
      <div className="playlist-row">{list.map((c) => { const inst = scheme.concepts.includes(c.id); const form = offSel?.concept === c.id ? offSel.formation : formationFor(userCtx.offScheme, c.id, (a) => a[0]);
        return <button key={c.id} className={`playchip ${offSel?.concept === c.id ? 'sel' : ''} ${inst ? '' : 'unfam'}`} onClick={() => setOffSel({ concept: c.id, formation: form, tempo })}><b>{c.name}</b><small>{FORMATIONS[form]?.name}{inst ? '' : ' · not installed'}</small></button>; })}</div>
      {offSel && CONCEPTS[offSel.concept].cat === cat && CONCEPTS[offSel.concept].formations.length > 1 && <div className="row" style={{ fontSize: 12, marginTop: 4 }}>Formation: {CONCEPTS[offSel.concept].formations.map((f) => <button key={f} className={`small ${offSel.formation === f ? 'primary' : ''}`} onClick={() => setOffSel({ ...offSel, formation: f })}>{FORMATIONS[f]?.name ?? f}{scheme.formations.includes(f) ? '' : '*'}</button>)}</div>}
    </div>;
  }
  function SituationHeader({ isOff }: { isOff: boolean }) {
    const myScore = user === g.homeId ? g.score.home : g.score.away, opScore = user === g.homeId ? g.score.away : g.score.home;
    const margin = myScore - opScore;
    const cur = drive.length && g.events[g.events.length - 1]?.offense === g.possession ? drive : [];
    const dPlays = (() => { const out: PlayEvent[] = []; for (let i = g.events.length - 1; i >= 0; i--) { const e = g.events[i]; if (e.offense !== g.possession || e.kind === 'kickoff' || e.kind === 'end' || e.score) break; if (['run', 'pass', 'sack', 'scramble', 'penalty'].includes(e.kind)) out.unshift(e); } return out; })();
    void cur;
    const yds = dPlays.reduce((a, e) => a + (e.yards ?? 0), 0);
    const toGo = Math.min(100, g.ballOn + g.distance);
    return <div className="sit-head">
      <div className="sit-big"><b>{downTxt}</b><span>{spotTxt}</span></div>
      <div className="sit-meta"><span>{qLabel(g.quarter)} {g.quarter <= 4 ? clockStr(g.clock) : ''}</span><span className={margin > 0 ? 'good' : margin < 0 ? 'bad' : ''}>{margin === 0 ? 'Tied' : margin > 0 ? `Up ${margin}` : `Down ${-margin}`}</span>
        <span>{isOff ? 'Your ball' : `${offAbbr} ball`} · drive {dPlays.length} plays, {yds} yds</span>{sitTag && <em>{sitTag}</em>}</div>
      <div className="sit-track" title="Ball and line to gain">
        <i className="rz" /><i className="ball" style={{ left: `${g.ballOn}%` }} /><i className="ltg" style={{ left: `${toGo}%` }} /><span className="own">{offAbbr} goal</span><span className="opp">{defAbbr} goal</span>
      </div>
    </div>;
  }
  function AdvancedOff() {
    const [form, setForm] = useState(offSel?.formation ?? scheme.formations[0]);
    return <div>
      <div className="row" style={{ fontSize: 13 }}>Formation: <select value={form} onChange={(e) => setForm(e.target.value)}>{Object.values(FORMATIONS).map((f) => <option key={f.id} value={f.id}>{f.name}{scheme.formations.includes(f.id) ? '' : ' (not in scheme)'}</option>)}</select></div>
      <div className="callgrid" style={{ marginTop: 6 }}>{Object.values(CONCEPTS).filter((c) => c.formations.includes(form)).map((c) => <button key={c.id} className={offSel?.concept === c.id ? 'sel' : ''} onClick={() => setOffSel({ concept: c.id, formation: form, tempo })}><b>{c.name}</b><span>{c.cat.replace('_', ' ')}{scheme.concepts.includes(c.id) ? '' : ' · not installed'}</span></button>)}</div>
    </div>;
  }
  function AdvancedDef() {
    const [d, setD] = useState<DefCall>(defSel ?? { front: 'base', coverage: defScheme.coverages[0], pressure: 'none', emphasis: 'balanced', contain: false });
    const upd = (p: Partial<DefCall>) => { const n = { ...d, ...p }; setD(n); setDefSel(n); };
    return <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
      <label>Front <select value={d.front} onChange={(e) => upd({ front: e.target.value })}><option value="base">Base ({defScheme.fronts[0]})</option>{Object.entries(FRONTS).map(([k, f]) => <option key={k} value={k}>{f.name}{defScheme.fronts.includes(k) ? '' : ' (not in scheme)'}</option>)}</select></label>
      <label>Coverage <select value={d.coverage} onChange={(e) => upd({ coverage: e.target.value })}>{Object.entries(COVERAGES).map(([k, c]) => <option key={k} value={k}>{c.name}</option>)}</select></label>
      <label>Pressure <select value={d.pressure} onChange={(e) => upd({ pressure: e.target.value as DefCall['pressure'] })}><option value="none">None (4-man rush)</option><option value="lb">LB blitz</option><option value="db">DB blitz</option><option value="zero">Zero blitz</option></select></label>
      <label>Emphasis <select value={d.emphasis} onChange={(e) => upd({ emphasis: e.target.value as DefCall['emphasis'] })}><option value="run">Run</option><option value="balanced">Balanced</option><option value="pass">Pass</option></select></label>
      <label><input type="checkbox" checked={d.contain} onChange={(e) => upd({ contain: e.target.checked })} /> Edge contain</label>
    </div>;
  }
  function Halftime() {
    const rot = userCtx.rotation.DL ?? 0.4;
    return <div className="card" style={{ marginTop: 10 }}><h3>Halftime adjustments</h3>
      <SpeechPicker when="halftime" />
      <p className="muted" style={{ fontSize: 13 }}>Fatigue: your offense {Math.round(g.fatigue[`${user}:off`] ?? 0)}, defense {Math.round(g.fatigue[`${user}:def`] ?? 0)} (halftime recovery applied).</p>
      {g.userControls!.defense && <div className="slider"><span>DL rotation</span><input type="range" min={0} max={100} value={rot * 100} onChange={(e) => { userCtx.rotation.DL = +e.target.value / 100; setRotation(w, 'DL', +e.target.value / 100); bump(); }} /><span>{Math.round(rot * 100)}%</span></div>}
      <button className="small" onClick={() => { g.halftimeDone = true; bump(); }}>Done</button></div>;
  }
  function TeamStatsLive() {
    const rows = [['Total yards', 'yds'], ['Passing', 'passYds'], ['Rushing', 'rushYds'], ['First downs', 'firstDowns'], ['Turnovers', 'turnovers'], ['Sacks (by defense)', 'sacks'], ['Penalties', 'penalties']] as const;
    return <div className="card" style={{ marginTop: 12 }}><h3>Team stats</h3><table><thead><tr><th></th><th className="num">{away.abbr}</th><th className="num">{home.abbr}</th></tr></thead><tbody>
      {rows.map(([l, k]) => <tr key={k}><td>{l}</td><td className="num">{g.team.away[k]}</td><td className="num">{g.team.home[k]}</td></tr>)}
      <tr><td>3rd down</td><td className="num">{g.team.away.thirdConv}/{g.team.away.thirdAtt}</td><td className="num">{g.team.home.thirdConv}/{g.team.home.thirdAtt}</td></tr>
    </tbody></table></div>;
  }
  /** Your team's top performers so far, updating every snap. */
  function LiveLeaders() {
    const mine = Object.entries(g.stats).filter(([id]) => w.players[id]?.schoolId === user);
    const top = (k: 'passYds' | 'rushYds' | 'recYds' | 'tkl') => mine.filter(([, s]) => (s[k] ?? 0) > 0).sort((a, b) => (b[1][k] ?? 0) - (a[1][k] ?? 0))[0];
    const line = (k: 'passYds' | 'rushYds' | 'recYds' | 'tkl', label: string, f: (s: any) => string) => { const t = top(k); if (!t) return null; const p = w.players[t[0]];
      return <div className="ll-row" key={k}><span className="eyebrow">{label}</span><button className="link pname" onClick={() => openPlayer(p.id)}>{p.first} {p.last}</button><span>{f(t[1])}</span></div>; };
    if (!mine.length) return null;
    return <div className="card liveleaders"><h3>Your leaders tonight</h3>
      {line('passYds', 'Passing', (s) => `${s.passCmp ?? 0}/${s.passAtt ?? 0}, ${s.passYds} yds, ${s.passTd ?? 0} TD${s.passInt ? `, ${s.passInt} INT` : ''}`)}
      {line('rushYds', 'Rushing', (s) => `${s.rushAtt ?? 0} car, ${s.rushYds} yds${s.rushTd ? `, ${s.rushTd} TD` : ''}`)}
      {line('recYds', 'Receiving', (s) => `${s.rec ?? 0} rec, ${s.recYds} yds${s.recTd ? `, ${s.recTd} TD` : ''}`)}
      {line('tkl', 'Defense', (s) => `${s.tkl} tkl${s.sacks ? `, ${s.sacks} sack` : ''}${s.ints ? `, ${s.ints} INT` : ''}`)}</div>;
  }
  void offCtx; void defCtx; void rankOf; void r; void PlayerLink; void Table; void drive; void TeamStatsLive;
}

export function BoxView({ boxId }: { boxId: string }) {
  const { w } = useW();
  const b = w.boxes[boxId];
  if (!b) return <p className="muted">Box score unavailable.</p>;
  const qs = Math.max(b.quarters.home.length, 4);
  const leaders = (k: 'passYds' | 'rushYds' | 'recYds' | 'tkl') => Object.entries(b.players).filter(([, s]) => (s[k] ?? 0) > 0).sort((a, c) => (c[1][k] ?? 0) - (a[1][k] ?? 0)).slice(0, 2);
  return <div>
    <table><thead><tr><th>Team</th>{Array.from({ length: qs }, (_, i) => <th key={i} className="num">{i < 4 ? i + 1 : 'OT'}</th>)}<th className="num">T</th></tr></thead><tbody>
      {(['away', 'home'] as const).map((s) => <tr key={s}><td><SchoolLink id={s === 'home' ? b.homeId : b.awayId} /></td>{Array.from({ length: qs }, (_, i) => <td key={i} className="num">{b.quarters[s][i] ?? 0}</td>)}<td className="num"><b>{b[s]}</b></td></tr>)}
    </tbody></table>
    <div style={{ fontSize: 12, marginTop: 6 }}>{(['passYds', 'rushYds', 'recYds', 'tkl'] as const).map((k) => <div key={k}><span className="muted">{k === 'passYds' ? 'Passing' : k === 'rushYds' ? 'Rushing' : k === 'recYds' ? 'Receiving' : 'Tackles'}:</span> {leaders(k).map(([id, s]) => <span key={id}><PlayerLink id={id} /> {s[k]} </span>)}</div>)}</div>
  </div>;
}

/** Animation speed, shared with Saves & Settings. */
export function SpeedPicker() {
  const { prefs, setPrefs } = useW();
  return <div className="seg" role="group" aria-label="Speed">{[1, 2, 4].map((x) => <button key={x} className={prefs.animSpeed === x ? 'on' : ''} onClick={() => setPrefs({ ...prefs, animSpeed: x })}>{x}×</button>)}</div>;
}

/** Start or bench players for the rest of the game. */
function Subs() {
  const { w, bump, toast, openPlayer } = useW();
  const g = w.live!;
  const [pos, setPos] = useState<Pos>('QB');
  const [open, setOpen] = useState(false);
  if (!g.userTeam) return null;
  const ctx = g.userTeam === g.homeId ? g.ctx.home : g.ctx.away;
  const list: string[] = ctx.depth[pos] ?? [];
  const n = ({ QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 } as Record<Pos, number>)[pos];
  const line = (id: string) => { const st = g.stats[id] ?? {}; const parts = [st.passAtt ? `${st.passCmp}/${st.passAtt} ${st.passYds} yds` : '', st.rushAtt ? `${st.rushAtt}-${st.rushYds} rush` : '', st.rec ? `${st.rec}-${st.recYds} rec` : '', st.tkl ? `${st.tkl} tkl` : '', st.sacks ? `${st.sacks} sk` : ''].filter(Boolean); return parts.join(' · '); };
  return <div className="card" style={{ marginTop: 10 }}>
    <div className="row"><h3 style={{ margin: 0 }}>Substitutions</h3><span className="muted" style={{ fontSize: 12 }}>For this game only; the depth chart is unchanged.</span><span className="grow" /><button className="small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button></div>
    {open && <>
      <div className="tabs" style={{ marginTop: 6 }}>{(['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'] as Pos[]).map((p) => <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>{p}</button>)}</div>
      <table><tbody>{list.slice(0, n + 4).map((id, i) => { const p = w.players[id]; if (!p) return null; return <tr key={id}><td>{i < n ? <span className="pill good">On field</span> : <span className="pill">Bench</span>}</td>
        <td><button className="link" onClick={() => openPlayer(id)}>{p.first} {p.last}</button></td><td className="muted" style={{ fontSize: 12 }}>{line(id)}</td>
        <td>{i >= n ? <button className="small" onClick={() => { const r = liveSub(w, pos, id, 'start'); toast(r.msg, r.ok); bump(); }}>Put in</button> : <button className="small" onClick={() => { const r = liveSub(w, pos, id, 'bench'); toast(r.msg, r.ok); bump(); }}>Bench</button>}</td></tr>; })}</tbody></table>
    </>}
  </div>;
}
