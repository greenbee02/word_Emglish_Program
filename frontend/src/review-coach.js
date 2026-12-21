import { accuracy, buildProgress } from './progress.js';
import { weakWordQueue } from './store.js';

const DEFAULT_TARGET = 10;
const MAX_TARGET = 20;

function limit(value, fallback) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function buildReviewPlan(state, now = new Date()) {
  const progress = buildProgress(state.sessions, now);
  const week = progress.series(7);
  const recentQuestions = progress.weekTotal;
  const recentCorrect = week.reduce((sum, day) => sum + day.correct, 0);
  const recentSessions = week.reduce((sum, day) => sum + day.sessions, 0);
  const recentAccuracy = accuracy(recentCorrect, recentQuestions);
  const averageSession = recentSessions ? Math.round(recentQuestions / recentSessions) : null;
  const target = averageSession === null ? DEFAULT_TARGET : Math.min(MAX_TARGET, Math.max(5, averageSession));
  const reviewCapacity = Math.min(target, limit(state.settings.dailyReview, 30));
  const freshLimit = limit(state.settings.dailyNew, 10);

  const scheduled = state.words
    .filter(word => word.status !== 'new' && word.dueAt && new Date(word.dueAt) <= now)
    .sort((left, right) => new Date(left.dueAt) - new Date(right.dueAt));
  const weak = weakWordQueue(state).sort((left, right) => Number(right.wrong) - Number(left.wrong));
  const chosen = new Set();
  function take(words, count) {
    const result = [];
    for (const word of words) {
      if (result.length >= count) break;
      if (chosen.has(word.id)) continue;
      result.push(word);
      chosen.add(word.id);
    }
    return result;
  }

  const weakWords = take(weak, scheduled.length ? Math.ceil(reviewCapacity / 3) : reviewCapacity);
  const scheduledWords = take(scheduled, reviewCapacity - weakWords.length);
  weakWords.push(...take(weak, reviewCapacity - weakWords.length - scheduledWords.length));
  const reviewCount = weakWords.length + scheduledWords.length;
  const focusOnReview = recentQuestions >= 10 && recentAccuracy < 70 && reviewCount > 0;
  const freshWords = focusOnReview ? [] : take(state.words.filter(word => word.status === 'new'), Math.min(freshLimit, target - reviewCount));

  return {
    queue: [...weakWords, ...scheduledWords, ...freshWords],
    weakWords, scheduledWords, freshWords, averageSession, focusOnReview,
    availableWords: state.words.length,
    summary: {
      weakCount: weakWords.length,
      scheduledCount: scheduledWords.length,
      newCount: freshWords.length,
      recentQuestions, recentAccuracy,
      todayQuestions: week.at(-1).total,
    },
  };
}
