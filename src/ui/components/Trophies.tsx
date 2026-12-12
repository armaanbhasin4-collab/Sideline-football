// Championship banners and rings, record books, All-America teams and senior day.
import type { WorldState } from '../../sim/types';
import { useW } from '../state';
import { Logo, PlayerLink, SchoolLink } from './common';
import { bannersOf, coachTitles, REC_STATS, TEAM_RECS, seniorDay, type Banner, type RecordBook } from '../../sim/trophies';
import { ovr } from '../../sim/players';

// ---------------------------------------------------------------- banners

export function BannerWall({ banners, empty }: { banners: Banner[]; empty?: string }) {
  const { w } = useW();
  if (!banners.length) return empty ? <p className="muted" style={{ fontSize: 13 }}>{empty}</p> : null;
  return <div className="banners">{banners.map((b, i) => { const sc = w.schools[b.schoolId]; return <div key={i} className={`banner ${b.kind}`} style={{ ['--bc' as any]: sc.colors[0], ['--bc2' as any]: sc.colors[1] }} title={`${b.season} ${b.label}`}>
    <span className="b-school">{sc.abbr}</span><b className="b-year">{b.season}</b><span className="b-label">{b.label.replace(' Champions', '')}</span><span className="b-kind">CHAMPIONS</span></div>; })}</div>;
}

export function SchoolBanners({ id }: { id: string }) {
  const { w } = useW();
  return <BannerWall banners={bannersOf(w, id)} empty="No titles yet in this career. Banners go up here for conference and national championships." />;
}

export function CoachBanners({ id }: { id: string }) {
  const { w } = useW();
  const t = coachTitles(w, id);
  if (!t.length) return null;
  return <div style={{ marginTop: 8 }}><h3>Championships</h3><BannerWall banners={t.map((x) => ({ season: x.season, kind: x.kind, label: x.role === 'HC' ? x.label : `${x.label} (${x.role})`, schoolId: x.schoolId }))} /></div>;
}

// ---------------------------------------------------------------- rings

export function Ring({ schoolId, season, label, size = 150 }: { schoolId: string; season: number; label: string; size?: number }) {
  const { w } = useW();
  const sc = w.schools[schoolId];
  const nat = /National/.test(label);
  const gid = `g${schoolId}${season}${nat ? 'n' : 'c'}`.replace(/[^a-z0-9]/gi, '');
  return <svg className="ring" width={size} height={size * 1.05} viewBox="0 0 200 210" role="img" aria-label={`${season} ${label} ring`}>
    <defs>
      <linearGradient id={`${gid}gold`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3c4" /><stop offset=".45" stopColor="#e0b43c" /><stop offset="1" stopColor="#9b7416" /></linearGradient>
      <radialGradient id={`${gid}gem`} cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".25" stopColor={sc.colors[0]} /><stop offset="1" stopColor={sc.colors[0]} stopOpacity=".85" /></radialGradient>
    </defs>
    <ellipse cx="100" cy="150" rx="62" ry="50" fill="none" stroke={`url(#${gid}gold)`} strokeWidth="16" />
    <path d="M38 92 Q100 40 162 92 L156 128 Q100 150 44 128 Z" fill={`url(#${gid}gold)`} stroke="#8a6512" strokeWidth="2" />
    <ellipse cx="100" cy="96" rx="52" ry="34" fill={`url(#${gid}gem)`} stroke="#8a6512" strokeWidth="3" />
    {Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return <circle key={i} cx={100 + Math.cos(a) * 57} cy={96 + Math.sin(a) * 38} r="3.2" fill="#fdfdfd" stroke="#c9c9c9" strokeWidth=".6" />; })}
    <text x="100" y="80" textAnchor="middle" fontSize="12" fontWeight="900" fill="#ffe08a">{season}</text>
    <text x="100" y="102" textAnchor="middle" fontSize="22" fontWeight="900" fill="#fff" style={{ letterSpacing: 1 }}>{sc.abbr}</text>
    <text x="100" y="118" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" textLength="70" lengthAdjust="spacingAndGlyphs">{nat ? 'NATIONAL CHAMPIONS' : `${label.replace(' Champions', '').toUpperCase()} CHAMPIONS`}</text>
  </svg>;
}

export function RingCase({ coachId }: { coachId: string }) {
  const { w } = useW();
  const t = coachTitles(w, coachId);
  return <div className="card"><h3>Ring case</h3>
    {t.length ? <div className="rings">{t.map((x, i) => <div key={i} className="ringcard"><Ring schoolId={x.schoolId} season={x.season} label={x.label} size={120} /><span>{x.season} {x.label}{x.role !== 'HC' ? ` · ${x.role}` : ''}</span></div>)}</div>
      : <p className="muted" style={{ fontSize: 13 }}>Rings come with conference and national championships (bowl wins get the trophy, not a ring).</p>}
  </div>;
}

/** The celebration shown when the user's team wins a title. */
export function TitleCelebration() {
  const { w } = useW();
  const t = (w.titles ?? []).filter((x) => x.season === w.season && x.schoolId === (w.coaches[w.user.coachId].job?.schoolId)).sort((a, b) => (a.kind === 'national' ? -1 : 1) - (b.kind === 'national' ? -1 : 1))[0];
  if (!t) return null;
  const sc = w.schools[t.schoolId];
  const pr = w.programs[t.schoolId];
  const stars = pr.roster.map((id) => w.players[id]).filter(Boolean).sort((a, b) => ovr(b) - ovr(a)).slice(0, 6);
  return <div className="celebrate" style={{ ['--tc' as any]: sc.colors[0], ['--tc2' as any]: sc.colors[1] }}>
    <div className="confetti" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.18}s`, background: i % 3 ? sc.colors[i % 2] : '#e0b43c' }} />)}</div>
    <div className="cel-head"><Logo id={t.schoolId} size="lg" /><div><span className="eyebrow">{t.season}</span><h2>{sc.name} · {t.label}</h2><p className="muted">Banner raised. Rings ordered for every player and coach on the staff.</p></div></div>
    <div className="cel-body"><Ring schoolId={t.schoolId} season={t.season} label={t.label} size={200} />
      <div><BannerWall banners={[{ season: t.season, kind: t.kind, label: t.label, schoolId: t.schoolId }]} />
        <p style={{ marginTop: 10 }}><b>Staff:</b> {t.coaches.map((c) => `${w.coaches[c.id]?.first} ${w.coaches[c.id]?.last} (${c.role})`).join(' · ')}</p>
        <p><b>Leaders:</b> {stars.map((p, i) => <span key={p.id}>{i ? ' · ' : ''}<PlayerLink id={p.id} /> <span className="muted">{p.pos}</span></span>)}</p></div></div>
  </div>;
}

// ---------------------------------------------------------------- records

function BookTable({ w, book, school }: { w: WorldState; book: RecordBook; school?: boolean }) {
  const cell = (e?: { value: number; name: string; playerId?: string; season: number; schoolId: string; note?: string }) => e ? <><b className="num">{e.value.toLocaleString()}</b> <span>{e.playerId ? <PlayerLink id={e.playerId} /> : e.name}</span>{!school && <> · <SchoolLink id={e.schoolId} /></>} <span className="muted">{e.season}{e.note ? ` ${e.note}` : ''}</span></> : <span className="muted">—</span>;
  return <table className="records"><thead><tr><th>Stat</th><th>Game</th><th>Season</th><th>Career</th></tr></thead><tbody>
    {REC_STATS.map((r) => <tr key={r.k}><td>{r.label}</td><td>{cell(book.game[r.k])}</td><td>{cell(book.season[r.k])}</td><td>{cell(book.career[r.k])}</td></tr>)}
    {Object.entries(TEAM_RECS).map(([k, l]) => <tr key={k}><td>{l} (team)</td><td colSpan={3}>{cell(book.team[k])}</td></tr>)}
  </tbody></table>;
}

export function SchoolRecords({ id }: { id: string }) {
  const { w } = useW();
  const b = w.records?.school[id];
  return <div className="card" style={{ marginTop: 10 }}><h3>School record book <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>since {w.records?.since ?? w.season}</span></h3>
    {b ? <BookTable w={w} book={b} school /> : <p className="muted">Records start with the first game played in this career.</p>}</div>;
}

export function NationalRecords() {
  const { w } = useW();
  if (!w.records) return <p className="muted">Records start with the first game played in this career.</p>;
  return <>{(['FBS', 'FCS'] as const).map((s) => <div key={s} style={{ marginBottom: 12 }}><h3>{s} records <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>since {w.records!.since}</span></h3><BookTable w={w} book={w.records![s]} /></div>)}</>;
}

// ---------------------------------------------------------------- All-America

export function AllAmerica() {
  const { w } = useW();
  const sid = (w.coaches[w.user.coachId].job?.schoolId);
  const cur = (w.allTeams ?? []).slice(-1)[0];
  if (!cur) return <p className="muted">All-America and All-Conference teams are announced with the national awards.</p>;
  const myConf = sid ? w.schools[sid].conference : undefined;
  const list = (picks: typeof cur.america.FBS, team: number) => <table><tbody>{picks.filter((p) => p.team === team).map((p) => <tr key={p.id} className={p.schoolId === sid ? 'me' : ''}><td>{p.pos}</td><td><PlayerLink id={p.id} /></td><td><SchoolLink id={p.schoolId} /></td></tr>)}</tbody></table>;
  return <div>
    <h3>{cur.season} All-America teams</h3>
    <div className="grid2"><div><span className="eyebrow">FBS first team</span>{list(cur.america.FBS, 1)}</div><div><span className="eyebrow">FBS second team</span>{list(cur.america.FBS, 2)}</div></div>
    <div className="grid2" style={{ marginTop: 10 }}><div><span className="eyebrow">FCS first team</span>{list(cur.america.FCS, 1)}</div>
      {myConf && cur.conf[myConf] && <div><span className="eyebrow">All-{w.conferences[myConf].short} first team</span>{list(cur.conf[myConf], 1)}</div>}</div>
  </div>;
}

// ---------------------------------------------------------------- senior day

export function SeniorDayCard() {
  const { w } = useW();
  const g = w.live; if (!g) return null;
  const s = seniorDay(w, g.gameId);
  if (!s || !s.length) return null;
  return <div className="seniorday"><span className="eyebrow">Senior Day · {w.schools[g.homeId].name}</span>
    <p>{s.length} seniors walk out with their families before kickoff. The home crowd is up for this one.</p>
    <div className="row" style={{ fontSize: 13 }}>{s.slice(0, 12).map((p) => <span key={p.id}><PlayerLink id={p.id} /> <span className="muted">{p.pos}</span></span>)}{s.length > 12 && <span className="muted">+{s.length - 12} more</span>}</div></div>;
}
