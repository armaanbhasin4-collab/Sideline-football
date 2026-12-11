// Game art: nav icons and the stadium scene used on the title and home screens.
import { useMemo } from 'react';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ICONS: Record<string, React.ReactElement> = {
  home: <><path d="M3 11.5 12 4l9 7.5" {...P} /><path d="M5.5 10v9.5h13V10" {...P} /><path d="M10 19.5v-5h4v5" {...P} /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" {...P} /><path d="M3.5 9.5h17M8 3v4M16 3v4" {...P} /><path d="M8 13h2M14 13h2M8 16.5h2" {...P} /></>,
  game: <><ellipse cx="12" cy="12" rx="9.5" ry="5.6" transform="rotate(-35 12 12)" {...P} /><path d="M9.2 14.8l5.6-5.6M10.4 11.4l2.2 2.2M11.8 10l2.2 2.2M9 12.8l2.2 2.2" {...P} /></>,
  roster: <><rect x="5" y="4.5" width="14" height="16" rx="2" {...P} /><path d="M9 3.5h6v3H9z" {...P} /><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4" {...P} /></>,
  practice: <><path d="M12 3.5 6.5 19h11z" {...P} /><path d="M4 20.5h16M8.6 13h6.8M10.2 8.5h3.6" {...P} /></>,
  scheme: <><path d="M4.5 5.5l4 4m0-4-4 4" {...P} /><circle cx="17.5" cy="17" r="2.6" {...P} /><path d="M7 13c0 4 4 6 7.5 4.5M11 4.5c4-.5 7 1.8 7.5 6" {...P} /><path d="M16.3 8.7l2.2 1.9 1.6-2.4" {...P} /></>,
  recruiting: <><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" {...P} /></>,
  portal: <><path d="M4 8h13l-3-3M20 16H7l3 3" {...P} /></>,
  career: <><circle cx="9" cy="8" r="3.2" {...P} /><path d="M3.5 19.5c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2" {...P} /><circle cx="17" cy="9" r="2.4" {...P} /><path d="M16 13.8c2.3 0 4 1.5 4.5 4.2" {...P} /></>,
  finances: <><circle cx="12" cy="12" r="8.5" {...P} /><path d="M14.8 9c-.4-1.2-1.6-1.8-2.8-1.8-1.6 0-2.8.9-2.8 2.2 0 3 5.6 1.6 5.6 4.6 0 1.3-1.2 2.3-2.8 2.3-1.3 0-2.5-.7-2.9-1.9M12 5.6v1.6M12 16.4V18" {...P} /></>,
  world: <><circle cx="12" cy="12" r="8.5" {...P} /><path d="M3.5 12h17M12 3.5c2.6 2.6 3.8 5.4 3.8 8.5s-1.2 5.9-3.8 8.5c-2.6-2.6-3.8-5.4-3.8-8.5S9.4 6.1 12 3.5z" {...P} /></>,
  playoff: <><path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z" {...P} /><path d="M7.5 6H4.5c0 3 1.4 4.6 3.4 4.8M16.5 6h3c0 3-1.4 4.6-3.4 4.8M12 13v3.5M8.5 20h7l-.8-3.5H9.3z" {...P} /></>,
  nil: <><rect x="3.5" y="6.5" width="17" height="11" rx="2" {...P} /><circle cx="12" cy="12" r="2.6" {...P} /><path d="M6.5 9.5v5M17.5 9.5v5" {...P} /></>,
  saves: <><path d="M5 4.5h11l3 3V19.5H5z" {...P} /><path d="M8 4.5v4.5h7V4.5M8 19.5v-5.5h8v5.5" {...P} /></>,
};
export function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden>{ICONS[name] ?? ICONS.home}</svg>;
}

/**
 * A daylight stadium: sky, two decks of crowd in the home team's colours, light towers, the home
 * name on the facade, and a striped field in perspective with painted end zones.
 */
export function Stadium({ c1, c2, name, c3, seed = 7 }: { c1: string; c2: string; name: string; c3?: string; seed?: number }) {
  const art = useMemo(() => {
    let s = seed * 9301 + 49297;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const crowdCols = [c1, c1, c1, c2, '#ffffff', c3 ?? c2, '#f2c9a0', '#7a4a2b', '#2b2b2b'];
    const dots: React.ReactElement[] = [];
    const deck = (y0: number, rows: number, x0: number, x1: number, gap: number, r: number, key: string) => {
      for (let row = 0; row < rows; row++) {
        const y = y0 + row * gap;
        const inset = (rows - row) * 6;
        for (let x = x0 + inset; x < x1 - inset; x += gap * 0.95) {
          dots.push(<circle key={`${key}${row}-${x | 0}`} cx={x + (rnd() - 0.5) * 3} cy={y + (rnd() - 0.5) * 2} r={r} fill={crowdCols[(rnd() * crowdCols.length) | 0]} />);
        }
      }
    };
    deck(96, 6, 70, 1130, 13, 4.6, 'u');
    deck(196, 4, 40, 1160, 12, 4.2, 'l');
    // field in perspective: top edge y=262 (x 150..1050), bottom edge y=420 (x -260..1460)
    const lines = 22, yT = 262, yB = 420;
    const xAt = (t: number, y: number) => { const k = (y - yT) / (yB - yT); const top = 150 + t * 900, bot = -260 + t * 1720; return top + (bot - top) * k; };
    const stripes: React.ReactElement[] = [];
    for (let i = 0; i < lines; i++) {
      const t0 = i / lines, t1 = (i + 1) / lines;
      const end = i === 0 || i === lines - 1;
      const fill = end ? (i === 0 ? c1 : c1) : i % 2 ? '#2a9a49' : '#33a853';
      stripes.push(<polygon key={'s' + i} points={`${xAt(t0, yT)},${yT} ${xAt(t1, yT)},${yT} ${xAt(t1, yB)},${yB} ${xAt(t0, yB)},${yB}`} fill={fill} />);
      if (!end || i === 0) stripes.push(<line key={'l' + i} x1={xAt(t1, yT)} y1={yT} x2={xAt(t1, yB)} y2={yB} stroke="#fff" strokeWidth={i === 10 ? 3 : 1.6} opacity={0.85} />);
    }
    return { dots, stripes, xAt };
  }, [c1, c2, c3, seed]);
  const tower = (x: number, flip: number) => <g key={x} transform={`translate(${x} 0) scale(${flip} 1)`}>
    <rect x={-4} y={20} width={8} height={170} fill="#9aa7a0" /><rect x={-2} y={20} width={2} height={170} fill="#c9d3cd" />
    <rect x={-34} y={2} width={68} height={34} rx={3} fill="#58635d" />
    {[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={-30 + c * 12.4} y={6 + r * 9.6} width={9} height={7} rx={1.5} fill="#fffbe0" />))}
  </g>;
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5cb8ff" /><stop offset="1" stopColor="#d6efff" /></linearGradient>
        <linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9dfdb" /><stop offset="1" stopColor="#aeb8b2" /></linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#sky)" />
      {[[180, 46, 1], [820, 30, 1.3], [1050, 70, 0.8]].map(([x, y, k], i) => <g key={i} fill="#fff" opacity={0.9} transform={`translate(${x} ${y}) scale(${k})`}><ellipse cx="0" cy="0" rx="46" ry="14" /><ellipse cx="-22" cy="-8" rx="22" ry="14" /><ellipse cx="18" cy="-12" rx="26" ry="17" /></g>)}
      {tower(40, 1)}{tower(1160, -1)}
      {/* upper deck */}
      <path d="M40 86 Q600 60 1160 86 L1180 190 L20 190 Z" fill="url(#bowl)" />
      <path d="M40 86 Q600 60 1160 86" fill="none" stroke="#7d8983" strokeWidth={4} />
      {/* press box */}
      <rect x={470} y={52} width={260} height={30} rx={4} fill="#3b4540" /><rect x={480} y={58} width={240} height={14} rx={2} fill="#9ed8ff" opacity={0.8} />
      {/* facade band with the home name */}
      <rect x={20} y={184} width={1160} height={18} fill={c1} /><rect x={20} y={184} width={1160} height={3} fill={c2} />
      <text x={600} y={199} textAnchor="middle" fill={c2} style={{ font: '400 15px Graduate, Georgia, serif', letterSpacing: '6px' }}>{name}</text>
      {/* lower deck */}
      <path d="M0 202 L1200 202 L1200 262 L0 262 Z" fill="#c3ccc7" />
      <g>{art.dots}</g>
      {/* sideline wall */}
      <rect x={0} y={252} width={1200} height={12} fill={c1} /><rect x={0} y={262} width={1200} height={2} fill="#fff" />
      <g>{art.stripes}</g>
      {/* goal posts */}
      {[0, 1].map((side) => { const t = side ? 21 / 22 : 1 / 22; const x = art.xAt(t, 300); const dir = side ? 1 : -1; return <g key={side} stroke="#ffd23f" strokeWidth={5} strokeLinecap="round" fill="none"><path d={`M${x + dir * 30} 330 L${x + dir * 30} 300`} /><path d={`M${x + dir * 30 - 40} 300 L${x + dir * 30 + 40} 300`} /><path d={`M${x + dir * 30 - 40} 300 L${x + dir * 30 - 40} 238 M${x + dir * 30 + 40} 300 L${x + dir * 30 + 40} 238`} /></g>; })}
    </svg>
  );
}
