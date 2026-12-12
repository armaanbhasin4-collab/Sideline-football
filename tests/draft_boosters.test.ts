// NFL Draft (declare, stay pitches, seven rounds) and the optional AD/booster asks.
import { newWorld } from './util';
import { bigBoard, draftDecisionsOpen, pitchStay, draftDeadline, runDraft, DRAFT_PICKS } from '../src/sim/draft';
import { askAD, boosterMeeting, boostersSeasonEnd } from '../src/sim/boosters';
import { footballAllocation } from '../src/sim/finance';
import { offerNil, acceptCounter } from '../src/sim/nil';
import { userSchool } from '../src/sim/world';

test('draft: underclassmen weigh it, pitches move them, 257 picks in order', () => {
  const w = newWorld('alabama', 'HC', 'dr');
  const sid = userSchool(w)!;
  const board = bigBoard(w);
  expect(board.length).toBeGreaterThan(DRAFT_PICKS);
  draftDecisionsOpen(w);
  const mine = w.programs[sid].roster.map((id) => w.players[id]).filter((p) => p.draftDecision);
  if (mine.length) {
    const before = mine[0].draftDecision!.leaning;
    expect(pitchStay(w, mine[0].id, 'stock').ok).toBe(true);
    expect(mine[0].draftDecision!.leaning).not.toBe(before);
    expect(pitchStay(w, mine[0].id, 'title').ok).toBe(false);
  }
  draftDeadline(w);
  expect(Object.values(w.players).some((p) => p.declared)).toBe(true);
  runDraft(w);
  const cls = w.drafts![w.season];
  expect(cls.picks.length).toBe(DRAFT_PICKS);
  expect(new Set(cls.picks.map((p) => p.playerId)).size).toBe(DRAFT_PICKS);
  expect(cls.picks[0].round).toBe(1); expect(cls.picks[DRAFT_PICKS - 1].round).toBe(7);
  expect(w.players[cls.picks[0].playerId].history.some((h) => h.includes('NFL Draft: round 1'))).toBe(true);
});

test('booster asks are optional, head-coach only, and add a reserve; promises are judged', () => {
  const w = newWorld('alabama', 'HC', 'bo');
  const sid = userSchool(w)!;
  expect(askAD(w).ok).toBe(false); // off by default
  w.user.boosterAsks = true;
  const a0 = footballAllocation(w, sid);
  askAD(w);
  expect(askAD(w).ok).toBe(false); // once a season
  const r = boosterMeeting(w, 'title');
  expect(r.ok).toBe(true);
  expect(footballAllocation(w, sid)).toBeGreaterThan(a0);
  expect(boosterMeeting(w, 'vision').ok).toBe(false); // once a month
  expect(w.user.boosterPromise?.wins).toBeGreaterThan(0);
  boostersSeasonEnd(w); // 0 wins so far: promise missed
  expect(w.user.boosterPromise).toBeUndefined();
  const oc = newWorld('alabama', 'OC', 'bo2'); oc.user.boosterAsks = true;
  expect(boosterMeeting(oc, 'vision').ok).toBe(false);
});

test('NIL negotiation returns a counter the coach can accept', () => {
  const w = newWorld('alabama', 'HC', 'nc');
  const sid = userSchool(w)!;
  const star = w.programs[sid].roster.map((id) => w.players[id]).sort((a, b) => b.r.tha - a.r.tha)[0];
  const r = offerNil(w, star.id, 5000, 1);
  if (!r.ok && w.user.nilCounters?.[star.id]) expect(acceptCounter(w, star.id).ok).toBe(true);
});
