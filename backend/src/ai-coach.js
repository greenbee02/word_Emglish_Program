import { aiError } from './school-ai.js';

const INSTRUCTIONS = [
  '영어 단어 학습 서비스의 복습 코치다. 입력 JSON은 기기에서 계산한 추천과 학습 통계다.',
  'weakCount는 자주 틀린 단어, scheduledCount는 복습일이 된 단어, newCount는 새 단어의 추천 수다.',
  '추천 순서는 오답, 복습일이 된 단어, 새 단어이고 개수가 0인 항목은 생략한다.',
  'recentQuestions와 recentAccuracy는 최근 7일 기록이며 recentAccuracy가 null이면 정답률 기록이 없다.',
  '추천 분량이나 학습 기록을 바꾸거나 추측하지 않고 학습 순서와 방법의 이유를 한국어 두 문장 이내로 안내한다.',
  '숫자를 다시 적거나 새로운 목표 개수를 제시하지 않는다. JSON 객체 하나를 반환하며 필드는 advice다.',
].join('\n');

export function createAiCoach(completeJson) {
  if (!completeJson) return null;
  return async function explainReview(userId, body, signal) {
    const { weakCount, scheduledCount, newCount, recentQuestions, recentAccuracy, todayQuestions } = body || {};
    const counts = [weakCount, scheduledCount, newCount];
    const total = counts.reduce((sum, value) => sum + (Number.isSafeInteger(value) ? value : 0), 0);
    if (counts.some(value => !Number.isSafeInteger(value) || value < 0) || total < 1 || total > 20 ||
        !Number.isSafeInteger(recentQuestions) || recentQuestions < 0 ||
        !Number.isSafeInteger(todayQuestions) || todayQuestions < 0 || todayQuestions > recentQuestions ||
        (recentQuestions === 0 ? recentAccuracy !== null : !Number.isInteger(recentAccuracy) || recentAccuracy < 0 || recentAccuracy > 100)) {
      throw aiError(400, '추천 분량과 학습 통계를 확인해 주세요.');
    }
    const input = { weakCount, scheduledCount, newCount, recentQuestions, recentAccuracy, todayQuestions };
    const result = await completeJson(userId, { instructions: INSTRUCTIONS, input, signal });
    const advice = typeof result?.advice === 'string' ? result.advice.trim() : '';
    if (!advice || advice.length > 320 || !/[가-힣]/.test(advice)) {
      throw aiError(502, 'AI 학습 팁을 읽지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    return { advice };
  };
}
