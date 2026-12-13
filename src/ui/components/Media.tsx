import { fbLine, fbPicks } from '../../sim/picksfb';
import { useState } from 'react';
import { useW } from '../state';
import { userCoach, userSchool } from '../../sim/world';
import { SPEECHES, giveSpeech, setGameplan, PLAN_LABELS, planText, feedFor, answerCallout } from '../../sim/media';
import { Logo } from './common';

/** Pregame or halftime speech picker (head coaches address the team; coordinators their unit). */
export function SpeechPicker({ when }: { when: 'pregame' | 'halftime' }) {
  const { w, bump, toast } = useW();
  const g = w.live!;
  const [read, setRead] = useState<string | null>(null);
  const given = g.speech?.[when];
  const hc = userCoach(w).job?.role === 'HC';
  if (g.watchMode) return null;
  const ref = w.games[g.gameId], me = g.userTeam!;
  const pk = ref ? fbPicks(w, ref).picks : [], vs = pk.filter((x) => x.team !== me).length;
  const underdogNote = `This week: ${vs} of ${pk.length} experts picked against you${ref && fbLine(w, ref).fav === me ? ', and you are favored' : ''}.`;
  return <div className="speech">
    <span className="eyebrow">{when === 'pregame' ? 'Locker room before kickoff' : 'Halftime locker room'} · {hc ? 'your speech to the team' : 'your talk with the unit'}</span>
    {given ? <p className="speech-read"><b>“{SPEECHES.find((s) => s.key === given)?.line}”</b>{read && <><br /><span className="muted">{read}</span></>}</p>
      : <div className="speech-opts">{SPEECHES.filter((s) => s.when.includes(when)).map((s) => <button key={s.key} onClick={() => { const r = giveSpeech(w, s.key, when); toast(r.msg, r.ok); setRead(r.msg); bump(); }}><b>{s.label}</b><span>“{s.line}”</span>{s.key === 'underdog' && when === 'pregame' && <span className="muted small">{underdogNote}</span>}</button>)}</div>}
  </div>;
}

/** Head coach: the week's direction for the coordinators. Coordinators: the head coach's directive (read-only). */
export function GameplanCard() {
  const { w, bump, toast } = useW();
  const sid = userSchool(w); if (!sid) return null;
  const c = userCoach(w);
  const pr = w.programs[sid];
  const plan = pr.gameplan ?? { run: 0, aggr: 0, blitz: 0 };
  const hc = c.job?.role === 'HC';
  if (!hc) {
    if (!pr.gameplan || pr.gameplan.setBy === c.id) return null;
    const from = w.coaches[pr.gameplan.setBy ?? ''];
    return <div className="card gameplan"><h3>Head coach's game plan</h3><p style={{ fontSize: 13, margin: 0 }}><b>{planText(pr.gameplan)}</b></p>
      <p className="muted" style={{ fontSize: 12 }}>From Coach {from?.last ?? 'the head coach'}. Calling it the way it was asked builds trust; going your own way costs some.</p></div>;
  }
  const set = (k: 'run' | 'aggr' | 'blitz', v: number) => { const r = setGameplan(w, { ...plan, [k]: v }); toast(r.msg, r.ok); bump(); };
  return <div className="card gameplan"><h3>Game plan for the coordinators</h3>
    <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>Sets how your staff calls the units you don't call yourself.</p>
    {(['run', 'aggr', 'blitz'] as const).map((k) => <div key={k} className="row" style={{ fontSize: 13, marginBottom: 4 }}><span style={{ width: 92 }} className="muted">{k === 'run' ? 'Offense' : k === 'aggr' ? 'Risk' : 'Defense'}</span>
      <div className="seg">{[-1, 0, 1].map((v) => <button key={v} className={Math.round(plan[k]) === v ? 'on' : ''} onClick={() => set(k, v)}>{PLAN_LABELS[k][v + 1]}</button>)}</div></div>)}
  </div>;
}

const ROLE_ICON: Record<string, string> = { reporter: '📰', insider: '📡', fan: '🙋', player: '🏈', coach: '🎙️', rival: '🔥', staff: '📋' };
/** The social feed: beat writers, insiders, fans, players and opposing coaches. */
export function Feed({ n = 8 }: { n?: number }) {
  const { w, bump, toast } = useW();
  const [more, setMore] = useState(false);
  const posts = feedFor(w, more ? 40 : n);
  if (!posts.length) return <div className="card feed"><h3>The Feed</h3><p className="muted" style={{ fontSize: 13 }}>Quiet for now. Reporters, fans and rival coaches will start talking once games are played.</p></div>;
  return <div className="card feed"><h3>The Feed</h3>
    {posts.map((p) => <div key={p.id} className={`post post-${p.role}`}>
      <div className="post-h">{p.schoolIds[0] ? <Logo id={p.schoolIds[0]} sm /> : <span>{ROLE_ICON[p.role]}</span>}<b>{p.who}</b><span className="muted">{p.handle}</span><span className="grow" /><span className="muted small">♥ {p.likes.toLocaleString()}</span></div>
      <p>{p.text}</p>
      {p.callout && (p.callout.chosen ? <p className="muted small">You chose: {p.callout.options.find((o) => o.key === p.callout!.chosen)?.label}</p>
        : w.games[p.callout.gameId]?.status === 'scheduled' && <div className="press-opts">{p.callout.options.map((o) => <button key={o.key} onClick={() => { const r = answerCallout(w, p.id, o.key); toast(r.msg, r.ok); bump(); }}>{o.label}<span>{o.hint}</span></button>)}</div>)}
    </div>)}
    <button className="small" onClick={() => setMore(!more)}>{more ? 'Show less' : 'Show more'}</button>
  </div>;
}
