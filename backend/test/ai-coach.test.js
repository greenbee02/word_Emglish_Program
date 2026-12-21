import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiCoach } from '../src/ai-coach.js';

const summary = { weakCount: 3, scheduledCount: 5, newCount: 2, recentQuestions: 40, recentAccuracy: 75, todayQuestions: 10 };

test('coach sends only aggregate counts and returns a short Korean tip', async () => {
  const advice = '먼저 자주 틀린 단어의 뜻을 떠올린 다음 복습일이 된 단어를 확인하세요.';
  const coach = createAiCoach(async (_id, { input }) => { assert.deepEqual(input, summary); return { advice }; });
  assert.deepEqual(await coach('learner', { ...summary, email: 'unused@example.test', words: ['private'] }), { advice });
});

test('inconsistent totals and unexpected AI output cannot become a tip', async () => {
  let calls = 0;
  const coach = createAiCoach(async () => { calls++; return { advice: 'invalid' }; });
  await assert.rejects(coach('learner', { ...summary, todayQuestions: 41 }), { status: 400 });
  await assert.rejects(coach('learner', { ...summary, newCount: 22 }), { status: 400 });
  assert.equal(calls, 0);
  await assert.rejects(coach('learner', summary), { status: 502 });
});
