import { escapeHtml } from './layout.js';
import { hasQuizMeaning, makeWeakQuizQuestion } from './context-quiz.js';

export function openWeakQuizDialog(root, { words, generate, start, autoStart = false, direction = 'meaning' }) {
  const dialog = root.ownerDocument.createElement('dialog');
  const controller = new AbortController();
  const generated = new Map();
  const failures = new Map();
  const byWrongCount = new Map();
  for (const word of words) {
    const wrong = Number(word.wrong) || 0;
    if (!byWrongCount.has(wrong)) byWrongCount.set(wrong, []);
    byWrongCount.get(wrong).push(word);
  }
  const wordGroups = [...byWrongCount.entries()].sort(([a], [b]) => b - a);
  let busy = false;

  dialog.className = 'account-dialog example-dialog weak-quiz-dialog';
  dialog.setAttribute('aria-labelledby', 'weak-quiz-dialog-title');
  dialog.innerHTML = `<button class="dialog-close" type="button" aria-label="닫기">×</button>
    <h2 id="weak-quiz-dialog-title">오답 빈칸 퀴즈</h2>
    <p class="account-description">오답 횟수별로 한꺼번에 선택하거나 단어를 하나씩 고르세요. ${generate
      ? '새 예문이 필요할 때 단어, 뜻, 이미 맞힌 예문을 학교 AI 서비스로 보냅니다.'
      : '저장된 예문으로 바로 연습할 수 있어요. 새 예문을 만들려면 로그인과 AI 연결이 필요해요.'}</p>
    <form>
      <label>답안 방식<select name="direction"><option value="meaning">한글 뜻 입력</option><option value="spelling">영어 단어 입력</option></select></label>
      <fieldset class="weak-quiz-choices"><legend>출제할 단어</legend>
        ${wordGroups.map(([wrong, groupWords]) => `<div data-quiz-group>
          <label class="weak-quiz-group"><input type="checkbox" name="wrong-count" value="${wrong}">
            <strong>오답 ${wrong}회</strong><small>${groupWords.length}개</small>
          </label>
          ${groupWords.map(word => `<label class="weak-quiz-choice"><input type="checkbox" name="word" value="${escapeHtml(word.id)}">
            <span><strong lang="en">${escapeHtml(word.english)}</strong><small>${escapeHtml(word.meaning)}</small></span>
            <small data-example-status></small>
          </label>`).join('')}
        </div>`).join('')}
      </fieldset>
      <p class="weak-quiz-selection" data-selection aria-live="polite"></p>
      <div class="example-status" role="status"><span class="sync-spinner" aria-hidden="true" hidden></span><span class="example-message"></span></div>
      <div class="weak-quiz-actions">
        <button class="secondary" type="button" data-start-ready hidden></button>
        <button class="primary" type="submit">퀴즈 시작</button>
      </div>
    </form>`;

  const form = dialog.querySelector('form');
  const answerDirection = form.elements.direction;
  answerDirection.value = direction === 'spelling' ? 'spelling' : 'meaning';
  const choices = dialog.querySelector('.weak-quiz-choices');
  const groups = [...choices.querySelectorAll('[data-quiz-group]')].map((group, groupIndex) => {
    const groupWords = wordGroups[groupIndex][1];
    const rows = [...group.querySelectorAll('.weak-quiz-choice')].map((row, wordIndex) => ({
      word: groupWords[wordIndex],
      check: row.querySelector('input'),
      status: row.querySelector('[data-example-status]'),
      hasExample: Boolean(makeWeakQuizQuestion(groupWords[wordIndex])),
      hasMeaning: hasQuizMeaning(groupWords[wordIndex]),
    }));
    return { check: group.querySelector('[name=wrong-count]'), rows };
  });
  const rows = groups.flatMap(group => group.rows);
  const count = dialog.querySelector('[data-selection]');
  const submit = dialog.querySelector('[type=submit]');
  const startReady = dialog.querySelector('[data-start-ready]');
  const spinner = dialog.querySelector('.sync-spinner');
  const message = dialog.querySelector('.example-message');
  const selectedRows = () => rows.filter(({ check }) => check.checked);
  const isReady = ({ word, hasExample }) => hasExample || generated.has(word.id);
  const hasAnswer = row => answerDirection.value !== 'meaning' || row.hasMeaning;

  function refresh() {
    for (const row of rows) {
      const ready = isReady(row);
      const answerable = hasAnswer(row);
      row.check.disabled = !answerable || (!generate && !ready);
      if (row.check.disabled) row.check.checked = false;
      row.status.textContent = !answerable ? '한글 뜻 필요' : ready ? '예문 준비됨' : !generate ? '생성할 수 없음' : failures.has(row.word.id) ? '생성 실패' : 'AI 예문 필요';
    }
    for (const group of groups) {
      const available = group.rows.filter(({ check }) => !check.disabled);
      const checked = available.filter(({ check }) => check.checked).length;
      group.check.disabled = !available.length;
      group.check.checked = checked > 0 && checked === available.length;
      group.check.indeterminate = checked > 0 && checked < available.length;
    }
    const selected = selectedRows();
    const ready = selected.filter(isReady).length;
    const missing = selected.length - ready;
    count.textContent = `${selected.length}개 선택${missing ? ` · 새 예문 ${missing}개 필요` : ''}`;
    choices.disabled = busy;
    answerDirection.disabled = busy;
    submit.disabled = busy || !selected.length;
    submit.textContent = busy ? '예문 만드는 중…' : selected.some(({ word }) => failures.has(word.id)) ? '다시 시도' : '퀴즈 시작';
    spinner.hidden = !busy;
    startReady.hidden = busy || !ready || !selected.some(({ word }) => failures.has(word.id));
    startReady.textContent = `준비된 ${ready}문제로 시작`;
  }

  function close() {
    controller.abort();
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  function launch(selected) {
    if (start(selected.map(({ word }) => ({ word, generated: generated.get(word.id) })), answerDirection.value)) close();
    else message.textContent = '오답 단어장이 바뀌었어요. 창을 닫고 다시 골라 주세요.';
  }

  dialog.addEventListener('close', close, { once: true });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.querySelector('.dialog-close').addEventListener('click', close);
  answerDirection.addEventListener('change', () => {
    message.textContent = '';
    refresh();
  });
  choices.addEventListener('change', event => {
    const group = groups.find(({ check }) => check === event.target);
    if (group) {
      for (const { check } of group.rows) {
        if (!check.disabled) check.checked = group.check.checked;
      }
    }
    message.textContent = '';
    refresh();
  });
  startReady.addEventListener('click', () => {
    if (!busy && !controller.signal.aborted) launch(selectedRows().filter(isReady));
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const selected = selectedRows();
    if (busy || !selected.length || controller.signal.aborted) return;
    const pending = selected.filter(row => !isReady(row));
    if (!pending.length) {
      launch(selected);
      return;
    }
    if (!generate) return;
    busy = true;
    pending.forEach(({ word }) => failures.delete(word.id));
    let completed = 0;
    let limitReached = '';
    message.textContent = `새 예문 0/${pending.length}개 처리 중`;
    refresh();
    for (let index = 0; index < pending.length; index += 2) {
      await Promise.all(pending.slice(index, index + 2).map(async ({ word }) => {
        try {
          const result = await generate(word, controller.signal);
          if (controller.signal.aborted) return;
          const practice = { example: result?.example, exampleMeaning: result?.exampleMeaning };
          if (typeof result?.exampleFocus === 'string' && result.exampleFocus.trim()) practice.exampleFocus = result.exampleFocus.trim();
          if (!makeWeakQuizQuestion(word, practice) || typeof practice.exampleMeaning !== 'string' || !practice.exampleMeaning.trim()) {
            throw new Error('퀴즈에 쓸 새 예문을 받지 못했어요.');
          }
          generated.set(word.id, practice);
        } catch (error) {
          if (!controller.signal.aborted) {
            const reason = error.message || '예문을 만들지 못했어요.';
            failures.set(word.id, reason);
            if (error.status === 429) limitReached = reason;
          }
        }
        if (!controller.signal.aborted) message.textContent = `새 예문 ${++completed}/${pending.length}개 처리 중`;
      }));
      if (controller.signal.aborted) return;
      if (limitReached) break;
    }
    busy = false;
    refresh();
    const errors = selected.flatMap(({ word }) => failures.get(word.id) || []);
    if (limitReached) message.textContent = `${limitReached} 새 예문 ${selected.length - selected.filter(isReady).length}개가 남았어요.`;
    else if (!errors.length) launch(selected);
    else message.textContent = `${errors.length}개 생성 실패 · ${errors[0]}`;
  });

  if (autoStart) {
    for (const row of rows) row.check.checked = Boolean(generate || isReady(row));
  }
  refresh();
  root.append(dialog);
  dialog.showModal();
  if (autoStart && generate && selectedRows().length) form.requestSubmit();
  return close;
}
