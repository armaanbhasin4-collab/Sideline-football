// Durable browser persistence (IndexedDB). Saves are structured clones of WorldState with metadata.
import type { WorldState } from '../sim/types';
import { SAVE_VERSION } from '../sim/world';
import { migrate, validateWorld } from './migrate';

const DB = 'sideline-cfb', STORE = 'saves', META = 'meta';
export interface SaveMeta { id: string; name: string; updated: number; season: number; day: number; school: string; role: string; version: number; kind: 'auto' | 'manual' }

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const db = r.result; db.createObjectStore(STORE); db.createObjectStore(META); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((res, rej) => {
    const t = db.transaction(store, mode); const req = fn(t.objectStore(store));
    req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
  }));
}
export async function listSaves(): Promise<SaveMeta[]> {
  const all = await tx<any[]>(META, 'readonly', (s) => s.getAll());
  return (all as SaveMeta[]).sort((a, b) => b.updated - a.updated);
}
export async function saveWorld(w: WorldState, id: string, name: string, kind: 'auto' | 'manual', school: string, role: string) {
  const meta: SaveMeta = { id, name, updated: Date.now(), season: w.season, day: w.day, school, role, version: w.version, kind };
  await tx(STORE, 'readwrite', (s) => s.put(w, id));
  await tx(META, 'readwrite', (s) => s.put(meta, id));
  return meta;
}
export async function loadWorld(id: string): Promise<WorldState> {
  const w = await tx<WorldState>(STORE, 'readonly', (s) => s.get(id));
  if (!w) throw new Error('Save not found');
  return migrate(w);
}
export async function deleteSave(id: string) { await tx(STORE, 'readwrite', (s) => s.delete(id)); await tx(META, 'readwrite', (s) => s.delete(id)); }
export function exportWorld(w: WorldState): Blob { return new Blob([JSON.stringify(w)], { type: 'application/json' }); }
export async function importWorld(text: string): Promise<WorldState> {
  const parsed = JSON.parse(text);
  const errs = validateWorld(parsed);
  if (errs.length) throw new Error('Import rejected: ' + errs.slice(0, 5).join('; '));
  return migrate(parsed);
}
export { SAVE_VERSION };
