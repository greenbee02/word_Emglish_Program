import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiProgressAnalysis } from '../src/ai-progress.js';

const summary = {
  range: 30, current: { questions: 50, correct: 35, days: 4 },
  previous: { questions: 42, correct: 22, days: 3 }, recommendedCount: 2,
};

test('학습 분석에는 기간별 집계와 추천 개수만 전달한다', async () => {
  const advice = '정답률이 좋아진 흐름을 이어가요. 추천한 오답은 문장 속에서 다시 풀어 보세요.';
  const analyze = createAiProgressAnalysis(async (id, { input }) => {
    assert.equal(id, 'learner');
    assert.deepEqual(input, summary);
    return { advice };
  });
  assert.deepEqual(await analyze('learner', {
    ...summary, email: 'unused@example.test', current: { ...summary.current, words: ['private'] },
  }), { advice });
});

test('기록이 없거나 집계가 맞지 않으면 AI를 호출하지 않는다', async () => {
  const analyze = createAiProgressAnalysis(() => assert.fail('잘못된 기록을 AI에 보내면 안 된다'));
  await assert.rejects(analyze('learner', { ...summary, current: { questions: 0, correct: 0, days: 0 } }), { status: 400 });
  await assert.rejects(analyze('learner', { ...summary, previous: { questions: 0, correct: 1, days: 1 } }), { status: 400 });
  await assert.rejects(analyze('learner', { ...summary, range: 14 }), { status: 400 });
});
