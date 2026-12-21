import { copyMeaningCandidates } from './copy-answer.js';
import { escapeHtml } from './layout.js';

const particles = '에서는|에서|으로는|으로|로는|에게|까지|부터|처럼|보다|이나|입니다|이다|을|를|은|는|이|가|에|와|과|도|만|의|로|나';
const literalPattern = value => value.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
const wholePhrase = pattern => new RegExp(`(?<![가-힣A-Za-z0-9])${pattern}(?=(?:${particles})?(?![가-힣A-Za-z0-9]))`, 'u');

function conjugatedPattern(meaning) {
  const verb = meaning.match(/^(.*?)(하(?:다|는)|되(?:다|는))$/);
  if (!verb?.[1]) return null;
  const variants = verb[2].startsWith('하')
    ? '할 수 있는|할 수 있다|하는|하다|했던|했다고|했습니다|했어요|했다|하세요|하면|하고|해야|해서|해요|해|할|한'
    : '되는|되다|됐습니다|됐어요|됐다|되면|되고|돼서|돼요|돼|될|된';
  return wholePhrase(literalPattern(verb[1].trim()) + `\\s*(?:${variants})`);
}

export function translationParts(word) {
  const translation = typeof word.exampleMeaning === 'string' ? word.exampleMeaning.normalize('NFC').trim() : '';
  const given = typeof word.exampleFocus === 'string' ? word.exampleFocus.normalize('NFC').trim() : '';
  const candidates = copyMeaningCandidates(word.meaning).sort((left, right) => right.length - left.length);
  let match;

  if (given && /[가-힣]/.test(given)) {
    match = wholePhrase(literalPattern(given)).exec(translation);
    if (!match && given.length > 1) {
      const index = translation.indexOf(given);
      if (index >= 0) return [translation.slice(0, index), given, translation.slice(index + given.length)];
    }
  }
  match ??= candidates.map(meaning => wholePhrase(literalPattern(meaning)).exec(translation)).find(Boolean);
  match ??= candidates.map(meaning => conjugatedPattern(meaning)?.exec(translation)).find(Boolean);
  if (!match) return [translation];
  return [translation.slice(0, match.index), match[0], translation.slice(match.index + match[0].length)];
}

export function markedQuizText(parts) {
  return parts.map((part, index) => index % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)).join('');
}

export function renderQuizReview(question, answer, last) {
  const { word, exampleParts } = question;
  const translation = translationParts(word);
  return `<div class="quiz-answered">
    <p id="quiz-feedback" class="${answer.correct ? 'correct' : 'wrong'}" role="status" tabindex="-1">${answer.correct ? '정답이에요!' : '정답을 확인해 보세요'}</p>
    <dl class="quiz-answer-details">
      <div><dt>내 답</dt><dd>${escapeHtml(answer.input)}</dd></div>
      <div><dt>단어와 뜻</dt><dd><strong lang="en">${escapeHtml(word.english)}</strong><span>${escapeHtml(word.meaning)}</span></dd></div>
    </dl>
    <div class="quiz-example-review">
      <p class="quiz-review-label">영어 예문</p>
      <p class="quiz-review-sentence" lang="en">${markedQuizText(exampleParts)}</p>
      <p class="quiz-review-label">한글 해석</p>
      <p class="quiz-review-translation" lang="ko">${translation[0] || translation.length > 1 ? markedQuizText(translation) : '저장된 한글 해석이 없어요.'}</p>
    </div>
    <button class="primary" id="quiz-next">${last ? '결과 보기' : '다음 문제'}</button>
  </div>`;
}
