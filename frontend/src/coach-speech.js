export function bindCoachSpeech(root) {
  const view = root.ownerDocument.defaultView;
  const avatar = root.querySelector('[data-coach-avatar]');
  const display = root.querySelector('[data-coach-display]');
  const fullText = root.querySelector('[data-coach-full-text]');
  const announcement = root.querySelector('[data-coach-announcement]');
  const skip = root.querySelector('[data-coach-skip]');
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
  let timer, observer;

  function stop() {
    view.clearTimeout(timer);
    observer?.disconnect();
    observer = undefined;
  }

  function finish() {
    stop();
    display.textContent = fullText.textContent;
    delete avatar.dataset.speaking;
    if (root.ownerDocument.activeElement === skip) announcement.focus({ preventScroll: true });
    skip.hidden = true;
  }

  skip.addEventListener('click', finish);
  function onMotionChange(event) {
    if (event.matches) finish();
  }
  motion.addEventListener('change', onMotionChange);

  function say(text) {
    stop();
    delete avatar.dataset.speaking;
    fullText.textContent = text;
    announcement.textContent = text;
    if (motion.matches || !text) {
      finish();
      return;
    }

    const letters = typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter('ko').segment(text), ({ segment }) => segment)
      : Array.from(text.normalize('NFC'));
    let index = 0;
    const delay = Math.min(34, 2400 / letters.length);
    display.textContent = '';
    skip.hidden = false;

    function typeNext() {
      display.textContent += letters[index++];
      if (index < letters.length) timer = view.setTimeout(typeNext, delay);
      else finish();
    }
    function begin() {
      avatar.dataset.speaking = '';
      timer = view.setTimeout(typeNext, delay);
    }
    if (typeof view.IntersectionObserver === 'function') {
      // Wait for the dialogue to reach the viewport so the user can see it speak.
      const speechObserver = new view.IntersectionObserver(entries => {
        if (observer !== speechObserver || !entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        observer = undefined;
        begin();
      });
      observer = speechObserver;
      observer.observe(display.parentElement);
    } else {
      begin();
    }
  }

  return {
    say,
    close() {
      finish();
      motion.removeEventListener('change', onMotionChange);
    },
  };
}
