const HOUR_MS = 60 * 60 * 1000;

export function aiError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function createSchoolAiClient({ apiUrl, apiKey, apiKeyHeader = 'Authorization', fetchImpl = fetch, now = Date.now } = {}) {
  const key = apiKey?.trim();
  if (!apiUrl?.trim() || !key) return null;
  const endpoint = URL.parse(apiUrl.trim());
  const header = apiKeyHeader.trim().toLowerCase();
  if (endpoint?.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.hash ||
      !/\/chat\/completions\/?$/.test(endpoint.pathname) || !['authorization', 'api-key', 'x-api-key'].includes(header)) {
    console.error('School AI configuration is invalid. Check AI_API_URL and AI_API_KEY_HEADER.');
    return null;
  }
  const headers = { [header]: header === 'authorization' ? `Bearer ${key}` : key, 'Content-Type': 'application/json' };
  const userRequests = new Map();
  let currentHour = -1;
  let totalRequests = 0;

  return async function completeJson(userId, { instructions, input, signal: clientSignal }) {
    clientSignal?.throwIfAborted();
    const hour = Math.floor(now() / HOUR_MS);
    if (hour !== currentHour) {
      currentHour = hour;
      totalRequests = 0;
      userRequests.clear();
    }
    const count = userRequests.get(userId) || 0;
    if (count >= 20 || totalRequests >= 200) {
      throw aiError(429, '이번 시간의 AI 사용 한도에 도달했습니다. 다음 시간에 다시 시도해 주세요.');
    }
    userRequests.set(userId, count + 1);
    totalRequests++;

    const deadline = AbortSignal.timeout(8_000);
    const signal = clientSignal ? AbortSignal.any([clientSignal, deadline]) : deadline;
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST', headers, redirect: 'error', signal,
        body: JSON.stringify({
          model: 'gpt-6-luna',
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content: JSON.stringify(input) },
          ],
          store: false,
          reasoning_effort: 'low',
          max_completion_tokens: 512,
          response_format: { type: 'json_object' },
        }),
      });
      if (!response.ok) {
        console.error('School AI returned status:', response.status);
        await response.body?.cancel();
      } else {
        const choice = (await response.json())?.choices?.[0];
        if (choice?.finish_reason === 'stop' && !choice.message?.refusal && typeof choice.message?.content === 'string') {
          return JSON.parse(choice.message.content);
        }
      }
    } catch {
      clientSignal?.throwIfAborted();
      if (deadline.aborted) throw aiError(504, 'AI 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.');
    }
    throw aiError(502, '학교 AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.');
  };
}
