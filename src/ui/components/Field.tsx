// 2D field. Animation is derived from a resolved PlayEvent (motion templates); it never resolves plays.
// All x coordinates are absolute (0 = left goal line, 100 = right goal line), so direction changes
// cannot corrupt yardage: the ball always finishes at anim.endX.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayEvent, OffCall, DefCall } from '../../sim/types';
import { FORMATIONS, CONCEPTS, COVERAGES } from '../../sim/engine/playbook';

const PX = 10, W = 1200, H = 533, MID = 26.65;
const fx = (x: number) => (x + 10) * PX;
const fy = (y: number) => y * PX;

interface Dot { id: string; team: 'o' | 'd'; role: string; path: [number, number][] } // path in (x, y) yards, sampled evenly over t
interface Props {
  ev?: PlayEvent | null; losX: number; firstDownX?: number | null; dir: 1 | -1;
  offColor: string; offColor2: string; defColor: string; defColor2: string;
  preview?: { off?: OffCall; def?: DefCall } | null; speed: number; reduced: boolean; playKey: number; onDone?: () => void;
  rightAbbr: string; leftAbbr: string; rightColor: string; leftColor: string;
  names?: { passer?: string; rusher?: string; target?: string; returner?: string; kicker?: string }; // shown on the ball carrier
  situation?: { down: string; spot: string; tag?: string } | null; // TV-style down & distance on the field
  banner?: { text: string; sub?: string; tone: 'good' | 'bad' | 'neutral'; key: number } | null; // big-play splash
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function along(path: [number, number][], t: number): [number, number] {
  if (path.length === 1) return path[0];
  const seg = Math.min(path.length - 2, Math.floor(t * (path.length - 1)));
  const lt = t * (path.length - 1) - seg;
  return [lerp(path[seg][0], path[seg + 1][0], lt), lerp(path[seg][1], path[seg + 1][1], lt)];
}

/** Pre-snap alignment from formation & front (yards relative to LOS; d = direction offense attacks). */
export function alignment(los: number, d: 1 | -1, formation = 'gun11', front = '43', coverage = 'c3') {
  const f = FORMATIONS[formation] ?? FORMATIONS.gun11;
  const o: { role: string; x: number; y: number }[] = [];
  for (let i = -2; i <= 2; i++) o.push({ role: 'OL', x: los - d * 1, y: MID + i * 2 });
  o.push({ role: 'QB', x: los - d * (f.shotgun ? 5 : 1.5), y: MID });
  const backs = f.rb; o.push({ role: 'RB', x: los - d * (f.shotgun ? 5 : 7), y: MID + (f.shotgun ? 2 : 0) });
  if (backs >= 2) o.push({ role: 'FB', x: los - d * 4, y: MID });
  if (backs >= 3) o.push({ role: 'HB', x: los - d * 4.5, y: MID + 3 });
  const teY = [MID + 6.5, MID - 6.5, MID + 8.5];
  for (let i = 0; i < f.te; i++) o.push({ role: 'TE', x: los - d * 1, y: teY[i] });
  const wrY = [MID - 21, MID + 21, MID - 13, MID + 13];
  for (let i = 0; i < f.wr; i++) o.push({ role: 'WR', x: los - d * (i < 2 ? 1 : 1.5), y: wrY[i] });
  while (o.length < 11) o.push({ role: 'WR', x: los - d, y: MID + 16 });
  const def: { role: string; x: number; y: number }[] = [];
  const dl = front === '34' || front === '335' ? 3 : front === 'goal' ? 6 : 4;
  for (let i = 0; i < dl; i++) def.push({ role: 'DL', x: los + d * 1, y: MID + (i - (dl - 1) / 2) * 2.4 });
  const lb = front === 'dime' ? 1 : front === 'nickel' ? 2 : front === 'goal' ? 2 : front === '34' ? 4 : 3;
  for (let i = 0; i < lb; i++) def.push({ role: 'LB', x: los + d * 4.5, y: MID + (i - (lb - 1) / 2) * 5 });
  const cov = COVERAGES[coverage] ?? COVERAGES.c3;
  const press = cov.man ? 2 : 6;
  def.push({ role: 'CB', x: los + d * press, y: MID - 20 }, { role: 'CB', x: los + d * press, y: MID + 20 });
  const safeties = cov.deep >= 2 ? [[MID - 10, 13], [MID + 10, 13]] : [[MID, 13], [MID + 5, 7]];
  for (const [y, dx] of safeties) if (def.length < 11) def.push({ role: 'S', x: los + d * dx, y });
  while (def.length < 11) def.push({ role: 'NB', x: los + d * 5, y: MID + (def.length % 2 ? 13 : -13) });
  return { o: o.slice(0, 11), d: def.slice(0, 11) };
}

function buildDots(ev: PlayEvent): { dots: Dot[]; ball: [number, number][]; carrierFlip: number } {
  const a = ev.anim, d = ev.dirOffense;
  const los = a.startX;
  const al = alignment(los, d, a.formation ?? 'gun11', ev.defCall?.front === 'base' ? '43' : ev.defCall?.front ?? '43', ev.defCall?.coverage ?? 'c3');
  const end = a.endX;
  const lat = MID + (a.lateral ?? 0) * 9;
  const dots: Dot[] = [];
  let ball: [number, number][] = [[los, MID]];
  let carrierFlip = 1;
  const N = 9;
  const path = (from: [number, number], pts: [number, number][]) => [from, ...pts];
  const toward = (p: { x: number; y: number }, tx: number, ty: number, k: number): [number, number] => [lerp(p.x, tx, k), lerp(p.y, ty, k)];
  if (a.type === 'kickoff' || a.type === 'punt' || a.type === 'kick') {
    const catchX = a.catchX ?? end;
    if (a.type === 'kick') ball = [[los, MID], [lerp(los, end, 0.5), MID], [end + d * 1, MID]];
    else ball = [[los, MID], [lerp(los, catchX, 0.5), MID - 1], [catchX, MID], [lerp(catchX, end, 0.5), MID + 2], [end, MID + 1]];
    for (const p of al.o) dots.push({ id: 'o' + dots.length, team: 'o', role: p.role, path: path([p.x, p.y], [toward(p, a.type === 'kick' ? p.x : catchX, p.y, 0.5), toward(p, a.type === 'kick' ? p.x : end, MID + (p.y - MID) * 0.3, 0.9)]) });
    for (const p of al.d) dots.push({ id: 'd' + dots.length, team: 'd', role: p.role, path: path([p.x, p.y], [toward(p, catchX, p.y, 0.3), toward(p, end, MID + (p.y - MID) * 0.4, 0.6)]) });
    if (a.type !== 'kick') dots.push({ id: 'ret', team: 'd', role: 'KR', path: [[catchX, MID], [catchX, MID], [catchX, MID], [lerp(catchX, end, 0.5), MID + 2], [end, MID + 1]] });
    return { dots, ball, carrierFlip: -1 };
  }
  const isPass = a.type === 'pass' || a.type === 'int';
  const qbBack = a.type === 'sack' ? Math.abs(los - end) : 4 + Math.random() * 0;
  // offense
  al.o.forEach((p, i) => {
    let pts: [number, number][] = [];
    if (p.role === 'OL') pts = isPass || a.type === 'sack' ? [[p.x - d * 1.5, p.y], [p.x - d * 2, p.y]] : [[p.x + d * 1.5, p.y], [p.x + d * 2.5, p.y + (lat - MID) * 0.1]];
    else if (p.role === 'QB') {
      if (a.type === 'run' && ev.rusher === ev.passer) pts = [[los - d * 2, MID], [lerp(los, end, 0.5), lerp(MID, lat, 0.6)], [end, lat]];
      else if (a.type === 'sack' || a.type === 'fumble' && ev.kind === 'sack') pts = [[los - d * qbBack * 0.7, MID], [end, MID + 1], [end, MID + 1]];
      else if (isPass) pts = [[los - d * 6, MID], [los - d * 7, MID], [los - d * 7, MID]];
      else if (a.type === 'kneel') pts = [[end, MID], [end, MID]];
      else pts = [[p.x, p.y], [los - d * 4, MID]];
    } else if ((p.role === 'RB') && (a.type === 'run' || a.type === 'fumble') && ev.rusher !== ev.passer) {
      pts = [[los - d * 3, MID + (lat - MID) * 0.3], [los + d * 1, lerp(MID, lat, 0.7)], [lerp(los, a.turnoverX ?? end, 0.6), lat], [a.turnoverX ?? end, lat]];
    } else if (p.role === 'WR' || p.role === 'TE' || p.role === 'RB') {
      const depth = isPass ? Math.max(3, Math.abs((a.catchX ?? los) - los)) : 8;
      const out = p.y < MID ? -1 : 1;
      pts = [[p.x + d * depth * 0.6, p.y], [p.x + d * depth, p.y - out * 3], [p.x + d * (depth + 3), p.y - out * 5]];
    } else pts = [[p.x + d * 1, p.y], [p.x + d * 2, p.y]];
    dots.push({ id: 'o' + i, team: 'o', role: p.role, path: path([p.x, p.y], pts) });
  });
  // pass target runs to the catch point and then to the end
  if (a.type === 'pass' && a.catchX !== undefined && a.catchX !== los) {
    const tgt = dots.find((x) => x.role === 'WR') ?? dots[dots.length - 1];
    const y0 = tgt.path[0][1];
    const caught = a.endX !== a.startX;
    const ty = lerp(y0, MID, 0.4);
    tgt.path = [tgt.path[0], [lerp(tgt.path[0][0], a.catchX, 0.5), y0], [a.catchX, ty], [caught ? lerp(a.catchX, end, 0.5) : a.catchX + d * 2, ty], [caught ? end : a.catchX + d * 3, ty]];
    const qb = dots.find((x) => x.role === 'QB')!;
    ball = [[los, MID], qb.path[1], qb.path[2], [a.catchX, ty], caught ? [lerp(a.catchX, end, 0.5), ty] : [a.catchX + d * 1, ty + 0.8], caught ? [end, ty] : [a.catchX + d * 1.5, ty + 1.2]];
  } else if (a.type === 'int') {
    const qb = dots.find((x) => x.role === 'QB')!;
    const cx = a.catchX ?? los + d * 10;
    ball = [[los, MID], qb.path[1], [lerp(los, cx, 0.6), MID - 4], [cx, MID - 6], [lerp(cx, end, 0.5), MID - 6], [end, MID - 5]];
    carrierFlip = -1;
  } else if (a.type === 'run' || a.type === 'fumble' || a.type === 'kneel') {
    const carrier = ev.rusher === ev.passer ? dots.find((x) => x.role === 'QB')! : dots.find((x) => x.role === 'RB') ?? dots.find((x) => x.role === 'QB')!;
    ball = carrier.path.map((pt) => [pt[0], pt[1]] as [number, number]);
    if (a.type === 'fumble' && a.turnoverX !== undefined) { ball.push([end, lat + 1]); carrierFlip = -1; }
  } else if (a.type === 'sack') {
    const qb = dots.find((x) => x.role === 'QB')!;
    ball = qb.path.map((pt) => [pt[0], pt[1]] as [number, number]);
  } else if (a.type === 'none') ball = [[los, MID], [end, MID]];
  // defense converges on the final ball location (tackle) — or the returner runs it back
  const ballEnd = ball[ball.length - 1];
  al.d.forEach((p, i) => {
    const k1 = p.role === 'DL' ? 0.25 : 0.4;
    const target: [number, number] = a.type === 'int' ? [lerp(p.x, ballEnd[0], 0.7), lerp(p.y, ballEnd[1], 0.5)] : [lerp(p.x, ballEnd[0], 0.92), lerp(p.y, ballEnd[1], 0.9)];
    let first: [number, number] = [p.x - d * (p.role === 'DL' ? 1 : -1.5), p.y];
    if (p.role === 'DL' && (a.type === 'sack')) first = [los - d * 2, lerp(p.y, MID, 0.5)];
    if (p.role === 'CB' || p.role === 'S') first = [p.x + d * (isPass ? 3 : -2), lerp(p.y, MID, 0.2)];
    dots.push({ id: 'd' + i, team: 'd', role: p.role, path: [[p.x, p.y], first, [lerp(first[0], target[0], k1 + 0.3), lerp(first[1], target[1], k1 + 0.3)], target] });
  });
  if (a.type === 'int') {
    const cx = a.catchX ?? los + d * 10;
    const db = dots.find((x) => x.team === 'd' && (x.role === 'S' || x.role === 'CB'))!;
    db.path = [db.path[0], [lerp(db.path[0][0], cx, 0.5), MID - 5], [cx, MID - 6], [lerp(cx, end, 0.5), MID - 6], [end, MID - 5]];
  }
  void N;
  return { dots, ball, carrierFlip };
}

export function Field(props: Props) {
  const { ev, losX, firstDownX, dir, preview, speed, reduced, playKey } = props;
  const [t, setT] = useState(1);
  const raf = useRef<number | null>(null);
  const [paused, setPaused] = useState(false);
  const built = useMemo(() => (ev && ev.anim && ev.anim.type !== 'none' ? buildDots(ev) : null), [ev]);
  const pausedRef = useRef(false); pausedRef.current = paused;
  useEffect(() => {
    if (!built) { setT(1); props.onDone?.(); return; }
    if (reduced || speed >= 99) { setT(1); props.onDone?.(); return; }
    let start: number | null = null; let acc = 0; let last = 0;
    const dur = 2200 / speed;
    setT(0);
    const tick = (now: number) => {
      if (start === null) { start = now; last = now; }
      if (!pausedRef.current) acc += now - last;
      last = now;
      const nt = Math.min(1, acc / dur);
      setT(nt);
      if (nt < 1) raf.current = requestAnimationFrame(tick); else props.onDone?.();
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, playKey]);
  const skip = () => { if (raf.current) cancelAnimationFrame(raf.current); setT(1); props.onDone?.(); };
  // pre-snap preview (selected routes / coverage responsibilities)
  const pre = useMemo(() => {
    if (!preview || built && t < 1) return null;
    const off = preview.off, def = preview.def;
    const al = alignment(losX, dir, off?.formation ?? 'gun11', def?.front && def.front !== 'base' ? def.front : '43', def?.coverage ?? 'c3');
    return { al, off, def };
  }, [preview, losX, dir, built, t]);
  const yardLines = [];
  for (let y = 0; y <= 100; y += 5) yardLines.push(y);
  return (
    <div className="field-wrap">
      <div className="field-stage">
      {props.situation && <div className="dd-chip"><b>{props.situation.down}</b><span>{props.situation.spot}</span>{props.situation.tag && <em>{props.situation.tag}</em>}</div>}
      {props.banner && <div key={props.banner.key} className={`playbanner ${props.banner.tone}`}><b>{props.banner.text}</b>{props.banner.sub && <span>{props.banner.sub}</span>}</div>}
      <svg className="field" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ev ? `Play: ${ev.result}` : 'Field'}>
        <defs>
          <pattern id="ezL" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="24" height="24" fill={props.leftColor} /><rect width="5" height="24" fill="#fff" opacity={0.18} /></pattern>
          <pattern id="ezR" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="24" height="24" fill={props.rightColor} /><rect width="5" height="24" fill="#fff" opacity={0.18} /></pattern>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill="#2f9a4c" />
        {Array.from({ length: 20 }, (_, i) => <rect key={i} x={fx(i * 5)} y={0} width={50} height={H} fill={i % 2 ? '#2b9046' : '#35a655'} />)}
        <rect x={0} y={0} width={100} height={H} fill="url(#ezL)" />
        <rect x={W - 100} y={0} width={100} height={H} fill="url(#ezR)" />
        <text x={50} y={H / 2} fill="#fff" textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 50 ${H / 2})`} style={{ font: '400 46px Graduate, Georgia, serif', letterSpacing: '6px' }} stroke="rgba(0,0,0,.25)" strokeWidth={2} paintOrder="stroke">{props.leftAbbr}</text>
        <text x={W - 50} y={H / 2} fill="#fff" textAnchor="middle" dominantBaseline="central" transform={`rotate(90 ${W - 50} ${H / 2})`} style={{ font: '400 46px Graduate, Georgia, serif', letterSpacing: '6px' }} stroke="rgba(0,0,0,.25)" strokeWidth={2} paintOrder="stroke">{props.rightAbbr}</text>
        {/* midfield logo circle */}
        <circle cx={fx(50)} cy={H / 2} r={62} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={4} />
        {yardLines.map((y) => <line key={y} x1={fx(y)} x2={fx(y)} y1={0} y2={H} stroke="#fff" strokeOpacity={y === 0 || y === 100 ? 1 : 0.85} strokeWidth={y === 0 || y === 100 ? 5 : y % 50 === 0 ? 3 : 2} />)}
        {/* hash marks every yard: sidelines and college hashes */}
        {Array.from({ length: 99 }, (_, i) => i + 1).filter((y) => y % 5).map((y) => <g key={'h' + y} stroke="#fff" strokeWidth={2} opacity={0.75}>
          <line x1={fx(y)} x2={fx(y)} y1={4} y2={16} /><line x1={fx(y)} x2={fx(y)} y1={H - 16} y2={H - 4} />
          <line x1={fx(y)} x2={fx(y)} y1={fy(20) - 6} y2={fy(20) + 6} /><line x1={fx(y)} x2={fx(y)} y1={fy(33.3) - 6} y2={fy(33.3) + 6} /></g>)}
        {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => <g key={y} fill="#fff" opacity={0.92} style={{ font: '700 34px "Saira Condensed", "Arial Narrow", sans-serif' }}>
          <text x={fx(y)} y={H - 52} textAnchor="middle">{y <= 50 ? y : 100 - y}</text>
          <text x={fx(y)} y={58} textAnchor="middle">{y <= 50 ? y : 100 - y}</text>
          {y !== 50 && <path d={y < 50 ? `M${fx(y) - 30} ${H - 64} l-9 5 9 5z` : `M${fx(y) + 30} ${H - 64} l9 5 -9 5z`} />}</g>)}
        {/* sideline border and pylons */}
        <rect x={1.5} y={1.5} width={W - 3} height={H - 3} fill="none" stroke="#fff" strokeWidth={3} />
        {[[100, 0], [100, H], [W - 100, 0], [W - 100, H], [0, 0], [0, H], [W, 0], [W, H]].map(([x, y], i) => <rect key={'py' + i} x={x - 6} y={y === 0 ? 0 : y - 12} width={12} height={12} fill="#ff6a14" />)}
        <line x1={fx(losX)} x2={fx(losX)} y1={0} y2={H} stroke="#4da3ff" strokeWidth={5} />
        {firstDownX !== null && firstDownX !== undefined && firstDownX > 0 && firstDownX < 100 && <line x1={fx(firstDownX)} x2={fx(firstDownX)} y1={0} y2={H} stroke="#ffd23f" strokeWidth={5} />}
        {pre && pre.off && <PreviewRoutes al={pre.al.o} dir={dir} concept={pre.off.concept} color={props.offColor} />}
        {pre && pre.def && <PreviewCoverage al={pre.al.d} dir={dir} los={losX} def={pre.def} />}
        {pre && pre.al.o.map((p, i) => <Token key={'po' + i} x={fx(p.x)} y={fy(p.y)} c1={props.offColor} c2={props.offColor2} o={pre.off ? 1 : 0.6} />)}
        {pre && pre.al.d.map((p, i) => <Token key={'pd' + i} x={fx(p.x)} y={fy(p.y)} c1={props.defColor} c2={props.defColor2} o={pre.def ? 1 : 0.6} />)}
        {built && !pre && built.dots.map((d) => { const [x, y] = along(d.path, t); return <Token key={d.id} x={fx(x)} y={fy(y)} c1={d.team === 'o' ? props.offColor : props.defColor} c2={d.team === 'o' ? props.offColor2 : props.defColor2} />; })}
        {built && !pre && (() => { const [x, y] = along(built.ball, t); return <g transform={`translate(${fx(x)} ${fy(y)})`}><ellipse cx={1.5} cy={3} rx={9} ry={5} fill="rgba(0,0,0,.25)" /><ellipse rx={9} ry={5.6} fill="#8a4513" stroke="#4a2208" strokeWidth={1.2} /><path d="M-3.5 0h7M-2 -1.6v3.2M0 -1.6v3.2M2 -1.6v3.2" stroke="#fff" strokeWidth={1.1} /></g>; })()}
        {built && !pre && props.names && (() => {
          const n = props.names, a = ev!.anim.type;
          const who = a === 'pass' || a === 'int' ? (t < 0.42 ? n.passer : n.target) : a === 'kickoff' || a === 'punt' ? (t < 0.45 ? n.kicker : n.returner) : a === 'kick' ? n.kicker : (n.rusher ?? n.passer);
          if (!who) return null;
          const [x, y] = along(built.ball, t);
          const wpx = who.length * 12 + 22, top = y < 8;
          return <g transform={`translate(${fx(x)} ${fy(y) + (top ? 34 : -34)})`} style={{ pointerEvents: 'none' }}>
            <rect x={-wpx / 2} y={-16} width={wpx} height={30} rx={15} fill="#fff" stroke={props.offColor} strokeWidth={3} />
            <text textAnchor="middle" dominantBaseline="central" y={-1} fill="#121a16" style={{ font: '800 21px "Saira Condensed", "Arial Narrow", sans-serif' }}>{who}</text></g>;
        })()}
        {ev && t >= 1 && <line x1={fx(ev.anim.endX)} x2={fx(ev.anim.endX)} y1={10} y2={H - 10} stroke="#fff" strokeDasharray="6 6" strokeWidth={2} opacity={0.8} />}
        {props.situation && !(built && t < 1) && <g transform={`translate(${fx(losX)} ${H - 34})`}><rect x={-34} y={-14} width={68} height={28} rx={6} fill="#ff6a14" stroke="#fff" strokeWidth={2} /><text textAnchor="middle" dominantBaseline="central" fill="#fff" style={{ font: '800 18px "Saira Condensed", "Arial Narrow", sans-serif' }}>{props.situation.down.replace(/(st|nd|rd|th) &/, ' &')}</text></g>}
      </svg>
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <div className="legend"><span><b style={{ color: '#4da3ff' }}>━</b> line of scrimmage</span><span><b style={{ color: '#ffd23f' }}>━</b> first-down line</span><span><b>┅</b> where the play ended</span></div>
        <span className="grow" />
        <button className="small" onClick={() => setPaused((p) => !p)} disabled={!built || t >= 1}>{paused ? 'Resume' : 'Pause'}</button>
        <button className="small" onClick={skip} disabled={!built || t >= 1}>Skip animation</button>
      </div>
    </div>
  );
}

/** A player seen from above: drop shadow, jersey disc in the team colour, helmet-stripe in the second colour. */
function Token({ x, y, c1, c2, o = 1 }: { x: number; y: number; c1: string; c2: string; o?: number }) {
  return <g transform={`translate(${x} ${y})`} opacity={o}>
    <circle cx={1.5} cy={2.5} r={11} fill="rgba(0,0,0,.28)" />
    <circle r={11} fill={c2} />
    <circle r={8.5} fill={c1} />
    <rect x={-1.6} y={-8.5} width={3.2} height={17} fill={c2} opacity={0.9} />
  </g>;
}

function PreviewRoutes({ al, dir, concept, color }: { al: { role: string; x: number; y: number }[]; dir: 1 | -1; concept: string; color: string }) {
  const c = CONCEPTS[concept];
  if (!c) return null;
  const isRun = ['inside_run', 'outside_run', 'option'].includes(c.cat);
  const lines: React.ReactElement[] = [];
  al.forEach((p, i) => {
    let pts: [number, number][] = [];
    if (isRun && (p.role === 'RB' || (c.cat === 'option' && p.role === 'QB'))) {
      const wide = c.cat === 'outside_run' ? 12 : c.cat === 'option' ? 6 : 2;
      pts = [[p.x, p.y], [p.x + dir * 4, p.y + (i % 2 ? wide : -wide) * 0.5], [p.x + dir * 9, p.y + (i % 2 ? wide : -wide)]];
    } else if (!isRun && ['WR', 'TE', 'RB'].includes(p.role)) {
      const depth = Math.max(4, c.depth) * (p.role === 'RB' ? 0.3 : p.role === 'TE' ? 0.7 : 1) + (i % 3) * 2;
      const brk = p.y < MID ? 1 : -1;
      pts = c.cat === 'screen' && p.role === 'RB' ? [[p.x, p.y], [p.x - dir * 2, p.y + 8]] : [[p.x, p.y], [p.x + dir * depth, p.y], [p.x + dir * (depth + 2), p.y + brk * (c.depth > 20 ? 1 : 5)]];
    } else if (p.role === 'OL') pts = [[p.x, p.y], [p.x + dir * (isRun ? 2 : -1.5), p.y]];
    if (pts.length) lines.push(<polyline key={i} points={pts.map(([x, y]) => `${fx(x)},${fy(y)}`).join(' ')} fill="none" stroke={p.role === 'OL' ? '#e2e8f0' : '#fde047'} strokeWidth={3} markerEnd="url(#arr)" opacity={0.9} />);
  });
  return <g><defs><marker id="arr" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#fde047" /></marker></defs>{lines}<text x={12} y={24} fill="#fff" fontSize={18} fontWeight={700}>{c.name}</text>{void color}</g>;
}
function PreviewCoverage({ al, dir, los, def }: { al: { role: string; x: number; y: number }[]; dir: 1 | -1; los: number; def: DefCall }) {
  const cov = COVERAGES[def.coverage] ?? COVERAGES.c3;
  const zones: React.ReactElement[] = [];
  const deep = cov.deep;
  if (!cov.man && deep > 0) for (let i = 0; i < deep; i++) {
    const w = 53.3 / deep;
    zones.push(<rect key={'z' + i} x={fx(Math.min(los + dir * 12, los + dir * 30))} y={fy(i * w)} width={18 * PX} height={w * PX} fill="#fff" opacity={0.08 + (i % 2) * 0.04} stroke="#fff" strokeOpacity={0.4} />);
  }
  if (cov.man) al.filter((p) => p.role === 'CB' || p.role === 'NB').forEach((p, i) => zones.push(<circle key={'m' + i} cx={fx(p.x)} cy={fy(p.y)} r={30} fill="none" stroke="#fca5a5" strokeDasharray="4 4" strokeWidth={2} />));
  if (def.pressure !== 'none') al.filter((p) => p.role === 'LB' || (def.pressure !== 'lb' && p.role === 'S')).slice(0, def.pressure === 'zero' ? 4 : 2).forEach((p, i) => zones.push(<line key={'b' + i} x1={fx(p.x)} y1={fy(p.y)} x2={fx(los - dir * 3)} y2={fy(MID)} stroke="#f87171" strokeWidth={3} markerEnd="url(#arr2)" />));
  return <g><defs><marker id="arr2" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#f87171" /></marker></defs>{zones}<text x={W - 12} y={24} fill="#fff" fontSize={18} fontWeight={700} textAnchor="end">{cov.name}{def.pressure !== 'none' ? ' + pressure' : ''}{def.contain ? ' · contain' : ''}</text></g>;
}
