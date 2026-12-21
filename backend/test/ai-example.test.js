import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiExampleGenerator } from '../src/ai-example.js';
import { createAiGrader } from '../src/ai-grade.js';
import { createSchoolAiClient } from '../src/school-ai.js';

const word = { word: 'follow up', meaning: '후속 확인하다', theme: 'work' };
const output = { example: 'Please follow up with the client tomorrow.', exampleMeaning: '내일 고객에게 후속 확인해 주세요.' };

test('example generation sends the selected context and keeps the target phrase usable for a quiz', async () => {
  const generate = createAiExampleGenerator(async (userId, options) => {
    assert.equal(userId, 'learner');
    assert.deepEqual(options.input, { word: 'follow up', meaning: '후속 확인하다', context: '업무 및 직장 상황' });
    return { ...output, extra: 'ignored' };
  });
  assert.deepEqual(await generate('learner', { ...word, email: 'unused@example.test' }), output);
});

test('invalid context and examples that omit the target are rejected', async () => {
  let calls = 0;
  const generate = createAiExampleGenerator(async () => {
    calls++;
    return { ...output, example: 'Please contact the client tomorrow.' };
  });
  await assert.rejects(generate('learner', { ...word, theme: 'constructor' }), { status: 400 });
  assert.equal(calls, 0);
  await assert.rejects(generate('learner', word), { status: 502 });
});

test('returns the exact Korean highlight when it is inside the translated example', async () => {
  const create = exampleFocus => createAiExampleGenerator(async () => ({ ...output, exampleFocus }));
  assert.deepEqual(await create('후속 확인해')('learner', word), { ...output, exampleFocus: '후속 확인해' });
  assert.deepEqual(await create('해석에 없는 표현')('learner', word), output);
  assert.deepEqual(await create(output.exampleMeaning)('learner', word), output);
});

test('quiz generation rejects a previously solved example even when casing or spaces differ', async () => {
  const previous = 'Please  FOLLOW UP with the client tomorrow.';
  const generate = createAiExampleGenerator(async (_userId, { input }) => {
    assert.deepEqual(input.avoidExamples, [previous]);
    return output;
  });
  await assert.rejects(generate('learner', { ...word, avoidExamples: [previous] }), { status: 502 });
});

test('answer grading and example generation share an account limit', async () => {
  let calls = 0;
  const ai = createSchoolAiClient({
    apiUrl: 'https://school.example/chat/completions/', apiKey: 'fixture',
    fetchImpl: async () => {
      calls++;
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(output) } }] });
    },
  });
  const generate = createAiExampleGenerator(ai);
  for (let i = 0; i < 20; i++) await generate('learner', word);
  const grade = createAiGrader(ai);
  await assert.rejects(grade('learner', { word: 'follow up', meaning: '후속 확인하다', answer: '나중에 확인하다' }), { status: 429 });
  assert.equal(calls, 20);
});
