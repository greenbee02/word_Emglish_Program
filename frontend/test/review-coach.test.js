import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewPlan } from '../src/review-coach.js';

const now = new Date(2026, 11, 22, 12);
const before = new Date(2026, 11, 21, 12).toISOString();
const earlier = new Date(2026, 11, 20, 12).toISOString();
const later = new Date(2026, 11, 23, 12).toISOString();
const learned = (id, dueAt, wrong = 0, correct = 0) => ({ id, english: id, status: 'learning', dueAt, wrong, correct });
const fresh = (id) => ({ id, english: id, status: 'new' });
const state = (words, sessions = [], settings = {}) => ({ words, sessions, settings: { dailyReview: 30, dailyNew: 10, ...settings } });

test('recommended study uses recent pace, highest wrong counts, oldest due dates and unique words', () => {
  const words = [
    learned('later', later), learned('recent-due', before), learned('weak-due', before, 12, 2),
    learned('older-due', earlier), learned('weak-future', later, 4, 3),
    fresh('new-1'), fresh('new-2'), fresh('new-3'),
  ];
  const plan = buildReviewPlan(state(words, [
    { date: before, total: 10, correct: 8 }, { date: now.toISOString(), total: 8, correct: 7 },
    { date: new Date(2026, 11, 1, 12).toISOString(), total: 100, correct: 10 },
  ], { dailyReview: 4, dailyNew: 2 }), now);
  assert.deepEqual(plan.queue.map(word => word.id), ['weak-due', 'weak-future', 'older-due', 'recent-due', 'new-1', 'new-2']);
  assert.equal(plan.averageSession, 9);
  assert.deepEqual(plan.summary, { weakCount: 2, scheduledCount: 2, newCount: 2, recentQuestions: 18, recentAccuracy: 83, todayQuestions: 8 });
  assert.equal(words[0].id, 'later');
});

test('low recent accuracy favors practice, with new words allowed when no review is available', () => {
  const sessions = [{ date: before, total: 20, correct: 10 }];
  const review = buildReviewPlan(state([learned('due', earlier), fresh('new')], sessions), now);
  assert.equal(review.focusOnReview, true);
  assert.deepEqual(review.queue.map(item => item.id), ['due']);
  const first = buildReviewPlan(state([fresh('new')], sessions), now);
  assert.deepEqual(first.queue.map(item => item.id), ['new']);
});

test('empty lists and future reviews remain empty, and the default batch is at most ten', () => {
  assert.equal(buildReviewPlan(state([]), now).queue.length, 0);
  assert.equal(buildReviewPlan(state([learned('later', later)]), now).queue.length, 0);
  const words = Array.from({ length: 14 }, (_, index) => fresh(`new-${index}`));
  assert.equal(buildReviewPlan(state(words, [], { dailyNew: 14 }), now).queue.length, 10);
  assert.equal(buildReviewPlan(state(words, [], { dailyNew: 3 }), now).queue.length, 3);
});
