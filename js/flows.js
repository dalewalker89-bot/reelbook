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
    const mine = new Set(S.entries.filter(e => e.memberId === S.me).map(e => e.tmdbId));
    const seen = new Set();
    return S.entries.slice().sort((a, b) => b.watchedDate.localeCompare(a.watchedDate))
      .filter(e => e.memberId !== S.me && !mine.has(e.tmdbId) && !seen.has(e.tmdbId) && seen.add(e.tmdbId))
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
        const m = Store.sel.member(e.memberId);
        return resultRow(Object.assign({}, film, { overview: film.director ? 'Directed by ' + film.director : '' }), (m ? m.name + ' ' : '') + fs(e.score));
      }).join('');
    }

    const run = U.debounce(async q => {
      const id = ++reqId;
      // "Dune 2021" searches for Dune released in 2021
      const m = q.match(/^(.*\S)\s+\(?((?:19|20)\d{2})\)?$/);
      const query = m ? m[1] : q;
      const year = m ? m[2] : '';
      try {
        const res = await Store.search(query, year);
        if (id !== reqId) return;
        found = {};
        res.forEach(r => { found[r.tmdbId] = r; });
        out.innerHTML = res.length ? res.map(r => resultRow(r)).join('')
          : '<div class="muted-block">Nothing called "' + esc(q) + '". Check the spelling or try fewer words.</div>';
      } catch (err) {
        if (id !== reqId) return;
        out.innerHTML = '<div class="muted-block">' + esc(err.message) + '</div>';
      }
    }, 280);

    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (q.length < 2) { reqId++; showRecent(); return; }
      out.innerHTML = '<div class="muted-block">Searching…</div>';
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
    setTimeout(() => input.focus(), 360);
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
      memberId: (init && init.memberId) || S.me
    };
    if (!editing && init === null) {
      // second viewing of something already in your diary? flag it as a rewatch
      st.rewatch = S.entries.some(e => e.tmdbId === film.tmdbId && e.memberId === st.memberId);
    }

    const memberPick = S.members.length > 1 && !editing
      ? '<div class="field"><span class="field-label">Logging for</span><div class="chips" style="margin-bottom:0">' + S.members.map(m =>
          '<button type="button" class="chip' + (m.id === st.memberId ? ' is-active' : '') + '" data-member="' + esc(m.id) + '"><span class="dot" data-tc="' + esc(m.color) + '"></span>' + esc(m.name) + '</button>').join('') + '</div></div>'
      : '';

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
      U.$$('[data-member]', s.body).forEach(b => b.classList.toggle('is-active', b.dataset.member === st.memberId));
      saveBtn.disabled = st.score === null || !date.value;
      saveBtn.textContent = st.score === null ? 'Pick a score to save' : (editing ? 'Save changes' : 'Save to diary');
    }

    function draft() {
      if (editing) return;
      U.store.set(DRAFT_KEY, { tmdbId: film.tmdbId, score: st.score === null ? '' : st.score, notes: notes.value, watchedDate: date.value, venue: st.venue, rewatch: rewatch.checked, memberId: st.memberId });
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
      else if (t.dataset.member) { st.memberId = t.dataset.member; paint(); draft(); }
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
        memberId: st.memberId,
        tmdbId: film.tmdbId,
        watchedDate: date.value,
        score: st.score,
        notes: notes.value.trim(),
        venue: st.venue,
        rewatch: rewatch.checked
      };
      s.close();
      const who = Store.sel.member(entry.memberId);
      if (!editing) {
        const y = Number(entry.watchedDate.slice(0, 4));
        if (y !== Store.S.year) Store.S.year = y;
        App.go('diary');
      }
      try {
        await Store.saveEntry(entry, { tmdbId: film.tmdbId, title: film.title, year: film.year, poster: film.poster || '' });
        U.store.del(DRAFT_KEY);
        U.toast(editing ? 'Changes saved' : 'Saved to ' + (who && who.id !== Store.S.me ? who.name + '\'s' : 'your') + ' diary');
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
    entries.forEach(e => { (scores[e.memberId] = scores[e.memberId] || []).push(Number(e.score)); });
    const avg = U.mean(Object.keys(scores).map(k => U.mean(scores[k])));

    let verdict = '';
    if (!isNaN(avg)) {
      verdict = Object.keys(scores).length > 1 ? 'The group averaged <strong>' + fs(avg) + '</strong>.' : 'Scored <strong>' + fs(avg) + '</strong>.';
      if (film.tmdbRating) verdict += ' TMDB users give it ' + fs(film.tmdbRating) + '.';
    }

    const takes = entries.map(e => {
      const m = Store.sel.member(e.memberId) || { name: 'Someone', color: 'rose' };
      const venue = e.venue === 'cinema' ? ' at the cinema' : e.venue === 'home' ? ' at home' : '';
      const y = Number(e.watchedDate.slice(0, 4));
      const when = U.prettyDate(e.watchedDate) + (y !== thisYear && !/\d{4}$/.test(U.prettyDate(e.watchedDate)) ? ' ' + y : '');
      return '<article class="take" data-tc="' + esc(m.color) + '"><div class="take-head"><div>' +
        '<div class="take-name">' + esc(m.name) + '</div><div class="take-when">' + esc(when + venue) + (e.rewatch ? ', rewatch' : '') + '</div></div>' +
        '<span class="stamp" style="--rot:' + ((U.hash(e.id) % 12) - 2) + 'deg">' + U.scoreHtml(e.score) + '</span></div>' +
        '<p class="take-notes' + (e.notes ? '' : ' is-empty') + '">' + esc(e.notes || 'No notes.') + '</p>' +
        '<button class="take-edit" data-edit="' + esc(e.id) + '">Edit</button></article>';
    }).join('');

    const mineAlready = entries.some(e => e.memberId === S.me);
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
    const s = U.openSheet({ title: 'You', foot: true });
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
        await Store.updateMember(me.id, { name, color });
        s.close();
        U.toast('Saved');
      } catch (err) { U.toast(err.message, true); }
    };
  };

  F.switchMe = function () {
    const s = U.openSheet({ title: 'Who\'s using this phone?' });
    s.body.innerHTML = '<div class="who-list">' + Store.S.members.map(m =>
      '<button class="who" data-tc="' + esc(m.color) + '" data-id="' + esc(m.id) + '"><span>' + esc(m.name) + '</span>' +
      (m.id === Store.S.me ? '<span style="font:600 14px var(--f-body)">Current</span>' : '') + '</button>').join('') + '</div>';
    s.body.addEventListener('click', e => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      Store.setMe(b.dataset.id);
      s.close();
      U.toast('Switched to ' + Store.sel.member(b.dataset.id).name);
    });
  };

  F.invite = async function () {
    const url = location.origin + location.pathname + '?code=' + encodeURIComponent(Store.S.code);
    const title = (window.REELBOOK_CONFIG || {}).appName || 'Reelbook';
    if (navigator.share) {
      try { await navigator.share({ title, text: 'Join our film diary', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      U.toast('Invite link copied');
    } catch (e) {
      const s = U.openSheet({ title: 'Invite link' });
      s.body.innerHTML = '<p style="color:var(--text-dim)">Copy this and send it on.</p><input class="input" readonly value="' + esc(url) + '">';
    }
  };

  window.Flows = F;
})();
