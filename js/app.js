/* Boot, routing between screens, and every tap the screens hand off. */
(function () {
  const S = Store.S;
  const view = document.getElementById('view');
  const tabbar = document.getElementById('tabbar');
  const banner = document.getElementById('banner');
  let lastRefresh = 0;
  let lastTab = '';
  let authError = '';
  let authInfo = '';

  function screen() {
    if (!Store.signedIn()) return 'auth';
    if (!S.loaded) return 'loading';
    return S.tab;
  }

  function render() {
    const which = screen();
    const isTab = ['diary', 'table', 'awards', 'more'].indexOf(which) >= 0;

    banner.hidden = S.mode !== 'demo';
    if (!banner.hidden) {
      banner.innerHTML = '<span>Demo mode. Made-up data, saved on this phone only.</span>' +
        (Store.hasApi() ? '<button data-action="leave-demo">Use the real app</button>' : '');
    }
    tabbar.hidden = !(isTab || which === 'loading');

    // keep what someone typed when an auth screen re-renders with an error (passwords excepted)
    const kept = {};
    if (which === 'auth') U.$$('input', view).forEach(i => { if (i.id && i.type !== 'password' && i.value) kept[i.id] = i.value; });

    let html;
    if (which === 'auth') html = Views.auth(authError, authInfo);
    else if (which === 'loading') html = Views.skeleton();
    else html = Views[which]();
    view.innerHTML = html;
    Object.keys(kept).forEach(id => { const i = document.getElementById(id); if (i && !i.value) i.value = kept[id]; });

    U.$$('.tab[data-tab]').forEach(t => {
      const on = t.dataset.tab === which;
      t.classList.toggle('is-active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    const key = which === 'auth' ? 'auth-' + S.authView : which;
    if (key !== lastTab) {
      window.scrollTo(0, 0);
      lastTab = key;
      if (which === 'auth') { const first = view.querySelector('input:not([value]), input[value=""]'); if (first && S.authView !== 'welcome') setTimeout(() => first.focus(), 50); }
    }
  }

  function go(tab) {
    if (S.tab === tab && window.scrollY > 0) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    S.tab = tab;
    render();
    if (tab === 'more' && S.mode === 'live' && Date.now() - lastRefresh > 30000) refresh(true);
  }

  function showAuth(viewName, err, info) {
    authError = err || '';
    authInfo = info || '';
    S.authView = viewName;
    render();
  }

  async function refresh(silent) {
    lastRefresh = Date.now();
    try {
      await Store.refresh();
      return true;
    } catch (err) {
      if (err.code === 'AUTH') { showAuth('signin', '', err.message); }
      else if (S.loaded) {
        if (!silent) U.toast(err.code === 'NETWORK' ? 'Offline. Showing what\'s saved on this phone.' : err.message, true);
      } else {
        view.innerHTML = '<div class="empty" style="margin-top:40px"><h2>Couldn\'t open Reelbook</h2><p>' + U.esc(err.message) + '</p>' +
          '<button class="btn btn-primary" data-action="retry">Try again</button></div>';
      }
      return false;
    }
  }

  function staleRefresh() { if (S.mode === 'live' && Date.now() - lastRefresh > 30000) refresh(true); }

  /** After signing in: join the group from an invite link, if there was one. */
  async function afterSignIn() {
    const key = Store.pendingJoin();
    Store.setPendingJoin('');
    S.tab = 'diary';
    if (!key) return;
    try {
      const res = await Store.joinGroup(key);
      U.toast(res.already ? 'You\'re already in ' + res.name : 'You\'ve joined ' + res.name);
      Flows.offerClaim();
    } catch (err) { U.toast(err.message, true); }
  }

  /* ------------------------------------------------------------ taps */

  const actions = {
    'filter': el => { S.filter = el.dataset.id; render(); },
    'pick-year': () => Flows.pickYear(),
    'pick-group': () => Flows.pickGroup(),
    'switch-group': el => { Store.setGroup(el.dataset.id); U.toast('Showing ' + Store.S.group.name); staleRefresh(); },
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
    'invite': () => Flows.invite(),
    'copy-key': () => Flows.copyKey(),
    'new-key': () => Flows.newKey(),
    'create-group': () => Flows.createGroup(),
    'join-group': () => Flows.joinGroup(),
    'leave-group': () => Flows.leaveGroup(),
    'remove-member': el => Flows.removeMember(el.dataset.id),
    'claim': el => Flows.claim(el.dataset.id),
    'change-password': () => Flows.changePassword(),
    'delete-account': () => Flows.deleteAccount(),
    'sign-out': async () => { await Store.logout(false); showAuth('signin', '', 'You\'ve signed out.'); },
    'sign-out-all': async () => {
      const ok = await U.confirm({ title: 'Sign out everywhere?', text: 'Every phone and computer signed in to your account will need your password again.', ok: 'Sign out everywhere', danger: true });
      if (!ok) return;
      await Store.logout(true);
      showAuth('signin', '', 'You\'ve signed out on every device.');
    },
    'save-settings': async () => {
      try {
        await Store.updateGroup({
          name: U.$('#set-group').value.trim(),
          settings: { showName: U.$('#set-show').value.trim(), razzieName: U.$('#set-razzie').value.trim(), votingOpen: U.$('#set-voting').checked }
        });
        U.toast('Group settings saved');
      } catch (err) { U.toast(err.message, true); }
    },
    'refresh': async () => { if (await refresh()) U.toast('Up to date'); },
    'retry': () => { render(); refresh(); },
    'enter-demo': () => { Store.enterDemo(); render(); refresh(); },
    'leave-demo': () => { if (Store.leaveDemo()) { render(); if (S.token) refresh(); } },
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
    const toggle = e.target.closest('[data-toggle-pw]');
    if (toggle) {
      const input = document.getElementById(toggle.dataset.togglePw);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Hide' : 'Show';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      return;
    }
    const authLink = e.target.closest('[data-auth]');
    if (authLink && !authLink.closest('.sheet')) {
      const emailInput = view.querySelector('input[type=email]');
      if (emailInput && emailInput.value) Views.lastEmail = emailInput.value.trim();
      showAuth(authLink.dataset.auth);
      return;
    }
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

  /* ----------------------------------------------------- auth forms */

  async function busy(form, label, fn) {
    const btn = form.querySelector('button[type=submit]');
    const was = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    U.$$('input', form).forEach(i => { i.readOnly = true; });
    try { await fn(); }
    finally {
      if (btn.isConnected) { btn.disabled = false; btn.textContent = was; U.$$('input', form).forEach(i => { i.readOnly = false; }); }
    }
  }

  const val = (form, id) => (form.querySelector('#' + id) || {}).value || '';

  const submits = {
    async signup(form) {
      const name = val(form, 'su-name').trim(), email = val(form, 'su-email').trim(), pw = val(form, 'su-pw');
      Views.lastEmail = email;
      if (!name || !email || !pw) return showAuth('signup', 'Fill in your name, email and a password.');
      await busy(form, 'Creating your account…', async () => {
        try { await Store.signup(email, name, pw); authError = ''; await afterSignIn(); U.toast('Welcome to Reelbook, ' + name); render(); }
        catch (err) { showAuth(err.code === 'EMAIL_TAKEN' ? 'signin' : 'signup', err.code === 'EMAIL_TAKEN' ? '' : err.message, err.code === 'EMAIL_TAKEN' ? err.message : ''); }
      });
    },
    async signin(form) {
      const email = val(form, 'si-email').trim(), pw = val(form, 'si-pw');
      Views.lastEmail = email;
      if (!email || !pw) return showAuth('signin', 'Enter your email and password.');
      await busy(form, 'Signing in…', async () => {
        try { await Store.login(email, pw); authError = ''; authInfo = ''; await afterSignIn(); render(); }
        catch (err) { showAuth('signin', err.message); }
      });
    },
    async forgot(form) {
      const email = val(form, 'fp-email').trim();
      Views.lastEmail = email;
      if (!email) return showAuth('forgot', 'Enter the email you signed up with.');
      await busy(form, 'Sending…', async () => {
        try { await Store.requestReset(email); showAuth('reset'); }
        catch (err) { showAuth('forgot', err.message); }
      });
    },
    async reset(form) {
      const code = val(form, 'rp-code').replace(/\D/g, ''), pw = val(form, 'rp-pw');
      if (code.length !== 6) return showAuth('reset', 'The code is 6 digits.');
      await busy(form, 'Saving…', async () => {
        try { await Store.resetPassword(Views.lastEmail, code, pw); authError = ''; await afterSignIn(); U.toast('Password changed. You\'re signed in.'); render(); }
        catch (err) { showAuth(err.code === 'CODE_EXPIRED' ? 'forgot' : 'reset', err.message); }
      });
    }
  };

  document.addEventListener('submit', e => {
    const form = e.target.closest('[data-submit]');
    if (!form) return;
    e.preventDefault();
    const fn = submits[form.dataset.submit];
    if (fn) fn(form);
  });

  // Catch up with the group when the app comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.mode === 'live' && S.token && Date.now() - lastRefresh > 60000) refresh(true);
  });

  /* ------------------------------------------------------------ boot */

  function boot() {
    Store.init();
    const params = new URLSearchParams(location.search);
    const join = params.get('join');
    if (join && Store.hasApi()) {
      if (S.mode === 'demo') Store.leaveDemo();
      Store.setPendingJoin(join);
      if (!S.token) S.authView = 'signup';
    }
    if (params.has('demo')) Store.enterDemo();
    if (join || params.has('demo') || params.has('code')) {
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* sandboxed */ }
    }

    Store.onChange(render);
    render();
    if (Store.signedIn()) {
      refresh(S.loaded).then(ok => { if (ok && S.mode === 'live' && Store.pendingJoin()) afterSignIn().then(render); });
    }

    if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is a bonus */ });
    }
  }

  window.App = { render, go, staleRefresh };
  boot();
})();
