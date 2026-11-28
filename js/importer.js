/* Import reviews pasted from the Notes app: parse, match each title on TMDB, review, import. */
(function () {
  const I = {};
  const esc = U.esc;
  const fs = U.fmtScore;

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';

  /* ------------------------------------------------------------ parsing */

  // Each finder returns { value, scale, index, length } where scale is 10, 5, 100 or 'n' (unknown)
  const SCORE_FINDERS = [
    s => { const m = s.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*\/\s*(100|10|5)\b/); return m && { value: num(m[1]), scale: Number(m[2]), index: m.index, length: m[0].length }; },
    s => {
      const m = s.match(/([★⭐]{1,5})(\s*(?:½|1\/2|\.5))?/);
      return m && { value: Array.from(m[1]).length + (m[2] ? 0.5 : 0), scale: 5, index: m.index, length: m[0].length };
    },
    s => { const m = s.match(/(\d(?:[.,]\d)?)\s*(?:stars?)\b/i); return m && { value: num(m[1]), scale: 5, index: m.index, length: m[0].length }; },
    s => { const m = s.match(/\b(?:score|rating|rated|verdict)\s*[:\-=]?\s*(\d{1,2}(?:[.,]\d)?)\b/i); return m && { value: num(m[1]), scale: 'n', index: m.index, length: m[0].length }; },
    s => {
      // trailing number after a separator: "Weapons - 9", "Weapons: 8.5". A bare "Toy Story 4" is left alone.
      const m = s.match(/[\-–—:|,]\s*(\d{1,2}(?:[.,]\d)?)\s*\)?\s*$/);
      return m && num(m[1]) <= 10 && { value: num(m[1]), scale: 'n', index: m.index, length: m[0].length };
    },
    s => {
      // leading number: "9 - Weapons"
      const m = s.match(/^\s*(\d{1,2}(?:[.,]\d)?)\s*[\-–—:|]\s+/);
      return m && num(m[1]) <= 10 && { value: num(m[1]), scale: 'n', index: m.index, length: m[0].length };
    }
  ];

  function num(s) { return Number(String(s).replace(',', '.')); }

  function findScore(line) {
    for (let i = 0; i < SCORE_FINDERS.length; i++) {
      const r = SCORE_FINDERS[i](line);
      if (r && !isNaN(r.value)) return r;
    }
    return null;
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function validDate(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? y + '-' + pad(m) + '-' + pad(d) : '';
  }

  function findDate(line, fallbackYear) {
    let m = line.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) { const d = validDate(+m[1], +m[2], +m[3]); if (d) return { date: d, index: m.index, length: m[0].length }; }
    m = line.match(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/);
    if (m) {
      let y = m[3] ? +m[3] : fallbackYear;
      if (y < 100) y += 2000;
      const d = validDate(y, +m[2], +m[1]); // UK order: day/month
      if (d) return { date: d, index: m.index, length: m[0].length };
    }
    m = line.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON_RE + '(?:,?\\s+(\\d{4}))?\\b', 'i'));
    if (m) {
      const d = validDate(m[3] ? +m[3] : fallbackYear, MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
      if (d) return { date: d, index: m.index, length: m[0].length };
    }
    m = line.match(new RegExp('\\b' + MON_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b', 'i'));
    if (m) {
      const d = validDate(m[3] ? +m[3] : fallbackYear, MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
      if (d) return { date: d, index: m.index, length: m[0].length };
    }
    return null;
  }

  const cut = (s, r) => s.slice(0, r.index) + ' ' + s.slice(r.index + r.length);

  function cleanTitle(s) {
    return s
      .replace(/^\s*(?:[-*•▪◦·>]+|\d{1,3}[.)])\s*/, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .replace(/^\s*(?:film|movie|title)\s*:\s*/i, '')
      .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '')
      .replace(/[\s\-–—:|,(;]+$/, '')
      .replace(/^[\s\-–—:|,);]+/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function cleanNote(s) {
    return s.replace(/^[\s\-–—:|,);.]+/, '').trim();
  }

  I.parse = function (text, opts) {
    const year = opts.year;
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
    const scoreLineCount = lines.filter(l => l.trim() && findScore(l)).length;
    const blocks = String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(b => b.split('\n').filter(l => l.trim())).filter(b => b.length);

    // One film per line, or blank-line separated blocks?
    let groups;
    if (scoreLineCount > 1 && blocks.length < scoreLineCount * 0.6) {
      groups = [];
      lines.forEach(l => {
        if (!l.trim()) return;
        const sc = findScore(l);
        const titleLeft = sc ? cleanTitle(cut(l, sc)) : '';
        if (sc && titleLeft && !/^(score|rating|rated|verdict)$/i.test(titleLeft)) groups.push([l]);
        else if (groups.length) groups[groups.length - 1].push(l);
        else groups.push([l]);
      });
    } else {
      groups = blocks;
    }

    const items = groups.map(g => {
      let header = g[0];
      const rest = g.slice(1);
      let score = findScore(header);
      let notes = [];
      let titleSrc = header;
      if (score) {
        notes.push(header.slice(score.index + score.length));
        titleSrc = header.slice(0, score.index) + (score.index === 0 ? header.slice(score.length) : '');
        if (score.index === 0) notes = []; // "9 - Weapons" style: everything after the number is the title
      } else {
        // score on a later line, e.g. "Rating: 8/10"
        for (let i = 0; i < rest.length; i++) {
          const sc = findScore(rest[i]);
          if (sc) {
            score = sc;
            const leftover = cleanNote(cut(rest[i], sc).replace(/\b(score|rating|rated|verdict)\b\s*[:\-=]?/i, ''));
            rest.splice(i, 1);
            if (leftover) rest.unshift(leftover);
            break;
          }
        }
      }
      let date = findDate(titleSrc, year);
      if (date) titleSrc = cut(titleSrc, date);
      else {
        for (let i = 0; i < rest.length && !date; i++) {
          const d = findDate(rest[i], year);
          if (d && rest[i].replace(/[^a-z]/gi, '').length < 12) { date = d; rest.splice(i, 1); }
        }
      }
      let yearHint = '';
      const yh = titleSrc.match(/\(((?:19|20)\d{2})\)|\s((?:19|20)\d{2})\s*$/);
      if (yh) { yearHint = yh[1] || yh[2]; titleSrc = titleSrc.replace(yh[0], ' '); }

      const title = cleanTitle(titleSrc);
      const note = notes.concat(rest).map(cleanNote).filter(Boolean).join('\n');
      return {
        raw: g[0].trim().slice(0, 120),
        title,
        yearHint,
        rawScore: score ? score.value : null,
        scale: score ? score.scale : null,
        date: date ? date.date : '',
        notes: note.slice(0, 5000)
      };
    }).filter(it => it.title && it.title.length <= 120);

    // Ambiguous numbers: use the scale chosen, or guess from any explicit scores in the paste
    const explicit5 = items.some(it => it.scale === 5);
    const explicit10 = items.some(it => it.scale === 10);
    const guess = opts.scale !== 'auto' ? Number(opts.scale) : (explicit5 && !explicit10 ? 5 : 10);
    items.forEach(it => {
      if (it.rawScore === null) { it.score = ''; return; }
      let s = it.rawScore;
      const scale = opts.scale !== 'auto' && it.scale === 'n' ? Number(opts.scale) : (it.scale === 'n' ? guess : it.scale);
      if (scale === 5) s = s * 2;
      else if (scale === 100) s = s / 10;
      it.score = Math.max(0, Math.min(10, Math.round(s * 2) / 2));
    });
    return items;
  };

  /* --------------------------------------------------------------- UI */

  I.open = function () {
    const S = Store.S;
    const st = {
      who: S.me || (S.members[0] && S.members[0].id),
      text: U.store.get('rb.import.text', ''),
      scale: 'auto',
      date: U.today(),
      items: []
    };
    const s = U.openSheet({ title: 'Import from Notes', closeLabel: 'Close', tall: true, foot: true });
    step1();

    function step1(err) {
      s.body.innerHTML =
        '<p style="color:var(--text-dim);margin:0 0 16px">Copy a note (or several) and paste it below. Each film needs its own line or its own paragraph, with a score like 8/10, 4 stars or "Weapons - 9".</p>' +
        (S.members.length > 1 ? '<div class="field"><span class="field-label">Whose reviews are these?</span><div class="chips" style="margin-bottom:0">' + S.members.map(m =>
          '<button type="button" class="chip' + (m.id === st.who ? ' is-active' : '') + '" data-who="' + esc(m.id) + '"><span class="dot" data-tc="' + esc(m.color) + '"></span>' + esc(m.name) + '</button>').join('') + '</div></div>' : '') +
        '<div class="field"><label for="imp-text">Paste here</label><textarea id="imp-text" class="textarea" style="min-height:220px" placeholder="Weapons 9/10\nAunt Gladys will haunt me forever.\n\nSnow White 3/10\nWhy did we do this to ourselves."></textarea></div>' +
        '<div class="field"><span class="field-label">Scores out of</span><div class="seg">' +
          [['auto', 'Work it out'], ['10', '10'], ['5', '5']].map(o => '<button type="button" data-scale="' + o[0] + '" class="' + (st.scale === o[0] ? 'is-active' : '') + '">' + o[1] + '</button>').join('') + '</div></div>' +
        '<div class="field"><label for="imp-date">Date for reviews without one</label><input id="imp-date" class="input" type="date" value="' + esc(st.date) + '"></div>' +
        '<p class="hint">You can change any date or score on the next screen before anything is saved.</p>' +
        (err ? '<p class="error-text">' + esc(err) + '</p>' : '');
      const ta = s.body.querySelector('#imp-text');
      ta.value = st.text;
      ta.addEventListener('input', U.debounce(() => { st.text = ta.value; U.store.set('rb.import.text', ta.value); }, 300));
      s.body.querySelector('#imp-date').addEventListener('change', e => { st.date = e.target.value || U.today(); });
      s.body.onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.who) { st.who = b.dataset.who; U.$$('[data-who]', s.body).forEach(x => x.classList.toggle('is-active', x === b)); }
        if (b.dataset.scale) { st.scale = b.dataset.scale; U.$$('[data-scale]', s.body).forEach(x => x.classList.toggle('is-active', x === b)); }
      };
      s.foot.innerHTML = '<button class="btn btn-primary">Find these films</button>';
      s.foot.querySelector('button').onclick = () => { st.text = ta.value; find(); };
    }

    async function find() {
      const items = I.parse(st.text, { scale: st.scale, year: Number(st.date.slice(0, 4)) });
      if (!items.length) return step1('Couldn\'t find any films in that. Put each film on its own line with its score.');
      if (items.length > 200) return step1('That\'s ' + items.length + ' films. Import up to 200 at a time.');
      s.body.innerHTML = '<div class="muted-block">Matching ' + U.plural(items.length, 'film') + ' on TMDB…</div>';
      s.foot.innerHTML = '<button class="btn" disabled>Matching…</button>';
      try {
        const results = [];
        for (let i = 0; i < items.length; i += 40) {
          const chunk = items.slice(i, i + 40);
          const res = await Store.searchMany(chunk.map(it => ({ q: it.title, year: it.yearHint })));
          results.push.apply(results, res);
        }
        const mine = new Set(S.entries.filter(e => e.memberId === st.who).map(e => e.tmdbId));
        st.items = items.map((it, i) => {
          const matches = results[i] || [];
          const pick = matches[0] || null;
          const dup = pick ? mine.has(pick.tmdbId) : false;
          return Object.assign(it, { matches, pick, dup, open: false, date: it.date || st.date, include: !!pick && !dup });
        });
        review();
      } catch (err) {
        step1(err.message);
      }
    }

    function itemHtml(it, i) {
      const flags = [];
      if (!it.pick) flags.push('No match found. Search for it below or leave it out.');
      if (it.dup) flags.push('Already in this diary. Tick it to add it again as a rewatch.');
      if (it.include && it.score === '') flags.push('Needs a score.');
      const alts = it.open ? '<div class="imp-alts">' + it.matches.filter(m => !it.pick || m.tmdbId !== it.pick.tmdbId).map(m =>
          '<button class="result" data-alt="' + i + '" data-id="' + m.tmdbId + '">' + U.posterHtml(m, 'w92') +
          '<span><span class="result-title">' + esc(m.title) + '</span></span><span class="result-tag">' + esc(m.year) + '</span></button>').join('') +
        '<input class="input" data-research="' + i + '" placeholder="Search for the right film" enterkeyhint="search" style="margin-top:6px"></div>' : '';
      return '<div class="imp-item' + (it.include ? '' : ' is-off') + '">' +
        '<div>' + (it.pick ? U.posterHtml(it.pick, 'w92') : '<div class="poster"></div>') + '</div>' +
        '<div><div class="imp-raw">From your note: ' + esc(it.raw) + '</div>' +
        '<div class="imp-film">' + (it.pick ? esc(it.pick.title) + ' <small>' + esc(it.pick.year) + '</small>' : esc(it.title)) + '</div>' +
        '<button class="link" data-toggle="' + i + '" style="font-size:14px">' + (it.open ? 'Hide other matches' : 'Wrong film?') + '</button>' +
        '<div class="imp-controls"><input class="input" type="number" inputmode="decimal" min="0" max="10" step="0.5" data-score="' + i + '" value="' + esc(it.score) + '" aria-label="Score">' +
        '<input class="input" type="date" data-date="' + i + '" value="' + esc(it.date) + '" aria-label="Date watched">' +
        '<input class="check" type="checkbox" data-inc="' + i + '"' + (it.include ? ' checked' : '') + (it.pick ? '' : ' disabled') + ' aria-label="Include"></div>' +
        flags.map(f => '<div class="imp-flag">' + esc(f) + '</div>').join('') + alts + '</div></div>';
    }

    function counts() {
      const ready = st.items.filter(it => it.include && it.pick && it.score !== '');
      const matched = st.items.filter(it => it.pick).length;
      return { ready, matched };
    }

    function paintFoot() {
      const c = counts();
      s.foot.innerHTML = '<button class="btn btn-primary"' + (c.ready.length ? '' : ' disabled') + '>' +
        (c.ready.length ? 'Import ' + U.plural(c.ready.length, 'film') : 'Nothing ticked to import') + '</button>';
      s.foot.querySelector('button').onclick = doImport;
    }

    function review() {
      const c = counts();
      const who = Store.sel.member(st.who);
      s.body.innerHTML = '<button class="link" data-back style="font-size:15px;margin-bottom:12px">Back to the text</button>' +
        '<p class="imp-summary">Matched <strong>' + c.matched + ' of ' + st.items.length + '</strong> for ' + esc(who ? who.name : '') + '. Check the titles that look off, then import.</p>' +
        st.items.map(itemHtml).join('');
      paintFoot();
    }

    function repaintItem(i) {
      const all = U.$$('.imp-item', s.body);
      const tmp = document.createElement('div');
      tmp.innerHTML = itemHtml(st.items[i], i);
      all[i].replaceWith(tmp.firstChild);
      paintFoot();
    }

    s.body.addEventListener('click', e => {
      if (!st.items.length) return;
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-back')) { st.items = []; step1(); return; }
      if (b.dataset.toggle !== undefined) { const it = st.items[+b.dataset.toggle]; it.open = !it.open; repaintItem(+b.dataset.toggle); }
      if (b.dataset.alt !== undefined) {
        const it = st.items[+b.dataset.alt];
        it.pick = it.matches.find(m => m.tmdbId === Number(b.dataset.id));
        it.dup = S.entries.some(x => x.memberId === st.who && x.tmdbId === it.pick.tmdbId);
        it.include = !it.dup;
        it.open = false;
        repaintItem(+b.dataset.alt);
      }
    });
    s.body.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.score !== undefined) {
        const v = t.value === '' ? '' : Math.max(0, Math.min(10, Number(t.value)));
        st.items[+t.dataset.score].score = v;
        paintFoot();
      } else if (t.dataset.date !== undefined) st.items[+t.dataset.date].date = t.value;
      else if (t.dataset.inc !== undefined) { st.items[+t.dataset.inc].include = t.checked; repaintItem(+t.dataset.inc); }
    });
    s.body.addEventListener('keydown', async e => {
      const t = e.target;
      if (t.dataset.research === undefined || e.key !== 'Enter') return;
      e.preventDefault();
      const i = +t.dataset.research;
      const q = t.value.trim();
      if (!q) return;
      try {
        const res = await Store.search(q);
        st.items[i].matches = res.slice(0, 6);
        st.items[i].open = true;
        repaintItem(i);
      } catch (err) { U.toast(err.message, true); }
    });

    async function doImport() {
      const ready = counts().ready;
      const btn = s.foot.querySelector('button');
      btn.disabled = true;
      btn.textContent = 'Importing…';
      try {
        const res = await Store.importEntries(ready.map(it => ({
          memberId: st.who, tmdbId: it.pick.tmdbId, watchedDate: it.date || st.date, score: it.score,
          notes: it.notes, venue: '', rewatch: !!it.dup
        })));
        U.store.del('rb.import.text');
        s.close();
        const who = Store.sel.member(st.who);
        U.toast('Imported ' + U.plural(res.entries.length, 'film') + ' into ' + (who ? who.name + '\'s' : 'the') + ' diary');
      } catch (err) {
        U.toast('Import failed. ' + err.message, true);
        paintFoot();
      }
    }
  };

  window.Importer = I;
})();
