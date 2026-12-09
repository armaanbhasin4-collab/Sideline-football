// Rankings reveals, the 12-team bracket graphic, the Heisman ceremony and the awards show.
import { useEffect, useState } from 'react';
import type { Ceremony, CfpReveal, GameRef, WorldState } from '../../sim/types';
import { allRecords, rulesetFor } from '../../sim/season';
import { userSchool } from '../../sim/world';
import { dateLabel } from '../../data/ruleset2026';
import { Logo } from './common';
import { useW } from '../state';

// ---------------------------------------------------------------- helpers

export function moveOf(rv: CfpReveal, id: string) {
  if (!rv.prev) return { cls: 'same', txt: '' };
  const was = rv.prev.indexOf(id), now = rv.top25.indexOf(id);
  if (was < 0) return { cls: 'new', txt: 'NEW' };
  if (was === now) return { cls: 'same', txt: '—' };
  return was > now ? { cls: 'up', txt: `▲${was - now}` } : { cls: 'down', txt: `▼${now - was}` };
}
export function seedNote(rv: CfpReveal, id: string) {
  const s = rv.seeds.indexOf(id);
  if (s < 0) return rv.firstOut.includes(id) ? 'First four out' : '';
  const parts = [`No. ${s + 1} seed`];
  if (s < 4) parts.push('bye'); else if (s < 8) parts.push('hosts R1');
  if (rv.autoIn.includes(id)) parts.push('conf. champ bid');
  if (rv.lastIn.includes(id)) parts.push('last in');
  return parts.join(' · ');
}

// ---------------------------------------------------------------- bracket

interface Slot { id?: string; seed?: number; score?: number; label?: string; won?: boolean }
interface Match { a: Slot; b: Slot; name: string; date?: string }

function bracketModel(w: WorldState, seeds: string[], gameIds?: string[]): Match[][] {
  const r = rulesetFor(w);
  const seedOf = (id?: string) => (id ? seeds.indexOf(id) + 1 : undefined);
  const games = (gameIds ?? []).map((id) => w.games[id]).filter(Boolean) as GameRef[];
  const byRound = (rd: string) => games.filter((g) => g.round === rd);
  const slot = (id: string | undefined, g?: GameRef, label?: string): Slot => {
    if (!id) return { label };
    const sc = g?.result ? (g.homeId === id ? g.result.home : g.result.away) : undefined;
    const won = g?.result ? (g.result.home > g.result.away ? g.homeId : g.awayId) === id : undefined;
    return { id, seed: seedOf(id), score: sc, won };
  };
  const winnerOf = (g?: GameRef) => (g?.result ? (g.result.home > g.result.away ? g.homeId : g.awayId) : undefined);
  const qfNames = r.cfpSites?.qf ?? [];
  const sfNames = r.cfpSites?.sf ?? [];
  // bracket order top to bottom: QF with seed 1, seed 4, seed 2, seed 3 (semis pair 1/4 and 2/3)
  const order = [0, 3, 1, 2];
  const r1: Match[] = [], qf: Match[] = [];
  for (const i of order) {
    const hi = seeds[7 - i], lo = seeds[8 + i];
    const g1 = byRound('R1').find((g) => [hi, lo].includes(g.homeId));
    r1.push({ a: slot(hi, g1), b: slot(lo, g1), name: 'First round', date: g1 ? dateLabel(g1.day) : undefined });
    const gq = byRound('QF').find((g) => g.homeId === seeds[i] || g.awayId === seeds[i]);
    const challenger = winnerOf(g1);
    qf.push({ a: slot(seeds[i], gq), b: challenger ? slot(challenger, gq) : { label: `W ${8 - i}/${9 + i}` }, name: qfNames[i]?.name ?? 'Quarterfinal', date: qfNames[i] ? dateLabel(gq?.day ?? qfNames[i].day) : undefined });
  }
  const sfG = byRound('SF'), fG = byRound('F')[0];
  const qfWin = (k: number) => { const m = qf[k]; const g = byRound('QF').find((x) => x.homeId === m.a.id || x.awayId === m.a.id); return winnerOf(g); };
  const sf: Match[] = [0, 1].map((k) => {
    const t1 = qfWin(k * 2), t2 = qfWin(k * 2 + 1);
    const g = sfG.find((x) => [x.homeId, x.awayId].some((id) => id === t1 || id === t2));
    return { a: t1 ? slot(t1, g) : { label: `W ${qf[k * 2].name.replace(' Bowl', '')}` }, b: t2 ? slot(t2, g) : { label: `W ${qf[k * 2 + 1].name.replace(' Bowl', '')}` }, name: sfNames[k]?.name ?? 'Semifinal', date: sfNames[k] ? dateLabel(g?.day ?? sfNames[k].day) : undefined };
  });
  const s1 = winnerOf(sfG.find((x) => [x.homeId, x.awayId].includes(sf[0].a.id!) || [x.homeId, x.awayId].includes(sf[0].b.id!)));
  const s2 = winnerOf(sfG.find((x) => [x.homeId, x.awayId].includes(sf[1].a.id!) || [x.homeId, x.awayId].includes(sf[1].b.id!)));
  const fin: Match = { a: s1 ? slot(s1, fG) : { label: 'Semifinal winner' }, b: s2 ? slot(s2, fG) : { label: 'Semifinal winner' }, name: 'National Championship', date: fG ? dateLabel(fG.day) : dateLabel(r.cfp.finalDay) };
  return [r1, qf, sf, [fin]];
}

function SlotRow({ s, me }: { s: Slot; me?: string }) {
  const { w } = useW();
  if (!s.id) return <div className="bslot tbd"><span className="seed" /><span className="bname">{s.label}</span></div>;
  const sc = w.schools[s.id];
  return <div className={`bslot ${s.won ? 'won' : s.won === false ? 'lost' : ''} ${s.id === me ? 'mine' : ''}`} style={{ ['--tc' as any]: sc.colors[0] }}>
    <span className="seed">{s.seed}</span><Logo id={s.id} sm /><span className="bname">{sc.name}</span><b className="num">{s.score ?? ''}</b></div>;
}

export function Bracket({ seeds, games, animate = false }: { seeds: string[]; games?: string[]; animate?: boolean }) {
  const { w } = useW();
  const me = userSchool(w) ?? undefined;
  const cols = bracketModel(w, seeds, games);
  const titles = ['First round · campus sites', 'Quarterfinals', 'Semifinals', 'Championship'];
  const champ = cols[3][0];
  const champId = champ.a.won ? champ.a.id : champ.b.won ? champ.b.id : undefined;
  return <div className={`bracket ${animate ? 'anim' : ''}`}>
    {cols.map((col, ci) => <div key={ci} className="bcol" style={{ ['--ci' as any]: ci }}>
      <div className="btitle">{titles[ci]}</div>
      <div className="bgames">{col.map((m, mi) => <div key={mi} className="bmatch">
        <div className="bhead"><b>{m.name}</b>{m.date && <span>{m.date}</span>}</div>
        <SlotRow s={m.a} me={me} /><SlotRow s={m.b} me={me} />
      </div>)}</div>
    </div>)}
    {champId && <div className="bchamp"><span>NATIONAL CHAMPION</span><Logo id={champId} size="lg" /><b>{w.schools[champId].name}</b></div>}
  </div>;
}

// ---------------------------------------------------------------- the reveal show

export function RevealShow({ rv, instant }: { rv: CfpReveal; instant: boolean }) {
  const { w, openSchool } = useW();
  const all = allRecords(w), me = userSchool(w);
  const rec = (id: string) => rv.recs?.[id] ?? `${all[id].w}-${all[id].l}`;
  const rest = rv.top25.slice(12).map((id, i) => ({ id, rank: i + 13 })).reverse();
  const top = rv.top25.slice(0, 12).map((id, i) => ({ id, rank: i + 1 })).reverse();
  // 25..13 roll quickly, then 12..1 one at a time, then the bracket
  const d = (k: number) => (instant ? 0 : k);
  return <div className="revealshow">
    <div className="rv-band"><span className="rv-tag">{rv.final ? 'FINAL RANKINGS' : `REVEAL #${rv.n}`}</span><b>College Football Playoff Selection Committee</b><span className="muted">{dateLabel(rv.day)}</span></div>
    <div className="rv-rest">{rest.map((t, i) => { const mv = moveOf(rv, t.id); return <button key={t.id} className={`rv-row ${t.id === me ? 'mine' : ''}`} style={{ animationDelay: `${d(i * 0.12)}s` }} onClick={() => openSchool(t.id)}>
      <span className="rk">{t.rank}</span><Logo id={t.id} sm /><span className="nm">{w.schools[t.id].name}</span><span className="rec">{rec(t.id)}</span><span className={`mv ${mv.cls}`}>{mv.txt}</span></button>; })}</div>
    <div className="rv-top">{top.map((t, i) => { const sc = w.schools[t.id], mv = moveOf(rv, t.id); return <button key={t.id} className={`rv-card ${t.id === me ? 'mine' : ''}`} style={{ animationDelay: `${d(1.8 + i * 0.45)}s`, ['--tc' as any]: sc.colors[0], ['--tc2' as any]: sc.colors[1] }} onClick={() => openSchool(t.id)}>
      <span className="rk">{t.rank}</span><Logo id={t.id} size="lg" /><b>{sc.name}</b><span className="rec">{rec(t.id)} · {w.conferences[sc.conference].short}</span><span className={`mv ${mv.cls}`}>{mv.txt}</span>
      <span className="note">{seedNote(rv, t.id)}</span></button>; })}</div>
    <div className="rv-bracket" style={{ animationDelay: `${d(1.8 + 12 * 0.45 + 0.4)}s` }}>
      <h3>{rv.final ? 'The 12-team field' : 'If the season ended today'}</h3>
      <p className="muted" style={{ marginTop: -4 }}>Five highest-ranked conference champions get in; the top four seeds get byes. {rv.firstOut.length > 0 && <>First four out: {rv.firstOut.map((id) => w.schools[id].abbr).join(', ')}.</>}</p>
      <Bracket seeds={rv.seeds} games={rv.final ? w.postseason.cfp?.games : undefined} />
    </div>
  </div>;
}

// ---------------------------------------------------------------- Heisman

function Finalist({ id, schoolId, line, big, votes }: { id: string; schoolId: string; line: string; big?: boolean; votes?: { first: number; second: number; third: number; pts: number } }) {
  const { w, openPlayer } = useW();
  const p = w.players[id], sc = w.schools[schoolId];
  return <button className={`hfin ${big ? 'big' : ''}`} style={{ ['--tc' as any]: sc.colors[0], ['--tc2' as any]: sc.colors[1] }} onClick={() => openPlayer(id)}>
    <Logo id={schoolId} size={big ? 'xl' : 'lg'} />
    <div className="hname"><b>{p ? `${p.first} ${p.last}` : 'Former player'}</b><span>{p?.pos} · {sc.name}</span></div>
    <div className="hline">{line}</div>
    {votes && <div className="hvotes"><span><b>{votes.first}</b> 1st</span><span><b>{votes.second}</b> 2nd</span><span><b>{votes.third}</b> 3rd</span><span className="pts"><b>{votes.pts.toLocaleString()}</b> pts</span></div>}
  </button>;
}

export function HeismanShow({ stage, instant }: { stage: 'finalists' | 'ceremony'; instant: boolean }) {
  const { w } = useW();
  const hz = w.honors?.heisman;
  const [open, setOpen] = useState(instant && stage === 'ceremony');
  if (!hz) return <p className="muted">No Heisman voting this season.</p>;
  const fins = hz.finalists.map((id) => hz.votes.find((v) => v.id === id)!).filter(Boolean);
  const shuffled = [...fins].sort((a, b) => w.players[a.id]?.last.localeCompare(w.players[b.id]?.last ?? '') ?? 0);
  const win = hz.votes[0];
  return <div className="heisman">
    <div className="h-band"><span className="h-tro" aria-hidden>🏆</span><div><b>The {w.season} Heisman Trophy</b><span>{stage === 'finalists' ? 'Finalists invited to New York · ceremony Saturday night' : `Presented in New York · ${dateLabel(w.honors!.ceremonies.find((c) => c.kind === 'heisman')?.day ?? w.day)}`}</span></div></div>
    {stage === 'finalists' || !open ? <>
      <div className="hgrid">{shuffled.map((f) => <Finalist key={f.id} {...f} />)}</div>
      {stage === 'ceremony' && <div className="envelope"><button className="go" onClick={() => setOpen(true)}>Open the envelope</button></div>}
      {stage === 'finalists' && <p className="muted" style={{ textAlign: 'center' }}>891 ballots are in: 870 media voters, 20 former winners and one fan vote. The winner is announced Saturday.</p>}
    </> : <>
      <div className="hwinner"><div className="h-and">…and the {w.season} Heisman Trophy goes to</div><Finalist {...win} big votes={win} /></div>
      <table className="hvote-table"><thead><tr><th>Finalist</th><th>School</th><th className="num">1st</th><th className="num">2nd</th><th className="num">3rd</th><th className="num">Points</th></tr></thead><tbody>
        {hz.votes.slice(0, 10).map((v, i) => <tr key={v.id} className={i === 0 ? 'me' : ''}><td>{w.players[v.id] ? `${w.players[v.id].first} ${w.players[v.id].last}` : '—'}{hz.finalists.includes(v.id) ? ' ★' : ''}</td><td>{w.schools[v.schoolId].abbr}</td><td className="num">{v.first}</td><td className="num">{v.second}</td><td className="num">{v.third}</td><td className="num"><b>{v.pts.toLocaleString()}</b></td></tr>)}
      </tbody></table>
      <p className="muted" style={{ fontSize: 12 }}>★ finalist. Points: 3 for first place, 2 for second, 1 for third.</p>
    </>}
  </div>;
}

// ---------------------------------------------------------------- awards show

export function AwardsShow({ instant }: { instant: boolean }) {
  const { w, openPlayer, openCoach } = useW();
  const picks = w.honors?.awards ?? [];
  const me = userSchool(w);
  if (!picks.length) return <p className="muted">Awards are announced on {dateLabel(w.calendar.find((e) => e.kind === 'awards')?.day ?? w.day)}.</p>;
  return <div className="awards">
    {picks.map((a, i) => { const sc = w.schools[a.schoolId]; const nm = a.kind === 'player' ? (w.players[a.id] ? `${w.players[a.id].first} ${w.players[a.id].last}` : '—') : `${w.coaches[a.id]?.first ?? ''} ${w.coaches[a.id]?.last ?? ''}`;
      return <div key={a.award} className={`award ${a.schoolId === me ? 'mine' : ''}`} style={{ animationDelay: `${instant ? 0 : i * 0.18}s`, ['--tc' as any]: sc.colors[0] }}>
        <div className="aw-name"><b>{a.award}</b><span>{a.desc}{a.sub === 'FCS' ? ' · FCS' : ''}</span></div>
        <button className="aw-win" onClick={() => (a.kind === 'player' ? openPlayer(a.id) : openCoach(a.id))}><Logo id={a.schoolId} /><div><b>{nm}</b><span>{a.kind === 'player' ? `${w.players[a.id]?.pos ?? ''} · ` : ''}{sc.name}</span></div></button>
        <div className="aw-line">{a.line}</div>
        <div className="aw-fin">Finalists: {a.finalists.slice(1).map((f) => a.kind === 'player' ? `${w.players[f.id]?.last ?? '—'} (${w.schools[f.schoolId].abbr})` : `${w.coaches[f.id]?.last ?? '—'} (${w.schools[f.schoolId].abbr})`).join(', ') || '—'}</div>
      </div>; })}
  </div>;
}

// ---------------------------------------------------------------- overlay

export function CeremonyOverlay({ c, onClose }: { c: Ceremony; onClose: () => void }) {
  const { w, prefs } = useW();
  const [instant, setInstant] = useState(prefs.reducedMotion);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const rv = c.kind === 'cfp' && c.ref !== undefined ? w.honors?.reveals[c.ref] : undefined;
  return <div className="ceremony-bg" role="dialog" aria-modal="true" aria-label={c.title}>
    <div className="ceremony">
      <div className="row cer-top"><span className="live-dot">LIVE</span><h2 style={{ margin: 0 }}>{c.title}</h2><span className="grow" />
        {!instant && <button onClick={() => setInstant(true)}>Show all</button>}<button className="primary" onClick={onClose} autoFocus>Continue ▸</button></div>
      <div key={instant ? 'i' : 'a'}>
        {rv && <RevealShow rv={rv} instant={instant} />}
        {c.kind === 'heisman-finalists' && <HeismanShow stage="finalists" instant={instant} />}
        {c.kind === 'heisman' && <HeismanShow stage="ceremony" instant={instant} />}
        {c.kind === 'awards' && <AwardsShow instant={instant} />}
      </div>
    </div>
  </div>;
}
