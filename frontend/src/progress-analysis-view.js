import { bindCoachSpeech, coachDialogueMarkup } from './coach-speech.js';
import { makeWeakQuizQuestion } from './context-quiz.js';
import { escapeHtml } from './layout.js';
import { accuracy } from './progress.js';

function describePeriod({ range, current, previous }) {
  const rate = accuracy(current.correct, current.questions);
  if (!current.questions) return `최근 ${range}일에 완료한 학습이 아직 없어요. 학습을 한 번 마치면 이곳에서 기록을 살펴볼 수 있어요.`;
  if (!previous.questions) return `최근 ${range}일 동안 ${current.questions.toLocaleString('ko-KR')}문제를 풀었고, 정답률은 ${rate}%예요.`;

  const volumeChange = current.questions - previous.questions;
  const accuracyChange = rate - accuracy(previous.correct, previous.questions);
  const volume = volumeChange
    ? `학습량은 ${Math.abs(volumeChange).toLocaleString('ko-KR')}문제 ${volumeChange > 0 ? '늘고' : '줄고'}` : '학습량은 같고';
  const trend = accuracyChange ? `정답률은 ${Math.abs(accuracyChange)}%p ${accuracyChange > 0 ? '올랐어요' : '내려갔어요'}.` : '정답률은 그대로예요.';
  return `직전 ${range}일과 비교해서 ${volume} ${trend}`;
}

export function mountProgressAnalysis(root, { recommended = [], requestAnalysis, onQuiz, onFirstStudy }) {
  root.innerHTML = `<section class="progress-insight progress-analysis" aria-labelledby="progress-analysis-title">
    <div class="progress-analysis-head"><div><h3 id="progress-analysis-title">AI 학습 분석</h3><p data-analysis-period></p></div>
      <button class="secondary" type="button" data-analyze hidden>AI 분석 보기</button>
    </div>
    ${coachDialogueMarkup()}
    <p class="coach-data-note" data-analysis-note hidden>기간별 문제 수, 정답 수, 학습일 수와 추천 단어 개수를 학교 AI에 보냅니다.</p>
    <div class="coach-ai-status" role="status"><span class="sync-spinner" aria-hidden="true" hidden></span><span data-analysis-status></span></div>
    ${recommended.length && onQuiz ? `<div class="progress-analysis-review">
      <p>추천 오답 · ${escapeHtml(recommended.map(word => word.english).join(' · '))}</p>
      ${requestAnalysis && recommended.some(word => !makeWeakQuizQuestion(word)) ? '<p class="coach-data-note">새 빈칸 문제가 필요한 단어는 학교 AI로 예문을 준비합니다.</p>' : ''}
      <button class="primary" type="button" data-analysis-quiz>추천 오답 퀴즈 시작</button>
    </div>` : onFirstStudy ? '<button class="secondary" type="button" data-first-study hidden>학습 시작하기</button>' : ''}
  </section>`;

  const speech = bindCoachSpeech(root);
  const button = root.querySelector('[data-analyze]');
  const periodLabel = root.querySelector('[data-analysis-period]');
  const message = root.querySelector('[data-analysis-status]');
  const note = root.querySelector('[data-analysis-note]');
  const spinner = root.querySelector('.sync-spinner');
  const firstStudy = root.querySelector('[data-first-study]');
  const answers = new Map();
  let currentPeriod, request;

  function setPeriod(period) {
    if (currentPeriod?.range === period.range) return;
    request?.abort();
    request = undefined;
    currentPeriod = period;
    periodLabel.textContent = `최근 ${period.range}일`;
    const hasRecords = period.current.questions > 0;
    button.hidden = note.hidden = !hasRecords || !requestAnalysis;
    button.disabled = false;
    button.textContent = answers.has(period.range) ? '분석 다시 보기' : 'AI 분석 보기';
    if (firstStudy) firstStudy.hidden = hasRecords;
    const prompt = hasRecords && !requestAnalysis ? ' 로그인하고 AI에 연결하면 분석을 볼 수 있어요.' : '';
    speech.say(answers.get(period.range) ?? describePeriod(period) + prompt, { animate: false });
    message.textContent = '';
    spinner.hidden = true;
  }

  button.addEventListener('click', async () => {
    if (button.hidden || button.disabled || !currentPeriod) return;
    const period = currentPeriod;
    if (answers.has(period.range)) {
      speech.say(answers.get(period.range));
      return;
    }

    const pending = new AbortController();
    request = pending;
    button.disabled = true;
    spinner.hidden = false;
    message.textContent = '선택한 기간의 기록을 살펴보고 있어요.';
    try {
      const result = await requestAnalysis({ ...period, recommendedCount: recommended.length }, pending.signal);
      if (pending.signal.aborted) return;
      if (typeof result?.advice !== 'string' || !result.advice.trim()) throw new Error('학습 분석을 읽지 못했어요.');
      const text = `${describePeriod(period)} ${result.advice.trim()}`;
      answers.set(period.range, text);
      message.textContent = '';
      button.textContent = '분석 다시 보기';
      speech.say(text);
    } catch (error) {
      if (!pending.signal.aborted) message.textContent = error.message || '잠시 후 다시 시도해 주세요.';
    } finally {
      if (!pending.signal.aborted) {
        request = undefined;
        button.disabled = false;
        spinner.hidden = true;
      }
    }
  });
  root.querySelector('[data-analysis-quiz]')?.addEventListener('click', () => onQuiz(recommended));
  firstStudy?.addEventListener('click', onFirstStudy);

  return {
    setPeriod,
    close() {
      request?.abort();
      speech.close();
    },
  };
}
