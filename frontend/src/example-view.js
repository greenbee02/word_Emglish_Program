import { escapeHtml } from './layout.js';

export function openExampleDialog(root, { word, generate, save }) {
  const dialog = root.ownerDocument.createElement('dialog');
  dialog.className = 'account-dialog example-dialog';
  dialog.setAttribute('aria-labelledby', 'example-dialog-title');
  dialog.innerHTML = `<button class="dialog-close" type="button" aria-label="닫기">×</button>
    <h2 id="example-dialog-title">AI 예문 만들기</h2>
    <p class="example-word"><strong lang="en">${escapeHtml(word.english)}</strong><span>${escapeHtml(word.meaning)}</span></p>
    <form>
      <label>예문 상황<select name="theme"><option value="toeic">토익</option><option value="everyday">일상</option><option value="work">업무</option></select></label>
      <p class="account-description">단어와 뜻을 학교 AI 서비스로 보냅니다.</p>
      <button class="primary" type="submit">예문 만들기</button>
    </form>
    <div class="example-status" role="status"><span class="sync-spinner" aria-hidden="true" hidden></span><span class="example-message"></span></div>
    <section class="example-card" data-existing hidden><h3>저장된 예문</h3><p lang="en"></p><p lang="ko"></p></section>
    <section class="example-card" data-preview hidden><h3>새 예문 미리보기</h3><p lang="en"></p><p lang="ko"></p>
      <button class="primary" type="button" data-save-example>예문 저장</button>
    </section>`;
  const form = dialog.querySelector('form');
  const theme = form.elements.theme;
  const generateButton = form.querySelector('[type=submit]');
  const spinner = dialog.querySelector('.sync-spinner');
  const message = dialog.querySelector('.example-message');
  const existing = dialog.querySelector('[data-existing]');
  const preview = dialog.querySelector('[data-preview]');
  const saveButton = dialog.querySelector('[data-save-example]');
  const controller = new AbortController();
  let saved = { example: word.example || '', exampleMeaning: word.exampleMeaning || '' };
  let draft;

  function showExample(section, value) {
    section.querySelector('[lang=en]').textContent = value.example;
    section.querySelector('[lang=ko]').textContent = value.exampleMeaning;
    section.hidden = !value.example;
  }

  function close() {
    controller.abort();
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  dialog.addEventListener('close', close, { once: true });
  dialog.querySelector('.dialog-close').addEventListener('click', close);
  theme.addEventListener('change', () => { draft = undefined; preview.hidden = true; message.textContent = ''; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (generateButton.disabled || controller.signal.aborted) return;
    const selectedTheme = theme.value;
    draft = undefined;
    preview.hidden = true;
    generateButton.disabled = true;
    theme.disabled = true;
    spinner.hidden = false;
    message.textContent = '예문과 해석을 만들고 있어요.';
    try {
      const result = await generate(selectedTheme, controller.signal);
      if (controller.signal.aborted || !dialog.open) return;
      if (typeof result?.example !== 'string' || !result.example.trim() || typeof result.exampleMeaning !== 'string' || !result.exampleMeaning.trim()) {
        throw new Error('예문과 해석을 읽지 못했어요. 다시 만들어 주세요.');
      }
      draft = { example: result.example, exampleMeaning: result.exampleMeaning };
      if (typeof result.exampleFocus === 'string' && result.exampleFocus.trim()) draft.exampleFocus = result.exampleFocus.trim();
      showExample(preview, draft);
      saveButton.textContent = saved.example ? '이 예문으로 교체' : '예문 저장';
      message.textContent = '예문과 해석이 준비됐어요.';
    } catch (error) {
      if (!controller.signal.aborted && dialog.open) message.textContent = error.message || '예문을 만들지 못했어요.';
    } finally {
      if (!controller.signal.aborted && dialog.open) {
        generateButton.disabled = false;
        theme.disabled = false;
        spinner.hidden = true;
      }
    }
  });

  saveButton.addEventListener('click', () => {
    if (!draft || controller.signal.aborted || !dialog.open) return;
    if (!save(draft, saved)) {
      message.textContent = '단어장 내용이 바뀌었어요. 창을 닫고 단어를 다시 열어 주세요.';
      return;
    }
    saved = draft;
    draft = undefined;
    showExample(existing, saved);
    preview.hidden = true;
    message.textContent = '단어장에 예문을 반영했어요.';
    generateButton.focus();
  });

  showExample(existing, saved);
  root.append(dialog);
  dialog.showModal();
  return close;
}
