/* App state, accounts, the API client, and a local demo backend that follows the same rules. */
(function () {
  const CFG = window.REELBOOK_CONFIG || {};
  const KEYS = { token: 'rb.token', group: 'rb.group', cache: 'rb.cache.v2', demo: 'rb.demo.v2', join: 'rb.join' };
  const OLD_KEYS = ['rb.code', 'rb.me', 'rb.cache.v1', 'rb.demo.v1', 'rb.demo.me'];
  const DEFAULT_SETTINGS = { showName: 'The Reelies', razzieName: 'The Razzle', votingOpen: 'true' };
  const COLORS = ['rose', 'mint', 'buff', 'lilac', 'sky', 'peach'];
  const KDF_ROUNDS = 600000;

  const S = {
    mode: CFG.apiUrl ? 'live' : 'demo',
    token: '',
    me: '',            // my user id
    meUser: null,
    // everything the server sent, across all my groups
    users: [], groups: [], memberships: [], allEntries: [], allVotes: [], films: {},
    // the current group, worked out by derive()
    groupId: '', group: null, members: [], entries: [], votes: [],
    settings: Object.assign({}, DEFAULT_SETTINGS), isOwner: false,
    tmdbReady: true,
    tmdbClientKey: '',
    loaded: false,
    syncing: false,
    authView: 'welcome',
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

  /* ------------------------------------------------------------ state */

  function derive() {
    if (!S.groups.some(g => g.id === S.groupId)) S.groupId = S.groups.length ? S.groups[0].id : '';
    S.group = S.groups.find(g => g.id === S.groupId) || null;
    if (S.group) {
      const ms = S.memberships.filter(m => m.groupId === S.groupId)
        .sort((a, b) => String(a.joinedAt).localeCompare(String(b.joinedAt)));
      S.members = ms.map(m => S.users.find(u => u.id === m.userId)).filter(Boolean);
      S.settings = Object.assign({}, DEFAULT_SETTINGS, S.group.settings || {});
      S.isOwner = S.group.ownerId === S.me;
      S.votes = S.allVotes.filter(v => v.groupId === S.groupId);
    } else {
      S.members = S.meUser ? [S.meUser] : [];
      S.settings = Object.assign({}, DEFAULT_SETTINGS);
      S.isOwner = false;
      S.votes = [];
    }
    const ids = {};
    S.members.forEach(m => { ids[m.id] = true; });
    if (S.me) ids[S.me] = true;
    S.entries = S.allEntries.filter(e => ids[e.userId]);
    if (S.filter !== 'all' && !ids[S.filter]) S.filter = 'all';
  }

  function applyData(d) {
    S.meUser = d.me;
    S.me = d.me ? d.me.id : '';
    S.users = d.users || [];
    S.groups = d.groups || [];
    S.memberships = d.memberships || [];
    S.films = {};
    (d.films || []).forEach(f => { S.films[f.tmdbId] = f; });
    S.allEntries = d.entries || [];
    S.allVotes = d.votes || [];
    if ('tmdbReady' in d) S.tmdbReady = d.tmdbReady;
    S.tmdbClientKey = d.tmdbClientKey || '';
    S.loaded = true;
    derive();
  }

  function snapshot() {
    return {
      me: S.meUser, users: S.users, groups: S.groups, memberships: S.memberships,
      films: Object.keys(S.films).map(k => S.films[k]), entries: S.allEntries, votes: S.allVotes, tmdbReady: S.tmdbReady,
      tmdbClientKey: S.tmdbClientKey
    };
  }

  function persist() {
    if (S.mode === 'live' && S.token) U.store.set(KEYS.cache, snapshot());
  }

  function changed() {
    derive();
    persist();
    emit();
  }

  /* ------------------------------------------------- password stretching */

  /** PBKDF2-SHA256 on the phone, salted with the email. Only the result ever leaves the device. */
  async function deriveKey(email, password) {
    if (!window.crypto || !crypto.subtle) throw apiError('Open Reelbook from its https:// address to sign in.', 'INSECURE');
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode('reelbook:' + String(email).trim().toLowerCase()), iterations: KDF_ROUNDS, hash: 'SHA-256' },
      base, 256);
    return Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function checkPassword(pw) {
    if (String(pw || '').length < 8) throw apiError('Passwords need at least 8 characters.', 'VALIDATION');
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
        body: JSON.stringify(Object.assign({ action: action }, S.token ? { token: S.token } : {}, params || {})),
        signal: ctrl ? ctrl.signal : undefined
      });
    } catch (e) {
      throw apiError(e.name === 'AbortError' ? 'The server took too long to answer. Try again.' : 'Could not reach Reelbook. Check your connection.', 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
    let body;
    try { body = await res.json(); } catch (e) {
      throw apiError('The server replied with something unexpected. Check the web app is deployed with access set to Anyone.', 'BAD_RESPONSE');
    }
    if (!body.ok) {
      if (body.code === 'AUTH') signOutLocal();
      throw apiError(body.error || 'Something went wrong on the server.', body.code);
    }
    return body.data;
  }

  /* ---------------------------------------- demo backend (same rules) */

  let DB = null;
  const ME_DEMO = 'm-ellie';
  function demoDb() {
    if (DB) return DB;
    const saved = U.store.get(KEYS.demo, null);
    const src = saved || window.DEMO_DATA;
    DB = JSON.parse(JSON.stringify({
      users: src.users, groups: src.groups, memberships: src.memberships, films: src.films, entries: src.entries, votes: src.votes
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

  function demoFilm(id) {
    const db = demoDb();
    let film = db.films.find(f => f.tmdbId === id);
    if (!film) {
      film = window.DEMO_DATA.catalogue.find(f => f.tmdbId === id);
      if (!film) throw apiError('That film is not in the demo catalogue.', 'NOT_FOUND');
      db.films.push(film);
    }
    return film;
  }
  function demoMember(groupId) {
    const db = demoDb();
    const g = db.groups.find(x => x.id === groupId);
    if (!g || !db.memberships.some(m => m.groupId === groupId && m.userId === ME_DEMO)) throw apiError('You\'re not in that group.', 'FORBIDDEN');
    return g;
  }
  function demoOwner(groupId) {
    const g = demoMember(groupId);
    if (g.ownerId !== ME_DEMO) throw apiError('Only the group\'s owner can do that. In this demo, Ellie owns The Sisters.', 'FORBIDDEN');
    return g;
  }
  const demoKey = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const noAccounts = () => { throw apiError('Accounts are switched off in demo mode.', 'DEMO'); };

  const DEMO = {
    bootstrap() {
      const db = demoDb();
      const mine = db.memberships.filter(m => m.userId === ME_DEMO).map(m => m.groupId);
      const memberships = db.memberships.filter(m => mine.indexOf(m.groupId) >= 0);
      const ids = {};
      ids[ME_DEMO] = true;
      memberships.forEach(m => { ids[m.userId] = true; });
      const me = Object.assign({}, db.users.find(u => u.id === ME_DEMO), { email: 'ellie@example.com' });
      return {
        me, users: db.users.filter(u => ids[u.id]).map(u => u.id === ME_DEMO ? me : u),
        groups: db.groups.filter(g => mine.indexOf(g.id) >= 0), memberships,
        films: db.films, entries: db.entries.filter(e => ids[e.userId]),
        votes: db.votes.filter(v => mine.indexOf(v.groupId) >= 0), tmdbReady: true
      };
    },
    updateMe(p) {
      const u = demoDb().users.find(x => x.id === ME_DEMO);
      if (p.name !== undefined) u.name = String(p.name).trim().slice(0, 40) || u.name;
      if (p.color && COLORS.indexOf(p.color) >= 0) u.color = p.color;
      return u;
    },
    createGroup(p) {
      const db = demoDb();
      const name = String(p.name || '').trim().slice(0, 40);
      if (!name) throw apiError('Give the group a name.', 'VALIDATION');
      const g = { id: uuid(), name, joinKey: demoKey(), ownerId: ME_DEMO, createdAt: new Date().toISOString(), settings: Object.assign({}, DEFAULT_SETTINGS) };
      db.groups.push(g);
      db.memberships.push({ id: g.id + '|' + ME_DEMO, groupId: g.id, userId: ME_DEMO, role: 'owner', joinedAt: g.createdAt });
      return { groupId: g.id };
    },
    joinGroup(p) {
      const db = demoDb();
      const key = String(p.key || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const g = db.groups.find(x => x.joinKey === key);
      if (!g) throw apiError('No group uses that key. In the demo, try FRIDAY22 after leaving Film Friday.', 'BAD_KEY');
      if (db.memberships.some(m => m.groupId === g.id && m.userId === ME_DEMO)) return { groupId: g.id, already: true, name: g.name };
      db.memberships.push({ id: g.id + '|' + ME_DEMO, groupId: g.id, userId: ME_DEMO, role: 'member', joinedAt: new Date().toISOString() });
      return { groupId: g.id, name: g.name };
    },
    leaveGroup(p) {
      const db = demoDb();
      const g = demoMember(p.groupId);
      db.memberships = db.memberships.filter(m => !(m.groupId === g.id && m.userId === ME_DEMO));
      db.votes = db.votes.filter(v => !(v.groupId === g.id && v.voterId === ME_DEMO));
      if (g.ownerId === ME_DEMO) {
        const heir = db.memberships.find(m => m.groupId === g.id);
        if (heir) { g.ownerId = heir.userId; heir.role = 'owner'; } else db.groups = db.groups.filter(x => x.id !== g.id);
      }
      return { left: true };
    },
    removeMember(p) {
      const db = demoDb();
      const g = demoOwner(p.groupId);
      db.memberships = db.memberships.filter(m => !(m.groupId === g.id && m.userId === p.userId));
      db.votes = db.votes.filter(v => !(v.groupId === g.id && v.voterId === p.userId));
      return { removed: true };
    },
    regenerateKey(p) { const g = demoOwner(p.groupId); g.joinKey = demoKey(); return { joinKey: g.joinKey }; },
    updateGroup(p) {
      const g = demoOwner(p.groupId);
      if (p.name !== undefined) g.name = String(p.name).trim().slice(0, 40) || g.name;
      const s = p.settings || {};
      Object.keys(s).forEach(k => {
        if (k in DEFAULT_SETTINGS) g.settings[k] = k === 'votingOpen' ? String(s[k] === true || s[k] === 'true') : (String(s[k]).trim().slice(0, 40) || DEFAULT_SETTINGS[k]);
      });
      return g;
    },
    claimLegacy: () => { throw apiError('There are no old names to claim in the demo.', 'DEMO'); },
    search: p => catalogueSearch(p.q, p.year),
    searchMany: p => (p.queries || []).map(x => catalogueSearch(x.q, x.year).slice(0, 5)),
    saveEntry(p) {
      const db = demoDb();
      const e = Object.assign({}, p.entry, { userId: ME_DEMO });
      const film = demoFilm(Number(e.tmdbId));
      const now = new Date().toISOString();
      let entry = e.id && db.entries.find(x => x.id === e.id);
      if (entry && entry.userId !== ME_DEMO) throw apiError('You can only change your own entries.', 'FORBIDDEN');
      if (entry) Object.assign(entry, e, { updatedAt: now });
      else { entry = Object.assign({}, e, { id: uuid(), createdAt: now, updatedAt: now }); db.entries.push(entry); }
      return { entry, film };
    },
    deleteEntry(p) {
      const db = demoDb();
      const e = db.entries.find(x => x.id === p.id);
      if (e && e.userId !== ME_DEMO) throw apiError('You can only delete your own entries.', 'FORBIDDEN');
      db.entries = db.entries.filter(x => x.id !== p.id);
      return { deleted: true };
    },
    importEntries(p) {
      const db = demoDb();
      const now = new Date().toISOString();
      const films = {};
      const entries = (p.entries || []).map(e => {
        films[e.tmdbId] = demoFilm(Number(e.tmdbId));
        const entry = Object.assign({}, e, { userId: ME_DEMO, id: uuid(), createdAt: now, updatedAt: now });
        db.entries.push(entry);
        return entry;
      });
      return { entries, films: Object.keys(films).map(k => films[k]), skipped: 0 };
    },
    vote(p) {
      const db = demoDb();
      const g = demoMember(p.groupId);
      if (g.settings.votingOpen === 'false') throw apiError('Voting has closed for this group.', 'VOTING_CLOSED');
      const id = [g.id, p.year, p.category, ME_DEMO].join('|');
      db.votes = db.votes.filter(v => v.id !== id);
      if (!p.nomineeKey) return { id, removed: true };
      const v = { id, groupId: g.id, year: Number(p.year), category: p.category, voterId: ME_DEMO, nomineeKey: p.nomineeKey, updatedAt: new Date().toISOString() };
      db.votes.push(v);
      return v;
    },
    signup: noAccounts, login: noAccounts, requestReset: noAccounts, resetPassword: noAccounts,
    changePassword: noAccounts, logout: noAccounts, logoutAll: noAccounts, deleteAccount: noAccounts
  };

  async function demo(action, params) {
    await new Promise(r => setTimeout(r, action === 'search' ? 120 : 220));
    if (!DEMO[action]) throw apiError('Unknown action ' + action, 'BAD_ACTION');
    const out = DEMO[action](JSON.parse(JSON.stringify(params || {})));
    if (action !== 'bootstrap' && action !== 'search' && action !== 'searchMany') saveDemo();
    return JSON.parse(JSON.stringify(out));
  }

  const call = (action, params) => (S.mode === 'demo' ? demo : live)(action, params);

  /* ---------------------------------------------------- film search */

  // Every search is remembered for the session, so backspacing or retyping is instant.
  const searchMemo = new Map();
  const memoKey = (q, year) => (year || '') + '|' + String(q || '').trim().toLowerCase();

  function mapSearch(res) {
    return ((res && res.results) || []).slice(0, 12).map(r => ({
      tmdbId: r.id, title: r.title,
      year: r.release_date ? Number(r.release_date.slice(0, 4)) : '',
      poster: r.poster_path || '', overview: (r.overview || '').slice(0, 180), votes: r.vote_count || 0
    }));
  }

  /** Straight to TMDB from the phone, when the owner has set TMDB_CLIENT_KEY. Skips the Apps Script hop. */
  async function tmdbDirect(q, year) {
    const key = S.tmdbClientKey;
    const params = new URLSearchParams({ query: q, include_adult: 'false', language: 'en-GB' });
    if (year) params.set('year', year);
    const bearer = key.length > 40;
    if (!bearer) params.set('api_key', key);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), 5000);
    try {
      const res = await fetch('https://api.themoviedb.org/3/search/movie?' + params.toString(), {
        headers: bearer ? { Authorization: 'Bearer ' + key, accept: 'application/json' } : { accept: 'application/json' },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) throw new Error('TMDB ' + res.status);
      return mapSearch(await res.json());
    } finally { clearTimeout(timer); }
  }

  async function searchFilms(q, year) {
    const k = memoKey(q, year);
    if (searchMemo.has(k)) return searchMemo.get(k);
    let out = null;
    if (S.mode === 'live' && S.tmdbClientKey) {
      try { out = await tmdbDirect(q, year); } catch (e) { out = null; /* fall back to the server */ }
    }
    if (!out) out = await call('search', { q, year });
    searchMemo.set(k, out);
    return out;
  }

  async function searchManyFilms(queries) {
    if (!(S.mode === 'live' && S.tmdbClientKey)) return call('searchMany', { queries });
    try {
      const out = new Array(queries.length);
      let next = 0;
      async function worker() {
        while (next < queries.length) {
          const i = next++;
          const x = queries[i];
          let r = await tmdbDirect(x.q, x.year);
          if (!r.length && x.year) r = await tmdbDirect(x.q, ''); // the year was probably when they watched it
          out[i] = r.slice(0, 5);
        }
      }
      await Promise.all([0, 1, 2, 3, 4, 5].map(worker));
      return out;
    } catch (e) {
      return call('searchMany', { queries });
    }
  }

  /* ------------------------------------------------------- sessions */

  function setSession(token) {
    S.token = token;
    U.store.set(KEYS.token, token);
  }

  function signOutLocal() {
    S.token = '';
    S.loaded = false;
    S.meUser = null;
    S.me = '';
    S.users = []; S.groups = []; S.memberships = []; S.allEntries = []; S.allVotes = []; S.films = {};
    S.authView = 'signin';
    U.store.del(KEYS.token);
    U.store.del(KEYS.cache);
    derive();
  }

  /* ------------------------------------------------------ selectors */

  const sel = {
    member: id => S.users.find(m => m.id === id),
    meMember: () => S.meUser,
    film: id => S.films[id],
    group: id => S.groups.find(g => g.id === id),
    groupMembers(groupId) {
      return S.memberships.filter(m => m.groupId === groupId).map(m => S.users.find(u => u.id === m.userId)).filter(Boolean);
    },
    placeholders: () => S.members.filter(m => m.placeholder),
    mine: () => S.allEntries.filter(e => e.userId === S.me),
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
    filmRows(year, userId) {
      const map = new Map();
      sel.yearEntries(year).forEach(e => {
        if (userId && userId !== 'all' && e.userId !== userId) return;
        let row = map.get(e.tmdbId);
        if (!row) { row = { tmdbId: e.tmdbId, film: S.films[e.tmdbId] || { tmdbId: e.tmdbId, title: 'Loading…' }, entries: [], lastDate: '' }; map.set(e.tmdbId, row); }
        row.entries.push(e);
        if (e.watchedDate > row.lastDate) row.lastDate = e.watchedDate;
      });
      const rows = Array.from(map.values());
      rows.forEach(row => {
        const by = {};
        row.entries.forEach(e => { (by[e.userId] = by[e.userId] || []).push(Number(e.score)); });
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
    signedIn: () => S.mode === 'demo' || !!S.token,

    init() {
      OLD_KEYS.forEach(k => U.store.del(k));
      S.groupId = U.store.get(KEYS.group, '');
      if (S.mode === 'demo') return;
      S.token = U.store.get(KEYS.token, '');
      const cached = U.store.get(KEYS.cache, null);
      if (cached && S.token) applyData(cached);
    },

    setAuthView(v) { S.authView = v; emit(); },

    pendingJoin: () => U.store.get(KEYS.join, ''),
    setPendingJoin(key) { if (key) U.store.set(KEYS.join, key); else U.store.del(KEYS.join); },

    setGroup(id) {
      S.groupId = id;
      U.store.set(KEYS.group, id);
      S.filter = 'all';
      derive();
      emit();
    },

    enterDemo() {
      S.mode = 'demo';
      DB = null;
      S.loaded = false;
    },

    leaveDemo() {
      if (!CFG.apiUrl) return false;
      S.mode = 'live';
      S.loaded = false;
      S.authView = 'welcome';
      Store.init();
      return true;
    },

    resetDemo() {
      U.store.del(KEYS.demo);
      DB = null;
    },

    async refresh() {
      S.syncing = true;
      try {
        applyData(await call('bootstrap'));
        persist();
      } finally {
        S.syncing = false;
        emit();
      }
    },

    /* ---- accounts */
    async signup(email, name, password) {
      checkPassword(password);
      if (!String(name || '').trim()) throw apiError('Add your name.', 'VALIDATION');
      const key = await deriveKey(email, password);
      const res = await call('signup', { email, name, key });
      setSession(res.token);
      await Store.refresh();
    },
    async login(email, password) {
      const key = await deriveKey(email, password);
      const res = await call('login', { email, key });
      setSession(res.token);
      await Store.refresh();
    },
    requestReset: email => call('requestReset', { email }),
    async resetPassword(email, code, password) {
      checkPassword(password);
      const key = await deriveKey(email, password);
      const res = await call('resetPassword', { email, resetCode: code, key });
      setSession(res.token);
      await Store.refresh();
    },
    async changePassword(oldPw, newPw) {
      checkPassword(newPw);
      const email = S.meUser.email;
      const [oldKey, newKey] = await Promise.all([deriveKey(email, oldPw), deriveKey(email, newPw)]);
      await call('changePassword', { oldKey, newKey });
    },
    async logout(everywhere) {
      try { await call(everywhere ? 'logoutAll' : 'logout'); } catch (e) { /* signed out locally either way */ }
      signOutLocal();
      emit();
    },
    async deleteAccount(password) {
      const key = await deriveKey(S.meUser.email, password);
      await call('deleteAccount', { key });
      signOutLocal();
      S.authView = 'welcome';
      emit();
    },
    async updateMe(patch) {
      const u = await call('updateMe', patch);
      S.meUser = Object.assign({}, S.meUser, u);
      S.users = S.users.map(x => x.id === u.id ? Object.assign({}, x, u) : x);
      changed();
      return u;
    },

    /* ---- groups */
    async createGroup(name) {
      const res = await call('createGroup', { name });
      await Store.refresh();
      Store.setGroup(res.groupId);
      return res;
    },
    async joinGroup(key) {
      const res = await call('joinGroup', { key });
      await Store.refresh();
      Store.setGroup(res.groupId);
      return res;
    },
    async leaveGroup(groupId) {
      await call('leaveGroup', { groupId });
      await Store.refresh();
    },
    async removeMember(userId) {
      await call('removeMember', { groupId: S.groupId, userId });
      await Store.refresh();
    },
    async regenerateKey() {
      const res = await call('regenerateKey', { groupId: S.groupId });
      S.groups = S.groups.map(g => g.id === S.groupId ? Object.assign({}, g, { joinKey: res.joinKey }) : g);
      changed();
      return res.joinKey;
    },
    async updateGroup(patch) {
      const g = await call('updateGroup', Object.assign({ groupId: S.groupId }, patch));
      S.groups = S.groups.map(x => x.id === g.id ? Object.assign({}, x, g) : x);
      changed();
    },
    async claimLegacy(placeholderId) {
      const res = await call('claimLegacy', { groupId: S.groupId, placeholderId });
      await Store.refresh();
      return res;
    },

    /* ---- diary */
    search: searchFilms,
    searchCached: (q, year) => searchMemo.get(memoKey(q, year)) || null,
    searchMany: searchManyFilms,

    /** Optimistic: the diary updates immediately, then reconciles with the server. */
    async saveEntry(entry, filmHint) {
      entry = Object.assign({}, entry, { userId: S.me });
      const isNew = !entry.id;
      const before = isNew ? null : Object.assign({}, S.allEntries.find(e => e.id === entry.id));
      const tempId = isNew ? 'tmp-' + Date.now() : entry.id;
      let addedFilm = false;
      if (!S.films[entry.tmdbId] && filmHint) { S.films[entry.tmdbId] = Object.assign({ cast: [] }, filmHint); addedFilm = true; }
      if (isNew) S.allEntries.push(Object.assign({}, entry, { id: tempId }));
      else S.allEntries = S.allEntries.map(e => e.id === entry.id ? Object.assign({}, e, entry) : e);
      derive(); emit();
      try {
        const res = await call('saveEntry', { entry });
        S.films[res.film.tmdbId] = res.film;
        S.allEntries = S.allEntries.map(e => e.id === tempId ? res.entry : e);
        changed();
        return res.entry;
      } catch (err) {
        if (isNew) S.allEntries = S.allEntries.filter(e => e.id !== tempId);
        else S.allEntries = S.allEntries.map(e => e.id === entry.id ? before : e);
        if (addedFilm) delete S.films[entry.tmdbId];
        derive(); emit();
        throw err;
      }
    },

    async deleteEntry(id) {
      const removed = S.allEntries.find(e => e.id === id);
      S.allEntries = S.allEntries.filter(e => e.id !== id);
      derive(); emit();
      try {
        await call('deleteEntry', { id });
        persist();
      } catch (err) {
        if (removed) S.allEntries.push(removed);
        derive(); emit();
        throw err;
      }
    },

    async importEntries(list) {
      const res = await call('importEntries', { entries: list });
      (res.films || []).forEach(f => { S.films[f.tmdbId] = f; });
      S.allEntries = S.allEntries.concat(res.entries || []);
      changed();
      return res;
    },

    async vote(year, category, nomineeKey) {
      const groupId = S.groupId;
      const id = [groupId, year, category, S.me].join('|');
      const prev = S.allVotes.find(v => v.id === id);
      S.allVotes = S.allVotes.filter(v => v.id !== id);
      if (nomineeKey) S.allVotes.push({ id, groupId, year, category, voterId: S.me, nomineeKey, updatedAt: new Date().toISOString() });
      derive(); emit();
      try {
        await call('vote', { groupId, year, category, nomineeKey });
        persist();
      } catch (err) {
        S.allVotes = S.allVotes.filter(v => v.id !== id);
        if (prev) S.allVotes.push(prev);
        derive(); emit();
        throw err;
      }
    }
  };

  window.Store = Store;
})();
