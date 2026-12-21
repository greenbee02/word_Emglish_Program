import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { openExampleDialog } from '../src/example-view.js';

const word = { english: 'follow up', meaning: '후속 확인하다', example: 'We should follow up.', exampleMeaning: '후속 확인해야 해요.' };
const generated = { example: 'Please follow up with the client tomorrow.', exampleMeaning: '내일 고객에게 후속 확인해 주세요.', exampleFocus: '후속 확인해' };
const flush = () => new Promise(resolve => setImmediate(resolve));

test('generation previews the new example and replacement requires a separate save', async () => {
  const window = new Window();
  try {
    const root = window.document.body;
    const saves = [];
    const close = openExampleDialog(root, {
      word, generate: async theme => { assert.equal(theme, 'work'); return generated; },
      save: (value, previous) => { saves.push({ value, previous }); return true; },
    });
    const form = root.querySelector('form');
    form.elements.theme.value = 'work';
    form.requestSubmit();
    await flush();
    assert.match(root.querySelector('[data-existing]').textContent, /We should follow up/);
    assert.match(root.querySelector('[data-preview]').textContent, /Please follow up/);
    assert.equal(saves.length, 0);
    root.querySelector('[data-save-example]').click();
    assert.deepEqual(saves, [{ value: generated, previous: { example: word.example, exampleMeaning: word.exampleMeaning } }]);
    assert.match(root.querySelector('[data-existing]').textContent, /Please follow up/);
    assert.equal(root.querySelector('[data-preview]').hidden, true);
    close();
  } finally { await window.happyDOM.abort(); }
});

test('closing a pending example drops its response without saving', async () => {
  const window = new Window();
  try {
    const root = window.document.body;
    let resolve, signal;
    const close = openExampleDialog(root, {
      word,
      generate: (_theme, requestSignal) => { signal = requestSignal; return new Promise(done => { resolve = done; }); },
      save: () => assert.fail('a closed example dialog must not save'),
    });
    root.querySelector('form').requestSubmit();
    close();
    assert.equal(signal.aborted, true);
    resolve(generated);
    await flush();
    assert.equal(root.querySelector('dialog'), null);
  } finally { await window.happyDOM.abort(); }
});
