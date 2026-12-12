import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

class Boundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: String((e as Error)?.message ?? e) }; }
  render() { return this.state.err ? <div className="card warnbox" style={{ marginTop: 16 }}><b>This screen hit an error and was stopped.</b> Your career data is safe; pick another screen or reload.<div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{this.state.err}</div></div> : this.props.children; }
}
import { WorldCtx, ls, type Screen, type Prefs } from './state';
import type { WorldState } from '../sim/types';
import { advanceDay, userGameToday, rulesetFor, teamRecord, rankOf } from '../sim/season';
import { userCoach, userSchool } from '../sim/world';
import { saveWorld, listSaves, loadWorld } from '../store/db';
import { pendingDecisions } from '../sim/decisions';
import { dateLabel } from '../data/ruleset2026';
import { Logo, Modal, PlayerProfile, SchoolProfile, CoachProfile, isLight } from './components/common';
import { Icon } from './components/art';
import { NewCareer } from './screens/NewCareer';
import { GameDay } from './screens/GameDay';
import { Home } from './screens/Home';
import { CalendarScreen } from './screens/Calendar';
import { Roster } from './screens/Roster';
import { PracticeScreen } from './screens/Practice';
import { SchemeScreen } from './screens/Scheme';
import { Recruiting } from './screens/Recruiting';
import { PortalScreen } from './screens/Portal';
import { CareerScreen } from './screens/Career';
import { FinanceScreen } from './screens/Finances';
import { WorldScreen } from './screens/World';
import { PlayoffScreen } from './screens/Playoff';
import { CeremonyOverlay } from './components/honors';
import { unseenCeremonies } from '../sim/honors';
import type { Ceremony } from '../sim/types';
import { SavesScreen } from './screens/Saves';
import { NilScreen } from './screens/Nil';
import { Spectator } from './components/Watch';
import { SportApp } from '../sports/ui/SportApp';
import type { SportWorld } from '../sports/types';

const NAV: { s: Screen; label: string; key: string }[] = [ // icon names match the screen ids
  { s: 'home', label: 'Home & Inbox', key: '1' }, { s: 'calendar', label: 'Calendar', key: '2' }, { s: 'game', label: 'Game Day', key: '3' },
  { s: 'roster', label: 'Roster & Depth', key: '4' }, { s: 'practice', label: 'Practice', key: '5' }, { s: 'scheme', label: 'Scheme & Playbook', key: '6' },
  { s: 'recruiting', label: 'Recruiting', key: '7' }, { s: 'portal', label: 'Portal & Retention', key: '8' }, { s: 'career', label: 'Staff & Career', key: '9' },
  { s: 'nil', label: 'NIL', key: 'n' }, { s: 'finances', label: 'Finances', key: '0' }, { s: 'world', label: 'National World', key: 'w' }, { s: 'playoff', label: 'CFP & Awards', key: 'p' }, { s: 'saves', label: 'Saves & Settings', key: 's' },
];

export function App() {
  const [w, setW] = useState<WorldState | null>(null);
  const [saveId, setSaveId] = useState<string>('');
  const [tick, setTick] = useState(0);
  const [screen, setScreen] = useState<Screen>('home');
  const [arg, setArg] = useState<string | undefined>();
  const [toastMsg, setToast] = useState<{ m: string; ok: boolean } | null>(null);
  const [modal, setModal] = useState<{ kind: 'player' | 'school' | 'coach'; id: string } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [spect, setSpect] = useState<string | null>(null);
  const [ceremony, setCeremony] = useState<Ceremony | null>(null);
  const [confirm, setConfirm] = useState<{ items: string[]; run: () => void } | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(() => ({ animSpeed: 1, reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, detail: 'basic', ...JSON.parse(ls.get('sideline-prefs') ?? '{}') }));
  const setPrefs = (p: Prefs) => { setPrefsState(p); ls.set('sideline-prefs', JSON.stringify(p)); };
  const bump = useCallback(() => setTick((t) => t + 1), []);
  const toast = useCallback((m: string, ok = true) => { setToast({ m, ok }); setTimeout(() => setToast(null), 4200); }, []);
  const stopRef = useRef(false);
  const saveWarned = useRef(false);

  useEffect(() => { listSaves().then((s) => { const want = ls.get('sideline-load'); ls.del('sideline-load'); const last = (want && s.find((x) => x.id === want)) || s.find((x) => x.kind === 'auto'); if (last && !w) loadWorld(last.id).then((lw) => { setW(lw); setSaveId(last.id.split(':')[0]); }).catch(() => {}); }).catch(() => {}); }, []);

  const save = useCallback(async (kind: 'auto' | 'manual', name?: string) => {
    if (!w) return;
    const sid = userSchool(w), c = userCoach(w);
    const id = kind === 'auto' ? `${saveId}:auto` : `${saveId}:${Date.now()}`;
    try {
      await saveWorld(w, id, name ?? `${c.first} ${c.last} — ${w.season}`, kind, sid ? w.schools[sid].name : 'Unemployed', c.job?.role ?? '—');
      if (kind === 'manual') toast('Saved.');
    } catch (e) {
      if (kind === 'manual' || !saveWarned.current) toast(`Saving is unavailable in this browser (${String((e as Error)?.message ?? e).slice(0, 80)}). Your career continues in memory.`, false);
      saveWarned.current = true;
    }
  }, [w, saveId, toast]);
  const load = useCallback(async (id: string) => {
    try { const lw = await loadWorld(id); setW(lw); setSaveId(id.split(':')[0]); setScreen('home'); setArg(undefined); toast('Loaded.'); }
    catch (e) { toast(`Could not load: ${String((e as Error)?.message ?? e)}`, false); }
  }, [toast]);

  if (!w) return <NewCareer onStart={(nw0, id) => { const nw = nw0 as WorldState; setW(nw); setSaveId(id); setScreen('home'); if ((nw as any).kind === 'sport') return; setTimeout(() => saveWorld(nw, `${id}:auto`, `${userCoach(nw).first} ${userCoach(nw).last}`, 'auto', nw.schools[userSchool(nw)!]?.name ?? '', userCoach(nw).job?.role ?? '').catch(() => {}), 50); }} onLoad={(lw, id) => { setW(lw); setSaveId(id); }} />;

  if ((w as any).kind === 'sport') return <SportApp key={saveId} world={w as unknown as SportWorld} saveId={saveId} onExit={() => setW(null)} />;
  const go = (s: Screen, a?: string) => { setScreen(s); setArg(a); setMenu(false); setModal(null); window.scrollTo(0, 0); };
  const ctx = { w, tick, bump, go, screen, arg, toast, load, openPlayer: (id: string) => setModal({ kind: 'player', id }), openSchool: (id: string) => setModal({ kind: 'school', id }), openCoach: (id: string) => setModal({ kind: 'coach', id }), save, newCareer: async () => { await save('auto'); setW(null as any); setScreen('home'); }, prefs, setPrefs, watch: (c: Ceremony) => setCeremony(c), spectate: (id: string) => setSpect(id) };
  const c = userCoach(w), sid = userSchool(w);
  const rec = sid ? teamRecord(w, sid) : null;
  const decisions = pendingDecisions(w);
  const next = decisions[0];

  /** Advance in small batches with progress feedback; stops at important events. */
  const runAdvance = async (mode: 'day' | 'decision' | 'game') => {
    const blockers = decisions.filter((d) => d.blocking);
    if (blockers.some((b) => b.screen === 'game')) { go('game'); toast(blockers[0].text, false); return; }
    stopRef.current = false;
    const maxDays = mode === 'day' ? 1 : mode === 'game' ? 120 : 45;
    const inbox0 = w.inbox.filter((m) => m.action && !m.action.resolved).length;
    const offers0 = w.user.offers.filter((o) => o.status === 'open').length;
    setBusy(0);
    let stopNote = '';
    for (let i = 0; i < maxDays; i++) {
      if (stopRef.current) break;
      const res = advanceDay(w);
      if (res.stopped.includes('Your game today has not been played.') || res.stopped.includes('A game is in progress — finish it first.')) { stopNote = 'Game day.'; break; }
      setBusy((i + 1) / maxDays);
      if (i % 3 === 2) await new Promise((r) => setTimeout(r, 0));
      if (userGameToday(w)) { stopNote = 'Game day!'; break; }
      const feat = res.stopped.find((s) => s.startsWith('Featured game'));
      if (feat) { stopNote = feat; break; }
      if (mode === 'decision') {
        const important = res.stopped.filter((s) => s !== 'Game day');
        const newAct = w.inbox.filter((m) => m.action && !m.action.resolved).length > inbox0 || w.user.offers.filter((o) => o.status === 'open').length > offers0;
        if (important.length || newAct) { stopNote = important[0] ?? 'New item requires your attention.'; break; }
      }
      if (mode === 'game' && w.user.offers.filter((o) => o.status === 'open').length > offers0) { stopNote = 'You received a job offer.'; break; }
    }
    setBusy(null);
    await save('auto');
    bump();
    if (stopNote) toast(stopNote);
    // rankings reveals and award shows play as a broadcast unless turned off in Saves & Settings
    const un = unseenCeremonies(w);
    if (un.length && prefs.autoReveals !== false) { for (const x of un.slice(0, -1)) if (x.kind === 'cfp') x.seen = true; setCeremony(unseenCeremonies(w)[0]); }
    if (userGameToday(w)) go('game');
  };
  const tryAdvance = (mode: 'day' | 'decision' | 'game') => {
    const warn = decisions.filter((d) => !d.blocking && d.screen !== 'game').map((d) => d.text);
    if (warn.length && mode !== 'day') setConfirm({ items: warn, run: () => runAdvance(mode) });
    else runAdvance(mode);
  };

  const Screen = { home: Home, calendar: CalendarScreen, game: GameDay, roster: Roster, practice: PracticeScreen, scheme: SchemeScreen, recruiting: Recruiting, portal: PortalScreen, career: CareerScreen, finances: FinanceScreen, nil: NilScreen, world: WorldScreen, playoff: PlayoffScreen, saves: SavesScreen }[screen];
  return (
    <WorldCtx.Provider value={ctx}>
      <div className="app" style={sid ? { ['--school' as any]: w.schools[sid].colors[0], ['--school2' as any]: w.schools[sid].colors[1], ['--schoolInk' as any]: isLight(w.schools[sid].colors[0]) ? '#121a16' : '#ffffff' } : undefined} onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
        if (e.altKey) { const n = NAV.find((x) => x.key === e.key); if (n) { go(n.s); e.preventDefault(); } }
      }}>
        {busy !== null && <div className="progress" aria-label="Simulating"><i style={{ width: `${busy * 100}%` }} /></div>}
        <aside className={`side ${menu ? 'open' : ''}`}>
          <div className="brand"><b>SIDELINE</b><small>College Football Career</small></div>
          <nav className="nav" aria-label="Main">{NAV.map((n) => <button key={n.s} className={screen === n.s ? 'on' : ''} onClick={() => go(n.s)} title={`Alt+${n.key}`}><Icon name={n.s} />{n.label}<span className="k">{n.key}</span></button>)}</nav>
          <p className="meta">Ruleset {w.rulesetId}<br />Data {w.dataVersion}<br />Seasons after 2026 are alternate history.</p>
        </aside>
        <main className="main">
          <div className="topbar">
            {sid ? <div className="idbadge team"><Logo id={sid} /><div><b>{w.schools[sid].name}</b><div className="sub">{c.job?.role} · {rec!.w}-{rec!.l} · #{rankOf(w, sid)} {w.schools[sid].subdivision} · {w.conferences[w.schools[sid].conference].short}</div></div></div>
              : <div className="team"><b>{c.first} {c.last}</b> <span className="pill warn">Unemployed</span></div>}
            <div className="clock">{dateLabel(w.day)}<small>{w.season} season · {w.phase}</small></div>
            <div className="grow" />
            {next && <button className="ghost" onClick={() => go(next.screen as Screen)} title="Next important decision">→ {next.text.slice(0, 60)}{next.text.length > 60 ? '…' : ''}</button>}
            <button onClick={() => tryAdvance('day')} disabled={busy !== null}>+1 day</button>
            <button onClick={() => tryAdvance('decision')} disabled={busy !== null} title="Advance until something needs your attention">Next decision ▸</button>
            <button className="go" onClick={() => tryAdvance('game')} disabled={busy !== null}>To game day ▸▸</button>
            {busy !== null && <button onClick={() => { stopRef.current = true; }}>Stop</button>}
          </div>
          <Boundary key={screen + (arg ?? '')}><div className="screen"><Screen /></div></Boundary>
        </main>
        <nav className="tabbar" aria-label="Quick">{([['home', 'Home'], ['game', 'Game'], ['roster', 'Roster'], ['recruiting', 'Recruit']] as [Screen, string][]).map(([s2, l]) => <button key={s2} className={screen === s2 && !menu ? 'on' : ''} onClick={() => go(s2)}><Icon name={s2} />{l}</button>)}
          <button className={menu ? 'on' : ''} onClick={() => { setMenu(!menu); window.scrollTo(0, 0); }}><Icon name="saves" />More</button></nav>
      </div>
      {modal && <Modal title={modal.kind === 'player' ? 'Player' : modal.kind === 'school' ? 'Program' : 'Coach'} onClose={() => setModal(null)}>
        {modal.kind === 'player' ? <PlayerProfile id={modal.id} /> : modal.kind === 'school' ? <SchoolProfile id={modal.id} /> : <CoachProfile id={modal.id} />}
      </Modal>}
      {ceremony && <CeremonyOverlay c={ceremony} onClose={() => { ceremony.seen = true; const nx = unseenCeremonies(w)[0]; setCeremony(nx && prefs.autoReveals !== false ? nx : null); bump(); }} />}
      {confirm && <Modal title="Before you advance" onClose={() => setConfirm(null)}>
        <p>These items are unresolved and could cost you an opportunity:</p><ul>{confirm.items.map((t, i) => <li key={i}>{t}</li>)}</ul>
        <div className="row"><button className="primary" onClick={() => { const r = confirm.run; setConfirm(null); r(); }}>Advance anyway</button><button onClick={() => setConfirm(null)}>Go back</button></div>
      </Modal>}
      {spect && <Spectator gameId={spect} onClose={() => { setSpect(null); save('auto'); }} />}
      {toastMsg && <div className={`toast ${toastMsg.ok ? '' : 'bad'}`} role="status">{toastMsg.m}</div>}
    </WorldCtx.Provider>
  );
  void rulesetFor;
}
