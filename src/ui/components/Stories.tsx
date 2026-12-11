import { useW } from '../state';
import { activeStories, choose, storiesFor, type Story } from '../../sim/stories';
import { userSchool } from '../../sim/world';

/** Small chips over the live game: who on the field is carrying a story tonight. */
export function StoryChips({ playerIds, schoolIds }: { playerIds: string[]; schoolIds: string[] }) {
  const { w, openPlayer } = useW();
  const ids = new Set(playerIds);
  const list = Object.values(w.stories ?? {}).filter((s) => schoolIds.includes(s.schoolId) && (s.status === 'active' || s.beats[s.beats.length - 1].day >= w.day - 1) && (ids.has(s.playerId) || s.gameId));
  if (!list.length) return null;
  return <div className="storychips">
    {list.slice(0, 4).map((s) => { const p = w.players[s.playerId]; return p && <button key={s.id} className="storychip" onClick={() => openPlayer(p.id)} title={s.beats[s.beats.length - 1].text}>
      <span>{s.icon}</span><b>{p.first[0]}. {p.last}</b><em>{s.tag}</em></button>; })}
  </div>;
}

function Card({ s }: { s: Story }) {
  const { w, bump, toast, openPlayer } = useW();
  const p = w.players[s.playerId];
  return <div className={`story ${s.status}`}>
    <div className="story-h"><span className="story-ic">{s.icon}</span><div><b>{s.title}</b><div className="muted small">{p && <a onClick={() => openPlayer(p.id)}>{p.pos} · {p.first} {p.last}</a>} · {s.tag}</div></div></div>
    <ol className="beats">{s.beats.map((b, i) => <li key={i}>{b.text}</li>)}</ol>
    {s.choices && !s.chosen && <div className="story-choices">{s.choices.map((c) => <button key={c.key} className="btn small" title={c.hint} onClick={() => { const r = choose(w, s.id, c.key); toast(r.msg || 'Done', r.ok); bump(); }}>{c.label}<span className="muted small"> {c.hint}</span></button>)}</div>}
  </div>;
}

/** Home: the locker room. Running stories, with the coach's calls. */
export function LockerRoom() {
  const { w } = useW();
  const sid = userSchool(w);
  const act = activeStories(w, sid);
  const recent = Object.values(w.stories ?? {}).filter((s) => s.status === 'resolved' && s.schoolId === sid && s.season === w.season).sort((a, b) => b.beats[b.beats.length - 1].day - a.beats[a.beats.length - 1].day).slice(0, 2);
  const world = w.news.filter((n) => n.kind === 'story').slice(0, 2);
  if (!act.length && !recent.length && !world.length) return null;
  return <div className="card lockerroom" style={{ marginTop: 16 }}>
    <h3>Locker room</h3>
    {[...act, ...recent].map((s) => <Card key={s.id} s={s} />)}
    {world.length > 0 && <div className="aroundcfb"><span className="eyebrow">Around college football</span>{world.map((n) => <p key={n.id}>{n.text}</p>)}</div>}
  </div>;
}

/** Player profile: his stories, newest last. */
export function PlayerStories({ playerId }: { playerId: string }) {
  const { w } = useW();
  const list = storiesFor(w, playerId);
  if (!list.length) return null;
  return <div className="card" style={{ marginTop: 12 }}><h3>His story</h3>{list.map((s) => <Card key={s.id} s={s} />)}</div>;
}
