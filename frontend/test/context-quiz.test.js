import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContextQuestion, makeWeakQuizQuestion, matchesContextAnswer, retireWeakQuizExample, weakQuizQuestions } from '../src/context-quiz.js';

test('빈칸은 숙어 전체를 가리고 같은 예문에 반복된 정답도 숨긴다', () => {
  const question = makeContextQuestion({
    english: 'follow up',
    example: 'Please FOLLOW  UP today and follow up tomorrow.',
    exampleMeaning: '오늘과 내일 후속 확인 (follow up)해 주세요.',
  });
  assert.equal(question.blank, 'Please ________ today and ________ tomorrow.');
  assert.equal(question.hint, '오늘과 내일 후속 확인 (________)해 주세요.');
  assert.deepEqual(question.exampleParts, ['Please ', 'FOLLOW  UP', ' today and ', 'follow up', ' tomorrow.']);
});

test('한글 뜻 모드는 여러 뜻, 한 글자 뜻, 기본 어미 차이를 채점하고 영어 모드는 단어를 채점한다', () => {
  const word = { english: 'reliable', meaning: '믿을 만한, 신뢰하는 reliable service' };
  assert.equal(matchesContextAnswer('믿을만한', word, 'meaning'), true);
  assert.equal(matchesContextAnswer('신뢰하다', word, 'meaning'), true);
  assert.equal(matchesContextAnswer('reliable', word, 'meaning'), false);
  assert.equal(matchesContextAnswer('불안한', word, 'meaning'), false);
  assert.equal(matchesContextAnswer('책', { english: 'book', meaning: '책, 예약하다' }, 'meaning'), true);
  assert.equal(matchesContextAnswer('Reliable', word, 'spelling'), true);
  assert.equal(matchesContextAnswer('믿을 만한', word, 'spelling'), false);
});

test('다른 단어의 일부로만 나온 경우에는 출제하지 않는다', () => {
  assert.equal(makeContextQuestion({ english: 'act', example: 'Please contact us.' }), null);
  assert.equal(makeContextQuestion({ english: 'deposit', example: 'She deposited her check.' }), null);
  assert.equal(makeContextQuestion({ english: 'confirm' }), null);
  assert.equal(makeContextQuestion({ english: 'C++', example: 'He writes C++ code.' }).blank, 'He writes ________ code.');
});

test('미해결 오답 중 예문이 있는 모든 단어를 누적 오답순으로 출제한다', () => {
  const words = [
    { english: 'settle', example: 'You should settle the bill.', wrong: 3, correct: 0 },
    { english: 'confirm', example: 'Please confirm the date.', wrong: 8, correct: 7 },
    { english: 'contact', example: 'Please contact me.', wrong: 30, correct: 30 },
    { english: 'arrange', wrong: 25, correct: 0 },
    ...Array.from({ length: 12 }, (_, i) => ({ english: `entry${i}`, example: `Review entry${i}.`, wrong: 1, correct: 0 })),
  ];
  const result = weakQuizQuestions(words);
  assert.equal(result.length, 14);
  assert.deepEqual(result.slice(0, 2).map(item => item.word.english), ['confirm', 'settle']);
  assert.equal(result.some(item => ['contact', 'arrange'].includes(item.word.english)), false);
  assert.equal(words[0].english, 'settle');
});

test('맞힌 예문은 다음 오답 퀴즈에서 제외하고 단어장의 기존 예문은 보존한다', () => {
  const word = { english: 'confirm', example: 'Please confirm the date.', wrong: 5, correct: 1 };
  const saved = retireWeakQuizExample(word, makeWeakQuizQuestion(word).example);
  assert.equal(saved.example, word.example);
  assert.equal(makeContextQuestion(saved).example, word.example);
  assert.equal(weakQuizQuestions([saved]).length, 0);
  assert.equal(makeWeakQuizQuestion(saved, { example: 'PLEASE confirm the date.' }), null);
  const pending = { ...saved, weakQuizExample: { example: 'Can you confirm your seat?' } };
  assert.equal(makeWeakQuizQuestion(pending).blank, 'Can you ________ your seat?');
  const completed = retireWeakQuizExample(pending, pending.weakQuizExample.example);
  assert.equal(completed.weakQuizExample, undefined);
  assert.equal(makeWeakQuizQuestion(completed), null);
  assert.equal(completed.weakQuizSolvedExamples.length, 2);
});
