/* Boot, routing between tabs, and every tap the screens hand off. */
(function () {
  const S = Store.S;
  const view = document.getElementById('view');
  const tabbar = document.getElementById('tabbar');
  const banner = document.getElementById('banner');
  let lastRefresh = 0;
  let welcomeError = '';
  let lastTab = '';

  function screen() {
    if (S.mode === 'live' && !S.code) return 'welcome';
    if (!S.loaded) return 'loading';
    if (!S.me || !Store.sel.member(S.me)) return 'who';
    return S.tab;
  }

  function render() {
    const which = screen();
    const isTab = ['diary', 'table', 'awards', 'more'].indexOf(which) >= 0;

    banner.hidden = S.mode !== 'demo' || which === 'welcome';
    if (!banner.hidden) {
      banner.innerHTML = '<span>Demo mode. Made-up data, saved on this phone only.</span>' +
        (Store.hasApi() ? '<button data-action="leave-demo">Use the real diary</button>' : '');
    }
    tabbar.hidden = !(isTab || which === 'loading');

    let html;
    if (which === 'welcome') html = Views.welcome(welcomeError);
    else if (which === 'loading') html = Views.skeleton();
    else if (which === 'who') html = Views.whoAreYou();
    else html = Views[which === 'table' ? 'table' : which]();
    view.innerHTML = html;

    U.$$('.tab[data-tab]').forEach(t => {
      const on = t.dataset.tab === which;
      t.classList.toggle('is-active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    if (which !== lastTab) { window.scrollTo(0, 0); lastTab = which; }
  }

  function go(tab) {
    if (S.tab === tab && window.scrollY > 0) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    S.tab = tab;
    render();
  }

  async function refresh(silent) {
    lastRefresh = Date.now();
    try {
      await Store.refresh();
      welcomeError = '';
      return true;
    } catch (err) {
      if (err.code === 'BAD_CODE' || err.code === 'NOT_SETUP') {
        welcomeError = err.message;
        Store.setCode('');
        S.loaded = false;
        render();
      } else if (S.loaded) {
        if (!silent) U.toast(err.code === 'NETWORK' ? 'Offline. Showing what\'s saved on this phone.' : err.message, true);
      } else {
        view.innerHTML = '<div class="empty" style="margin-top:40px"><h2>Couldn\'t open the diary</h2><p>' + U.esc(err.message) + '</p>' +
          '<button class="btn btn-primary" data-action="retry">Try again</button></div>';
      }
      return false;
    }
  }

  /* ------------------------------------------------------------ taps */

  const actions = {
    'filter': el => { S.filter = el.dataset.id; render(); },
    'pick-year': () => Flows.pickYear(),
    'open-film': el => Flows.film(Number(el.dataset.id)),
    'add': () => Flows.add(),
    'league-mode': el => { S.leagueMode = el.dataset.id; render(); },
    'vote': async el => {
      const cat = el.dataset.cat, key = el.dataset.key;
      const current = Awards.myVote({ id: cat, year: S.year });
      try { await Store.vote(S.year, cat, current === key ? '' : key); }
      catch (err) { U.toast(err.message, true); }
    },
    'ceremony': () => Ceremony.start(S.year),
    'import': () => Importer.open(),
    'edit-me': () => Flows.editMe(),
    'switch-me': () => Flows.switchMe(),
    'invite': () => Flows.invite(),
    'pick-me': el => Store.setMe(el.dataset.id),
    'save-settings': async () => {
      const show = U.$('#set-show').value.trim();
      const razzie = U.$('#set-razzie').value.trim();
      try {
        await Store.saveSettings({ showName: show || 'The Reelies', razzieName: razzie || 'The Razzle', votingOpen: U.$('#set-voting').checked });
        U.toast('Awards settings saved');
      } catch (err) { U.toast(err.message, true); }
    },
    'refresh': async () => { if (await refresh()) U.toast('Up to date'); },
    'retry': () => { render(); refresh(); },
    'enter-demo': () => { Store.enterDemo(); S.loaded = false; render(); refresh(); },
    'leave-demo': () => { if (Store.leaveDemo()) { render(); if (S.code) refresh(); } },
    'reset-demo': async () => {
      const ok = await U.confirm({ title: 'Reset the demo?', text: 'Anything you added in demo mode goes, and the sample data comes back.', ok: 'Reset', danger: true });
      if (!ok) return;
      Store.resetDemo();
      await refresh();
      U.toast('Demo data reset');
    }
  };

  document.addEventListener('click', e => {
    const tab = e.target.closest('.tab[data-tab]');
    if (tab) { go(tab.dataset.tab); return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.closest('.sheet') || el.closest('.ceremony')) return;
    const fn = actions[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
  });

  document.addEventListener('change', e => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    if (el.dataset.change === 'h2h') { S.h2h[Number(el.dataset.i)] = el.value; render(); }
  });

  document.addEventListener('submit', async e => {
    const form = e.target.closest('[data-submit]');
    if (!form) return;
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    if (form.dataset.submit === 'join-code') {
      const code = form.querySelector('#code').value.trim();
      if (!code) return;
      Store.setCode(code);
      welcomeError = '';
      S.loaded = false;
      render();
      refresh();
    } else if (form.dataset.submit === 'join-name') {
      const name = form.querySelector('#newname').value.trim();
      if (!name) return;
      if (btn) { btn.disabled = true; btn.textContent = 'Joining…'; }
      try {
        await Store.join(name);
        U.toast('Welcome, ' + name);
      } catch (err) {
        U.toast(err.message, true);
        if (btn) { btn.disabled = false; btn.textContent = 'Join the group'; }
      }
    }
  });

  // Catch up with the group when the app comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.mode === 'live' && S.code && Date.now() - lastRefresh > 60000) refresh(true);
  });

  /* ------------------------------------------------------------ boot */

  function boot() {
    Store.init();
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    if (code && Store.hasApi()) {
      if (S.mode === 'demo') Store.leaveDemo();
      Store.setCode(code);
      S.loaded = false;
    }
    if (params.has('demo')) Store.enterDemo();
    if (code || params.has('demo')) {
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* sandboxed */ }
    }

    Store.onChange(render);
    render();
    if (S.mode === 'demo' || S.code) refresh(S.loaded);

    if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is a bonus */ });
    }
  }

  window.App = { render, go };
  boot();
})();
