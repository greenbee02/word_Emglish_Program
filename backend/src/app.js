import { validateState } from './state.js';

const MAX_BODY_BYTES = 20 * 1024 * 1024;
const MAX_AI_BODY_BYTES = 16 * 1024;

export function parseAllowedOrigins(value = '') {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

function setCors(req, res, allowedOrigins) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const allowed = allowedOrigins.includes(origin);
  if (!allowed) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  return true;
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      req.resume();
      const error = new Error('Request body is too large');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Invalid JSON body');
    error.status = 400;
    throw error;
  }
}

export function createRequestHandler({ pool, getState, putState, authenticate, gradeAnswer, generateExample, explainReview, analyzeProgress, allowedOrigins = [] }) {
  const aiRoutes = new Map([
    ['/api/ai/grade', gradeAnswer], ['/api/ai/example', generateExample],
    ['/api/ai/coach', explainReview], ['/api/ai/progress', analyzeProgress],
  ]);
  return async function handler(req, res) {
    if (!setCors(req, res, allowedOrigins)) return sendJson(res, 403, { error: 'Origin is not allowed' });
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        await pool.query('SELECT 1');
        return sendJson(res, 200, { status: 'ok' });
      }
      if (req.method === 'POST' && aiRoutes.has(url.pathname)) {
        res.setHeader('Cache-Control', 'no-store');
        if (!authenticate) return sendJson(res, 503, { error: '인증 설정이 필요합니다.' });
        const user = await authenticate(req);
        const runAiTask = aiRoutes.get(url.pathname);
        if (!runAiTask) return sendJson(res, 503, { error: '학교 AI 설정이 아직 준비되지 않았어요.' });
        const body = await readJson(req, MAX_AI_BODY_BYTES);
        if (res.destroyed) return;
        const client = new AbortController();
        res.once('close', () => client.abort());
        const result = await runAiTask(user.id, body, client.signal);
        if (!res.destroyed) return sendJson(res, 200, result);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/state') {
        if (!authenticate) return sendJson(res, 503, { error: '인증 설정이 필요합니다.' });
        const user = await authenticate(req);
        const stored = await getState(pool, user.id);
        return sendJson(res, 200, stored ?? { state: null, version: 0, updatedAt: null });
      }
      if (req.method === 'PUT' && url.pathname === '/api/state') {
        if (!authenticate) return sendJson(res, 503, { error: '인증 설정이 필요합니다.' });
        const user = await authenticate(req);
        const body = await readJson(req);
        const validation = validateState(body?.state);
        if (!validation.valid) return sendJson(res, 400, { error: validation.message });
        if (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) return sendJson(res, 400, { error: 'expectedVersion must be a nonnegative safe integer' });
        const saved = await putState(pool, user.id, body.state, body.expectedVersion);
        if (!saved) return sendJson(res, 409, { error: '다른 기기에서 변경되었습니다. 현재 데이터를 백업한 후 서버 데이터를 다시 불러와 주세요.' });
        return sendJson(res, 200, { saved: true, ...saved });
      }
      return sendJson(res, 404, { error: 'Not found' });
    } catch (error) {
      if (res.destroyed) return;
      if (!error.status) console.error('API request failed:', error.code || error.name);
      return sendJson(res, error.status || 500, { error: error.status ? error.message : 'Internal server error' });
    }
  };
}
