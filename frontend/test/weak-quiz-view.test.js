import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { openWeakQuizDialog } from '../src/weak-quiz-view.js';

const saved = { id: 'confirm', english: 'confirm', meaning: '확인하다', example: 'Please confirm the date.', wrong: 3 };
const missing = { id: 'arrange', english: 'arrange', meaning: '정리하다', wrong: 3 };
const unused = { id: 'submit', english: 'submit', meaning: '제출하다', wrong: 3 };
const practice = { example: 'Please arrange the documents.', exampleMeaning: '서류를 정리해 주세요.', exampleFocus: '정리해' };
const flush = () => new Promise(resolve => setImmediate(resolve));

test('선택한 단어에만 생성 요청을 보내고 기존 예문과 함께 퀴즈를 자동으로 시작한다', async () => {
  const window = new Window();
  const root = window.document.body;
  let resolve;
  const calls = [], starts = [];
  const close = openWeakQuizDialog(root, {
    words: [saved, missing, unused],
    generate: word => { calls.push(word.id); return new Promise(done => { resolve = done; }); },
    start: prepared => { starts.push(prepared); return true; },
  });
  try {
    assert.equal(root.querySelector('[type=submit]').disabled, true);
    root.querySelector('[value=confirm]').click();
    root.querySelector('[value=arrange]').click();
    root.querySelector('form').requestSubmit();
    assert.deepEqual(calls, ['arrange']);
    assert.equal(starts.length, 0);
    assert.equal(root.querySelector('.sync-spinner').hidden, false);
    resolve(practice);
    await flush();
    assert.deepEqual(starts, [[{ word: saved, generated: undefined }, { word: missing, generated: practice }]]);
    assert.equal(root.querySelector('dialog'), null);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('오답 횟수별로 10개 넘게 선택하고 그룹 안에서 개별 선택을 바꿀 수 있다', async () => {
  const window = new Window();
  const root = window.document.body;
  const groupWords = Array.from({ length: 12 }, (_, index) => ({
    id: `word-${index}`, english: `word${index}`, meaning: '단어', example: `Review word${index} now.`, wrong: 3,
  }));
  const starts = [];
  const close = openWeakQuizDialog(root, {
    words: [...groupWords, { ...unused, wrong: 1 }],
    generate: async () => assert.fail('예문이 있는 단어에 생성 요청을 보내면 안 된다'),
    start: prepared => { starts.push(prepared); return true; },
  });
  try {
    const group = root.querySelector('[name=wrong-count][value="3"]');
    const last = root.querySelector('[value="word-11"]');
    group.click();
    assert.equal(root.querySelectorAll('[name=word]:checked').length, 12);
    assert.equal(root.querySelector('[value=submit]').checked, false);
    last.click();
    assert.equal(group.indeterminate, true);
    root.querySelector('form').requestSubmit();
    assert.deepEqual(starts[0].map(({ word }) => word.id), groupWords.slice(0, -1).map(word => word.id));
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('한글 뜻이 없는 단어가 영어 입력 모드에서는 출제된다', async () => {
  const window = new Window();
  const root = window.document.body;
  const englishOnly = { ...saved, meaning: 'verify' };
  const close = openWeakQuizDialog(root, {
    words: [englishOnly],
    start: (selected, direction) => {
      assert.equal(selected[0].word, englishOnly);
      assert.equal(direction, 'spelling');
      return true;
    },
  });
  try {
    const direction = root.querySelector('[name=direction]');
    const word = root.querySelector('[name=word]');
    assert.equal(direction.value, 'meaning');
    assert.equal(word.disabled, true);
    direction.value = 'spelling';
    direction.dispatchEvent(new window.Event('change'));
    assert.equal(word.disabled, false);
    word.click();
    root.querySelector('form').requestSubmit();
    assert.equal(root.querySelector('dialog'), null);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('AI 사용 한도가 반환되면 다음 요청을 보내지 않고 준비된 문제로 시작할 수 있다', async () => {
  const window = new Window();
  const root = window.document.body;
  const later = { id: 'review', english: 'review', meaning: '검토하다', wrong: 3 };
  const calls = [], starts = [];
  const close = openWeakQuizDialog(root, {
    words: [saved, missing, unused, later],
    generate: async word => {
      calls.push(word.id);
      if (word.id === 'arrange') return practice;
      throw Object.assign(new Error('이번 시간의 AI 사용 한도에 도달했습니다.'), { status: 429 });
    },
    start: prepared => { starts.push(prepared); return true; },
  });
  try {
    root.querySelector('[name=wrong-count]').click();
    root.querySelector('form').requestSubmit();
    await flush();
    assert.deepEqual(calls, ['arrange', 'submit']);
    assert.match(root.querySelector('.example-message').textContent, /AI 사용 한도.*새 예문 2개/);
    root.querySelector('[data-start-ready]').click();
    assert.deepEqual(starts[0].map(({ word }) => word.id), ['confirm', 'arrange']);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('예문 일부가 실패하면 준비된 문제만 시작할 수 있다', async () => {
  const window = new Window();
  const root = window.document.body;
  const starts = [];
  const close = openWeakQuizDialog(root, {
    words: [saved, missing],
    generate: async () => { throw new Error('학교 AI 응답이 늦어지고 있어요.'); },
    start: prepared => { starts.push(prepared); return true; },
  });
  try {
    root.querySelector('[value=confirm]').click();
    root.querySelector('[value=arrange]').click();
    root.querySelector('form').requestSubmit();
    await flush();
    assert.equal(starts.length, 0);
    assert.match(root.querySelector('.example-message').textContent, /1개 생성 실패/);
    assert.equal(root.querySelector('[data-start-ready]').hidden, false);
    root.querySelector('[data-start-ready]').click();
    assert.deepEqual(starts, [[{ word: saved, generated: undefined }]]);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});

test('창을 닫은 뒤 늦게 도착한 예문은 퀴즈를 열지 않는다', async () => {
  const window = new Window();
  const root = window.document.body;
  let resolve, signal;
  const close = openWeakQuizDialog(root, {
    words: [missing],
    generate: (_word, requestSignal) => { signal = requestSignal; return new Promise(done => { resolve = done; }); },
    start: () => assert.fail('취소된 퀴즈는 시작할 수 없다'),
  });
  try {
    root.querySelector('[value=arrange]').click();
    root.querySelector('form').requestSubmit();
    root.querySelector('.dialog-close').click();
    assert.equal(signal.aborted, true);
    resolve(practice);
    await flush();
    assert.equal(root.querySelector('dialog'), null);
  } finally {
    close();
    await window.happyDOM.abort();
  }
});
