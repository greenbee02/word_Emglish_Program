import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { makeContextQuestion } from '../src/context-quiz.js';
import { renderQuizReview, translationParts } from '../src/quiz-review.js';

test('저장된 한국어 강조 표현을 쓰고, 이전 예문에서는 문장에 나온 활용형을 찾는다', () => {
  assert.deepEqual(translationParts({
    meaning: '믿을 만한', exampleMeaning: '우리는 신뢰할 수 있는 팀이 필요해요.', exampleFocus: '신뢰할 수 있는',
  }), ['우리는 ', '신뢰할 수 있는', ' 팀이 필요해요.']);
  assert.deepEqual(translationParts({
    meaning: '후속 확인하다', exampleMeaning: '내일 고객에게 후속 확인해 주세요.',
  }), ['내일 고객에게 ', '후속 확인해', ' 주세요.']);
  assert.deepEqual(translationParts({
    meaning: '물', exampleMeaning: '물건을 내려놓고 물을 마셔요.',
  }), ['물건을 내려놓고 ', '물', '을 마셔요.']);
  assert.deepEqual(translationParts({
    meaning: '정리하다', exampleMeaning: '우리는 다시 검토했어요.',
  }), ['우리는 다시 검토했어요.']);
});

test('정답 확인 화면은 양쪽에서 대상 표현만 강조하고 다음 문제를 유지한다', async () => {
  const window = new Window();
  try {
    const root = window.document.body;
    const question = makeContextQuestion({
      english: 'confirm', meaning: '확인하다', example: 'Please confirm the date.', exampleMeaning: '날짜를 확인해 주세요.',
    });
    root.innerHTML = renderQuizReview(question, { correct: true, input: '<img>' }, false);
    assert.equal(root.querySelector('[lang=en] mark').textContent, 'confirm');
    assert.equal(root.querySelector('[lang=ko] mark').textContent, '확인해');
    assert.equal(root.querySelector('dd').textContent, '<img>');
    assert.equal(root.querySelector('img'), null);
    assert.equal(root.querySelector('#quiz-feedback').textContent, '정답이에요!');
    assert.equal(root.querySelector('#quiz-next').textContent, '다음 문제');
    root.innerHTML = renderQuizReview(makeContextQuestion({ ...question.word, exampleMeaning: '' }), { correct: false, input: '모름' }, true);
    assert.match(root.querySelector('[lang=ko]').textContent, /저장된 한글 해석이 없어요/);
    assert.equal(root.querySelector('#quiz-next').textContent, '결과 보기');
  } finally {
    await window.happyDOM.abort();
  }
});
