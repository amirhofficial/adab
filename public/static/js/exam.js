/* آزمون آنلاین — تایمر، پیمایش سؤال، هشدار خروج از صفحه و ارسال خودکار */
(() => {
  const runner = document.querySelector('[data-exam-runner]');
  if (!runner) return;

  const form = runner.querySelector('[data-exam-form]');
  const timerEl = runner.querySelector('[data-exam-timer]');
  const timerText = runner.querySelector('[data-timer-text]');
  const progress = runner.querySelector('[data-exam-progress]');
  const questions = [...runner.querySelectorAll('[data-question-index]')];
  const prev = runner.querySelector('[data-exam-prev]');
  const next = runner.querySelector('[data-exam-next]');
  const submit = runner.querySelector('[data-exam-submit]');
  const allowBack = !!(prev && !prev.hidden);
  const attemptId = form?.querySelector('input[name="attempt"]')?.value;
  let index = 0;
  let remaining = Number(timerEl?.dataset.examTimer || 0);
  let submitted = false;

  const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

  function show(i) {
    index = Math.max(0, Math.min(questions.length - 1, i));
    questions.forEach((q, qi) => {
      q.hidden = qi !== index;
    });
    if (progress) progress.textContent = fa(index + 1);
    if (prev) prev.hidden = !allowBack || index === 0;
    if (next) next.hidden = index === questions.length - 1;
  }

  function finish() {
    if (submitted || !form) return;
    submitted = true;
    form.submit();
  }

  if (next) next.addEventListener('click', () => show(index + 1));
  if (prev) prev.addEventListener('click', () => show(index - 1));

  if (form) {
    form.addEventListener('submit', (e) => {
      if (submitted) return;
      const answered = questions.filter((q) => {
        const radio = q.querySelector('input[type="radio"]:checked');
        const text = q.querySelector('textarea');
        return (radio && radio.value !== '') || (text && text.value.trim().length > 0);
      }).length;
      if (answered < questions.length) {
        const ok = window.confirm(`به ${fa(questions.length - answered)} سؤال پاسخ نداده‌ای. باز هم ارسال می‌کنی؟`);
        if (!ok) {
          e.preventDefault();
          return;
        }
      }
      submitted = true;
    });
  }

  function tick() {
    if (remaining <= 0) {
      finish();
      return;
    }
    remaining -= 1;
    if (timerText) {
      const m = Math.floor(remaining / 60);
      const s = remaining % 60;
      timerText.textContent = `${fa(m)}:${fa(String(s).padStart(2, '0'))}`;
    }
    if (timerEl) timerEl.classList.toggle('is-low', remaining < 60);
    window.setTimeout(tick, 1000);
  }
  tick();

  // هشدار خروج از صفحه و ثبت آن برای دبیر
  window.addEventListener('beforeunload', (e) => {
    if (submitted) return;
    e.preventDefault();
    e.returnValue = '';
  });

  let reported = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && !submitted) {
      reported = true;
      if (attemptId) {
        const body = new URLSearchParams({ attempt: attemptId });
        navigator.sendBeacon(`/panel/exams/${runner.dataset.examId || ''}/focus`, body);
      }
    }
  });

  // درخواست تمام‌صفحه (بدون اجبار؛ برخی مرورگرها نیاز به تعامل دارند)
  runner.addEventListener('click', () => {
    if (!document.fullscreenElement && runner.dataset.fsRequested !== '1') {
      runner.dataset.fsRequested = '1';
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, { once: true });

  show(0);
})();
