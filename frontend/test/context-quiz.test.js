import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContextQuestion, WEAK_QUIZ_LIMIT, weakQuizQuestions } from '../src/context-quiz.js';

test('빈칸은 숙어 전체를 가리고 같은 예문에 반복된 정답도 숨긴다', () => {
  const question = makeContextQuestion({
    english: 'follow up',
    example: 'Please FOLLOW  UP today and follow up tomorrow.',
    exampleMeaning: '오늘과 내일 후속 확인 (follow up)해 주세요.',
  });
  assert.equal(question.blank, 'Please ________ today and ________ tomorrow.');
  assert.equal(question.hint, '오늘과 내일 후속 확인 (________)해 주세요.');
});

test('다른 단어의 일부로만 나온 경우에는 출제하지 않는다', () => {
  assert.equal(makeContextQuestion({ english: 'act', example: 'Please contact us.' }), null);
  assert.equal(makeContextQuestion({ english: 'deposit', example: 'She deposited her check.' }), null);
  assert.equal(makeContextQuestion({ english: 'confirm' }), null);
  assert.equal(makeContextQuestion({ english: 'C++', example: 'He writes C++ code.' }).blank, 'He writes ________ code.');
});

test('미해결 오답 중 예문이 있는 단어를 누적 오답순으로 최대 열 문제 고른다', () => {
  const words = [
    { english: 'settle', example: 'You should settle the bill.', wrong: 3, correct: 0 },
    { english: 'confirm', example: 'Please confirm the date.', wrong: 8, correct: 7 },
    { english: 'contact', example: 'Please contact me.', wrong: 30, correct: 30 },
    { english: 'arrange', wrong: 25, correct: 0 },
    ...Array.from({ length: 12 }, (_, i) => ({ english: `entry${i}`, example: `Review entry${i}.`, wrong: 1, correct: 0 })),
  ];
  const result = weakQuizQuestions(words);
  assert.equal(result.length, WEAK_QUIZ_LIMIT);
  assert.deepEqual(result.slice(0, 2).map(item => item.word.english), ['confirm', 'settle']);
  assert.equal(result.some(item => ['contact', 'arrange'].includes(item.word.english)), false);
  assert.equal(words[0].english, 'settle');
});
