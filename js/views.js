/* The four tab screens plus the welcome and who-are-you screens. Each returns HTML. */
(function () {
  const V = {};
  const esc = U.esc;
  const f = U.fmtScore;

  const chevron = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3"/></svg>';

  function memberChips(active, withEveryone) {
    const S = Store.S;
    let html = '<div class="chips" role="tablist">';
    if (withEveryone !== false) {
      html += '<button class="chip' + (active === 'all' ? ' is-active' : '') + '" data-action="filter" data-id="all" role="tab" aria-selected="' + (active === 'all') + '">Everyone</button>';
    }
    S.members.forEach(m => {
      const on = active === m.id;
      html += '<button class="chip' + (on ? ' is-active' : '') + '" data-action="filter" data-id="' + esc(m.id) + '" role="tab" aria-selected="' + on + '">' +
        '<span class="dot" data-tc="' + esc(m.color) + '"></span>' + esc(m.name) + '</button>';
    });
    return html + '</div>';
  }

  function yearPill() {
    return '<button class="pill" data-action="pick-year" aria-label="Change year">' + Store.S.year + chevron + '</button>';
  }

  function venuePhrase(v) {
    return v === 'cinema' ? 'at the cinema' : v === 'home' ? 'at home' : v === 'other' ? '' : '';
  }

  /* ----------------------------------------------------------- diary */

  function stubHtml(row, n, filter) {
    const film = row.film;
    const S = Store.S;
    const fm = filter !== 'all' ? Store.sel.member(filter) : null;
    const latest = row.entries.slice().sort((a, b) => b.watchedDate.localeCompare(a.watchedDate));
    const withNote = latest.find(e => e.notes);
    const meta = [film.year, film.director].filter(Boolean).join(', ');
    const watched = latest[0];
    const when = 'Watched ' + U.prettyDate(watched.watchedDate).replace(/^(Today|Yesterday)$/, s => s.toLowerCase()) +
      (venuePhrase(watched.venue) ? ' ' + venuePhrase(watched.venue) : '') + (watched.rewatch ? ', a rewatch' : '');

    let note = '';
    if (withNote) {
      const who = fm ? '' : ((Store.sel.member(withNote.memberId) || {}).name || '') + ': ';
      note = '<div class="stub-note">' + esc(who + withNote.notes) + '</div>';
    }

    let tear;
    if (fm) {
      tear = '<span class="stamp" style="--rot:' + ((U.hash(film.title) % 9) - 10) + 'deg">' + U.scoreHtml(row.byMember[fm.id]) + '</span>';
    } else {
      const ids = S.members.map(m => m.id).filter(id => row.byMember[id] !== undefined);
      tear = '<div class="mini-scores">' + ids.slice(0, 3).map(id => {
        const m = Store.sel.member(id);
        return '<div class="mini-score"><span class="dot" data-tc="' + esc(m.color) + '" title="' + esc(m.name) + '"></span>' + f(row.byMember[id]) + '</div>';
      }).join('') + '</div>' + (ids.length > 3 ? '<div class="mini-more">and ' + (ids.length - 3) + ' more</div>' : '');
    }

    const label = film.title + ', ' + (fm ? fm.name + ' scored it ' + f(row.byMember[fm.id]) : 'average ' + f(row.avg));
    return '<button class="stub" ' + (fm ? 'data-tc="' + esc(fm.color) + '"' : '') + ' data-action="open-film" data-id="' + film.tmdbId + '" aria-label="' + esc(label) + '">' +
      '<div class="stub-art">' + U.posterHtml(film, 'w154') + '</div>' +
      '<div class="stub-main"><div class="stub-title">' + esc(film.title) + '</div>' +
        '<div class="stub-meta">' + esc(meta) + (meta ? '<br>' : '') + esc(when) + '</div>' + note + '</div>' +
      '<div class="stub-tear">' + tear + '<span class="stub-no">No. ' + n + '</span></div>' +
    '</button>';
  }

  V.diary = function () {
    const S = Store.S;
    if (S.filter !== 'all' && !Store.sel.member(S.filter)) S.filter = 'all';
    const rows = Store.sel.filmRows(S.year, S.filter);
    const firstDate = r => r.entries.reduce((d, e) => e.watchedDate < d ? e.watchedDate : d, '9999');
    const order = rows.slice().sort((a, b) => firstDate(a).localeCompare(firstDate(b)));
    const num = {};
    order.forEach((r, i) => { num[r.tmdbId] = i + 1; });
    rows.sort((a, b) => b.lastDate.localeCompare(a.lastDate));

    let html = '<header class="head"><h1>Diary</h1>' + yearPill() + '</header>';
    if (S.members.length > 1) html += memberChips(S.filter);

    const thisYear = S.year === new Date().getFullYear();
    const span = thisYear ? 'so far in ' + S.year : 'in ' + S.year;
    if (S.filter === 'all') {
      const counts = S.members.map(m => {
        const c = new Set(Store.sel.yearEntries(S.year).filter(e => e.memberId === m.id).map(e => e.tmdbId)).size;
        return c ? esc(m.name) + ' ' + c : '';
      }).filter(Boolean);
      if (rows.length) html += '<p class="lede"><strong>' + U.plural(rows.length, 'film') + '</strong> ' + span + (counts.length > 1 ? '. ' + counts.join(', ') + '.' : '.') + '</p>';
    } else {
      const m = Store.sel.member(S.filter);
      const avg = U.mean(rows.map(r => r.byMember[m.id]));
      if (rows.length) html += '<p class="lede">' + esc(m.name) + ' has logged <strong>' + U.plural(rows.length, 'film') + '</strong> ' + span + ', averaging ' + f(avg) + '.</p>';
    }

    if (!rows.length) {
      const who = S.filter === 'all' ? '' : ' for ' + esc((Store.sel.member(S.filter) || {}).name || '');
      html += '<div class="empty"><h2>No films' + who + ' in ' + S.year + '</h2>' +
        '<p>Tap the plus after your next film. Reviews already in Notes can come across in one go.</p>' +
        '<button class="btn btn-primary" data-action="add">Log a film</button>' +
        '<button class="btn btn-quiet" data-action="import">Import from Notes</button></div>';
      return html;
    }

    let month = '';
    rows.forEach(r => {
      const m = r.lastDate.slice(0, 7);
      if (m !== month) {
        if (month) html += '</div>';
        month = m;
        const inMonth = rows.filter(x => x.lastDate.slice(0, 7) === m).length;
        html += '<h2 class="month">' + U.monthName(r.lastDate) + '<small>' + U.plural(inMonth, 'film') + '</small></h2><div class="stubs">';
      }
      html += stubHtml(r, num[r.tmdbId], S.filter);
    });
    html += '</div>';
    return html;
  };

  /* ---------------------------------------------------------- league */

  function rankRows(rows, key) {
    let lastVal = null, lastRank = 0;
    return rows.map((r, i) => {
      const v = Math.round(key(r) * 100);
      const rank = v === lastVal ? lastRank : i + 1;
      lastVal = v; lastRank = rank;
      return { r, rank };
    });
  }

  function leagueFilms() {
    const S = Store.S;
    const rows = Store.sel.filmRows(S.year, S.filter);
    if (!rows.length) return '<div class="empty"><h2>Nothing to rank yet</h2><p>Log a few films in ' + S.year + ' and the table builds itself.</p></div>';
    const fm = S.filter !== 'all' ? Store.sel.member(S.filter) : null;
    const val = r => fm ? r.byMember[fm.id] : r.avg;
    rows.sort((a, b) => (val(b) - val(a)) || (b.raters - a.raters) || a.film.title.localeCompare(b.film.title));
    return '<div class="lrows">' + rankRows(rows, val).map(x => {
      const r = x.r;
      const scores = fm ? '' : S.members.filter(m => r.byMember[m.id] !== undefined)
        .map(m => '<span><span class="dot" data-tc="' + esc(m.color) + '"></span>' + esc(m.name) + ' ' + f(r.byMember[m.id]) + '</span>').join('');
      return '<button class="lrow' + (x.rank <= 3 ? ' is-podium' : '') + '" data-action="open-film" data-id="' + r.tmdbId + '">' +
        '<span class="lrank">' + x.rank + '</span>' + U.posterHtml(r.film, 'w92') +
        '<span><span class="ltitle">' + esc(r.film.title) + '</span><span class="lsub">' + (scores || esc(r.film.year || '')) + '</span></span>' +
        '<span class="lavg">' + f(val(r)) + '</span></button>';
    }).join('') + '</div>';
  }

  function leagueH2H() {
    const S = Store.S;
    const ms = S.members.filter(m => Store.sel.yearEntries(S.year).some(e => e.memberId === m.id));
    if (ms.length < 2) return '<div class="empty"><h2>Needs two people</h2><p>Head to head compares two people\'s scores on the films they both watched.</p></div>';
    let a = Store.sel.member(S.h2h[0]), b = Store.sel.member(S.h2h[1]);
    if (!a || ms.indexOf(a) < 0) a = ms[0];
    if (!b || b === a || ms.indexOf(b) < 0) b = ms.find(m => m !== a);
    S.h2h = [a.id, b.id];
    const opt = sel => ms.map(m => '<option value="' + esc(m.id) + '"' + (m === sel ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('');
    let html = '<div class="h2h-pick"><select class="select" data-change="h2h" data-i="0" aria-label="First person">' + opt(a) + '</select><span>against</span>' +
      '<select class="select" data-change="h2h" data-i="1" aria-label="Second person">' + opt(b) + '</select></div>';

    const both = Store.sel.filmRows(S.year).filter(r => r.byMember[a.id] !== undefined && r.byMember[b.id] !== undefined)
      .sort((x, y) => Math.abs(y.byMember[a.id] - y.byMember[b.id]) - Math.abs(x.byMember[a.id] - x.byMember[b.id]));
    if (!both.length) return html + '<p class="lede">' + esc(a.name) + ' and ' + esc(b.name) + ' haven\'t scored the same film in ' + S.year + ' yet.</p>';

    const diffs = both.map(r => r.byMember[a.id] - r.byMember[b.id]);
    const close = diffs.filter(d => Math.abs(d) <= 1).length;
    const meanDiff = U.mean(diffs);
    const kinder = Math.abs(meanDiff) < 0.15 ? 'Neither of you is consistently kinder.' :
      (meanDiff > 0 ? esc(a.name) : esc(b.name)) + ' scores ' + f(Math.abs(meanDiff)) + ' higher on average.';
    html += '<p class="lede">Within a point of each other on <strong>' + close + ' of ' + U.plural(both.length, 'film') + '</strong>. ' + kinder + '</p>';

    html += both.map(r => {
      const sa = r.byMember[a.id], sb = r.byMember[b.id], d = sa - sb;
      const w = Math.min(50, Math.abs(d) * 5);
      const winner = d > 0 ? a : b;
      const fill = d === 0 ? '' : '<span class="h2h-fill" data-tc="' + esc(winner.color) + '" style="' + (d > 0 ? 'right:50%' : 'left:50%') + ';width:' + w + '%"></span>';
      return '<button class="h2h-row" data-action="open-film" data-id="' + r.tmdbId + '"><div class="h2h-title">' + esc(r.film.title) + '</div>' +
        '<div class="h2h-bar"><span class="h2h-score">' + f(sa) + '</span><span class="h2h-track">' + fill + '</span><span class="h2h-score">' + f(sb) + '</span></div></button>';
    }).join('');
    return html;
  }

  function leagueCritics() {
    const S = Store.S;
    const entries = Store.sel.yearEntries(S.year);
    const cards = S.members.map(m => {
      const mine = entries.filter(e => e.memberId === m.id);
      if (!mine.length) return '';
      const rows = Store.sel.filmRows(S.year, m.id).sort((a, b) => b.byMember[m.id] - a.byMember[m.id]);
      const avg = U.mean(mine.map(e => Number(e.score)));
      const mins = mine.reduce((s, e) => s + (Number((S.films[e.tmdbId] || {}).runtime) || 0), 0);
      const cinema = mine.filter(e => e.venue === 'cinema').length;
      const best = rows[0], worst = rows[rows.length - 1];
      return '<article class="critic" data-tc="' + esc(m.color) + '"><h3>' + esc(m.name) + '</h3>' +
        '<p>' + U.plural(rows.length, 'film') + ', averaging ' + f(avg) + '.' + (mins ? ' ' + U.hours(mins) + ' in the seat.' : '') + '</p>' +
        (cinema ? '<p>' + U.plural(cinema, 'trip') + ' to the cinema.</p>' : '') +
        (rows.length > 1 ? '<p>Favourite: ' + esc(best.film.title) + ' (' + f(best.byMember[m.id]) + '). Least favourite: ' + esc(worst.film.title) + ' (' + f(worst.byMember[m.id]) + ').</p>' : '') +
        '</article>';
    }).filter(Boolean);
    if (!cards.length) return '<div class="empty"><h2>No critics yet</h2><p>Scores for ' + S.year + ' will show up here.</p></div>';
    return '<div class="critics">' + cards.join('') + '</div>';
  }

  V.table = function () {
    const S = Store.S;
    const modes = [['films', 'Films'], ['h2h', 'Head to head'], ['critics', 'Critics']];
    let html = '<header class="head"><h1>League</h1>' + yearPill() + '</header>';
    html += '<div class="seg" role="tablist" style="margin-bottom:14px">' + modes.map(m =>
      '<button class="' + (S.leagueMode === m[0] ? 'is-active' : '') + '" data-action="league-mode" data-id="' + m[0] + '" role="tab" aria-selected="' + (S.leagueMode === m[0]) + '">' + m[1] + '</button>').join('') + '</div>';
    if (S.leagueMode === 'films') {
      if (S.members.length > 1) html += memberChips(S.filter);
      html += leagueFilms();
    } else if (S.leagueMode === 'h2h') html += leagueH2H();
    else html += leagueCritics();
    return html;
  };

  /* ---------------------------------------------------------- awards */

  V.nomArt = function (n, size) {
    if (n.kind === 'member') return '<div class="member-card" data-tc="' + esc(n.member.color) + '">' + esc(n.title) + '</div>';
    return U.posterHtml(n.film, size || 'w185');
  };

  V.awards = function () {
    const S = Store.S;
    const show = S.settings.showName || 'The Reelies';
    const res = Awards.compute(S.year);
    let html = '<header class="head" style="align-items:flex-start"><div><h1 class="show-title">' + esc(show) + '</h1></div>' + yearPill() + '</header>';

    if (!res.enough) {
      html += '<div class="empty"><h2>Not enough films yet</h2><p>Log at least three films in ' + S.year + ' and the nominations fill themselves in.</p>' +
        '<button class="btn btn-primary" data-action="add">Log a film</button></div>';
      return html;
    }

    const votingOpen = S.settings.votingOpen !== 'false';
    html += '<p class="lede">Nominations update as you log films. Scores stay hidden until the ceremony, so nothing gets spoiled.' +
      (votingOpen ? '' : ' Voting has closed.') + '</p>';
    html += '<div class="show-cta"><button class="btn btn-primary" data-action="ceremony">Start the ceremony</button></div>';

    res.categories.forEach(cat => {
      const mine = Awards.myVote(cat);
      const r = Awards.result(cat);
      const status = cat.votable
        ? (votingOpen ? (mine ? 'You\'ve voted. Tap again to change or remove it. ' : 'Tap a nominee to vote. ') : 'Voting closed. ') + U.plural(r.voters, 'person has', 'people have') + ' voted.'
        : 'Decided by the numbers on the night.';
      html += '<section class="cat"><h2 class="cat-title">' + esc(cat.title) + '</h2><p class="cat-blurb">' + esc(cat.blurb) + '</p><p class="cat-status">' + esc(status) + '</p><div class="noms">';
      Awards.shuffled(cat).forEach(n => {
        const voted = mine === n.key;
        const tag = cat.votable && votingOpen ? 'button' : 'div';
        html += '<' + tag + ' class="nom' + (voted ? ' is-voted' : '') + '"' +
          (tag === 'button' ? ' data-action="vote" data-cat="' + esc(cat.id) + '" data-key="' + esc(n.key) + '" aria-pressed="' + voted + '"' : '') + '>' +
          '<div class="nom-art">' + V.nomArt(n) + '</div><div class="nom-name">' + esc(n.title) + '</div>' +
          (n.kind !== 'film' && n.sub ? '<div class="nom-sub">' + esc(n.sub) + '</div>' : '') +
          (voted ? '<div class="nom-vote">Your vote</div>' : '') + '</' + tag + '>';
      });
      html += '</div></section>';
    });
    return html;
  };

  /* ----------------------------------------------------------- group */

  V.more = function () {
    const S = Store.S;
    const me = Store.sel.meMember();
    const demo = Store.isDemo();
    let html = '<header class="head"><h1>Group</h1></header>';

    if (me) {
      html += '<div class="who" data-tc="' + esc(me.color) + '" style="margin-bottom:10px"><span>' + esc(me.name) + '</span><span style="font:600 14px var(--f-body)">That\'s you</span></div>' +
        '<div class="btn-row" style="margin-bottom:8px"><button class="btn btn-quiet" data-action="edit-me">Edit details</button><button class="btn btn-quiet" data-action="switch-me">Switch person</button></div>';
    }

    html += '<h2 class="section-title">Everyone<small>' + U.plural(S.members.length, 'person', 'people') + '</small></h2><div class="group-list">' +
      S.members.map(m => {
        const n = S.entries.filter(e => e.memberId === m.id).length;
        return '<div class="group-row"><span class="dot" data-tc="' + esc(m.color) + '"></span><b>' + esc(m.name) + '</b><small>' + U.plural(n, 'entry', 'entries') + '</small></div>';
      }).join('') + '</div>';
    html += '<div class="panel">' + (demo
      ? '<p>This is demo data, saved on this phone only. Once the backend is set up, an invite link adds people to the real group.</p>'
      : '<p>Send someone this link to add them. It carries the group code, so only share it with people in the group.</p><button class="btn btn-primary" data-action="invite">Share invite link</button>') +
      '</div>';

    html += '<h2 class="section-title">Your Notes app</h2><div class="panel"><p>Paste in the reviews you\'ve already written. Reelbook finds each film and pulls out the scores.</p>' +
      '<button class="btn" data-action="import">Import from Notes</button></div>';

    const votingOpen = S.settings.votingOpen !== 'false';
    html += '<h2 class="section-title">Awards night</h2><div class="panel">' +
      '<div class="field"><label for="set-show">Name of the awards</label><input id="set-show" class="input" maxlength="40" value="' + esc(S.settings.showName) + '"></div>' +
      '<div class="field"><label for="set-razzie">Name of the worst-film award</label><input id="set-razzie" class="input" maxlength="40" value="' + esc(S.settings.razzieName) + '"></div>' +
      '<label class="switch-row"><span>Voting open<small>Close it just before the ceremony so nobody changes their mind mid-show.</small></span>' +
      '<span class="switch"><input type="checkbox" id="set-voting"' + (votingOpen ? ' checked' : '') + '><span></span></span></label>' +
      '<button class="btn btn-primary" data-action="save-settings">Save awards settings</button></div>';

    html += '<h2 class="section-title">Data</h2><div class="panel">';
    if (demo) {
      html += '<p>' + (Store.hasApi() ? 'You\'re looking at demo data.' : 'No backend is connected yet, so this is running on demo data. Add the Apps Script URL to config.js to go live.') + '</p>' +
        '<div class="btn-row">' + (Store.hasApi() ? '<button class="btn" data-action="leave-demo">Use the real diary</button>' : '') +
        '<button class="btn btn-danger" data-action="reset-demo"' + (Store.hasApi() ? '' : ' style="grid-column:1/-1"') + '>Reset demo data</button></div>';
    } else {
      html += '<p>Everything saves to the group\'s Google Sheet. Pull down the latest if someone else has just logged a film.</p>' +
        '<button class="btn" data-action="refresh"' + (S.syncing ? ' disabled' : '') + '>' + (S.syncing ? 'Refreshing…' : 'Refresh now') + '</button>';
    }
    html += '</div>';

    html += '<div class="about"><img src="icons/tmdb.svg" alt="TMDB" onerror="this.remove()"><br>' +
      'Film details and posters come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.' +
      (demo ? '<br><br>Demo films are real, but their TMDB ratings and everyone\'s scores are made up.' : '') + '</div>';
    return html;
  };

  /* --------------------------------------------- welcome + who are you */

  V.welcome = function (error) {
    return '<div class="welcome">' +
      '<div class="welcome-stubs"><span data-tc="rose"></span><span data-tc="mint"></span><span data-tc="buff"></span><span data-tc="lilac"></span></div>' +
      '<h1 class="welcome-title">' + esc((window.REELBOOK_CONFIG || {}).appName || 'Reelbook') + '</h1>' +
      '<p>Your group\'s film diary, with an awards night at the end of the year.</p>' +
      '<form data-submit="join-code"><div class="field"><label for="code">Group code</label>' +
      '<input id="code" class="input" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="ABC123" required></div>' +
      (error ? '<p class="error-text" style="margin:-8px 0 14px">' + esc(error) + '</p>' : '') +
      '<button class="btn btn-primary" type="submit">Open the diary</button></form>' +
      '<p class="alt">No code? <button class="link" data-action="enter-demo">Look around with demo data</button></p></div>';
  };

  V.whoAreYou = function () {
    const S = Store.S;
    return '<div class="welcome" style="justify-content:flex-start;padding-top:20px">' +
      '<h1 class="welcome-title" style="font-size:72px">Who\'s this?</h1>' +
      '<p>Pick yourself so your scores land in the right place. You can switch later.</p>' +
      (S.members.length ? '<div class="who-list">' + S.members.map(m =>
        '<button class="who" data-tc="' + esc(m.color) + '" data-action="pick-me" data-id="' + esc(m.id) + '"><span>' + esc(m.name) + '</span></button>').join('') + '</div>' : '') +
      '<form data-submit="join-name"><div class="field"><label for="newname">' + (S.members.length ? 'Not listed? Add yourself' : 'Your name') + '</label>' +
      '<input id="newname" class="input" maxlength="40" autocomplete="given-name" placeholder="First name" required></div>' +
      '<button class="btn' + (S.members.length ? '' : ' btn-primary') + '" type="submit">Join the group</button></form></div>';
  };

  V.skeleton = function () {
    return '<header class="head"><h1>Diary</h1></header><div class="skeleton"><div></div><div></div><div></div><div></div></div>';
  };

  window.Views = V;
})();
