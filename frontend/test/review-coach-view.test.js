import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountReviewCoach } from '../src/review-coach-view.js';

const words = [{ english: 'sprout' }];
const plan = {
  queue: words, weakWords: words, scheduledWords: [], freshWords: [],
  availableWords: 1, averageSession: null, focusOnReview: false,
  summary: { weakCount: 1, recentQuestions: 0, todayQuestions: 0 },
};
const greeting = '오늘은 자주 틀린 단어 1개부터 같이 볼까요?';

test('coach reveals one character at a time and both actions work during speech', async () => {
  const window = new Window();
  const root = window.document.body;
  let nextLetter, entersView;
  window.setTimeout = callback => { nextLetter = callback; return 1; };
  window.clearTimeout = () => { nextLetter = undefined; };
  window.IntersectionObserver = class {
    constructor(onVisibility) { entersView = () => onVisibility([{ isIntersecting: true }]); }
    observe() {}
    disconnect() {}
  };
  let startedWith;
  const close = mountReviewCoach(root, { plan, start: queue => { startedWith = queue; } });
  try {
    const display = root.querySelector('[data-coach-display]');
    const avatar = root.querySelector('[data-coach-avatar]');
    const skip = root.querySelector('[data-coach-skip]');
    const start = root.querySelector('[data-coach-start]');
    assert.equal(root.querySelector('[data-coach-announcement]').textContent, greeting);
    assert.equal(display.textContent, '');
    assert.equal(avatar.hasAttribute('data-speaking'), false);
    assert.equal(skip.hidden, false);
    entersView();
    assert.equal(avatar.hasAttribute('data-speaking'), true);
    nextLetter();
    assert.equal(display.textContent, '오');
    nextLetter();
    assert.equal(display.textContent, '오늘');
    start.click();
    assert.equal(startedWith, words);
    assert.equal(skip.hidden, false);
    skip.click();
    assert.equal(display.textContent, greeting);
    assert.equal(avatar.hasAttribute('data-speaking'), false);
    assert.equal(skip.hidden, true);
    assert.equal(nextLetter, undefined);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('reduced motion shows the greeting and AI tip immediately in the same bubble', async () => {
  const window = new Window();
  const root = window.document.body;
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  const advice = '틀렸던 단어를 먼저 소리 내어 읽어 보세요.';
  const close = mountReviewCoach(root, { plan, requestAdvice: async () => ({ advice }) });
  try {
    const display = root.querySelector('[data-coach-display]');
    assert.equal(display.textContent, greeting);
    root.querySelector('[data-coach-advice]').click();
    await Promise.resolve();
    assert.equal(display.textContent, advice);
    assert.equal(root.querySelector('[data-coach-avatar]').hasAttribute('data-speaking'), false);
    assert.equal(root.querySelector('[data-coach-skip]').hidden, true);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});
