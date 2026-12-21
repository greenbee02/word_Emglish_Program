import { escapeHtml } from './layout.js';
import { bindCoachSpeech } from './coach-speech.js';

const mascotUrl = new URL('./assets/review-coach.webp', import.meta.url).href;

export function mountReviewCoach(root, { plan, start, requestAdvice }) {
  const { queue, summary } = plan;
  const groups = [
    { label: '자주 틀린 단어', words: plan.weakWords },
    { label: '복습일이 된 단어', words: plan.scheduledWords },
    { label: '새 단어', words: plan.freshWords },
  ];
  const first = groups.find(group => group.words.length);
  const greeting = first
    ? `오늘은 ${first.label} ${first.words.length}개부터 같이 볼까요?`
    : plan.availableWords ? '지금 추천할 단어가 없어요. 복습할 단어가 생기면 알려드릴게요.' : '단어를 추가하면 오늘 공부할 분량을 추천해 드릴게요.';
  const recent = summary.recentQuestions ? `최근 7일 ${summary.recentQuestions}문제 · 정답률 ${summary.recentAccuracy}%` : '최근 7일 학습 기록이 없어요.';
  const reason = plan.focusOnReview
    ? '최근 정답률을 바탕으로 오늘은 오답과 예정된 복습에 집중해요.'
    : plan.averageSession === null ? '최근 학습 기록이 쌓이면 추천 분량이 달라져요.' : `최근 한 번에 평균 ${plan.averageSession}문제를 푼 기록을 반영했어요.`;
  root.innerHTML = `<section class="panel review-coach" aria-labelledby="review-coach-title">
    <div class="review-coach-head"><div><h2 id="review-coach-title">오늘의 복습 코치</h2>
      <p>${queue.length ? `오늘 추천 ${queue.length}개` : plan.availableWords ? '지금 추천할 단어가 없어요.' : '단어를 추가하면 오늘 공부할 분량을 추천해요.'}</p></div>
      ${queue.length ? '<button class="primary" type="button" data-coach-start>추천 단어 학습 시작</button>' : ''}
    </div>
    <div class="coach-dialogue">
      <div class="coach-mascot" data-coach-avatar aria-hidden="true">
        <img src="${mascotUrl}" width="384" height="384" alt="" draggable="false">
        <span class="coach-mouth"></span>
      </div>
      <div class="coach-bubble">
        <p class="coach-speech" aria-hidden="true"><span data-coach-full-text></span><span data-coach-display></span></p>
        <span class="coach-announcement" role="status" tabindex="-1" data-coach-announcement></span>
        <div class="coach-speech-actions"><button type="button" data-coach-skip hidden>전체 보기</button></div>
      </div>
    </div>
    ${queue.length ? `<ul class="coach-counts" aria-label="추천 학습 순서">${groups.map(({ label, words }) => `<li><span>${label}</span><strong>${words.length}<small>개</small></strong>${words.length ? `<small class="coach-words">${escapeHtml(words.slice(0, 3).map(word => word.english).join(' · '))}${words.length > 3 ? ` 외 ${words.length - 3}개` : ''}</small>` : ''}</li>`).join('')}</ul>
      <p class="coach-reason">${reason}</p>` : ''}
    <p class="coach-history">${recent}${summary.todayQuestions ? ` · 오늘 ${summary.todayQuestions}문제 학습` : ''}</p>
    ${queue.length && requestAdvice ? `<div class="coach-ai">
      <button class="secondary" type="button" data-coach-advice>AI 학습 팁 보기</button>
      <p class="coach-data-note">추천 분량과 학습 통계를 학교 AI 서비스로 보냅니다.</p>
      <div class="coach-ai-status" role="status"><span class="sync-spinner" aria-hidden="true" hidden></span><span data-coach-message></span></div>
    </div>` : ''}
  </section>`;

  const speech = bindCoachSpeech(root);
  speech.say(greeting);
  root.querySelector('[data-coach-start]')?.addEventListener('click', () => start(queue));
  const button = root.querySelector('[data-coach-advice]');
  if (!button) return speech.close;
  const message = root.querySelector('[data-coach-message]');
  const spinner = root.querySelector('.sync-spinner');
  const controller = new AbortController();
  const isCurrent = () => !controller.signal.aborted && root.isConnected;

  button.addEventListener('click', async () => {
    if (button.disabled || !isCurrent()) return;
    button.disabled = true;
    spinner.hidden = false;
    message.textContent = '오늘의 추천을 바탕으로 학습 팁을 만들고 있어요.';
    try {
      const result = await requestAdvice(summary, controller.signal);
      if (!isCurrent()) return;
      if (typeof result?.advice !== 'string' || !result.advice.trim()) throw new Error('학습 팁을 읽지 못했어요. 다시 시도해 주세요.');
      message.textContent = '학습 팁이 말풍선에 도착했어요.';
      speech.say(result.advice.trim());
    } catch (error) {
      if (!isCurrent()) return;
      message.textContent = error.message || 'AI 학습 팁을 가져오지 못했어요.';
      button.disabled = false;
    } finally {
      if (isCurrent()) spinner.hidden = true;
    }
  });
  return () => {
    controller.abort();
    speech.close();
  };
}
