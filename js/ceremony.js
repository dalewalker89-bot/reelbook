/* Awards night: curtains, nominees, envelope, drumroll, winner. Tap right to go on, left to go back. */
(function () {
  const C = {};
  const esc = U.esc;

  /* ------------------------------------------- sound, made in the browser */
  const Sound = {
    ctx: null,
    on: U.store.get('rb.sound', true),
    noise: null,
    live: [],
    init() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          const len = this.ctx.sampleRate;
          this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { this.ctx = null; }
    },
    hit(t, gain, dur, freq, type) {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      const filt = c.createBiquadFilter();
      filt.type = type || 'bandpass';
      filt.frequency.value = freq;
      filt.Q.value = type === 'highpass' ? 0.7 : 0.9;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filt).connect(g).connect(c.destination);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.05);
      this.live.push(src);
    },
    roll() {
      if (!this.on || !this.ctx) return;
      this.stop();
      const c = this.ctx;
      let t = c.currentTime + 0.05;
      const end = t + 3.4;
      let gap = 0.085;
      while (t < end) {
        const p = 1 - (end - t) / 3.4;
        this.hit(t, 0.12 + 0.3 * p, 0.09, 1900 + Math.random() * 300);
        t += gap;
        gap = Math.max(0.034, gap * 0.965);
      }
    },
    crash() {
      if (!this.on || !this.ctx) return;
      this.stop();
      const c = this.ctx;
      const t = c.currentTime + 0.01;
      this.hit(t, 0.55, 1.8, 5200, 'highpass');
      this.hit(t, 0.4, 0.25, 180, 'lowpass');
      try {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.35);
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g).connect(c.destination);
        o.start(t); o.stop(t + 0.5);
      } catch (e) { /* oscillator unsupported */ }
    },
    whoosh() {
      if (!this.on || !this.ctx) return;
      const c = this.ctx;
      const t = c.currentTime + 0.02;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.6;
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + 1.4);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
      src.connect(f).connect(g).connect(c.destination);
      src.start(t);
      src.stop(t + 1.8);
    },
    stop() {
      this.live.forEach(s => { try { s.stop(); } catch (e) { /* already stopped */ } });
      this.live = [];
    }
  };

  /* --------------------------------------------------------- confetti */
  function confetti(root, palette) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = root.querySelector('.confetti');
    const colors = palette || ['#F1DCA2', '#D4B06A', '#F3E3D3', '#C9A055', '#FFF4D6'];
    let html = '';
    for (let i = 0; i < 90; i++) {
      const left = Math.random() * 100;
      html += '<i style="left:' + left + '%;--c:' + colors[i % colors.length] + ';--d:' + (2.4 + Math.random() * 2.2).toFixed(2) + 's;--delay:' +
        (Math.random() * 0.5).toFixed(2) + 's;--dx:' + ((Math.random() - 0.5) * 160).toFixed(0) + 'px;--r:' + ((Math.random() - 0.5) * 1440).toFixed(0) + 'deg;' +
        'width:' + (5 + Math.random() * 6).toFixed(0) + 'px;height:' + (9 + Math.random() * 9).toFixed(0) + 'px"></i>';
    }
    box.innerHTML = html;
    clearTimeout(confetti.t);
    confetti.t = setTimeout(() => { box.innerHTML = ''; }, 5200);
  }

  /* ------------------------------------------------------------ slides */
  let st = null;

  function art(n, size) { return Views.nomArt(n, size); }

  function slideHtml(slide) {
    const S = Store.S;
    const show = S.settings.showName || 'The Reelies';
    const cat = slide.cat;
    switch (slide.type) {
      case 'intro':
        return '<p class="c-kicker">Welcome to</p><h1 class="c-title">' + esc(show) + '</h1>' +
          '<p class="c-blurb">' + st.year + '. ' + U.plural(st.films, 'film') + ', ' + U.plural(st.cats.length, 'award') + ', and a lot of opinions.</p>' +
          '<p class="c-tap">' + (st.open ? 'Tap to begin' : 'Tap to open the curtains') + '</p>';
      case 'cat':
        return '<p class="c-kicker">The award for</p><h1 class="c-title">' + esc(cat.title) + '</h1><p class="c-blurb">' + esc(cat.blurb.replace(/ ?(Your votes pick the winner\.|Vote for the one you most regret\.|Decided by the numbers\.)$/, '')) + '</p>';
      case 'noms': {
        const n = cat.nominees.length;
        const cols = n <= 3 ? n : n === 4 ? 2 : 3;
        const order = cat.nominees.slice().reverse();
        return '<h2 class="c-noms-title">The nominees are</h2><div class="c-noms" style="--cols:' + cols + ';--lcols:' + n + '">' +
          order.map((nom, i) => '<div class="c-nom" style="--i:' + i + '">' + art(nom, 'w342') +
            '<div class="c-nom-name">' + esc(nom.title) + '</div>' + (nom.kind !== 'film' && nom.sub ? '<div class="c-nom-sub">' + esc(nom.sub) + '</div>' : '') + '</div>').join('') + '</div>';
      }
      case 'envelope': {
        const seal = show.replace(/^the\s+/i, '').charAt(0).toUpperCase();
        return '<p class="c-kicker">' + esc(cat.title) + '</p><h1 class="c-title" style="font-size:clamp(46px,12vmin,110px)">And the winner is…</h1>' +
          '<div class="env-wrap"><div class="env" data-env><div class="env-flap"></div><div class="env-seal">' + esc(seal) + '</div><div class="env-card">' + esc(show) + '</div></div></div>' +
          '<p class="c-tap">Tap to open the envelope</p>';
      }
      case 'winner': {
        const r = slide.result;
        const w = r.winner;
        const isRazzle = cat.id === 'razzle';
        return '<div class="c-winner"><div class="c-winner-art">' + art(w, 'w500') + '</div><div class="c-winner-text">' +
          '<p class="c-kicker">' + (isRazzle ? 'Commiserations to' : esc(cat.title)) + '</p>' +
          '<h1 class="c-winner-name">' + esc(w.title) + '</h1>' +
          (w.sub && w.kind !== 'film' ? '<div class="c-winner-sub">' + esc(w.sub) + '</div>' : '') +
          '<div class="c-winner-sub" style="margin-top:12px">' + esc(w.stat || '') + '</div>' +
          (r.reason ? '<div class="c-winner-stat">' + esc(r.reason) + '</div>' : '') + '</div></div>';
      }
      case 'wrap':
        return '<p class="c-kicker">That\'s a wrap on</p><h1 class="c-title">' + esc(show) + ' ' + st.year + '</h1>' +
          '<div class="c-wrap-list">' + st.cats.slice().reverse().map(c => '<div class="c-wrap-row"><span>' + esc(c.title) + '</span><b>' + esc(Awards.result(c).winner.title) + '</b></div>').join('') + '</div>' +
          '<button class="btn btn-primary" data-c="close" style="margin-top:22px;max-width:320px">Close the show</button>';
    }
    return '';
  }

  function show(i) {
    st.i = Math.max(0, Math.min(st.slides.length - 1, i));
    const slide = st.slides[st.i];
    const stage = st.root.querySelector('.c-stage');
    stage.innerHTML = '<div class="c-slide">' + slideHtml(slide) + '</div>';
    st.root.querySelector('.c-progress').style.width = (st.i / (st.slides.length - 1) * 100) + '%';
    st.opened = false;
    if (slide.type === 'envelope') Sound.roll();
    else Sound.stop();
    if (slide.type === 'winner') {
      Sound.crash();
      confetti(st.root, slide.cat.id === 'razzle' ? ['#C2275A', '#E0507A', '#7A1235', '#F2C6BF'] : null);
    }
  }

  function next() {
    const slide = st.slides[st.i];
    if (slide.type === 'intro' && !st.open) {
      st.open = true;
      st.root.classList.add('is-open');
      Sound.whoosh();
      show(0);
      return;
    }
    if (slide.type === 'envelope') {
      if (st.opened) return;
      st.opened = true;
      const env = st.root.querySelector('[data-env]');
      if (env) env.classList.add('is-open');
      Sound.stop();
      setTimeout(() => { if (st && st.slides[st.i] === slide) show(st.i + 1); }, 1150);
      return;
    }
    if (st.i < st.slides.length - 1) show(st.i + 1);
  }

  function back() {
    if (st.i > 0) {
      // skip back over the envelope so going back from a winner returns to the nominees
      let to = st.i - 1;
      if (st.slides[to].type === 'envelope' && st.slides[st.i].type === 'winner') to--;
      show(to);
    }
  }

  async function wake() {
    try { if (navigator.wakeLock) st.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ }
  }
  function onVisible() { if (st && document.visibilityState === 'visible') wake(); }

  function onKey(e) {
    if (!st) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); Sound.init(); next(); }
    else if (e.key === 'ArrowLeft') back();
    else if (e.key === 'Escape') C.close();
  }

  function soundIcon() {
    return Sound.on
      ? '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>';
  }

  C.start = function (year) {
    const cats = Awards.ceremonyList(year);
    if (!cats.length) { U.toast('Log a few more films before the big night', true); return; }
    const slides = [{ type: 'intro' }];
    cats.forEach(cat => {
      slides.push({ type: 'cat', cat }, { type: 'noms', cat }, { type: 'envelope', cat }, { type: 'winner', cat, result: Awards.result(cat) });
    });
    slides.push({ type: 'wrap' });

    const root = document.getElementById('ceremony');
    st = { root, slides, cats, year, i: 0, open: false, films: Store.sel.filmRows(year).length };
    root.innerHTML =
      '<div class="c-progress"></div>' +
      '<div class="c-chrome"><button class="c-btn" data-c="close" aria-label="Leave the ceremony"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<button class="c-btn" data-c="sound" aria-label="Sound on or off">' + soundIcon() + '</button></div>' +
      '<div class="c-stage"></div><div class="confetti"></div>' +
      '<div class="curtain curtain-l"></div><div class="curtain curtain-r"></div><div class="pelmet"></div>';
    root.classList.remove('is-open');
    root.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    show(0);
    wake();

    root.onclick = e => {
      Sound.init();
      const c = e.target.closest('[data-c]');
      if (c) {
        if (c.dataset.c === 'close') C.close();
        if (c.dataset.c === 'sound') { Sound.on = !Sound.on; U.store.set('rb.sound', Sound.on); if (!Sound.on) Sound.stop(); c.innerHTML = soundIcon(); }
        return;
      }
      if (e.clientX < window.innerWidth * 0.28 && st.open) back();
      else next();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisible);
  };

  C.close = function () {
    if (!st) return;
    Sound.stop();
    try { if (st.lock) st.lock.release(); } catch (e) { /* ignore */ }
    st.root.hidden = true;
    st.root.innerHTML = '';
    st.root.onclick = null;
    st = null;
    document.documentElement.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
  };

  window.Ceremony = C;
})();
