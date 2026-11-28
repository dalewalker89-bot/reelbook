/* App state, the API client, and the local demo backend that mimics it. */
(function () {
  const CFG = window.REELBOOK_CONFIG || {};
  const KEYS = { code: 'rb.code', me: 'rb.me', cache: 'rb.cache.v1', demo: 'rb.demo.v1', demoMe: 'rb.demo.me' };
  const DEFAULT_SETTINGS = { showName: 'The Reelies', razzieName: 'The Razzle', votingOpen: 'true' };
  const COLORS = ['rose', 'mint', 'buff', 'lilac', 'sky', 'peach'];

  const S = {
    mode: CFG.apiUrl ? 'live' : 'demo',
    code: '',
    me: '',
    members: [],
    films: {},
    entries: [],
    votes: [],
    settings: Object.assign({}, DEFAULT_SETTINGS),
    tmdbReady: true,
    loaded: false,
    syncing: false,
    year: new Date().getFullYear(),
    tab: 'diary',
    filter: 'all',
    leagueMode: 'films',
    h2h: [null, null]
  };

  const listeners = [];
  const emit = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

  function apiError(message, code) {
    const e = new Error(message);
    e.code = code;
    return e;
  }

  /* ------------------------------------------------------------ data */

  function applyData(d) {
    S.members = d.members || [];
    S.films = {};
    (d.films || []).forEach(f => { S.films[f.tmdbId] = f; });
    S.entries = d.entries || [];
    S.votes = d.votes || [];
    S.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings || {});
    if ('tmdbReady' in d) S.tmdbReady = d.tmdbReady;
    S.loaded = true;
  }

  function snapshot() {
    return {
      members: S.members,
      films: Object.keys(S.films).map(k => S.films[k]),
      entries: S.entries,
      votes: S.votes,
      settings: S.settings,
      tmdbReady: S.tmdbReady
    };
  }

  function persist() {
    if (S.mode === 'live') U.store.set(KEYS.cache, snapshot());
  }

  /* ------------------------------------------------------ live API */

  async function live(action, params) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), 30000);
    let res;
    try {
      res = await fetch(CFG.apiUrl, {
        method: 'POST',
        redirect: 'follow',
        // text/plain keeps this a "simple" request, so the browser skips the CORS preflight Apps Script can't answer
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, code: S.code }, params || {})),
        signal: ctrl ? ctrl.signal : undefined
      });
    } catch (e) {
      throw apiError(e.name === 'AbortError' ? 'The server took too long to answer. Try again.' : 'Could not reach the diary. Check your connection.', 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
    let body;
    try { body = await res.json(); } catch (e) {
      throw apiError('The server replied with something unexpected. Check the web app is deployed with access set to Anyone.', 'BAD_RESPONSE');
    }
    if (!body.ok) throw apiError(body.error || 'Something went wrong on the server.', body.code);
    return body.data;
  }

  /* ---------------------------------------- demo backend (same contract) */

  let DB = null;
  function demoDb() {
    if (DB) return DB;
    const saved = U.store.get(KEYS.demo, null);
    const src = saved || window.DEMO_DATA;
    DB = JSON.parse(JSON.stringify({
      members: src.members, films: src.films, entries: src.entries, votes: src.votes, settings: src.settings
    }));
    return DB;
  }
  const saveDemo = () => U.store.set(KEYS.demo, DB);
  const uuid = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

  function catalogueSearch(q, year) {
    const nq = norm(q);
    if (!nq) return [];
    const words = nq.split(' ');
    return window.DEMO_DATA.catalogue
      .map(f => {
        const nt = norm(f.title);
        let score = 0;
        if (nt === nq) score += 100;
        if (nt.indexOf(nq) === 0) score += 40;
        if (nt.indexOf(nq) >= 0) score += 25;
        words.forEach(w => { if (w.length > 1 && nt.indexOf(w) >= 0) score += 10; });
        if (year && f.year === Number(year)) score += 15;
        return { f, score };
      })
      .filter(x => x.score >= 10)
      .sort((a, b) => b.score - a.score)
      .map(x => ({ tmdbId: x.f.tmdbId, title: x.f.title, year: x.f.year, poster: '', overview: x.f.director ? 'Directed by ' + x.f.director : '', votes: 0 }));
  }

  function demoEnsureFilm(id) {
    const db = demoDb();
    let film = db.films.find(f => f.tmdbId === id);
    if (!film) {
      film = window.DEMO_DATA.catalogue.find(f => f.tmdbId === id);
      if (!film) throw apiError('That film is not in the demo catalogue.', 'NOT_FOUND');
      db.films.push(film);
    }
    return film;
  }

  const DEMO = {
    ping: () => ({ version: 'demo', tmdbReady: true, groupReady: true }),
    bootstrap: () => Object.assign(JSON.parse(JSON.stringify(demoDb())), { tmdbReady: true }),
    join(p) {
      const db = demoDb();
      const name = String(p.name || '').trim().slice(0, 40);
      if (!name) throw apiError('Add a name first.', 'VALIDATION');
      const existing = db.members.find(m => m.name.toLowerCase() === name.toLowerCase());
      if (existing) return existing;
      const used = db.members.map(m => m.color);
      const m = { id: uuid(), name, color: COLORS.indexOf(p.color) >= 0 ? p.color : (COLORS.find(c => used.indexOf(c) < 0) || 'rose'), createdAt: new Date().toISOString() };
      db.members.push(m);
      return m;
    },
    updateMember(p) {
      const m = demoDb().members.find(x => x.id === p.id);
      if (!m) throw apiError('That person is not in the group.', 'NOT_FOUND');
      if (p.name !== undefined) m.name = String(p.name).trim().slice(0, 40) || m.name;
      if (p.color && COLORS.indexOf(p.color) >= 0) m.color = p.color;
      return m;
    },
    search: p => catalogueSearch(p.q, p.year),
    searchMany: p => (p.queries || []).map(x => catalogueSearch(x.q, x.year).slice(0, 5)),
    saveEntry(p) {
      const db = demoDb();
      const e = p.entry;
      const film = demoEnsureFilm(Number(e.tmdbId));
      const now = new Date().toISOString();
      let entry = e.id && db.entries.find(x => x.id === e.id);
      if (entry) Object.assign(entry, e, { updatedAt: now });
      else { entry = Object.assign({}, e, { id: uuid(), createdAt: now, updatedAt: now }); db.entries.push(entry); }
      return { entry, film };
    },
    deleteEntry(p) {
      const db = demoDb();
      db.entries = db.entries.filter(e => e.id !== p.id);
      return { deleted: true };
    },
    importEntries(p) {
      const db = demoDb();
      const now = new Date().toISOString();
      const films = {};
      const entries = (p.entries || []).map(e => {
        films[e.tmdbId] = demoEnsureFilm(Number(e.tmdbId));
        const entry = Object.assign({}, e, { id: uuid(), createdAt: now, updatedAt: now });
        db.entries.push(entry);
        return entry;
      });
      return { entries, films: Object.keys(films).map(k => films[k]), skipped: 0 };
    },
    vote(p) {
      const db = demoDb();
      if (db.settings.votingOpen === 'false') throw apiError('Voting has closed for this year.', 'VOTING_CLOSED');
      const id = [p.year, p.category, p.voterId].join('|');
      db.votes = db.votes.filter(v => v.id !== id);
      if (!p.nomineeKey) return { id, removed: true };
      const v = { id, year: Number(p.year), category: p.category, voterId: p.voterId, nomineeKey: p.nomineeKey, updatedAt: new Date().toISOString() };
      db.votes.push(v);
      return v;
    },
    saveSettings(p) {
      const db = demoDb();
      Object.keys(p.settings || {}).forEach(k => {
        if (k in DEFAULT_SETTINGS) db.settings[k] = k === 'votingOpen' ? String(p.settings[k] === true || p.settings[k] === 'true') : String(p.settings[k]).slice(0, 40);
      });
      return db.settings;
    }
  };

  async function demo(action, params) {
    await new Promise(r => setTimeout(r, action === 'search' ? 120 : 220));
    if (!DEMO[action]) throw apiError('Unknown action ' + action, 'BAD_ACTION');
    const out = DEMO[action](JSON.parse(JSON.stringify(params || {})));
    if (['join', 'updateMember', 'saveEntry', 'deleteEntry', 'importEntries', 'vote', 'saveSettings'].indexOf(action) >= 0) saveDemo();
    return JSON.parse(JSON.stringify(out));
  }

  const call = (action, params) => (S.mode === 'demo' ? demo : live)(action, params);

  /* ------------------------------------------------------ selectors */

  const sel = {
    member: id => S.members.find(m => m.id === id),
    meMember: () => S.members.find(m => m.id === S.me),
    film: id => S.films[id],
    years() {
      const set = new Set([new Date().getFullYear()]);
      S.entries.forEach(e => { const y = Number(String(e.watchedDate).slice(0, 4)); if (y) set.add(y); });
      return Array.from(set).sort((a, b) => b - a);
    },
    yearEntries(year) {
      const y = String(year);
      return S.entries.filter(e => String(e.watchedDate).slice(0, 4) === y);
    },
    /** One row per film watched in the year, with each person's score (their mean if they watched it twice). */
    filmRows(year, memberId) {
      const map = new Map();
      sel.yearEntries(year).forEach(e => {
        if (memberId && memberId !== 'all' && e.memberId !== memberId) return;
        let row = map.get(e.tmdbId);
        if (!row) { row = { tmdbId: e.tmdbId, film: S.films[e.tmdbId] || { tmdbId: e.tmdbId, title: 'Loading…' }, entries: [], lastDate: '' }; map.set(e.tmdbId, row); }
        row.entries.push(e);
        if (e.watchedDate > row.lastDate) row.lastDate = e.watchedDate;
      });
      const rows = Array.from(map.values());
      rows.forEach(row => {
        const by = {};
        row.entries.forEach(e => { (by[e.memberId] = by[e.memberId] || []).push(Number(e.score)); });
        row.byMember = {};
        Object.keys(by).forEach(id => { row.byMember[id] = U.mean(by[id]); });
        const scores = Object.keys(row.byMember).map(k => row.byMember[k]);
        row.avg = U.mean(scores);
        row.raters = scores.length;
        row.spread = scores.length > 1 ? Math.max.apply(null, scores) - Math.min.apply(null, scores) : 0;
      });
      return rows;
    },
    entriesFor(tmdbId) {
      return S.entries.filter(e => e.tmdbId === tmdbId).sort((a, b) => b.watchedDate.localeCompare(a.watchedDate));
    }
  };

  /* ---------------------------------------------------------- actions */

  const Store = {
    S, sel, KEYS, COLORS,
    onChange(fn) { listeners.push(fn); },
    emit,
    isDemo: () => S.mode === 'demo',
    hasApi: () => !!CFG.apiUrl,

    init() {
      if (S.mode === 'demo') {
        S.me = U.store.get(KEYS.demoMe, 'm-ellie');
        return;
      }
      S.code = U.store.get(KEYS.code, '');
      S.me = U.store.get(KEYS.me, '');
      const cached = U.store.get(KEYS.cache, null);
      if (cached && S.code) applyData(cached);
    },

    setCode(code) {
      S.code = String(code || '').trim().toUpperCase();
      U.store.set(KEYS.code, S.code);
    },

    setMe(id) {
      S.me = id;
      U.store.set(S.mode === 'demo' ? KEYS.demoMe : KEYS.me, id);
      emit();
    },

    enterDemo() {
      S.mode = 'demo';
      DB = null;
      S.me = U.store.get(KEYS.demoMe, 'm-ellie');
    },

    leaveDemo() {
      if (!CFG.apiUrl) return false;
      S.mode = 'live';
      S.loaded = false;
      Store.init();
      return true;
    },

    resetDemo() {
      U.store.del(KEYS.demo);
      U.store.del(KEYS.demoMe);
      DB = null;
      S.me = 'm-ellie';
    },

    async refresh() {
      S.syncing = true;
      try {
        const data = await call('bootstrap');
        applyData(data);
        if (S.me && !sel.member(S.me)) S.me = '';
        persist();
      } finally {
        S.syncing = false;
        emit();
      }
    },

    async join(name, color) {
      const m = await call('join', { name, color });
      if (!sel.member(m.id)) S.members.push(m);
      Store.setMe(m.id);
      persist();
      emit();
      return m;
    },

    async updateMember(id, patch) {
      const m = await call('updateMember', Object.assign({ id }, patch));
      const i = S.members.findIndex(x => x.id === id);
      if (i >= 0) S.members[i] = m;
      persist();
      emit();
      return m;
    },

    search: (q, year) => call('search', { q, year }),
    searchMany: queries => call('searchMany', { queries }),

    /** Optimistic: the diary updates immediately, then reconciles with the server. */
    async saveEntry(entry, filmHint) {
      const isNew = !entry.id;
      const before = isNew ? null : Object.assign({}, S.entries.find(e => e.id === entry.id));
      const tempId = isNew ? 'tmp-' + Date.now() : entry.id;
      const local = Object.assign({}, entry, { id: tempId });
      let addedFilm = false;
      if (!S.films[entry.tmdbId] && filmHint) { S.films[entry.tmdbId] = Object.assign({ cast: [] }, filmHint); addedFilm = true; }
      if (isNew) S.entries.push(local);
      else S.entries = S.entries.map(e => e.id === entry.id ? Object.assign({}, e, local) : e);
      emit();
      try {
        const res = await call('saveEntry', { entry });
        S.films[res.film.tmdbId] = res.film;
        S.entries = S.entries.map(e => e.id === tempId ? res.entry : e);
        persist();
        emit();
        return res.entry;
      } catch (err) {
        if (isNew) S.entries = S.entries.filter(e => e.id !== tempId);
        else S.entries = S.entries.map(e => e.id === entry.id ? before : e);
        if (addedFilm) delete S.films[entry.tmdbId];
        emit();
        throw err;
      }
    },

    async deleteEntry(id) {
      const removed = S.entries.find(e => e.id === id);
      S.entries = S.entries.filter(e => e.id !== id);
      emit();
      try {
        await call('deleteEntry', { id, memberId: removed && removed.memberId });
        persist();
      } catch (err) {
        if (removed) S.entries.push(removed);
        emit();
        throw err;
      }
    },

    async importEntries(list) {
      const res = await call('importEntries', { entries: list });
      (res.films || []).forEach(f => { S.films[f.tmdbId] = f; });
      S.entries = S.entries.concat(res.entries || []);
      persist();
      emit();
      return res;
    },

    async vote(year, category, nomineeKey) {
      const id = [year, category, S.me].join('|');
      const prev = S.votes.find(v => v.id === id);
      S.votes = S.votes.filter(v => v.id !== id);
      if (nomineeKey) S.votes.push({ id, year, category, voterId: S.me, nomineeKey, updatedAt: new Date().toISOString() });
      emit();
      try {
        await call('vote', { year, category, voterId: S.me, nomineeKey });
        persist();
      } catch (err) {
        S.votes = S.votes.filter(v => v.id !== id);
        if (prev) S.votes.push(prev);
        emit();
        throw err;
      }
    },

    async saveSettings(patch) {
      const s = await call('saveSettings', { settings: patch });
      S.settings = Object.assign({}, DEFAULT_SETTINGS, s);
      persist();
      emit();
    },

    ping: () => call('ping')
  };

  window.Store = Store;
})();
