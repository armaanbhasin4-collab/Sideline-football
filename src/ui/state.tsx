import { createContext, useContext } from 'react';
import type { WorldState } from '../sim/types';
export type Screen = 'home' | 'calendar' | 'game' | 'roster' | 'practice' | 'scheme' | 'recruiting' | 'portal' | 'career' | 'finances' | 'nil' | 'world' | 'playoff' | 'saves';
export interface Ctx {
  w: WorldState; tick: number; bump: () => void; go: (s: Screen, arg?: string) => void; screen: Screen; arg?: string;
  toast: (msg: string, ok?: boolean) => void; openPlayer: (id: string) => void; openSchool: (id: string) => void; openCoach: (id: string) => void;
  save: (kind: 'auto' | 'manual', name?: string) => Promise<void>; load: (id: string) => Promise<void>; newCareer: () => Promise<void>; prefs: Prefs; setPrefs: (p: Prefs) => void; watch: (c: import('../sim/types').Ceremony) => void; spectate: (gameId: string) => void;
}
export interface Prefs { animSpeed: number; reducedMotion: boolean; detail: 'basic' | 'advanced'; autoReveals?: boolean }
export const WorldCtx = createContext<Ctx>(null as any);
export const useW = () => useContext(WorldCtx);
export const money = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
/** localStorage can be missing or throw (private modes, sandboxed frames): never let it crash the game. */
export const ls = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
