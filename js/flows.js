/* Sheets that slide up: logging a film, the film page, and small pickers. */
(function () {
  const F = {};
  const esc = U.esc;
  const fs = U.fmtScore;
  const DRAFT_KEY = 'rb.draft';

  /* ------------------------------------------------------- log a film */

  F.add = function (opts) {
    opts = opts || {};
    const s = U.openSheet({ title: opts.entry ? 'Edit entry' : 'Log a film', closeLabel: 'Cancel', tall: true, foot: true });
    if (opts.entry) {
      const e = opts.entry;
      form(s, Store.sel.film(e.tmdbId) || { tmdbId: e.tmdbId, title: 'Film' }, e);
    } else if (opts.film) {
      form(s, opts.film, opts.draft || null);
    } else {
      search(s);
    }
    return s;
  };

  function recentForMe() {
    const S = Store.S;
    const mine = new Set(S.entries.filter(e => e.userId === S.me).map(e => e.tmdbId));
    const seen = new Set();
    return S.entries.slice().sort((a, b) => b.watchedDate.localeCompare(a.watchedDate))
      .filter(e => e.userId !== S.me && !mine.has(e.tmdbId) && !seen.has(e.tmdbId) && seen.add(e.tmdbId))
      .slice(0, 8);
  }

  function resultRow(film, tag, extra) {
    return '<button class="result" data-pick="' + film.tmdbId + '"' + (extra || '') + '>' + U.posterHtml(film, 'w92') +
      '<span><span class="result-title">' + esc(film.title) + '</span>' +
      (film.overview ? '<span class="result-sub">' + esc(film.overview) + '</span>' : '') + '</span>' +
      '<span class="result-tag">' + esc(tag || film.year || '') + '</span></button>';
  }

  function search(s, keep) {
    s.foot.hidden = true;
    s.setTitle('Log a film');
    s.body.innerHTML = '<div class="search-wrap"><label class="sr-only" for="q">Search films</label>' +
      '<input id="q" class="input search-input" type="search" placeholder="Search for a film" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false"></div>' +
      '<div class="results" id="results"></div>';
    const input = s.body.querySelector('#q');
    const out = s.body.querySelector('#results');
    let found = {};
    let reqId = 0;

    function showRecent() {
      const recent = recentForMe();
      if (!recent.length) {
        out.innerHTML = '<div class="muted-block">Search by title. Adding the year helps with remakes, like "Dune 2021".</div>';
        return;
      }
      found = {};
      out.innerHTML = '<div class="muted-block" style="padding-bottom:6px">Watched by the group lately</div>' + recent.map(e => {
        const film = Store.sel.film(e.tmdbId) || { tmdbId: e.tmdbId, title: 'Film' };
        found[film.tmdbId] = film;
        const m = Store.sel.member(e.userId);
        return resultRow(Object.assign({}, film, { overview: film.director ? 'Directed by ' + film.director : '' }), (m ? m.name + ' ' : '') + fs(e.score));
      }).join('');
    }

    // "Dune 2021" searches for Dune released in 2021
    function parse(q) {
      const m = q.match(/^(.*\S)\s+\(?((?:19|20)\d{2})\)?$/);
      return { query: m ? m[1] : q, year: m ? m[2] : '' };
    }

    function show(res, q) {
      out.classList.remove('is-loading');
      found = {};
      res.forEach(r => { found[r.tmdbId] = r; });
      out.innerHTML = res.length ? res.map(r => resultRow(r)).join('')
        : '<div class="muted-block">Nothing called "' + esc(q) + '". Check the spelling or try fewer words.</div>';
    }

    /** Films the group has already logged, matched instantly while TMDB is asked. */
    function localMatches(query) {
      const nq = query.toLowerCase();
      const films = Store.S.films;
      return Object.keys(films).map(k => films[k])
        .filter(f => f.title && f.title.toLowerCase().indexOf(nq) >= 0)
        .slice(0, 4)
        .map(f => ({ tmdbId: f.tmdbId, title: f.title, year: f.year, poster: f.poster, overview: f.director ? 'Directed by ' + f.director : '' }));
    }

    const run = U.debounce(async q => {
      const id = ++reqId;
      const p = parse(q);
      try {
        const res = await Store.search(p.query, p.year);
        if (id !== reqId) return;
        show(res, q);
      } catch (err) {
        if (id !== reqId) return;
        out.classList.remove('is-loading');
        out.innerHTML = '<div class="muted-block">' + esc(err.message) + '</div>';
      }
    }, 220);

    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (q.length < 2) { reqId++; out.classList.remove('is-loading'); showRecent(); return; }
      const p = parse(q);
      const cached = Store.searchCached(p.query, p.year);
      if (cached) { reqId++; show(cached, q); return; }
      if (!out.querySelector('.result')) {
        const local = localMatches(p.query);
        if (local.length) { found = {}; local.forEach(r => { found[r.tmdbId] = r; }); out.innerHTML = local.map(r => resultRow(r)).join(''); }
        else out.innerHTML = '<div class="muted-block">Searching…</div>';
      }
      out.classList.add('is-loading');
      run(q);
    });
    out.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      const id = Number(b.dataset.pick);
      const film = Store.sel.film(id) || found[id];
      const draft = U.store.get(DRAFT_KEY, null);
      form(s, film, draft && draft.tmdbId === id ? draft : null, () => search(s, input.value));
    });

    if (keep) { input.value = keep; run(keep.trim()); } else showRecent();
    setTimeout(() => input.focus({ preventScroll: true }), 360);
  }

  function form(s, film, init, back) {
    const S = Store.S;
    const editing = !!(init && init.id);
    const st = {
      score: init && init.score !== undefined && init.score !== '' ? Number(init.score) : null,
      date: (init && init.watchedDate) || U.today(),
      venue: init ? (init.venue || '') : 'home',
      rewatch: !!(init && init.rewatch),
      notes: (init && init.notes) || '',
      userId: S.me
    };
    if (!editing && init === null) {
      // second viewing of something already in your diary? flag it as a rewatch
      st.rewatch = Store.sel.mine().some(e => e.tmdbId === film.tmdbId);
    }
    const memberPick = '';

    const today = U.today(), yday = U.addDays(today, -1);
    s.setTitle(editing ? 'Edit entry' : 'Log a film');
    s.body.innerHTML =
      (back ? '<button class="link" data-back style="margin:0 0 12px;font-size:15px">Back to search</button>' : '') +
      '<div style="display:grid;grid-template-columns:68px minmax(0,1fr);gap:14px;align-items:end;margin:2px 0 14px">' +
        U.posterHtml(film, 'w154') +
        '<div><div class="marquee" style="font-size:32px">' + esc(film.title) + '</div>' +
        '<div class="film-meta">' + esc([film.year, film.director].filter(Boolean).join(', ')) + '</div></div></div>' +
      '<div class="score-pick" role="group" aria-label="Score out of 10">' +
        '<div class="score-readout"><button type="button" class="nudge" data-nudge="-0.5" aria-label="Lower score">−</button>' +
        '<div class="score-num" id="scoreNum" aria-live="polite"></div>' +
        '<button type="button" class="nudge" data-nudge="0.5" aria-label="Raise score">+</button></div>' +
        '<input id="scoreRange" class="range" type="range" min="0" max="10" step="0.5" aria-label="Score out of 10">' +
        '<div class="range-ticks"><span>0</span><span>5</span><span>10</span></div></div>' +
      memberPick +
      '<div class="field"><span class="field-label">Watched</span><div class="date-chips">' +
        '<button type="button" class="chip" data-date="' + today + '">Today</button>' +
        '<button type="button" class="chip" data-date="' + yday + '">Yesterday</button></div>' +
        '<label class="sr-only" for="wdate">Date watched</label><input id="wdate" class="input" type="date" max="' + today + '" value="' + esc(st.date) + '" required></div>' +
      '<div class="field"><span class="field-label">Where</span><div class="seg" id="venue">' +
        [['cinema', 'Cinema'], ['home', 'Home'], ['other', 'Elsewhere']].map(v =>
          '<button type="button" data-venue="' + v[0] + '">' + v[1] + '</button>').join('') + '</div></div>' +
      '<label class="switch-row"><span>Rewatch</span><span class="switch"><input type="checkbox" id="rewatch"><span></span></span></label>' +
      '<div class="field"><label for="notes">What did you think?</label>' +
        '<textarea id="notes" class="textarea" placeholder="Best bits, worst bits, who you saw it with…" maxlength="5000"></textarea></div>' +
      (editing ? '<button type="button" class="btn btn-danger" data-delete style="margin-top:6px">Delete this entry</button>' : '');

    s.foot.hidden = false;
    s.foot.innerHTML = '<button class="btn btn-primary" data-save>' + (editing ? 'Save changes' : 'Save to diary') + '</button>';

    const $ = sel => s.body.querySelector(sel);
    const num = $('#scoreNum'), range = $('#scoreRange'), notes = $('#notes'), date = $('#wdate'), rewatch = $('#rewatch');
    const saveBtn = s.foot.querySelector('[data-save]');
    notes.value = st.notes;
    rewatch.checked = st.rewatch;

    function paint() {
      if (st.score === null) {
        num.className = 'score-num is-unset';
        num.innerHTML = '?<small>/10</small>';
        range.value = 5;
      } else {
        num.className = 'score-num';
        num.innerHTML = fs(st.score) + '<small>/10</small>';
        range.value = st.score;
      }
      U.$$('[data-venue]', s.body).forEach(b => b.classList.toggle('is-active', b.dataset.venue === st.venue));
      U.$$('[data-date]', s.body).forEach(b => b.classList.toggle('is-active', b.dataset.date === date.value));
      U.$$('[data-member]', s.body).forEach(b => b.classList.toggle('is-active', b.dataset.member === st.userId));
      saveBtn.disabled = st.score === null || !date.value;
      saveBtn.textContent = st.score === null ? 'Pick a score to save' : (editing ? 'Save changes' : 'Save to diary');
    }

    function draft() {
      if (editing) return;
      U.store.set(DRAFT_KEY, { tmdbId: film.tmdbId, score: st.score === null ? '' : st.score, notes: notes.value, watchedDate: date.value, venue: st.venue, rewatch: rewatch.checked, userId: st.userId });
    }

    range.addEventListener('input', () => { st.score = Number(range.value); paint(); draft(); });
    notes.addEventListener('input', U.debounce(draft, 400));
    date.addEventListener('change', () => { paint(); draft(); });
    rewatch.addEventListener('change', draft);
    s.body.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.nudge) {
        st.score = Math.max(0, Math.min(10, (st.score === null ? 5 : st.score) + Number(t.dataset.nudge)));
        paint(); draft();
      } else if (t.dataset.date) { date.value = t.dataset.date; paint(); draft(); }
      else if (t.dataset.venue) { st.venue = t.dataset.venue; paint(); draft(); }
      else if (t.dataset.member) { st.userId = t.dataset.member; paint(); draft(); }
      else if (t.hasAttribute('data-back')) back();
      else if (t.hasAttribute('data-delete')) remove();
    });

    async function remove() {
      const ok = await U.confirm({ title: 'Delete this entry?', text: 'It comes out of the diary, the league and the awards.', ok: 'Delete', danger: true });
      if (!ok) return;
      s.close();
      try {
        await Store.deleteEntry(init.id);
        U.toast('Entry deleted');
      } catch (err) { U.toast('Couldn\'t delete it. ' + err.message, true); }
    }

    saveBtn.addEventListener('click', async () => {
      if (st.score === null) return;
      const entry = {
        id: editing ? init.id : '',
        userId: st.userId,
        tmdbId: film.tmdbId,
        watchedDate: date.value,
        score: st.score,
        notes: notes.value.trim(),
        venue: st.venue,
        rewatch: rewatch.checked
      };
      s.close();
      const groups = Store.S.groups.length;
      if (!editing) {
        const y = Number(entry.watchedDate.slice(0, 4));
        if (y !== Store.S.year) Store.S.year = y;
        App.go('diary');
      }
      try {
        await Store.saveEntry(entry, { tmdbId: film.tmdbId, title: film.title, year: film.year, poster: film.poster || '' });
        U.store.del(DRAFT_KEY);
        U.toast(editing ? 'Changes saved' : groups > 1 ? 'Saved. It counts in all ' + groups + ' of your groups.' : 'Saved to your diary');
      } catch (err) {
        U.toast('Couldn\'t save. ' + err.message, true);
        // reopen with everything they typed so nothing is lost
        const again = F.add(editing ? { entry: Object.assign({}, init, entry) } : { film, draft: entry });
        again.el.classList.add('is-retry');
      }
    });

    paint();
  }

  /* ------------------------------------------------------- film page */

  F.film = function (tmdbId) {
    const S = Store.S;
    const film = Store.sel.film(tmdbId);
    if (!film) return;
    const entries = Store.sel.entriesFor(tmdbId);
    const s = U.openSheet({ label: film.title, tall: true });
    const thisYear = new Date().getFullYear();

    const meta = [];
    if (film.year) meta.push(film.year);
    if (film.runtime) meta.push(film.runtime + ' min');
    const scores = {};
    entries.forEach(e => { (scores[e.userId] = scores[e.userId] || []).push(Number(e.score)); });
    const avg = U.mean(Object.keys(scores).map(k => U.mean(scores[k])));

    let verdict = '';
    if (!isNaN(avg)) {
      verdict = Object.keys(scores).length > 1 ? 'The group averaged <strong>' + fs(avg) + '</strong>.' : 'Scored <strong>' + fs(avg) + '</strong>.';
      if (film.tmdbRating) verdict += ' TMDB users give it ' + fs(film.tmdbRating) + '.';
    }

    const takes = entries.map(e => {
      const m = Store.sel.member(e.userId) || { name: 'Someone', color: 'rose' };
      const venue = e.venue === 'cinema' ? ' at the cinema' : e.venue === 'home' ? ' at home' : '';
      const y = Number(e.watchedDate.slice(0, 4));
      const when = U.prettyDate(e.watchedDate) + (y !== thisYear && !/\d{4}$/.test(U.prettyDate(e.watchedDate)) ? ' ' + y : '');
      return '<article class="take" data-tc="' + esc(m.color) + '"><div class="take-head"><div>' +
        '<div class="take-name">' + esc(m.name) + '</div><div class="take-when">' + esc(when + venue) + (e.rewatch ? ', rewatch' : '') + '</div></div>' +
        '<span class="stamp" style="--rot:' + ((U.hash(e.id) % 12) - 2) + 'deg">' + U.scoreHtml(e.score) + '</span></div>' +
        '<p class="take-notes' + (e.notes ? '' : ' is-empty') + '">' + esc(e.notes || 'No notes.') + '</p>' +
        (e.userId === S.me ? '<button class="take-edit" data-edit="' + esc(e.id) + '">Edit</button>' : '') + '</article>';
    }).join('');

    const mineAlready = entries.some(e => e.userId === S.me);
    s.body.innerHTML =
      '<div class="film-hero">' +
        (film.backdrop ? '<div class="film-backdrop" style="background-image:url(\'' + U.TMDB_IMG + 'w780' + esc(film.backdrop) + '\')"></div>' : '') +
        '<div class="film-top">' + U.posterHtml(film, 'w342') +
        '<div><h2 class="film-title">' + esc(film.title) + '</h2>' +
        '<div class="film-meta">' + esc(meta.join(', ')) + (film.director ? '<br>Directed by ' + esc(film.director) : '') +
        (film.genres ? '<br>' + esc(film.genres) : '') + '</div></div></div></div>' +
      (verdict ? '<p class="film-verdict">' + verdict + '</p>' : '') +
      takes +
      '<button class="btn btn-primary" data-mine style="margin-top:18px">' + (mineAlready ? 'Log a rewatch' : 'Add my score') + '</button>' +
      '<button class="btn btn-quiet" data-sheet-close style="margin-top:10px">Close</button>';

    s.body.addEventListener('click', e => {
      const edit = e.target.closest('[data-edit]');
      if (edit) {
        const entry = S.entries.find(x => x.id === edit.dataset.edit);
        s.close();
        if (entry) F.add({ entry });
      } else if (e.target.closest('[data-mine]')) {
        s.close();
        F.add({ film, draft: null });
      }
    });
  };

  /* ---------------------------------------------------- small pickers */

  F.pickYear = function () {
    const S = Store.S;
    const s = U.openSheet({ title: 'Year' });
    s.body.innerHTML = '<div class="action-list">' + Store.sel.years().map(y => {
      const n = new Set(Store.sel.yearEntries(y).map(e => e.tmdbId)).size;
      return '<button class="' + (y === S.year ? 'is-active' : '') + '" data-y="' + y + '"><span>' + y + '</span><span style="color:var(--text-faint);font-size:15px">' + U.plural(n, 'film') + '</span></button>';
    }).join('') + '</div>';
    s.body.addEventListener('click', e => {
      const b = e.target.closest('[data-y]');
      if (!b) return;
      S.year = Number(b.dataset.y);
      s.close();
      App.render();
    });
  };

  F.editMe = function () {
    const me = Store.sel.meMember();
    if (!me) return;
    let color = me.color;
    const taken = Store.S.members.filter(m => m.id !== me.id).map(m => m.color);
    const s = U.openSheet({ title: 'Name and colour', foot: true });
    s.body.innerHTML = '<div class="field"><label for="myname">Name</label><input id="myname" class="input" maxlength="40" value="' + esc(me.name) + '"></div>' +
      '<div class="field"><span class="field-label">Ticket colour</span><div class="swatches">' + Store.COLORS.map(c =>
        '<button class="swatch' + (c === color ? ' is-active' : '') + '" data-tc="' + c + '" data-c="' + c + '" aria-label="' + c + (taken.indexOf(c) >= 0 ? ', also used by someone else' : '') + '"></button>').join('') + '</div></div>';
    s.foot.innerHTML = '<button class="btn btn-primary">Save</button>';
    s.body.addEventListener('click', e => {
      const b = e.target.closest('[data-c]');
      if (!b) return;
      color = b.dataset.c;
      U.$$('.swatch', s.body).forEach(x => x.classList.toggle('is-active', x === b));
    });
    s.foot.querySelector('button').onclick = async () => {
      const name = s.body.querySelector('#myname').value.trim();
      if (!name) return U.toast('Names can\'t be blank', true);
      try {
        await Store.updateMe({ name, color });
        s.close();
        U.toast('Saved');
      } catch (err) { U.toast(err.message, true); }
    };
  };

  /* ------------------------------------------------------- groups */

  F.pickGroup = function () {
    const S = Store.S;
    const s = U.openSheet({ title: 'Your groups' });
    s.body.innerHTML = '<div class="action-list">' + S.groups.map(g => {
      const n = Store.sel.groupMembers(g.id).length;
      return '<button class="' + (g.id === S.groupId ? 'is-active' : '') + '" data-g="' + esc(g.id) + '"><span>' + esc(g.name) + '</span>' +
        '<span style="color:var(--text-faint);font-size:15px">' + U.plural(n, 'person', 'people') + '</span></button>';
    }).join('') + '</div>' +
      '<p class="hint" style="margin:6px 0 14px">Your diary is the same in every group. Switching changes whose scores you see alongside yours.</p>' +
      '<div class="btn-row"><button class="btn" data-new>Start a group</button><button class="btn" data-join>Join with a key</button></div>';
    s.body.addEventListener('click', e => {
      const b = e.target.closest('[data-g]');
      if (b) { Store.setGroup(b.dataset.g); s.close(); App.staleRefresh(); return; }
      if (e.target.closest('[data-new]')) { s.close(); F.createGroup(); }
      if (e.target.closest('[data-join]')) { s.close(); F.joinGroup(); }
    });
  };

  function promptSheet(opts) {
    const s = U.openSheet({ title: opts.title, foot: true, closeLabel: 'Cancel' });
    s.body.innerHTML = (opts.text ? '<p style="color:var(--text-dim);margin:0 0 16px">' + opts.text + '</p>' : '') +
      '<form novalidate><div class="field"><label for="pf-in">' + esc(opts.label) + '</label>' +
      '<input id="pf-in" class="input' + (opts.inputClass ? ' ' + opts.inputClass : '') + '" maxlength="' + (opts.max || 40) + '"' + (opts.attrs || '') + '></div>' +
      '<p class="error-text" hidden></p></form>';
    s.foot.innerHTML = '<button class="btn btn-primary">' + esc(opts.ok) + '</button>';
    const input = s.body.querySelector('#pf-in');
    const err = s.body.querySelector('.error-text');
    const btn = s.foot.querySelector('button');
    async function go() {
      const v = input.value.trim();
      if (!v) { err.textContent = opts.empty; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = opts.busy;
      try { await opts.run(v); s.close(); }
      catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = opts.ok; }
    }
    btn.onclick = go;
    s.body.querySelector('form').addEventListener('submit', e => { e.preventDefault(); go(); });
    setTimeout(() => input.focus({ preventScroll: true }), 350);
    return s;
  }

  F.createGroup = function () {
    promptSheet({
      title: 'Start a group', label: 'Group name', ok: 'Start the group', busy: 'Starting…', empty: 'Give the group a name.',
      text: 'You\'ll get a key to send to your friends. Everything you\'ve already logged counts in the new group straight away.',
      attrs: ' placeholder="Film Friday" autocomplete="off"',
      run: async name => {
        await Store.createGroup(name);
        App.go('more');
        U.toast(name + ' is ready. Share the key to invite people.');
      }
    });
  };

  F.joinGroup = function () {
    promptSheet({
      title: 'Join a group', label: 'Group key', ok: 'Join', busy: 'Joining…', empty: 'Enter the key you were sent.', max: 12,
      text: 'Ask whoever runs the group for its 8-character key.', inputClass: 'code-input',
      attrs: ' autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD 2345"',
      run: async key => {
        const res = await Store.joinGroup(key);
        U.toast(res.already ? 'You\'re already in ' + res.name : 'You\'ve joined ' + res.name);
        F.offerClaim();
      }
    });
  };

  /** After joining a migrated group, offer to take over an old name. */
  F.offerClaim = function () {
    const ph = Store.sel.placeholders();
    if (!ph.length) return;
    const s = U.openSheet({ title: 'Is one of these you?' });
    s.body.innerHTML = '<p style="color:var(--text-dim);margin:0 0 14px">This group kept a diary before accounts. Pick your old name to bring your scores and votes across.</p>' +
      '<div class="who-list">' + ph.map(m => '<button class="who" data-tc="' + esc(m.color) + '" data-id="' + esc(m.id) + '"><span>' + esc(m.name) + '</span></button>').join('') + '</div>' +
      '<button class="btn btn-quiet" data-sheet-close>None of these, I\'m new</button>';
    s.body.addEventListener('click', e => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      s.close();
      F.claim(b.dataset.id);
    });
  };

  F.claim = async function (id) {
    const m = Store.sel.member(id);
    if (!m) return;
    const ok = await U.confirm({ title: 'Are you ' + m.name + '?', text: 'Their scores, notes and votes move into your account. Only do this if it\'s you.', ok: 'Yes, that\'s me' });
    if (!ok) return;
    try {
      const res = await Store.claimLegacy(id);
      U.toast('Done. ' + U.plural(res.entries, 'entry', 'entries') + ' moved into your diary.');
    } catch (err) { U.toast(err.message, true); }
  };

  F.leaveGroup = async function () {
    const S = Store.S;
    const g = S.group;
    if (!g) return;
    const alone = Store.sel.groupMembers(g.id).filter(m => !m.placeholder).length <= 1;
    const ok = await U.confirm({
      title: 'Leave ' + g.name + '?',
      text: alone ? 'You\'re the only one left, so the group and its votes will be deleted. Your diary stays.'
        : (S.isOwner ? 'The longest-standing member takes over. ' : '') + 'Your diary stays, but your votes in this group go. You can rejoin with the key.',
      ok: 'Leave', danger: true
    });
    if (!ok) return;
    try {
      await Store.leaveGroup(g.id);
      U.toast('You\'ve left ' + g.name);
    } catch (err) { U.toast(err.message, true); }
  };

  F.removeMember = async function (id) {
    const m = Store.sel.member(id);
    if (!m) return;
    const ok = await U.confirm({
      title: 'Remove ' + m.name + '?',
      text: m.placeholder ? 'Nobody has claimed this name. Its scores will be deleted.' : 'They keep their diary but leave this group, and their votes here go. Make a new key if you don\'t want them back in.',
      ok: 'Remove', danger: true
    });
    if (!ok) return;
    try {
      await Store.removeMember(id);
      U.toast(m.name + ' has been removed');
    } catch (err) { U.toast(err.message, true); }
  };

  F.newKey = async function () {
    const ok = await U.confirm({ title: 'Make a new key?', text: 'The old key and any invite links with it stop working. People already in the group stay in.', ok: 'Make a new key' });
    if (!ok) return;
    try {
      const key = await Store.regenerateKey();
      U.toast('New key: ' + Views.formatKey(key));
    } catch (err) { U.toast(err.message, true); }
  };

  F.copyKey = async function () {
    const key = Store.S.group && Store.S.group.joinKey;
    try { await navigator.clipboard.writeText(key); U.toast('Key copied'); }
    catch (e) { U.toast('Key: ' + Views.formatKey(key)); }
  };

  F.invite = async function () {
    const g = Store.S.group;
    if (!g) return;
    const url = location.origin + location.pathname + '?join=' + encodeURIComponent(g.joinKey);
    const title = (window.REELBOOK_CONFIG || {}).appName || 'Reelbook';
    const text = 'Join ' + g.name + ' on ' + title + '. If the link doesn\'t work, the group key is ' + Views.formatKey(g.joinKey) + '.';
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(text + ' ' + url);
      U.toast('Invite copied');
    } catch (e) {
      const s = U.openSheet({ title: 'Invite link' });
      s.body.innerHTML = '<p style="color:var(--text-dim)">Copy this and send it on.</p><input class="input" readonly value="' + esc(url) + '">';
    }
  };

  /* ------------------------------------------------------ account */

  F.changePassword = function () {
    const s = U.openSheet({ title: 'Change password', foot: true, closeLabel: 'Cancel' });
    s.body.innerHTML = '<form novalidate>' +
      '<input type="email" autocomplete="username" value="' + esc(Store.S.meUser.email || '') + '" hidden>' +
      '<div class="field"><label for="cp-old">Current password</label><input id="cp-old" class="input" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="cp-new">New password, at least 8 characters</label><input id="cp-new" class="input" type="password" autocomplete="new-password"></div>' +
      '<p class="hint">Other phones and computers will be signed out. This one stays signed in.</p><p class="error-text" hidden></p></form>';
    s.foot.innerHTML = '<button class="btn btn-primary">Change password</button>';
    const btn = s.foot.querySelector('button');
    const err = s.body.querySelector('.error-text');
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        await Store.changePassword(s.body.querySelector('#cp-old').value, s.body.querySelector('#cp-new').value);
        s.close();
        U.toast('Password changed');
      } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Change password'; }
    };
  };

  F.deleteAccount = function () {
    const s = U.openSheet({ title: 'Delete your account', foot: true, closeLabel: 'Cancel' });
    s.body.innerHTML = '<p style="color:var(--text-dim);margin:0 0 16px">Your diary, notes and votes are deleted for good and you leave every group. Groups you run pass to the next person in them.</p>' +
      '<form novalidate><input type="email" autocomplete="username" value="' + esc(Store.S.meUser.email || '') + '" hidden>' +
      '<div class="field"><label for="da-pw">Your password</label><input id="da-pw" class="input" type="password" autocomplete="current-password"></div>' +
      '<p class="error-text" hidden></p></form>';
    s.foot.innerHTML = '<button class="btn btn-danger">Delete my account</button>';
    const btn = s.foot.querySelector('button');
    const err = s.body.querySelector('.error-text');
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Deleting…';
      try {
        await Store.deleteAccount(s.body.querySelector('#da-pw').value);
        s.close();
        U.toast('Your account has been deleted');
      } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Delete my account'; }
    };
  };

  window.Flows = F;
})();
