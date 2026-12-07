/* Small helpers shared by every screen. */
(function () {
  const U = {};

  U.esc = function (s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- storage that never throws (private mode, blocked storage) */
  U.store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
    },
    del(key) {
      try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
    }
  };

  /* ---------- numbers and dates */
  U.fmtScore = function (n) {
    if (n === '' || n === null || n === undefined || isNaN(n)) return '';
    const r = Math.round(Number(n) * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };
  U.scoreHtml = function (n) {
    // 8.5 renders as 8 with a small .5 so whole numbers stay big
    const s = U.fmtScore(n);
    const i = s.indexOf('.');
    return i < 0 ? s : s.slice(0, i) + '<sup>' + s.slice(i) + '</sup>';
  };
  U.mean = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN;
  U.today = function () {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  U.addDays = function (iso, n) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  U.MONTHS = MONTHS;
  U.monthName = iso => MONTHS[Number(iso.slice(5, 7)) - 1] || '';
  U.prettyDate = function (iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    if (isNaN(d)) return iso;
    const today = U.today();
    if (iso === today) return 'Today';
    if (iso === U.addDays(today, -1)) return 'Yesterday';
    const sameYear = iso.slice(0, 4) === today.slice(0, 4);
    return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (sameYear ? '' : ' ' + d.getFullYear());
  };
  U.hours = function (mins) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    if (!h) return m + ' min';
    return h + (h === 1 ? ' hour' : ' hours') + (m ? ' ' + m + ' min' : '');
  };
  U.plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  U.listJoin = function (arr) {
    if (arr.length <= 1) return arr.join('');
    return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  };

  U.hash = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  U.debounce = function (fn, ms) {
    let t;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  };

  /* ---------- posters: TMDB image, or a printed stand-in when there isn't one */
  const POSTER_SETS = [
    ['linear-gradient(165deg,#7A2135,#2C0A15)', '#F3E3D3'],
    ['linear-gradient(170deg,#1F4A4A,#0E2223)', '#CBE5D1'],
    ['linear-gradient(160deg,#D4B06A,#8F6A2C)', '#2B0C14'],
    ['linear-gradient(170deg,#2F2A5A,#121027)', '#D9CDEB'],
    ['linear-gradient(165deg,#C2502E,#5A1A10)', '#F5CFAB'],
    ['linear-gradient(170deg,#1D3550,#0B1626)', '#C4DBEB'],
    ['linear-gradient(160deg,#F2C6BF,#C77E78)', '#2B0C14'],
    ['linear-gradient(170deg,#3A3A36,#141412)', '#EFD9A3']
  ];

  U.TMDB_IMG = 'https://image.tmdb.org/t/p/';

  U.posterHtml = function (film, size) {
    film = film || {};
    const title = film.title || 'Untitled';
    const h = U.hash(title + (film.year || ''));
    const set = POSTER_SETS[h % POSTER_SETS.length];
    // size the stand-in title to its longest word so nothing splits mid-word
    const longest = title.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 1);
    const pk = Math.max(9, Math.min(24, 150 / longest)).toFixed(1) + 'cqw';
    const gen = '<div class="poster-gen" style="--pg:' + set[0] + ';--pf:' + set[1] +
      ';--px:' + (20 + h % 60) + '%;--py:' + (10 + (h >> 4) % 40) + '%;--pk:' + pk + '">' +
      '<b>' + U.esc(title) + '</b><i>' + U.esc(film.year || '') + '</i></div>';
    const img = film.poster
      ? '<img src="' + U.TMDB_IMG + (size || 'w185') + U.esc(film.poster) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">'
      : '';
    return '<div class="poster" aria-hidden="true">' + gen + img + '</div>';
  };

  /* ---------- keep sheets inside the visible area while the iPhone keyboard is up.
     iOS shrinks the visual viewport and pans the page instead of resizing it, which
     pushes a bottom-anchored sheet up under the status bar. Nothing changes otherwise. */
  (function () {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let raf = 0;
    function fit() {
      raf = 0;
      const covered = window.innerHeight - vv.height;
      if (covered > 120) {
        root.classList.add('kb-open');
        root.style.setProperty('--vv-h', vv.height + 'px');
        root.style.setProperty('--vv-top', vv.offsetTop + 'px');
      } else {
        root.classList.remove('kb-open');
      }
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(fit); };
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    fit();
  })();

  /* ---------- iOS bug: home-screen apps can stay measured too small after the keyboard closes,
     which lifts the bottom tab bar off the bottom of the screen. When that has happened,
     briefly hide and show the app so iOS measures the screen again. iPhone and iPad only. */
  (function () {
    const ua = navigator.userAgent;
    const iOS = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!iOS) return;
    const tallest = {};
    const shape = () => (window.innerWidth > window.innerHeight ? 'l' : 'p') + window.innerWidth;
    const note = () => { const k = shape(); tallest[k] = Math.max(tallest[k] || 0, window.innerHeight); };
    const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
    note();
    window.addEventListener('resize', note);
    function heal() {
      if (typing()) return; // the keyboard is up again
      const vv = window.visualViewport;
      const shrunk = window.innerHeight < (tallest[shape()] || 0) - 4;
      const shifted = !!vv && vv.offsetTop > 1 && vv.height >= window.innerHeight - 4;
      if (!shrunk && !shifted) return;
      const app = document.getElementById('app');
      const x = window.scrollX, y = window.scrollY;
      app.style.display = 'none';
      void app.offsetHeight; // force a synchronous re-measure, so nothing is painted in between
      app.style.display = '';
      window.scrollTo(x, y + 1);
      window.scrollTo(x, y);
    }
    document.addEventListener('focusout', e => {
      if (!e.target || !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      setTimeout(heal, 150);
      setTimeout(heal, 600);
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(heal, 300); });
    U.healViewport = heal;
  })();

  /* ---------- toast */
  let toastTimer;
  U.toast = function (msg, isError) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.toggle('is-error', !!isError);
    el.classList.toggle('is-top', !!U.topSheet());
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), isError ? 4200 : 2600);
  };

  /* ---------- bottom sheets with drag-to-dismiss */
  const stack = [];
  U.openSheet = function (opts) {
    const host = document.getElementById('sheets');
    const wrap = document.createElement('div');
    wrap.className = 'sheet-layer';
    wrap.innerHTML =
      '<div class="sheet-backdrop" data-sheet-close></div>' +
      '<section class="sheet' + (opts.tall ? ' is-tall' : '') + '" role="dialog" aria-modal="true" aria-label="' + U.esc(opts.label || opts.title || 'Panel') + '">' +
        '<div class="sheet-grab" aria-hidden="true"></div>' +
        (opts.title !== undefined
          ? '<div class="sheet-bar"><h2>' + U.esc(opts.title) + '</h2>' +
            '<button class="btn-text" data-sheet-close>' + U.esc(opts.closeLabel || 'Close') + '</button></div>'
          : '') +
        '<div class="sheet-body"></div>' +
        (opts.foot ? '<div class="sheet-foot"></div>' : '') +
      '</section>';
    host.appendChild(wrap);
    const sheet = wrap.querySelector('.sheet');
    const api = {
      el: sheet,
      body: wrap.querySelector('.sheet-body'),
      foot: wrap.querySelector('.sheet-foot'),
      close: close,
      setTitle(t) { const h = wrap.querySelector('.sheet-bar h2'); if (h) h.textContent = t; }
    };
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      wrap.classList.remove('sheet-open');
      const i = stack.indexOf(api);
      if (i >= 0) stack.splice(i, 1);
      setTimeout(() => wrap.remove(), 340);
      if (opts.onClose) opts.onClose();
      document.documentElement.style.overflow = stack.length ? 'hidden' : '';
    }
    wrap.addEventListener('click', e => {
      if (e.target.closest('[data-sheet-close]')) close();
    });

    // drag the grab bar down to dismiss
    const grab = wrap.querySelector('.sheet-grab');
    let startY = 0, dy = 0, dragging = false;
    grab.addEventListener('pointerdown', e => {
      dragging = true; startY = e.clientY; dy = 0;
      sheet.style.transition = 'none';
      grab.setPointerCapture(e.pointerId);
    });
    grab.addEventListener('pointermove', e => {
      if (!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 110) close();
    };
    grab.addEventListener('pointerup', end);
    grab.addEventListener('pointercancel', end);

    stack.push(api);
    document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('sheet-open')));
    return api;
  };
  U.closeAllSheets = () => stack.slice().forEach(s => s.close());
  U.topSheet = () => stack[stack.length - 1];

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
  });

  /* ---------- tiny confirm sheet in the app's own style */
  U.confirm = function (opts) {
    return new Promise(resolve => {
      let answered = false;
      const s = U.openSheet({
        label: opts.title,
        onClose: () => { if (!answered) resolve(false); }
      });
      s.body.innerHTML =
        '<h2 class="marquee" style="font-size:30px;margin:4px 0 8px">' + U.esc(opts.title) + '</h2>' +
        (opts.text ? '<p style="color:var(--text-dim);margin:0 0 20px">' + U.esc(opts.text) + '</p>' : '') +
        '<div class="btn-row"><button class="btn btn-quiet" data-no>' + U.esc(opts.cancel || 'Cancel') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + U.esc(opts.ok || 'OK') + '</button></div>';
      s.body.querySelector('[data-no]').onclick = () => { answered = true; resolve(false); s.close(); };
      s.body.querySelector('[data-yes]').onclick = () => { answered = true; resolve(true); s.close(); };
    });
  };

  window.U = U;
})();
