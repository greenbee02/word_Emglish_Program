import { weakWordQueue } from './store.js';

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

const exampleKey = example => typeof example === 'string' ? example.trim().toLowerCase().replace(/\s+/g, ' ') : '';

export function solvedQuizExamples(word) {
  return Array.isArray(word.weakQuizSolvedExamples)
    ? word.weakQuizSolvedExamples.filter(example => typeof example === 'string')
    : [];
}

export function makeWeakQuizQuestion(word, generated = word.weakQuizExample) {
  const examples = solvedQuizExamples(word);
  for (const entry of [word, generated && { ...word, ...generated }]) {
    if (!entry) continue;
    const question = makeContextQuestion(entry);
    if (question && !examples.includes(exampleKey(question.example))) return question;
  }
  return null;
}

export function retireWeakQuizExample(word, example) {
  const solved = exampleKey(example);
  const updated = { ...word, weakQuizSolvedExamples: [...new Set([...solvedQuizExamples(word), solved])] };
  if (exampleKey(updated.weakQuizExample?.example) === solved) delete updated.weakQuizExample;
  return updated;
}

export function weakQuizCandidates(words) {
  return weakWordQueue({ words }).sort((a, b) => Number(b.wrong) - Number(a.wrong));
}

export function weakQuizQuestions(words) {
  return weakQuizCandidates(words)
    .map(word => makeWeakQuizQuestion(word))
    .filter(Boolean);
}
