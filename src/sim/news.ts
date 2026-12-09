import type { WorldState, InboxMsg } from './types';
import { nextId } from './world';
export function addNews(w: WorldState, kind: string, text: string, schools: string[], people: string[]) {
  w.news.unshift({ id: nextId(w, 'n'), day: w.day, season: w.season, kind, text, schools, people });
  if (w.news.length > 2500) w.news.length = 2500;
}
export function sendInbox(w: WorldState, from: string, subject: string, body: string, kind: string, action?: InboxMsg['action']) {
  const m: InboxMsg = { id: nextId(w, 'm'), day: w.day, from, subject, body, kind, read: false, action };
  w.inbox.unshift(m);
  if (w.inbox.length > 300) w.inbox.length = 300;
  return m;
}
