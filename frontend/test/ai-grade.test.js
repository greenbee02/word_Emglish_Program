import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { aiGradeControls, bindAiGrade } from '../src/ai-grade.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

test('next word stays available during AI grading and its late verdict is ignored', async () => {
  const window = new Window();
  try {
    const { document } = window;
    document.body.innerHTML = `${aiGradeControls}<button id="next">다음 단어</button>`;
    const root = document.querySelector('.ai-grade');
    const next = document.querySelector('#next');
    let resolve, signal, accepted = false, checks = 0;
    const cancel = bindAiGrade(root, {
      checkAnswer: value => { checks++; signal = value; return new Promise(done => { resolve = done; }); },
      onMatch: () => { accepted = true; },
    });
    next.addEventListener('click', () => { cancel(); document.body.textContent = '새 단어'; });
    const button = root.querySelector('button');
    button.click();
    button.click();
    assert.equal(checks, 1);
    assert.equal(next.disabled, false);
    assert.equal(root.querySelector('.sync-spinner').hidden, false);
    next.click();
    assert.equal(signal.aborted, true);
    resolve({ verdict: 'match', reason: '같은 뜻입니다.' });
    await flush();
    assert.equal(accepted, false);
    assert.equal(document.body.textContent, '새 단어');
  } finally { await window.happyDOM.abort(); }
});

test('AI failure permits retry and only a match can change the grade', async () => {
  const window = new Window();
  try {
    window.document.body.innerHTML = aiGradeControls;
    const root = window.document.querySelector('.ai-grade');
    let calls = 0, accepted = 0;
    bindAiGrade(root, {
      checkAnswer: async () => {
        if (++calls === 1) throw new Error('서버 응답 지연');
        return { verdict: 'uncertain', reason: '문맥이 필요합니다.' };
      },
      onMatch: () => { accepted++; },
    });
    const button = root.querySelector('button');
    button.click();
    await flush();
    assert.equal(button.disabled, false);
    assert.equal(root.querySelector('.sync-spinner').hidden, true);
    assert.match(root.textContent, /서버 응답 지연/);
    button.click();
    await flush();
    assert.equal(accepted, 0);
    assert.match(root.textContent, /판단하기 어려워요/);
  } finally { await window.happyDOM.abort(); }
});
