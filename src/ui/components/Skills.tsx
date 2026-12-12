import { useW } from '../state';
import { userCoach, userSchool } from '../../sim/world';
import { SKILL_TREES, LEVEL_NAMES, MAX_LEVEL, XP_PER_POINT, skillsOf, spendSkill, retainCoordinator, setDevFocus } from '../../sim/skills';
import { POS_WEIGHTS } from '../../sim/players';
import { R_LABEL } from './common';
import type { RatingKey } from '../../sim/types';

/** A coach's five skill trees; the user's own tree has spend buttons. */
export function SkillTree({ coachId }: { coachId: string }) {
  const { w, bump, toast } = useW();
  const c = w.coaches[coachId]; if (!c) return null;
  const s = skillsOf(c);
  const mine = c.isUser;
  return <div className="card skilltree"><div className="row"><h3 style={{ margin: 0 }}>Skill trees</h3><span className="grow" />
    {mine && <span className="pill blue">{c.skillPts ?? 0} point{(c.skillPts ?? 0) === 1 ? '' : 's'} to spend</span>}
    <span className="muted small">XP {c.xp ?? 0}/{XP_PER_POINT}</span></div>
    <div className="skillgrid">{SKILL_TREES.map((t) => <div key={t.key} className="skill">
      <div className="row"><span>{t.icon}</span><b>{t.name}</b><span className="grow" /><span className="pips">{Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} className={i < s[t.key] ? 'on' : ''} />)}</span></div>
      <p className="muted small" style={{ margin: '2px 0 4px' }}>{t.desc}</p>
      <p className="small" style={{ margin: '2px 0' }}><b className="lvname">{LEVEL_NAMES[s[t.key]]}</b> · level {s[t.key]}/{MAX_LEVEL}</p>
      <p className="small skill-each">Each level: {t.each}.</p>
      {mine && s[t.key] < MAX_LEVEL && <button className="small" disabled={(c.skillPts ?? 0) <= 0} onClick={() => { const r = spendSkill(w, t.key); toast(r.msg, r.ok); bump(); }}>+1 {t.name}</button>}
    </div>)}</div>
    <p className="muted small">Every coach earns experience from wins and seasons and develops these trees, AI coaches included.</p>
  </div>;
}

/** Coordinators who told you they are leaving, with a counter-offer. */
export function Departures() {
  const { w, bump, toast } = useW();
  const list = w.user.departing ?? [];
  if (!list.length || userCoach(w).job?.role !== 'HC') return null;
  return <div className="card warnbox" style={{ marginBottom: 12 }}><h3>Staff departures</h3>
    {list.map((d) => { const c = w.coaches[d.coachId]; return <div key={d.coachId} className="row" style={{ fontSize: 13, marginBottom: 4 }}>
      <span><b>{d.role} {c?.first} {c?.last}</b> {d.reason}. Leaves in {Math.max(0, 7 - (w.day - d.day))} days.</span><span className="grow" />
      {d.ask > 0 && !d.tried && <button className="small primary" onClick={() => { const r = retainCoordinator(w, d.coachId); toast(r.msg, r.ok); bump(); }}>Counter at ${(d.ask / 1e6).toFixed(2)}M</button>}
      {d.tried && <span className="muted">Offer made</span>}</div>; })}
  </div>;
}

/** Individual development focus for one of your players. */
export function DevFocus({ playerId }: { playerId: string }) {
  const { w, bump, toast } = useW();
  const p = w.players[playerId];
  if (!p || p.schoolId !== userSchool(w)) return null;
  const keys = Object.keys(POS_WEIGHTS[p.pos]) as RatingKey[];
  return <div className="row" style={{ fontSize: 13, marginTop: 6 }}><span className="muted">Individual drills focus:</span>
    <select value={p.devFocus ?? ''} onChange={(e) => { const r = setDevFocus(w, p.id, (e.target.value || null) as RatingKey | null); toast(r.msg, r.ok); bump(); }}>
      <option value="">Balanced (staff decides)</option>{keys.map((k) => <option key={k} value={k}>{R_LABEL[k] ?? k}</option>)}</select>
    <span className="muted small">Game reps this season: {p.reps ?? 0}. Starters who play and win grow faster.</span></div>;
}
