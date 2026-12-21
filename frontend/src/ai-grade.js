import { requestSchoolAi } from './ai-client.js';

const VERDICT_TEXT = {
  match: 'AI가 같은 뜻으로 확인했어요.',
  mismatch: 'AI가 다른 뜻으로 판단했어요.',
  uncertain: 'AI가 같은 뜻인지 판단하기 어려워요.',
};

export const aiGradeControls = `<div class="ai-grade">
  <button type="button" class="secondary ai-grade-button">AI로 뜻 확인</button>
  <p class="ai-grade-note">단어, 등록된 뜻, 입력한 답을 학교 AI 서비스로 보내 확인합니다.</p>
  <div class="ai-grade-status" role="status">
    <span class="sync-spinner" aria-hidden="true" hidden></span>
    <span class="ai-grade-message"></span>
  </div>
</div>`;

export async function requestAiGrade(options) {
  const result = await requestSchoolAi({ ...options, path: '/api/ai/grade' });
  if (!Object.hasOwn(VERDICT_TEXT, result?.verdict) || typeof result.reason !== 'string' || !result.reason.trim()) {
    throw new Error('AI 결과를 읽지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return result;
}

export function bindAiGrade(root, { checkAnswer, onMatch }) {
  const button = root.querySelector('.ai-grade-button');
  const spinner = root.querySelector('.sync-spinner');
  const message = root.querySelector('.ai-grade-message');
  const controller = new AbortController();
  const isCurrent = () => !controller.signal.aborted && root.isConnected;

  button.addEventListener('click', async () => {
    if (button.disabled || !isCurrent()) return;
    button.disabled = true;
    spinner.hidden = false;
    message.textContent = '등록된 뜻과 비교하고 있어요.';
    try {
      const result = await checkAnswer(controller.signal);
      if (!isCurrent()) return;
      message.textContent = `${VERDICT_TEXT[result.verdict]} ${result.reason}`;
      if (result.verdict === 'match') onMatch();
    } catch (error) {
      if (!isCurrent()) return;
      message.textContent = error.message || 'AI로 뜻을 확인하지 못했어요.';
      button.disabled = false;
    } finally {
      if (isCurrent()) spinner.hidden = true;
    }
  });
  return () => controller.abort();
}
