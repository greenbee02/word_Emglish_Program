import { weakWordQueue } from './store.js';

export const WEAK_QUIZ_LIMIT = 10;

export function makeContextQuestion(word) {
  const target = typeof word.english === 'string' ? word.english.trim() : '';
  const example = typeof word.example === 'string' ? word.example.trim() : '';
  if (!target || !example) return null;
  const escaped = target.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');
  const blank = example.replace(pattern, '________');
  if (blank === example) return null;
  const hint = typeof word.exampleMeaning === 'string' ? word.exampleMeaning.replace(pattern, '________') : '';
  return { word, example, blank, hint };
}

export function weakQuizQuestions(words) {
  return weakWordQueue({ words })
    .sort((a, b) => Number(b.wrong) - Number(a.wrong))
    .map(makeContextQuestion)
    .filter(Boolean)
    .slice(0, WEAK_QUIZ_LIMIT);
}
