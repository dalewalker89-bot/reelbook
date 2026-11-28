/* The awards engine: turns a year of diary entries into categories, nominees and winners. */
(function () {
  const A = {};

  // Running order on the night: small awards first, Best Picture last.
  A.CEREMONY_ORDER = ['iron-bum', 'toughest-critic', 'hot-take', 'letdown', 'surprise', 'divisive', 'supporting', 'leading', 'director', 'razzle', 'best-picture'];
  // Order on the Awards screen: the ones you vote on first.
  A.PAGE_ORDER = ['best-picture', 'leading', 'supporting', 'director', 'razzle', 'divisive', 'letdown', 'surprise', 'hot-take', 'toughest-critic', 'iron-bum'];

  const MIN_FILMS = 3;

  function sortBy(arr, fn) { return arr.slice().sort(fn); }
  const byAvgDesc = (a, b) => (b.avg - a.avg) || (b.raters - a.raters) || ((b.film.tmdbRating || 0) - (a.film.tmdbRating || 0));
  const byAvgAsc = (a, b) => (a.avg - b.avg) || (b.raters - a.raters) || ((a.film.tmdbRating || 0) - (b.film.tmdbRating || 0));
  const name = id => { const m = Store.sel.member(id); return m ? m.name : 'Someone'; };
  const f = U.fmtScore;

  function filmNom(row, stat) {
    return { key: 'f' + row.tmdbId, kind: 'film', title: row.film.title, sub: row.film.year ? String(row.film.year) : '', film: row.film, stat: stat };
  }

  function whoScored(row) {
    return Object.keys(row.byMember).map(id => name(id) + ' ' + f(row.byMember[id])).join(', ');
  }

  /** People (directors, actors) scored by the average of the films they were in. */
  function peopleNoms(rows, pick, prefix) {
    const map = new Map();
    rows.forEach(row => {
      pick(row).forEach(p => {
        let rec = map.get(p.key);
        if (!rec) { rec = { key: p.key, name: p.name, rows: [], parts: [] }; map.set(p.key, rec); }
        rec.rows.push(row);
        rec.parts.push(p.part || '');
      });
    });
    return Array.from(map.values()).map(rec => {
      const avg = U.mean(rec.rows.map(r => r.avg));
      const bestIdx = rec.rows.reduce((bi, r, i, arr) => r.avg > arr[bi].avg ? i : bi, 0);
      const best = rec.rows[bestIdx];
      return { rec, avg, count: rec.rows.length, best, part: rec.parts[bestIdx] };
    }).sort((a, b) => (b.avg - a.avg) || (b.count - a.count));
  }

  A.compute = function (year) {
    const S = Store.S;
    const rows = Store.sel.filmRows(year).filter(r => S.films[r.tmdbId] && !isNaN(r.avg));
    const yearEntries = Store.sel.yearEntries(year);
    const cats = {};
    const razzie = S.settings.razzieName || 'The Razzle';

    if (rows.length < MIN_FILMS) return { rows, categories: [], enough: false };

    /* Best Picture */
    const top = sortBy(rows, byAvgDesc).slice(0, 5);
    cats['best-picture'] = {
      id: 'best-picture', title: 'Best Picture', votable: true,
      blurb: 'The five highest-scoring films of the year. Your votes pick the winner.',
      nominees: top.map(r => filmNom(r, 'Averaged ' + f(r.avg) + ' (' + whoScored(r) + ')'))
    };

    /* The Razzle */
    const topKeys = new Set(top.map(r => r.tmdbId));
    const bottom = sortBy(rows.filter(r => !topKeys.has(r.tmdbId)), byAvgAsc).slice(0, 5);
    cats.razzle = {
      id: 'razzle', title: razzie, votable: true,
      blurb: 'The five lowest-scoring films. Vote for the one you most regret.',
      nominees: bottom.map(r => filmNom(r, 'Averaged ' + f(r.avg) + ' (' + whoScored(r) + ')'))
    };

    /* Best Director */
    const dirs = peopleNoms(rows, row => String(row.film.director || '').split(' & ').filter(Boolean)
      .map(n => ({ key: 'd' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: n })), 'd').slice(0, 5);
    cats.director = {
      id: 'director', title: 'Best Director', votable: true,
      blurb: 'Directors ranked by how you scored their films this year.',
      nominees: dirs.map(d => ({
        key: d.rec.key, kind: 'person', title: d.rec.name, sub: d.best.film.title, film: d.best.film,
        stat: d.count > 1 ? U.plural(d.count, 'film') + ', averaging ' + f(d.avg) : d.best.film.title + ' averaged ' + f(d.avg)
      }))
    };

    /* Performances: top two billed are leads, the next four are supporting */
    const castPick = (lo, hi) => row => (row.film.cast || []).filter(c => c.order >= lo && c.order <= hi)
      .map(c => ({ key: 'p' + c.id, name: c.name, part: c.character }));
    const leads = peopleNoms(rows, castPick(0, 1)).slice(0, 5);
    const leadKeys = new Set(leads.map(l => l.rec.key));
    const supports = peopleNoms(rows, castPick(2, 5)).filter(p => !leadKeys.has(p.rec.key)).slice(0, 5);
    const perfNom = p => ({
      key: p.rec.key, kind: 'person', title: p.rec.name,
      sub: (p.part ? p.part + ' in ' : '') + p.best.film.title, film: p.best.film,
      stat: p.count > 1 ? U.plural(p.count, 'film') + ' this year, averaging ' + f(p.avg) : p.best.film.title + ' averaged ' + f(p.avg)
    });
    cats.leading = {
      id: 'leading', title: 'Best Leading Performance', votable: true,
      blurb: 'Top-billed actors from your best-scored films.',
      nominees: leads.map(perfNom)
    };
    cats.supporting = {
      id: 'supporting', title: 'Best Supporting Performance', votable: true,
      blurb: 'The rest of the cast list gets a look in too.',
      nominees: supports.map(perfNom)
    };

    /* Most Divisive */
    const divisive = sortBy(rows.filter(r => r.raters > 1 && r.spread >= 1.5), (a, b) => (b.spread - a.spread) || byAvgDesc(a, b)).slice(0, 5);
    cats.divisive = {
      id: 'divisive', title: 'Most Divisive', votable: false,
      blurb: 'The films you disagreed on most. Decided by the numbers.',
      nominees: divisive.map(r => filmNom(r, whoScored(r) + '. A gap of ' + f(r.spread) + ' points.'))
    };

    /* Against the crowd: TMDB users vs you */
    const rated = rows.filter(r => r.film.tmdbRating && (r.film.tmdbVotes || 0) >= 20)
      .map(r => Object.assign({}, r, { delta: r.avg - r.film.tmdbRating }));
    const letdowns = sortBy(rated.filter(r => r.delta <= -0.5), (a, b) => a.delta - b.delta).slice(0, 5);
    cats.letdown = {
      id: 'letdown', title: 'Biggest Letdown', votable: false,
      blurb: 'Scored furthest below what TMDB users gave it.',
      nominees: letdowns.map(r => filmNom(r, 'You gave it ' + f(r.avg) + '. TMDB users gave it ' + f(r.film.tmdbRating) + '.'))
    };
    const surprises = sortBy(rated.filter(r => r.delta >= 0.5), (a, b) => b.delta - a.delta).slice(0, 5);
    cats.surprise = {
      id: 'surprise', title: 'Pleasant Surprise', votable: false,
      blurb: 'Scored furthest above what TMDB users gave it.',
      nominees: surprises.map(r => filmNom(r, 'You gave it ' + f(r.avg) + '. TMDB users gave it ' + f(r.film.tmdbRating) + '.'))
    };

    /* Hottest Take: one person's score against the crowd */
    const takes = [];
    rated.forEach(r => Object.keys(r.byMember).forEach(id => {
      const diff = r.byMember[id] - r.film.tmdbRating;
      if (Math.abs(diff) >= 2) takes.push({ id, r, diff, score: r.byMember[id] });
    }));
    takes.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    cats['hot-take'] = {
      id: 'hot-take', title: 'Hottest Take', votable: false,
      blurb: 'One person\'s score that strayed furthest from TMDB users.',
      nominees: takes.slice(0, 5).map(t => ({
        key: 'e' + t.id + '_' + t.r.tmdbId, kind: 'entry', title: name(t.id) + ' on ' + t.r.film.title,
        sub: (t.diff < 0 ? 'Lower' : 'Higher') + ' than the crowd', film: t.r.film, member: Store.sel.member(t.id),
        stat: name(t.id) + ' gave it ' + f(t.score) + '. TMDB users gave it ' + f(t.r.film.tmdbRating) + '.'
      }))
    };

    /* Member awards */
    const perMember = S.members.map(m => {
      const mine = yearEntries.filter(e => e.memberId === m.id);
      const minutes = mine.reduce((sum, e) => sum + (Number((S.films[e.tmdbId] || {}).runtime) || 0), 0);
      return { m, count: mine.length, minutes, avg: U.mean(mine.map(e => Number(e.score))) };
    }).filter(x => x.count > 0);

    const bums = sortBy(perMember.filter(x => x.minutes > 0), (a, b) => b.minutes - a.minutes);
    cats['iron-bum'] = {
      id: 'iron-bum', title: 'The Iron Bum', votable: false,
      blurb: 'Most time spent sitting in front of a screen.',
      nominees: bums.length > 1 ? bums.map(x => ({
        key: 'm' + x.m.id, kind: 'member', title: x.m.name, sub: U.plural(x.count, 'film'), member: x.m,
        stat: U.hours(x.minutes) + ' across ' + U.plural(x.count, 'film') + '.'
      })) : []
    };

    const critics = sortBy(perMember.filter(x => x.count >= 3), (a, b) => a.avg - b.avg);
    cats['toughest-critic'] = {
      id: 'toughest-critic', title: 'Toughest Critic', votable: false,
      blurb: 'Lowest average score, minimum three films.',
      nominees: critics.length > 1 ? critics.map(x => ({
        key: 'm' + x.m.id, kind: 'member', title: x.m.name, sub: U.plural(x.count, 'film'), member: x.m,
        stat: 'Averaged ' + f(x.avg) + ' across ' + U.plural(x.count, 'film') + '.'
      })) : []
    };

    const categories = A.PAGE_ORDER.map(id => cats[id]).filter(c => c && c.nominees.length >= 2);
    categories.forEach(c => { c.year = year; });
    return { rows, categories, enough: true };
  };

  /** Votes decide votable categories; ties and no-vote categories fall back to the scores. */
  A.result = function (cat) {
    const votes = Store.S.votes.filter(v => Number(v.year) === Number(cat.year) && v.category === cat.id);
    const keys = cat.nominees.map(n => n.key);
    const tally = {};
    let total = 0;
    votes.forEach(v => { if (keys.indexOf(v.nomineeKey) >= 0) { tally[v.nomineeKey] = (tally[v.nomineeKey] || 0) + 1; total++; } });
    let winner = cat.nominees[0];
    let reason = '';
    if (cat.votable) {
      if (total) {
        const max = Math.max.apply(null, keys.map(k => tally[k] || 0));
        const tied = cat.nominees.filter(n => (tally[n.key] || 0) === max);
        winner = tied[0];
        reason = tied.length > 1 ? 'Tied on ' + U.plural(max, 'vote') + ' each, settled by the scores' : max + ' of ' + U.plural(total, 'vote');
      } else {
        reason = 'Nobody voted, so the scores decided';
      }
    }
    return { winner, reason, tally, total, voters: votes.length };
  };

  A.myVote = function (cat) {
    const v = Store.S.votes.find(x => Number(x.year) === Number(cat.year) && x.category === cat.id && x.voterId === Store.S.me);
    return v ? v.nomineeKey : '';
  };

  /** Stable shuffle so the Awards screen never gives away the order. */
  A.shuffled = function (cat) {
    return cat.nominees.slice().sort((a, b) => U.hash(cat.id + cat.year + a.key) - U.hash(cat.id + cat.year + b.key));
  };

  A.ceremonyList = function (year) {
    const res = A.compute(year);
    const byId = {};
    res.categories.forEach(c => { byId[c.id] = c; });
    return A.CEREMONY_ORDER.map(id => byId[id]).filter(Boolean);
  };

  window.Awards = A;
})();
