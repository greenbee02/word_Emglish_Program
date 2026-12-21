import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createAiGrader } from '../src/ai-grade.js';
import { createRequestHandler } from '../src/app.js';
import { createSchoolAiClient } from '../src/school-ai.js';

const config = { apiUrl: 'https://school-api.example/chat/completions/', apiKey: 'fixture-key' };
const input = { word: 'deposit', meaning: '예치하다', answer: '은행에 돈을 맡기다' };
const verdict = { verdict: 'match', reason: '두 표현 모두 돈을 금융기관에 맡긴다는 뜻입니다.' };
const complete = () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(verdict) } }] });

test('school Chat Completions receives the Luna model and answer fields only', async () => {
  let sent;
  const grade = createAiGrader(createSchoolAiClient({ ...config, fetchImpl: async (url, options) => {
    sent = { url: url.href, ...options, body: JSON.parse(options.body) };
    return complete();
  } }));
  assert.deepEqual(await grade('learner', { ...input, email: 'unused@example.test' }), verdict);
  assert.equal(sent.url, config.apiUrl);
  assert.equal(sent.method, 'POST');
  assert.equal(sent.headers.authorization, 'Bearer fixture-key');
  assert.equal(sent.redirect, 'error');
  assert.equal(sent.body.model, 'gpt-6-luna');
  assert.equal(sent.body.reasoning_effort, 'low');
  assert.deepEqual(JSON.parse(sent.body.messages[1].content), input);
});

test('oversized input and malformed provider replies do not produce a grade', async () => {
  let calls = 0;
  const grade = createAiGrader(createSchoolAiClient({ ...config, fetchImpl: async () => {
    calls++;
    return Response.json({ choices: [{ finish_reason: 'length', message: { content: JSON.stringify(verdict) } }] });
  } }));
  await assert.rejects(grade('learner', { ...input, answer: '한'.repeat(501) }), { status: 400 });
  assert.equal(calls, 0);
  await assert.rejects(grade('learner', input), { status: 502 });
  assert.equal(calls, 1);
});

test('the per-account hourly limit resets at the next hour', async () => {
  let now = 0;
  const grade = createAiGrader(createSchoolAiClient({ ...config, fetchImpl: async () => complete(), now: () => now }));
  for (let i = 0; i < 20; i++) await grade('learner', input);
  await assert.rejects(grade('learner', input), { status: 429 });
  assert.deepEqual(await grade('other-learner', input), verdict);
  now = 3_600_000;
  assert.deepEqual(await grade('learner', input), verdict);
});

test('AI route allows browser preflight and requires an authenticated account', async () => {
  let gradedFor;
  const handler = createRequestHandler({
    allowedOrigins: ['https://words.example'],
    authenticate: async req => {
      if (req.headers.authorization !== 'Bearer session') throw Object.assign(new Error('로그인이 필요합니다.'), { status: 401 });
      return { id: 'verified-learner' };
    },
    gradeAnswer: async (userId, body) => { gradedFor = userId; assert.deepEqual(body, input); return verdict; },
  });
  async function send(method, authorization, origin = 'https://words.example') {
    const req = Readable.from([Buffer.from(JSON.stringify(input))]);
    Object.assign(req, { method, url: '/api/ai/grade', headers: { origin, authorization } });
    const res = new EventEmitter();
    const headers = {};
    Object.assign(res, {
      setHeader: (key, value) => { headers[key] = value; },
      writeHead: status => { res.status = status; },
      end: body => { res.body = body && JSON.parse(body); },
    });
    await handler(req, res);
    return { status: res.status, body: res.body, headers };
  }
  const preflight = await send('OPTIONS');
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers['Access-Control-Allow-Methods'], /POST/);
  assert.equal((await send('POST')).status, 401);
  assert.equal((await send('POST', 'Bearer session', 'https://other.example')).status, 403);
  assert.equal(gradedFor, undefined);
  const reply = await send('POST', 'Bearer session');
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body, verdict);
  assert.equal(gradedFor, 'verified-learner');
});
