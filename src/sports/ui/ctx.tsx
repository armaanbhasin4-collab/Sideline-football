import { createContext, useContext } from 'react';
import type { SportWorld, SBox } from '../types';
import { Shield } from '../../ui/components/common';
import { rank } from '../world';

export type SScreen = 'home' | 'schedule' | 'game' | 'roster' | 'recruiting' | 'rankings' | 'bracket' | 'history' | 'saves';
export interface SCtx {
  w: SportWorld; bump: () => void; go: (s: SScreen) => void; toast: (m: string, ok?: boolean) => void;
  save: (kind: 'auto' | 'manual') => Promise<void>; openBox: (b: SBox | string) => void; openPlayer: (id: string) => void; exit: () => void;
}
export const SportCtx = createContext<SCtx>(null as any);
export const useS = () => useContext(SportCtx);

export function TeamLogo({ id, size }: { id: string; size?: 'sm' | 'lg' | 'xl' }) {
  const { w } = useS(); const s = w.schools[id]; if (!s) return null;
  return <Shield c1={s.colors[0]} c2={s.colors[1]} abbr={s.abbr} cls={size ?? ''} />;
}
export function TeamName({ id, short = false, logo = true }: { id: string; short?: boolean; logo?: boolean }) {
  const { w } = useS(); const s = w.schools[id]; if (!s) return <span>TBD</span>;
  const r = rank(w, id);
  return <span className="steam">{logo && <TeamLogo id={id} size="sm" />}{r && <small className="rk">{r}</small>}<span>{short ? s.abbr : s.name}</span>{id === w.user.schoolId && <span className="pill blue" style={{ marginLeft: 4 }}>You</span>}</span>;
}
export const pct = (w: number, l: number) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '.000');
export const letter = (v: number) => (v >= 90 ? 'A+' : v >= 85 ? 'A' : v >= 80 ? 'A-' : v >= 76 ? 'B+' : v >= 72 ? 'B' : v >= 68 ? 'B-' : v >= 64 ? 'C+' : v >= 60 ? 'C' : v >= 56 ? 'C-' : v >= 50 ? 'D' : 'F');
