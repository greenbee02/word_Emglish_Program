import { aiError } from './school-ai.js';

const INSTRUCTIONS = [
  '영어 단어 학습자의 기록을 설명하는 코치다. 입력은 앱에서 집계한 최근 기간과 직전 같은 길이의 기간의 기록이다.',
  'current와 previous의 questions는 푼 문제 수, correct는 정답 수, days는 실제 학습한 날 수다.',
  '직전 기간에 기록이 없거나 표본이 적을 때 추세를 단정하지 않는다.',
  '앱이 수치와 비교를 이미 안내한다. 숫자, 수치의 원인 추측, 목표량, 단어 이름은 넣지 않는다.',
  '관찰과 함께 할 수 있는 다음 행동 하나를 한국어 두 문장 안으로 말한다.',
  'recommendedCount가 양수면 추천된 오답으로 문맥 속 빈칸 연습을 권할 수 있다. 없으면 오답이 있다고 가정하지 않는다.',
  'JSON 객체 하나를 반환하며 필드는 advice다.',
].join('\n');

function readPeriod(period, range) {
  const { questions, correct, days } = period || {};
  if (![questions, correct, days].every(value => Number.isSafeInteger(value) && value >= 0) ||
      correct > questions || days > range || days > questions || Boolean(questions) !== Boolean(days)) return null;
  return { questions, correct, days };
}

export function createAiProgressAnalysis(completeJson) {
  if (!completeJson) return null;
  return async function analyzeProgress(userId, body, signal) {
    const { range, recommendedCount } = body || {};
    const current = readPeriod(body?.current, range);
    const previous = readPeriod(body?.previous, range);
    if (![7, 30].includes(range) || !current?.questions || !previous ||
        !Number.isSafeInteger(recommendedCount) || recommendedCount < 0 || recommendedCount > 5) {
      throw aiError(400, '분석할 학습 기간과 기록을 확인해 주세요.');
    }
    const result = await completeJson(userId, {
      instructions: INSTRUCTIONS, input: { range, current, previous, recommendedCount }, signal,
    });
    const advice = typeof result?.advice === 'string' ? result.advice.trim() : '';
    if (!advice || advice.length > 250 || !/[가-힣]/.test(advice) || /\d/.test(advice)) {
      throw aiError(502, '학습 분석을 읽지 못했어요. 다시 시도해 주세요.');
    }
    return { advice };
  };
}
