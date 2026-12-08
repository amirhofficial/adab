/* مدرسه شهدای ادب — static/js/main.js (Vanilla JS، بدون وابستگی) */
(() => {
  'use strict';
  document.documentElement.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- سال شمسی فوتر ---------- */
  try {
    const y = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date());
    const el = $('#year'); if (el) el.textContent = y;
  } catch (e) { /* مقدار پیش‌فرض می‌ماند */ }

  /* ---------- جایگزین تصویر ---------- */
  const markMissing = img => img.closest('.media')?.classList.add('is-missing');
  $$('.media img').forEach(img => {
    if (img.complete && img.naturalWidth === 0) markMissing(img);
    img.addEventListener('error', () => markMissing(img));
  });

  /* ---------- هدر چسبان ---------- */
  const header = $('#siteHeader');
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- برگهٔ «بیشتر» (منوی موبایل) ---------- */
  const sheet = $('#menuSheet');
  const toggles = $$('[data-menu-toggle]');
  let menuOpener = null;
  const setMenu = open => {
    if (!sheet) return;
    sheet.classList.toggle('is-open', open);
    sheet.setAttribute('aria-hidden', String(!open));
    toggles.forEach(t => t.setAttribute('aria-expanded', String(open)));
    document.body.classList.toggle('is-locked', open);
    if (open) setTimeout(() => $('a', sheet)?.focus(), 60);
    else if (menuOpener) { menuOpener.focus(); menuOpener = null; }
  };
  toggles.forEach(t => t.addEventListener('click', () => {
    const willOpen = !sheet.classList.contains('is-open');
    if (willOpen) menuOpener = t;
    setMenu(willOpen);
  }));
  if (sheet) {
    $$('[data-menu-close]', sheet).forEach(el => el.addEventListener('click', () => setMenu(false)));
    $$('a', sheet).forEach(a => a.addEventListener('click', () => { menuOpener = null; setMenu(false); }));
  }
  window.matchMedia('(min-width: 1024px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

  /* ---------- لینک فعال بر اساس اسکرول ---------- */
  const spyLinks = $$('[data-spy]');
  const spyTargets = ['top', 'about', 'news', 'achievements', 'gallery', 'contact']
    .map(id => document.getElementById(id)).filter(Boolean);
  if ('IntersectionObserver' in window && spyTargets.length) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        spyLinks.forEach(a => {
          if (a.hash === '#' + en.target.id) a.setAttribute('aria-current', 'page');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    spyTargets.forEach(s => spy.observe(s));
  }

  /* ---------- نمایش تدریجی بخش‌ها (یک‌بار) ---------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries, obs) => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-visible'); obs.unobserve(en.target); } });
    }, { threshold: 0, rootMargin: '0px' });
    reveals.forEach(el => io.observe(el));
    // fallback: اگر observer روی برخی مرورگرها/موبایل‌ها فعال نشد، محتوا پنهان نماند
    setTimeout(() => { $$('.reveal').forEach(el => el.classList.add('is-visible')); }, 1800);
  } else reveals.forEach(el => el.classList.add('is-visible'));

  /* ---------- جستجو ---------- */
  const search = $('#search');
  if (search) {
    const input = $('#searchInput');
    const clearBtn = $('#searchClear');
    const form = $('#searchForm');
    const suggest = $('#searchSuggest');
    const results = $('#searchResults');
    const states = { loading: $('#stLoading'), empty: $('#stEmpty'), error: $('#stError') };
    const endpoint = document.body.dataset.searchEndpoint;
    let lastFocus = null, timer = null, controller = null;

    const showState = name => {
      Object.entries(states).forEach(([k, el]) => el.classList.toggle('is-visible', k === name));
      suggest.hidden = name !== 'idle';
      results.replaceChildren();
    };
    const openSearch = () => {
      lastFocus = document.activeElement;
      setMenu(false);
      search.classList.add('is-open');
      search.setAttribute('aria-hidden', 'false');
      document.body.classList.add('is-locked');
      setTimeout(() => input.focus(), 60);
    };
    const closeSearch = () => {
      search.classList.remove('is-open');
      search.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('is-locked');
      controller?.abort();
      lastFocus?.focus();
    };
    const renderResults = items => {
      results.replaceChildren(...items.map(it => {
        const a = document.createElement('a');
        a.className = 'result'; a.href = it.url || '#';
        const t = document.createElement('span'); t.className = 'result__type'; t.textContent = it.type || '';
        const h = document.createElement('span'); h.className = 'result__title'; h.textContent = it.title || '';
        const s = document.createElement('span'); s.className = 'result__summary'; s.textContent = it.summary || '';
        a.append(t, h, s); return a;
      }));
      suggest.hidden = true;
      Object.values(states).forEach(el => el.classList.remove('is-visible'));
    };
    // خروجی مورد انتظار: { "results": [ { "title", "url", "type", "summary" } ] }
    const runSearch = async q => {
      if (!q) { showState('idle'); return; }
      if (!endpoint) { $('#stErrorText').textContent = 'سرویس جستجو هنوز به سایت متصل نشده است.'; showState('error'); return; }
      controller?.abort(); controller = new AbortController();
      showState('loading');
      try {
        const res = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('bad status');
        const data = await res.json();
        const items = Array.isArray(data.results) ? data.results : [];
        items.length ? renderResults(items) : showState('empty');
      } catch (err) {
        if (err.name !== 'AbortError') { $('#stErrorText').textContent = 'خطایی رخ داد. لطفاً دوباره تلاش کنید.'; showState('error'); }
      }
    };
    const onInput = () => {
      clearBtn.classList.toggle('is-visible', input.value.length > 0);
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(input.value.trim()), 300);
    };

    $$('[data-search-open]').forEach(b => b.addEventListener('click', openSearch));
    $('#searchClose').addEventListener('click', closeSearch);
    search.addEventListener('click', e => { if (e.target === search) closeSearch(); });
    input.addEventListener('input', onInput);
    form.addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); runSearch(input.value.trim()); });
    clearBtn.addEventListener('click', () => { input.value = ''; onInput(); input.focus(); });
    $$('[data-suggest]').forEach(c => c.addEventListener('click', () => { input.value = c.dataset.suggest; onInput(); input.focus(); }));
    showState('idle');

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (search.classList.contains('is-open')) { closeSearch(); return; }
        if (sheet?.classList.contains('is-open')) { setMenu(false); return; }
      }
      if (e.key === 'Tab' && search.classList.contains('is-open')) {
        const f = $$('button, input, a[href]', search).filter(el => !el.hidden && el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------- ورودی تاریخ شمسی (سال/ماه/روز + ساعت) ---------- */
  const jdateBoxes = $$('[data-jdate]');
  if (jdateBoxes.length) {
    jdateBoxes.forEach(box => {
      const hidden = box.querySelector('input[type="hidden"]');
      const y = box.querySelector('.jdate__y');
      const m = box.querySelector('.jdate__m');
      const d = box.querySelector('.jdate__d');
      const h = box.querySelector('.jdate__h');
      const mi = box.querySelector('.jdate__i');
      const withTime = box.hasAttribute('data-time');
      if (!hidden || !y || !m || !d) return;
      const sync = () => {
        const date = [y.value.trim(), m.value, d.value.trim()].filter(Boolean).join('/');
        if (!date) { hidden.value = ''; return; }
        hidden.value = withTime && h && h.value.trim()
          ? `${date} ${h.value.trim()}:${(mi && mi.value.trim()) || '00'}`
          : date;
      };
      box.addEventListener('input', sync);
      box.addEventListener('change', sync);
      const todayBtn = box.querySelector('[data-jdate-today]');
      if (todayBtn) {
        todayBtn.addEventListener('click', () => {
          try {
            const parts = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' })
              .formatToParts(new Date());
            const get = type => (parts.find(p => p.type === type) || {}).value || '';
            y.value = get('year');
            m.value = String(Number(get('month')));
            d.value = get('day');
            if (withTime && h && !h.value.trim()) { h.value = '08'; if (mi && !mi.value.trim()) mi.value = '00'; }
            sync();
          } catch (e) { /* مرورگرهای قدیمی */ }
        });
      }
      sync();
    });
  }

  /* ---------- آمار بازدید (بدون کوکی، بسیار سبک) ---------- */
  (() => {
    if (!navigator.sendBeacon) return;
    const path = location.pathname;
    if (/^\/(admin|panel|teacher|media|api)/.test(path)) return;
    try {
      const body = new Blob([JSON.stringify({ path, ref: document.referrer || '' })], { type: 'application/json' });
      navigator.sendBeacon('/api/pv', body);
    } catch (e) { /* نادیده */ }
  })();

  /* ---------- اعلان‌های مرورگر (Web Push؛ حتی وقتی سایت بسته است) ---------- */
  (() => {
    const btns = $$('[data-notify-toggle]');
    if (!btns.length) return;
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
    const KEY = 'adab.notify';
    const SINCE = 'adab.notify.since';
    const canPush = 'PushManager' in window;
    const enabled = () => localStorage.getItem(KEY) === '1' && Notification.permission === 'granted';

    const blocked = () => Notification.permission === 'denied';

    const paint = () => {
      btns.forEach((b) => {
        const on = enabled();
        b.hidden = false;
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', on
          ? 'اعلان‌های سایت روشن است؛ برای خاموش‌کردن بزنید'
          : blocked() ? 'اعلان‌های سایت در مرورگر بسته است؛ برای راهنما بزنید' : 'روشن‌کردن اعلان‌های سایت');
        b.title = on
          ? 'اعلان‌های سایت روشن است — برای خاموش‌کردن بزنید'
          : blocked() ? 'اعلان‌ها در مرورگر بلاک شده — برای راهنما بزنید' : 'اعلان خبر و اطلاعیه، حتی وقتی سایت بسته است';
        /* آیکون و چیدمان دکمه دست‌نخورده می‌ماند؛ فقط شمایل و متن عوض می‌شود. */
        const use = b.querySelector('.notify-btn__icon use');
        if (use) use.setAttribute('href', on ? '#i-bell' : '#i-bell-off');
        const label = b.querySelector('[data-notify-text]');
        if (label) label.textContent = on ? 'اعلان‌ها روشن است' : blocked() ? 'اعلان‌ها در مرورگر بسته است' : 'روشن‌کردن اعلان روی این دستگاه';
      });
      showHint();
    };

    /* نوار باریک بالای صفحه: تا وقتی اعلان روشن نشده، یادآوری می‌کند. */
    const HINT = 'adab.notify.hint';
    const unblockHelp = () => flash('در کروم گوشی: سه‌نقطهٔ بالا ← Settings ← Site settings ← Notifications ← این سایت ← Allow. بعد صفحه را دوباره باز کن.');

    let hintEl = null;
    const showHint = () => {
      const header = document.querySelector('header') || document.querySelector('.site-header');
      if (!header) return;
      if (!hintEl) {
        hintEl = document.createElement('div');
        hintEl.className = 'notify-hint';
        hintEl.setAttribute('role', 'region');
        hintEl.setAttribute('aria-label', 'اعلان‌های سایت');
        hintEl.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-bell"/></svg>'
          + '<span class="notify-hint__text"></span>'
          + '<button class="notify-hint__btn" type="button" data-hint-action></button>'
          + '<button class="notify-hint__close" type="button" aria-label="بستن این پیام">×</button>';
        header.insertAdjacentElement('afterend', hintEl);
        hintEl.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button');
          if (!btn) return;
          if (btn.classList.contains('notify-hint__close')) {
            localStorage.setItem(HINT, '1');
            hintEl.hidden = true;
            return;
          }
          if (btn.dataset.hintAction === 'help') { unblockHelp(); return; }
          btns[0].click();
        });
      }
      if (enabled() || localStorage.getItem(HINT) === '1') { hintEl.hidden = true; return; }
      const off = blocked();
      hintEl.hidden = false;
      hintEl.classList.toggle('is-blocked', off);
      hintEl.querySelector('.notify-hint__text').textContent = off
        ? 'اعلان‌های این سایت در مرورگر بسته است.'
        : 'اعلان‌های سایت را روشن کن تا خبر و اطلاعیه را حتی با بسته بودن سایت بگیری.';
      const act = hintEl.querySelector('[data-hint-action]');
      act.textContent = off ? 'چطور باز کنم؟' : 'روشن کردن';
      act.dataset.hintAction = off ? 'help' : 'on';
    };

    /* پیام کوتاه روی صفحه تا نتیجهٔ روشن/خاموش شدن معلوم باشد. */
    let toastEl = null;
    let toastTimer = 0;
    const flash = (msg) => {
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'notify-toast';
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastEl);
      }
      toastEl.textContent = msg;
      toastEl.classList.add('is-open');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('is-open'), 5200);
    };

    let registration = null;
    const ready = navigator.serviceWorker.register('/sw.js')
      .then((sw) => { registration = sw; return sw; })
      .catch(() => null);
    const swReady = async () => registration || (await ready) || (await navigator.serviceWorker.ready);

    const keyBytes = (key) => {
      const pad = '='.repeat((4 - (key.length % 4)) % 4);
      const raw = atob((key + pad).replace(/-/g, '+').replace(/_/g, '/'));
      const out = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
      return out;
    };

    /* ثبت این دستگاه در سرور تا اعلان‌ها از طرف سرور برسد. */
    const subscribe = async () => {
      const res = await fetch('/api/push/key', { headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!data || !data.key) return false;
      const sw = await swReady();
      if (!sw || !sw.pushManager) return false;
      let sub = await sw.pushManager.getSubscription();
      if (!sub) sub = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.key) });
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      });
      return true;
    };

    const unsubscribe = async () => {
      try {
        const sw = await swReady();
        const sub = sw && sw.pushManager ? await sw.pushManager.getSubscription() : null;
        if (!sub) return;
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      } catch (e) { /* نادیده */ }
    };

    /* پشتیبان برای مرورگرهای قدیمی: فقط تا وقتی تب باز است. */
    const poll = async () => {
      if (!enabled()) return;
      const sw = registration || (await ready);
      if (!sw) return;
      try {
        const since = localStorage.getItem(SINCE) || '';
        const res = await fetch('/api/notify/feed?since=' + encodeURIComponent(since), { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        (data.items || []).forEach((item) => {
          if (!item || !item.title) return;
          sw.showNotification((item.kind || 'خبر') + ': ' + item.title.slice(0, 100), {
            body: 'برای دیدن متن کامل کلیک کنید.',
            icon: '/static/icons/icon.svg',
            badge: '/static/icons/icon.svg',
            tag: 'adab-' + item.id,
            data: { url: item.url || '/' },
          }).catch(() => {});
        });
        localStorage.setItem(SINCE, data.serverTime || new Date().toISOString());
      } catch (e) { /* شبکه در دسترس نیست */ }
    };

    btns.forEach((btn) => btn.addEventListener('click', async () => {
      if (!enabled() && blocked()) { unblockHelp(); return; }
      if (enabled()) {
        localStorage.setItem(KEY, '0');
        await unsubscribe();
        paint();
        flash('🔕 اعلان‌ها خاموش شد؛ دیگر خبری روی این دستگاه نمی‌رسد.');
        return;
      }
      try {
        const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
        if (permission !== 'granted') {
          flash('مرورگر اجازه نداد. در تنظیمات سایت در مرورگر، اجازهٔ «اعلان» را روشن کن.');
          paint();
          return;
        }
        localStorage.setItem(SINCE, new Date().toISOString());
        if (canPush) {
          const ok = await subscribe();
          if (!ok) { paint(); flash('روشن نشد؛ اتصال اینترنت را بررسی کن و دوباره بزن.'); return; }
        }
        localStorage.setItem(KEY, '1');
        paint();
        flash('🔔 اعلان‌ها روشن شد؛ از این به بعد خبر و اطلاعیه حتی با بسته بودن سایت هم می‌رسد.');
        if (!canPush) poll();
      } catch (e) { flash('روشن نشد؛ دوباره امتحان کن.'); }
    }));

    paint();
    if (enabled()) {
      ready.then(() => {
        if (canPush) subscribe().catch(() => {});
        else poll();
      });
    }
    if (!canPush) setInterval(poll, 5 * 60 * 1000);
  })();

  /* ---------- گالری آلبومی و نمایش تمام‌صفحه ---------- */
  (() => {
    const box = $('[data-albums]');
    if (!box) return;
    const chips = $$('[data-album-filter]', box);
    const blocks = $$('.album-block[data-album]', document);
    chips.forEach(chip => chip.addEventListener('click', () => {
      const key = chip.dataset.albumFilter;
      chips.forEach(c => {
        const active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-selected', String(active));
      });
      blocks.forEach(block => {
        const show = key === 'all' || block.dataset.album === key;
        block.hidden = !show;
      });
    }));

    const lightbox = $('#lightbox');
    if (!lightbox) return;
    const img = $('#lightboxImg');
    const cap = $('#lightboxCap');
    let items = [], index = 0, opener = null;

    const visibleItems = () => $$('[data-lightbox]').filter(a => !a.closest('.album-block[hidden]'));
    const show = i => {
      if (!items.length) return;
      index = (i + items.length) % items.length;
      const el = items[index];
      img.src = el.dataset.src || el.getAttribute('href');
      img.alt = el.dataset.caption || '';
      cap.textContent = el.dataset.caption || '';
      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.classList.add('is-locked-lightbox');
    };
    const close = () => {
      lightbox.classList.remove('is-open');
      lightbox.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('is-locked-lightbox');
      img.removeAttribute('src');
      opener?.focus();
      opener = null;
    };

    $$('[data-lightbox]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      items = visibleItems();
      index = items.indexOf(a);
      opener = a;
      show(index < 0 ? 0 : index);
    }));
    $('[data-lb-close]', lightbox)?.addEventListener('click', close);
    $('[data-lb-prev]', lightbox)?.addEventListener('click', () => show(index - 1));
    $('[data-lb-next]', lightbox)?.addEventListener('click', () => show(index + 1));
    lightbox.addEventListener('click', e => { if (e.target === lightbox) close(); });
    document.addEventListener('keydown', e => {
      if (!lightbox.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(index - 1);
      else if (e.key === 'ArrowLeft') show(index + 1);
    });
  })();

  /* ---------- دستیار هوشمند (ادب‌یار) ---------- */
  (() => {
    const root = $('[data-assist]');
    if (!root) return;
    const endpoint = root.dataset.endpoint || '/api/assistant';
    const fab = $('[data-assist-toggle]', root);
    const panel = $('#assistPanel');
    const log = $('[data-assist-log]', root);
    const form = $('[data-assist-form]', root);
    const input = $('[data-assist-input]', root);
    const status = $('[data-assist-status]', root);
    if (!fab || !panel || !log || !form || !input) return;

    const history = [];
    let open = false, busy = false, checked = false;

    const setOpen = value => {
      open = value;
      panel.classList.toggle('is-open', value);
      panel.setAttribute('aria-hidden', String(!value));
      fab.setAttribute('aria-expanded', String(value));
      if (value) setTimeout(() => input.focus(), 80);
    };
    const addMsg = (role, text) => {
      const el = document.createElement('div');
      el.className = 'assist__msg assist__msg--' + role;
      el.textContent = text;
      log.append(el);
      log.scrollTop = log.scrollHeight;
      return el;
    };
    const setStatus = text => { if (status) status.textContent = text; };

    const send = async text => {
      const question = (text || '').trim().slice(0, 600);
      if (!question || busy) return;
      busy = true;
      input.value = '';
      addMsg('user', question);
      history.push({ role: 'user', content: question });
      const typing = addMsg('bot typing', 'در حال نوشتن');
      setStatus('در حال پاسخ…');

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ messages: history.slice(-8) }),
        });
        typing.remove();
        if (res.status === 503) {
          addMsg('note', 'دستیار هوشمند هنوز فعال نشده است. مدیر سایت باید کلید هوش مصنوعی را با دستور «npx wrangler secret put OPENAI_API_KEY» ذخیره کند.');
          setStatus('غیرفعال');
          return;
        }
        if (res.status === 429) {
          addMsg('bot', 'تعداد پیام‌ها زیاد شد؛ چند دقیقهٔ دیگر دوباره تلاش کن.');
          setStatus('کمی صبر کنید');
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.reply) {
          addMsg('bot', 'الان نتوانستم پاسخ بدهم. لطفاً دوباره تلاش کن.');
          if (data && data.detail) addMsg('note', String(data.detail).slice(0, 300));
          setStatus('خطا');
          return;
        }
        addMsg('bot', data.reply);
        history.push({ role: 'assistant', content: data.reply });
        setStatus('آماده');
      } catch (e) {
        typing.remove();
        addMsg('bot', 'اتصال برقرار نشد؛ اینترنت را بررسی کن و دوباره بپرس.');
        setStatus('خطای شبکه');
      } finally {
        busy = false;
      }
    };

    fab.addEventListener('click', () => {
      setOpen(!open);
      if (!checked) {
        checked = true;
        fetch(endpoint, { headers: { Accept: 'application/json' } })
          .then(r => r.ok ? r.json() : null)
          .then(d => { if (d && d.ready === false) setStatus('نیازمند کلید API'); })
          .catch(() => {});
      }
    });
    $('[data-assist-close]', root)?.addEventListener('click', () => setOpen(false));
    form.addEventListener('submit', e => { e.preventDefault(); send(input.value); });
    $$('[data-assist-q]', root).forEach(chip => chip.addEventListener('click', () => send(chip.dataset.assistQ)));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && open) setOpen(false);
    });
  })();
})();
