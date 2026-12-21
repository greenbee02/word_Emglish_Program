export async function requestSchoolAi({ apiBase, path, getSession, userId, input, signal }) {
  const session = await getSession().catch(() => null);
  signal.throwIfAborted();
  if (!session?.access_token || session.user?.id !== userId) {
    throw new Error('다시 로그인한 뒤 AI 기능을 이용할 수 있어요.');
  }
  const deadline = AbortSignal.timeout(12_000);
  let response, result;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.any([signal, deadline]),
    });
    result = await response.json().catch(() => null);
  } catch {
    signal.throwIfAborted();
  }
  if (deadline.aborted) throw new Error('서버 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.');
  if (!response) throw new Error('AI 서버에 연결하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.');
  if (!response.ok) {
    const message = typeof result?.error === 'string' ? result.error : 'AI 서버가 준비되는 중일 수 있어요. 잠시 후 다시 시도해 주세요.';
    throw Object.assign(new Error(message), { status: response.status });
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error('AI 결과를 읽지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return result;
}
