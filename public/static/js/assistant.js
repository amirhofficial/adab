/**
 * دستیار هوشمند سایت — کلاینت سبک و بدون وابستگی
 * پیام‌ها را به /api/assistant می‌فرستد و پاسخ استریم‌شده (SSE) را تدریجی نشان می‌دهد.
 */
(function () {
  'use strict';

  var root = document.getElementById('assistant');
  if (!root) return;

  var endpoint = root.getAttribute('data-endpoint') || '/api/assistant';
  var fab = root.querySelector('[data-assistant-open]');
  var panel = root.querySelector('#assistantPanel');
  var log = root.querySelector('#assistantLog');
  var form = root.querySelector('#assistantForm');
  var input = root.querySelector('#assistantInput');
  var sendBtn = root.querySelector('[data-assistant-send]');
  var suggest = root.querySelector('#assistantSuggest');
  var closeBtn = root.querySelector('[data-assistant-close]');

  var history = [];
  var busy = false;
  var greeted = false;
  var controller = null;

  var ERRORS = {
    rate_limited: 'تعداد پیام‌های امروز به پایان رسیده است. فردا دوباره امتحان کنید یا با دفتر مدرسه تماس بگیرید.',
    not_configured: 'دستیار هنوز راه‌اندازی نشده است.',
    upstream_error: 'دستیار موقتاً در دسترس نیست. کمی بعد دوباره تلاش کنید.',
    upstream_unreachable: 'ارتباط با سرویس دستیار برقرار نشد. اتصال اینترنت را بررسی کنید.',
    bad_request: 'پیام ارسالی معتبر نبود. دوباره بنویسید.',
    empty: 'پیام خالی است؛ سؤال خود را بنویسید.',
    network: 'اتصال قطع شد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.'
  };

  /* ------------------------------------------------------------ نمایش --- */

  function addMessage(role, text) {
    var wrap = document.createElement('div');
    wrap.className = 'assistant__msg assistant__msg--' + role;

    var bubble = document.createElement('p');
    bubble.className = 'assistant__bubble';
    if (text) bubble.textContent = text;

    wrap.appendChild(bubble);
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
    return bubble;
  }

  // لینک‌های مسیرهای سایت و نشانی‌های کامل را قابل کلیک می‌کند (بدون تزریق HTML)
  function renderText(bubble, text) {
    bubble.textContent = '';
    var parts = String(text).split(/(https?:\/\/[^\s]+|\/[a-zA-Z0-9_@%.\-\/]*\/?)/g);
    parts.forEach(function (part) {
      if (!part) return;
      var isLink = /^(https?:\/\/|\/)/.test(part) && part.length > 1;
      if (!isLink) {
        bubble.appendChild(document.createTextNode(part));
        return;
      }
      var link = document.createElement('a');
      link.href = part;
      link.textContent = part;
      if (/^https?:\/\//.test(part)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      bubble.appendChild(link);
    });
    log.scrollTop = log.scrollHeight;
  }

  function greet() {
    addMessage(
      'assistant',
      'سلام! من دستیار مدرسه شهدای ادب هستم. دربارهٔ اخبار و اطلاعیه‌ها، برنامه هفتگی، افتخارات، گالری تصاویر و راه‌های ارتباطی بپرسید.'
    );
  }

  function setOpen(open) {
    root.classList.toggle('is-open', open);
    panel.hidden = !open;
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (!greeted) {
        greet();
        greeted = true;
      }
      window.setTimeout(function () {
        input.focus();
      }, 60);
    }
  }

  /* ------------------------------------------------------------- ارسال --- */

  function setBusy(value) {
    busy = value;
    sendBtn.disabled = value;
    input.disabled = value;
  }

  function onError(bubble, code) {
    var text = ERRORS[code] || ERRORS.upstream_error;
    bubble.parentNode.classList.add('assistant__msg--error');
    bubble.classList.remove('is-waiting');
    bubble.textContent = text;
    history.pop();
    log.scrollTop = log.scrollHeight;
  }

  function readStream(body, bubble) {
    var reader = body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    var full = '';

    function pump() {
      return reader.read().then(function (result) {
        if (result.done) return full;

        buffer += decoder.decode(result.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop() || '';

        lines.forEach(function (line) {
          line = line.trim();
          if (line.indexOf('data:') !== 0) return;
          var payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') return;
          try {
            var json = JSON.parse(payload);
            var delta = json.choices && json.choices[0] && json.choices[0].delta;
            var piece = delta && (delta.content || '');
            if (!piece) return;
            full += piece;
            bubble.classList.remove('is-waiting');
            renderText(bubble, full);
          } catch (error) {
            /* بخش ناقص یا غیرمتنی — نادیده گرفته می‌شود */
          }
        });

        return pump();
      });
    }

    return pump();
  }

  function ask(rawText) {
    var question = String(rawText || '').trim().slice(0, 1200);
    if (!question || busy) return;

    input.value = '';
    autoGrow();
    setBusy(true);

    addMessage('user', question);
    history.push({ role: 'user', content: question });

    var bubble = addMessage('assistant', '');
    bubble.classList.add('is-waiting');

    controller = new AbortController();

    fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({ messages: history.slice(-10) }),
      signal: controller.signal
    })
      .then(function (response) {
        if (!response.ok) {
          return response
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              throw new Error(data.error || 'upstream_error');
            });
        }
        return readStream(response.body, bubble);
      })
      .then(function (full) {
        bubble.classList.remove('is-waiting');
        if (full) {
          history.push({ role: 'assistant', content: full });
        } else {
          onError(bubble, 'upstream_error');
        }
      })
      .catch(function (error) {
        if (error && error.name === 'AbortError') return;
        onError(bubble, (error && error.message) || 'network');
      })
      .then(function () {
        setBusy(false);
        controller = null;
        if (!panel.hidden) input.focus();
      });
  }

  /* ------------------------------------------------------------ رفتار --- */

  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  fab.addEventListener('click', function () {
    setOpen(panel.hidden);
  });

  closeBtn.addEventListener('click', function () {
    if (controller) controller.abort();
    setOpen(false);
    fab.focus();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !panel.hidden) {
      if (controller) controller.abort();
      setOpen(false);
      fab.focus();
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    ask(input.value);
  });

  input.addEventListener('input', autoGrow);

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  if (suggest) {
    suggest.addEventListener('click', function (event) {
      var chip = event.target.closest('button[data-question]');
      if (!chip) return;
      ask(chip.getAttribute('data-question'));
    });
  }

  // دکمه فقط وقتی نمایش داده می‌شود که کلید دستیار در Worker تنظیم شده باشد.
  function hideWidget() {
    root.hidden = true;
  }

  function checkStatus() {
    var cached = null;
    try {
      cached = window.sessionStorage.getItem('assistant:enabled');
    } catch (error) {
      cached = null;
    }

    if (cached === '0') return hideWidget();
    if (cached === '1') {
      root.hidden = false;
      return;
    }

    fetch('/api/assistant/status', { headers: { accept: 'application/json' } })
      .then(function (response) {
        return response.ok ? response.json() : { enabled: false };
      })
      .then(function (data) {
        var enabled = !!(data && data.enabled);
        try {
          window.sessionStorage.setItem('assistant:enabled', enabled ? '1' : '0');
        } catch (error) {
          /* حالت خصوصی مرورگر */
        }
        root.hidden = !enabled;
      })
      .catch(function () {
        hideWidget();
      });
  }

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(checkStatus, { timeout: 2500 });
  } else {
    window.setTimeout(checkStatus, 1500);
  }
})();
