/*
 * GLITCH — Order for Print
 * Plain JavaScript, no libraries.
 *
 * Fashion Design: a gallery of three artworks; each opens its own page (/fashion/artwork-1…3) with its slider (original images loaded unchanged from the
 * existing slider sites). A visitor explores an artwork, then chooses SAVE TO PRINT, KEEP ORIGINAL or
 * SKIP. After Save / Keep original, three optional 1–5 ratings are offered. VIEW MY SELECTIONS shows
 * every decision. Decisions and ratings are saved to Supabase (print_selections,
 * print_selection_ratings) with the public key, which can only ADD rows.
 *
 * Photography: reserved for Ney's existing slider site, shown unchanged inside the page when added.
 */
(() => {
  'use strict';

  const CFG = window.GLITCH_CONFIG;
  const DATA = window.FASHION_DATA;
  const LIVE = CFG.liveHostnames.includes(location.hostname);
  const STUDY = LIVE ? CFG.studyVersion : CFG.testStudyVersion;
  const pad = (n) => String(n).padStart(2, '0');
  const mod = (n, m) => ((n % m) + m) % m;
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const $ = (root, sel) => root.querySelector(sel);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.getElementById('issue').textContent = CFG.issue;

  // On narrow screens the menu scrolls sideways: start with the current page in view.
  const nav = document.querySelector('.mainnav');
  const current = nav.querySelector('[aria-current="page"]');
  const showCurrent = () => {
    if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = current.offsetLeft + current.offsetWidth - nav.clientWidth + 24;
  };
  showCurrent();
  window.addEventListener('resize', showCurrent);
  nav.querySelectorAll('[aria-disabled="true"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  // ── This visit (kept for this browser tab only, so a reload keeps the visitor's choices) ──────────
  const STORE_KEY = `glitch-print-visit:${STUDY}`;
  let visit = null;
  try { visit = JSON.parse(sessionStorage.getItem(STORE_KEY)); } catch { visit = null; }
  if (!visit || typeof visit.participantId !== 'string') {
    visit = { participantId: crypto.randomUUID(), opened: {}, looks: {}, decisions: {}, nextRevision: {} };
  }
  const persist = () => { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(visit)); } catch { /* private mode: keep in memory */ } };

  // ── Saving (insert only; a repeated identical save is recognised, never stored twice) ─────────────
  async function insert(table, row) {
    const { url, publishableKey } = CFG.supabase;
    const headers = { apikey: publishableKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    if (publishableKey.startsWith('eyJ')) headers.Authorization = `Bearer ${publishableKey}`; // legacy key format
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let res;
    try {
      res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}`, { method: 'POST', headers, body: JSON.stringify(row), signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
    if (res.ok) return { duplicate: false };
    let body = {};
    try { body = await res.json(); } catch { /* no body */ }
    // 23505 = this exact decision / rating is already saved (e.g. the first try succeeded but the answer was lost).
    if (res.status === 409 && body.code === '23505') return { duplicate: true };
    throw new Error(`save failed (${res.status}${body.code ? ' ' + body.code : ''})`);
  }

  // ── Artwork models ─────────────────────────────────────────────────────────────────────────────
  const fashion = CFG.fashion || [];
  const byId = Object.fromEntries(fashion.map((a) => [a.id, a]));
  const DECISION_TEXT = { saved_to_print: 'Saved to print', kept_original: 'Original', skipped: 'Skipped' };
  const DECISION_HEAD = { saved_to_print: 'Saved to print', kept_original: 'Original kept for print', skipped: 'Skipped' };

  const controlsOf = (a) =>
    a.kind === 'turntable'
      ? a.categories.map((c) => ({ id: c.id, label: c.label, options: a.levelLabels }))
      : DATA[a.id].controls;
  const shoesHidden = (a, levels) => a.id === 'artwork-3' && levels[1] === DATA[a.id].hidesShoesSkirtLevel;

  /** The exact image file(s) for a look (file names relative to the artwork's image folder). */
  function filesFor(a, levels, angles) {
    if (a.kind === 'turntable') return a.categories.map((c, i) => `${c.id}/level-${levels[i]}/angle-${pad(angles[i] + 1)}.png`);
    return [DATA[a.id].states[levels.join('')]];
  }
  const urlOf = (a, file) => `${a.imageBase}/${file}`;
  const coverOf = (a) => (a.kind === 'turntable' ? urlOf(a, a.cover) : urlOf(a, DATA[a.id].states['000']));

  function comboText(a, levels) {
    const cs = controlsOf(a);
    if (a.kind === 'turntable') return cs.map((c, i) => `${c.label}: ${c.options[levels[i]]}`).join(' · ');
    const parts = cs.map((c, i) => `${c.label}: ${c.options[levels[i]]}`);
    if (shoesHidden(a, levels)) parts[2] += ' (hidden by the skirt)';
    return parts.join(' · ');
  }
  function describe(a, levels, angles) {
    if (a.kind === 'turntable') return '';
    return `${a.title}: ${comboText(a, levels)}.`;
  }

  // ── Image display: swap only once the next image is ready (no flashing, no layout jump) ───────────
  const preloaded = new Map();
  function preload(url) {
    if (!preloaded.has(url)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      preloaded.set(url, img.decode().catch(() => {}));
    }
    return preloaded.get(url);
  }
  function show(img, url, alt) {
    img.alt = alt;
    if (img.dataset.want === url) return;
    img.dataset.want = url;
    const frame = img.parentElement;
    const slow = setTimeout(() => frame.classList.add('is-loading'), 150);
    preload(url).then(() => {
      if (img.dataset.want !== url) return;
      clearTimeout(slow);
      img.src = url;
      frame.classList.remove('is-loading');
    });
  }

  // ── Sections and galleries ─────────────────────────────────────────────────────────────────────
  // Every view has its own address: /fashion (gallery), /fashion/artwork-1…3 (an artwork page),
  // /fashion/selections (My selections), /photography. Moving between them uses the browser's history,
  // so refresh, the Back button and an embedding iframe all behave like ordinary pages.
  const SECTIONS = {
    fashion: { items: fashion, tab: 'tab-fashion', panel: 'panel-fashion' },
    photography: { items: CFG.photography || [], tab: 'tab-photography', panel: 'panel-photography' },
  };
  const cards = {};
  const works = {}; // fashion artwork id → workspace (kept, so a visitor's choices survive leaving the page)
  const page = document.getElementById('view-artwork');
  const pageBody = $(page, '.page-body');

  Object.entries(SECTIONS).forEach(([key, section]) => {
    const gallery = document.getElementById(`gallery-${key}`);
    const reserved = document.getElementById(`reserved-${key}`);
    if (reserved) reserved.hidden = section.items.length > 0;

    section.items.forEach((a) => {
      const li = el('li');
      const card = el('a', 'card');
      card.href = `/${key}/${a.id}`;
      card.dataset.route = '';
      card.innerHTML = `
        <span class="frame"><img alt="" loading="lazy" decoding="async"><span class="cta">Explore</span></span>
        <span class="num"></span><span class="title"></span><span class="meta"></span><span class="status"></span>`;
      // The frame takes the artwork's own proportions; the image is shown whole, never cropped.
      const w = a.width || a.cover.width;
      const h = a.height || a.cover.height;
      const img = $(card, 'img');
      img.src = key === 'fashion' ? coverOf(a) : a.cover.src;
      img.width = w;
      img.height = h;
      $(card, '.frame').style.aspectRatio = `${w} / ${h}`;
      $(card, '.num').textContent = a.number;
      $(card, '.title').textContent = a.title;
      $(card, '.meta').textContent = a.meta;
      li.append(card);
      gallery.append(li);
      cards[a.id] = card;
    });
  });

  function renderCardStatus(id) {
    const d = visit.decisions[id];
    const s = $(cards[id], '.status');
    s.textContent = d ? DECISION_TEXT[d.decision] : visit.opened[id] ? 'Exploring' : 'Not explored';
    cards[id].dataset.decision = d ? d.decision : '';
  }

  // ── Fashion workspace (one per artwork, kept so a visitor's place survives switching) ────────────
  function buildWork(a) {
    const saved = visit.looks[a.id];
    const look = {
      levels: saved ? saved.levels.slice() : [0, 0, 0],
      angles: saved && saved.angles ? saved.angles.slice() : [0, 0, 0],
    };
    const root = el('div', `work work-${a.kind}`);
    root.hidden = true;
    const stage = el('div', 'stage');
    root.append(stage);
    const w = { a, root, look, phase: 'explore', busy: false, pending: null, refresh: null, disable: null };

    if (a.kind === 'turntable') buildTurntable(w, stage);
    else buildCombination(w, stage);

    // Step 2: the print decision
    const decide = el('section', 'decide');
    decide.setAttribute('aria-label', 'Print decision');
    decide.innerHTML = `
      <p class="step-label"><span class="num">→</span>Your print decision</p>
      <div class="decide-btns">
        <button type="button" class="btn solid" data-decision="saved_to_print">Save to print</button>
        <button type="button" class="btn" data-decision="kept_original">Keep original</button>
        <button type="button" class="btn quiet" data-decision="skipped">Skip</button>
      </div>
      <p class="hint"><b>Save to print</b> saves the look shown above. <b>Keep original</b> chooses the original design. <b>Skip</b> leaves this artwork out.</p>
      <p class="save-status" role="status" aria-live="polite"></p>`;
    decide.querySelectorAll('[data-decision]').forEach((b) => b.addEventListener('click', () => decideArtwork(w, b.dataset.decision)));

    // Step 3: optional ratings (after Save to print / Keep original only)
    const rate = el('form', 'rate');
    rate.noValidate = true;
    rate.setAttribute('aria-labelledby', `rate-title-${a.id}`);
    rate.innerHTML = `
      <p class="step-label"><span class="num">→</span><span id="rate-title-${a.id}">Optional — rate this design</span></p>
      <p class="hint">Three quick questions for our research. Answer any, or choose “No thanks”. <span class="scale-key">1 = very low · 5 = very high</span></p>
      <div class="rate-rows"></div>
      <div class="decide-btns">
        <button type="submit" class="btn solid" disabled>Submit ratings</button>
        <button type="button" class="btn quiet no-thanks">No thanks</button>
      </div>
      <p class="save-status" role="status" aria-live="polite"></p>`;
    const rows = $(rate, '.rate-rows');
    CFG.ratingQuestions.forEach((q) => {
      const fs = el('fieldset', 'rate-row');
      const lg = el('legend');
      lg.append(el('span', 'q', q.label), el('span', 'qtext', q.question));
      const scale = el('div', 'scale');
      [1, 2, 3, 4, 5].forEach((v) => {
        const lab = el('label');
        const inp = el('input');
        inp.type = 'radio';
        inp.name = `${a.id}-${q.id}`;
        inp.value = String(v);
        inp.setAttribute('aria-label', `${q.label}: ${v} of 5${v === 1 ? ' (very low)' : v === 5 ? ' (very high)' : ''}`);
        lab.append(inp, el('span', null, String(v)));
        scale.append(lab);
      });
      fs.append(lg, scale);
      rows.append(fs);
    });
    rate.addEventListener('change', () => { $(rate, '[type=submit]').disabled = !rate.querySelector('input:checked'); });
    rate.addEventListener('submit', (e) => { e.preventDefault(); submitRatings(w); });
    $(rate, '.no-thanks').addEventListener('click', () => finishRating(w, false));

    // Step 4: decided
    const done = el('section', 'done');
    done.setAttribute('aria-label', 'Your decision');
    done.innerHTML = `
      <p class="step-label"><span class="num">✓</span><span class="done-head"></span></p>
      <p class="done-combo"></p>
      <p class="done-rated"></p>
      <div class="decide-btns">
        <button type="button" class="btn change">Change decision</button>
        <button type="button" class="btn next">Next artwork →</button>
        <button type="button" class="btn quiet view-sel">View my selections</button>
      </div>`;
    $(done, '.change').addEventListener('click', () => {
      setPhase(w, 'explore');
      $(decide, '[data-decision]').focus();
    });
    $(done, '.next').addEventListener('click', () => {
      const i = fashion.indexOf(a);
      const order = [...fashion.slice(i + 1), ...fashion.slice(0, i)];
      const next = order.find((x) => !visit.decisions[x.id]);
      navigate(next ? `/fashion/${next.id}` : '/fashion/selections');
    });
    $(done, '.view-sel').addEventListener('click', () => navigate('/fashion/selections'));

    root.append(decide, rate, done);
    Object.assign(w, { decide, rate, done });

    const d = visit.decisions[a.id];
    w.phase = !d ? 'explore' : d.decision !== 'skipped' && d.rated === undefined ? 'rate' : 'done';
    // Artworks 02 / 03: the decision sits beside the image, under the controls (one screen on desktop).
    if (a.kind === 'combination') $(root, '.cb-controls').append(decide, rate, done);
    pageBody.append(root);
    setPhase(w, w.phase);
    return w;
  }

  function saveLook(w) {
    visit.looks[w.a.id] = { levels: w.look.levels.slice(), angles: w.look.angles.slice() };
    persist();
  }

  function setPhase(w, phase) {
    w.phase = phase;
    w.decide.hidden = phase !== 'explore';
    w.rate.hidden = phase !== 'rate';
    w.done.hidden = phase !== 'done';
    w.root.dataset.phase = phase;
    w.disable(phase !== 'explore'); // the look is fixed once decided; "Change decision" unlocks it
    if (phase === 'rate') {
      w.rate.reset();
      $(w.rate, '[type=submit]').disabled = true;
      $(w.rate, '.save-status').textContent = '';
    }
    if (phase === 'done') renderDone(w);
    if (phase === 'explore') $(w.decide, '.save-status').textContent = '';
  }

  function renderDone(w) {
    const d = visit.decisions[w.a.id];
    if (!d) return;
    $(w.done, '.done-head').textContent = DECISION_HEAD[d.decision];
    $(w.done, '.done-combo').textContent = d.decision === 'skipped' ? 'This artwork will not be printed.' : comboText(w.a, d.levels);
    $(w.done, '.done-rated').textContent = d.rated ? `Your ratings: ${ratingsText(d.rated)}` : '';
    const left = fashion.some((x) => !visit.decisions[x.id]);
    $(w.done, '.next').textContent = left ? 'Next artwork →' : 'All done — view my selections →';
    $(w.done, '.view-sel').hidden = !left;
  }
  const ratingsText = (r) =>
    CFG.ratingQuestions.filter((q) => r[q.id]).map((q) => `${q.label} ${r[q.id]}/5`).join(' · ') || '—';

  // ── Decisions ──────────────────────────────────────────────────────────────────────────────────
  async function decideArtwork(w, decision) {
    if (w.busy) return;
    const a = w.a;
    const onScreen = { levels: w.look.levels.slice() };
    if (a.kind === 'turntable') onScreen.angles = w.look.angles.map((x) => x + 1);
    if (a.id === 'artwork-3') onScreen.shoes_visible = !shoesHidden(a, w.look.levels);

    const levels = decision === 'kept_original' ? [0, 0, 0] : w.look.levels.slice();
    const angles = w.look.angles.slice();
    const files = decision === 'skipped' ? null : filesFor(a, levels, angles);

    // A retry of the same unsaved decision reuses its number (so it can never be stored twice);
    // anything new gets the next number, and the newest number is the visitor's final decision.
    const sig = JSON.stringify([decision, levels, a.kind === 'turntable' ? angles : null]);
    let revision;
    if (w.pending && w.pending.sig === sig) revision = w.pending.revision;
    else {
      revision = visit.nextRevision[a.id] || 1;
      visit.nextRevision[a.id] = revision + 1;
      persist();
      w.pending = { sig, revision };
    }

    const row = {
      participant_id: visit.participantId,
      artwork_id: a.dbId,
      revision,
      decision,
      control_1_level: decision === 'skipped' ? null : levels[0],
      control_2_level: decision === 'skipped' ? null : levels[1],
      control_3_level: decision === 'skipped' ? null : levels[2],
      control_1_angle: a.kind === 'turntable' && decision !== 'skipped' ? angles[0] + 1 : null,
      control_2_angle: a.kind === 'turntable' && decision !== 'skipped' ? angles[1] + 1 : null,
      control_3_angle: a.kind === 'turntable' && decision !== 'skipped' ? angles[2] + 1 : null,
      image_files: files,
      explored_levels: onScreen,
      study_version: STUDY,
      client_time: new Date().toISOString(),
    };

    const status = $(w.decide, '.save-status');
    const buttons = w.decide.querySelectorAll('[data-decision]');
    w.busy = true;
    buttons.forEach((b) => { b.disabled = true; });
    status.className = 'save-status';
    status.textContent = 'Saving…';
    try {
      await insert(CFG.supabase.selectionsTable, row);
    } catch (err) {
      console.warn(err);
      status.className = 'save-status error';
      status.textContent = 'Could not save — please check your connection and try again. Nothing was lost.';
      w.busy = false;
      buttons.forEach((b) => { b.disabled = false; });
      return;
    }
    w.busy = false;
    w.pending = null;
    buttons.forEach((b) => { b.disabled = false; });
    visit.decisions[a.id] = { decision, revision, levels, angles, files, rated: decision === 'skipped' ? null : undefined };
    if (decision === 'kept_original') {
      w.look.levels = [0, 0, 0];
      w.refresh();
      saveLook(w);
    }
    persist();
    renderCardStatus(a.id);
    renderSelections();
    setPhase(w, decision === 'skipped' ? 'done' : 'rate');
    (decision === 'skipped' ? $(w.done, '.change') : $(w.rate, 'input')).focus({ preventScroll: true });
    (decision === 'skipped' ? w.done : w.rate).scrollIntoView({ behavior: smooth(), block: 'nearest' });
  }

  async function submitRatings(w) {
    if (w.busy) return;
    const a = w.a;
    const d = visit.decisions[a.id];
    const values = {};
    CFG.ratingQuestions.forEach((q) => {
      const c = w.rate.querySelector(`input[name="${a.id}-${q.id}"]:checked`);
      values[q.id] = c ? Number(c.value) : null;
    });
    if (!Object.values(values).some((v) => v)) return;
    const status = $(w.rate, '.save-status');
    const buttons = w.rate.querySelectorAll('button');
    w.busy = true;
    buttons.forEach((b) => { b.disabled = true; });
    status.className = 'save-status';
    status.textContent = 'Saving…';
    try {
      await insert(CFG.supabase.ratingsTable, {
        participant_id: visit.participantId,
        artwork_id: a.dbId,
        revision: d.revision,
        decision: d.decision,
        ...values,
        study_version: STUDY,
        client_time: new Date().toISOString(),
      });
    } catch (err) {
      console.warn(err);
      status.className = 'save-status error';
      status.textContent = 'Could not save your ratings — please try again, or choose “No thanks”.';
      w.busy = false;
      buttons.forEach((b) => { b.disabled = false; });
      return;
    }
    w.busy = false;
    buttons.forEach((b) => { b.disabled = false; });
    finishRating(w, values);
  }

  function finishRating(w, values) {
    if (w.busy) return;
    visit.decisions[w.a.id].rated = values || false;
    persist();
    renderSelections();
    setPhase(w, 'done');
    $(w.done, '.change').focus({ preventScroll: true });
  }

  // ── Artwork 1: three independent columns, five levels, 8-view turntable each ────────────────────
  function buildTurntable(w, stage) {
    const a = w.a;
    const cols = el('div', 'tt-cols');
    const ui = [];
    a.categories.forEach((cat, i) => {
      const col = el('section', 'tt-col');
      col.setAttribute('aria-label', cat.label);
      col.innerHTML = `
        <p class="col-head"><span class="num">${pad(i + 1)}</span><span class="col-title"></span></p>
        <div class="tt-frame frame-box" tabindex="0"><img alt="" draggable="false"><span class="tt-hint" aria-hidden="true">⟲ Drag to turn</span></div>
        <div class="tt-turn">
          <button type="button" class="icon prev" aria-label="Turn left">‹</button>
          <span class="tt-view" aria-live="polite"></span>
          <button type="button" class="icon next" aria-label="Turn right">›</button>
        </div>
        <div class="lvl">
          <p class="lvl-head"><span class="lvl-num"></span><span class="lvl-label"></span></p>
          <input type="range" min="0" max="${a.levelLabels.length - 1}" step="1" value="0">
          <div class="ticks"></div>
        </div>`;
      $(col, '.col-title').textContent = cat.label;
      const frame = $(col, '.tt-frame');
      frame.style.setProperty('--ratio', `${a.width / a.height}`);
      frame.style.aspectRatio = `${a.width} / ${a.height}`;
      frame.setAttribute('aria-label', `${cat.label} image. Use the left and right arrow keys to turn the avatar.`);
      const range = $(col, 'input');
      range.setAttribute('aria-label', `${cat.label} level`);
      const ticks = $(col, '.ticks');
      a.levelLabels.forEach((label, l) => {
        const b = el('button', null, pad(l));
        b.type = 'button';
        b.style.left = `${(l / (a.levelLabels.length - 1)) * 100}%`;
        b.setAttribute('aria-label', `${cat.label}: ${label}`);
        b.addEventListener('click', () => setLevel(i, l));
        ticks.append(b);
      });
      range.addEventListener('input', () => setLevel(i, Number(range.value)));
      $(col, '.prev').addEventListener('click', () => turn(i, -1));
      $(col, '.next').addEventListener('click', () => turn(i, 1));
      frame.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); turn(i, -1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); turn(i, 1); }
      });
      attachDrag(frame, i);
      ui.push({ col, frame, img: $(frame, 'img'), range, ticks, view: $(col, '.tt-view'), num: $(col, '.lvl-num'), label: $(col, '.lvl-label'), buttons: col.querySelectorAll('button') });
      cols.append(col);
    });
    stage.append(cols);

    function setLevel(i, l) {
      if (w.phase !== 'explore') return;
      w.look.levels[i] = l;
      render(i);
      saveLook(w);
    }
    // Turning stays possible after deciding: it only changes the view, not the saved design.
    function turn(i, delta) {
      w.look.angles[i] = mod(w.look.angles[i] + delta, a.angles);
      ui[i].frame.classList.add('touched');
      render(i);
      saveLook(w);
    }
    function attachDrag(frame, i) {
      let drag = null;
      frame.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        drag = { pid: e.pointerId, x: e.clientX, y: e.clientY, start: w.look.angles[i], active: false };
      });
      frame.addEventListener('pointermove', (e) => {
        if (!drag || drag.pid !== e.pointerId) return;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.active) {
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return; // vertical swipes still scroll
          drag.active = true;
          frame.setPointerCapture(e.pointerId);
          frame.classList.add('dragging', 'touched');
        }
        e.preventDefault();
        const step = Math.min(80, Math.max(24, frame.clientWidth / 6));
        const next = mod(drag.start + Math.round(dx / step), a.angles);
        if (next !== w.look.angles[i]) {
          w.look.angles[i] = next;
          render(i);
        }
      });
      const end = (e) => {
        if (!drag || drag.pid !== e.pointerId) return;
        if (drag.active) saveLook(w);
        drag = null;
        frame.classList.remove('dragging');
      };
      frame.addEventListener('pointerup', end);
      frame.addEventListener('pointercancel', end);
      frame.addEventListener('lostpointercapture', end);
    }
    function render(i) {
      const u = ui[i];
      const cat = a.categories[i];
      const l = w.look.levels[i];
      const g = w.look.angles[i];
      u.range.value = String(l);
      u.range.setAttribute('aria-valuetext', a.levelLabels[l]);
      u.num.textContent = pad(l);
      u.label.textContent = a.levelLabels[l];
      u.ticks.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-current', String(k === l)));
      u.view.textContent = `View ${g + 1} / ${a.angles}`;
      const file = `${cat.id}/level-${l}/angle-${pad(g + 1)}.png`;
      show(u.img, urlOf(a, file), `${cat.label}: ${a.levelLabels[l]}, view ${g + 1} of ${a.angles}`);
      // get the neighbouring views and levels ready
      [mod(g + 1, a.angles), mod(g - 1, a.angles)].forEach((x) => preload(urlOf(a, `${cat.id}/level-${l}/angle-${pad(x + 1)}.png`)));
      [l - 1, l + 1].filter((x) => x >= 0 && x < a.levelLabels.length).forEach((x) => preload(urlOf(a, `${cat.id}/level-${x}/angle-${pad(g + 1)}.png`)));
    }
    w.refresh = () => a.categories.forEach((_, i) => render(i));
    w.disable = (locked) => ui.forEach((u) => {
      u.range.disabled = locked;
      u.ticks.querySelectorAll('button').forEach((b) => { b.disabled = locked; });
    });
    w.start = w.refresh;
  }

  // ── Artworks 2 and 3: three controls, one image per combination ────────────────────────────────
  function buildCombination(w, stage) {
    const a = w.a;
    const data = DATA[a.id];
    const box = el('div', 'cb');
    box.innerHTML = `
      <div class="cb-frame frame-box"><img alt=""></div>
      <div class="cb-controls">
        <p class="step-label"><span class="num">→</span>Adjust the look</p>
        <div class="cb-groups"></div>
        <p class="cb-note" hidden>The floor-length skirt covers the shoes in this view.</p>
        <p class="cb-current"><span class="k">Current look</span><span class="v"></span></p>
        <button type="button" class="btn quiet reset">Reset to original</button>
      </div>`;
    const frame = $(box, '.cb-frame');
    frame.style.setProperty('--ratio', `${a.width / a.height}`);
    frame.style.aspectRatio = `${a.width} / ${a.height}`;
    const groups = $(box, '.cb-groups');
    const inputs = [];
    data.controls.forEach((c, i) => {
      const fs = el('fieldset', 'seg-group');
      const lg = el('legend');
      lg.append(el('span', 'num', pad(i + 1)), el('span', null, c.label));
      const seg = el('div', 'seg');
      inputs[i] = c.options.map((opt, v) => {
        const lab = el('label');
        const inp = el('input');
        inp.type = 'radio';
        inp.name = `${a.id}-${c.id}`;
        inp.value = String(v);
        inp.addEventListener('change', () => {
          if (w.phase !== 'explore') return;
          w.look.levels[i] = v;
          render();
          saveLook(w);
        });
        lab.append(inp, el('span', null, opt));
        seg.append(lab);
        return inp;
      });
      fs.append(lg, seg);
      groups.append(fs);
    });
    const reset = $(box, '.reset');
    reset.addEventListener('click', () => {
      w.look.levels = [0, 0, 0];
      render();
      saveLook(w);
    });
    stage.append(box);

    function render() {
      const lv = w.look.levels;
      inputs.forEach((set, i) => set.forEach((inp, v) => { inp.checked = v === lv[i]; }));
      $(box, '.cb-note').hidden = !shoesHidden(a, lv);
      $(box, '.cb-current .v').textContent = data.controls.map((c, i) => c.options[lv[i]]).join(' · ');
      reset.disabled = w.phase !== 'explore' || lv.every((x) => x === 0);
      show($(frame, 'img'), urlOf(a, data.states[lv.join('')]), describe(a, lv));
      // get every image one step away ready
      lv.forEach((_, i) => data.controls[i].options.forEach((__, v) => {
        if (v === lv[i]) return;
        const k = lv.slice();
        k[i] = v;
        preload(urlOf(a, data.states[k.join('')]));
      }));
    }
    w.refresh = render;
    w.disable = (locked) => {
      inputs.flat().forEach((inp) => { inp.disabled = locked; });
      reset.disabled = locked || w.look.levels.every((x) => x === 0);
    };
    w.start = render;
  }

  // ── VIEW MY SELECTIONS (its own page) ──────────────────────────────────────────────────────────
  const selView = document.getElementById('view-selections');
  const selList = $(selView, '.sel-list');
  let changeOnOpen = null; // "Change" chosen in the summary for an artwork not opened yet in this tab

  function renderSelections() {
    const n = fashion.filter((a) => visit.decisions[a.id]).length;
    document.querySelectorAll('.sel-total').forEach((x) => { x.textContent = `${n} / ${fashion.length}`; });
    $(selView, '.sel-count').textContent = `${n} of ${fashion.length} artworks decided`;
    renderReflection();
    selList.replaceChildren(...fashion.map((a) => {
      const d = visit.decisions[a.id];
      const li = el('li', 'sel-row');
      li.dataset.decision = d ? d.decision : 'none';
      const thumbs = el('div', 'sel-thumbs');
      const files = d && d.files ? d.files : filesFor(a, [0, 0, 0], [0, 0, 0]);
      files.forEach((f) => {
        const box = el('span', 'sel-thumb');
        box.style.aspectRatio = `${a.width} / ${a.height}`;
        const img = el('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.alt = '';
        img.src = urlOf(a, f);
        box.append(img);
        thumbs.append(box);
      });
      const info = el('div', 'sel-info');
      info.append(el('span', 'num', a.number), el('h2', null, a.title));
      info.append(el('span', 'chip', d ? DECISION_TEXT[d.decision] : 'Not decided yet'));
      if (d && d.decision !== 'skipped') info.append(el('p', 'combo', comboText(a, d.levels)));
      if (d && d.decision === 'kept_original') info.append(el('p', 'sub', 'The original design'));
      if (d && d.decision === 'skipped') info.append(el('p', 'sub', 'Not included in your print'));
      if (!d) info.append(el('p', 'sub', 'Original shown — open the artwork to decide'));
      if (d && d.rated) info.append(el('p', 'sub', `Ratings: ${ratingsText(d.rated)}`));
      const btn = el('a', 'btn', d ? 'Change' : 'Explore');
      btn.href = `/fashion/${a.id}`;
      btn.setAttribute('aria-label', `${d ? 'Change' : 'Explore'} ${a.title}`);
      btn.addEventListener('click', (e) => {
        if (!plainClick(e)) return;
        e.preventDefault();
        const w = works[a.id];
        if (d) { if (w) setPhase(w, 'explore'); else changeOnOpen = a.id; }
        navigate(`/fashion/${a.id}`);
      });
      li.append(thumbs, info, btn);
      return li;
    }));
  }

  // ── Final reflection (optional) + FINISH EXPERIENCE ────────────────────────────────────────────
  // Saved once per visit to print_reflections, with the same anonymous participant ID as the decisions.
  const reflectForm = $(selView, '.reflect-form');
  const finishedEl = $(selView, '.finished');
  const finishBtn = $(reflectForm, '.finish');
  const REFLECT_FIELDS = ['influence', 'ai_assistance'];
  let finishing = false;
  if (!visit.reflection) visit.reflection = { influence: '', ai_assistance: '' };
  REFLECT_FIELDS.forEach((name) => {
    const ta = reflectForm.elements[name];
    ta.value = visit.reflection[name] || '';
    // drafts survive moving between pages (and a refresh in the same tab)
    ta.addEventListener('input', () => { visit.reflection[name] = ta.value; persist(); });
  });

  function renderReflection() {
    const done = !!visit.finished;
    reflectForm.hidden = done;
    finishedEl.hidden = !done;
    const n = fashion.filter((a) => visit.decisions[a.id]).length;
    $(reflectForm, '.reflect-note').textContent = n < fashion.length
      ? `You have decided ${n} of ${fashion.length} artworks. You can finish now, or go back to the gallery to explore the rest first.`
      : '';
  }

  reflectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (finishing || visit.finished) return; // repeated clicks never save twice
    const status = $(reflectForm, '.save-status');
    const clean = (v) => { const t = (v || '').trim(); return t ? t.slice(0, 2000) : null; };
    const row = {
      participant_id: visit.participantId,
      influence_text: clean(reflectForm.elements.influence.value),
      ai_assistance_text: clean(reflectForm.elements.ai_assistance.value),
      // which decision (and revision) of each artwork this visitor had when finishing
      selections: Object.fromEntries(fashion.map((a) => {
        const d = visit.decisions[a.id];
        return [a.dbId, d ? { decision: d.decision, revision: d.revision } : { decision: 'not_decided' }];
      })),
      study_version: STUDY,
      client_time: new Date().toISOString(),
    };
    finishing = true;
    finishBtn.disabled = true;
    status.className = 'save-status';
    status.textContent = 'Saving…';
    try {
      await insert(CFG.supabase.reflectionsTable, row); // an already-saved finish counts as saved
    } catch (err) {
      console.warn(err);
      status.className = 'save-status error';
      status.textContent = 'Could not save — please check your connection and try again. Your answers are kept.';
      finishing = false;
      finishBtn.disabled = false;
      return;
    }
    finishing = false;
    finishBtn.disabled = false;
    status.textContent = '';
    visit.finished = new Date().toISOString();
    persist();
    renderReflection();
    $(finishedEl, '.step-label').setAttribute('tabindex', '-1');
    $(finishedEl, '.step-label').focus({ preventScroll: true });
    finishedEl.scrollIntoView({ behavior: smooth(), block: 'center' });
  });

  // The next person at the same screen starts with a clean, new anonymous visit.
  $(finishedEl, '.new-visit').addEventListener('click', () => {
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    location.assign('/fashion');
  });

  // ── Artwork page ───────────────────────────────────────────────────────────────────────────────
  const iframes = {}; // photography (Ney's site, shown unchanged)
  function showArtwork(key, a) {
    const id = a.id;
    if (key === 'fashion') {
      if (!works[id]) {
        works[id] = buildWork(a);
        works[id].start();
      }
      if (changeOnOpen === id) { changeOnOpen = null; setPhase(works[id], 'explore'); }
      if (!visit.opened[id]) { visit.opened[id] = true; persist(); }
      renderCardStatus(id);
    } else if (!iframes[id]) {
      const f = el('iframe', 'page-frame');
      f.src = a.url;
      f.title = `${a.title} — interactive slider`;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      iframes[id] = f;
      pageBody.append(f);
    }
    Object.values(works).forEach((w) => { w.root.hidden = key !== 'fashion' || w.a.id !== id; });
    Object.entries(iframes).forEach(([fid, f]) => { f.hidden = key === 'fashion' || fid !== id; });

    $(page, '.page-title .num').textContent = a.number;
    $(page, '.page-title .name').textContent = a.title;
    $(page, '.page-meta').textContent = a.meta;
    $(page, '[data-back]').href = `/${key}`;
    $(page, '.page-sel').hidden = key !== 'fashion';
    // quick links to the other artworks of this section
    $(page, '.page-switch').replaceChildren(...SECTIONS[key].items.map((x) => {
      const link = el('a', null, x.number);
      link.href = `/${key}/${x.id}`;
      link.dataset.route = '';
      link.setAttribute('aria-label', x.title);
      if (x.id === id) link.setAttribute('aria-current', 'page');
      return link;
    }));
  }

  // ── Tabs (keyboard: arrows, Home, End) ─────────────────────────────────────────────────────────
  const tabKeys = Object.keys(SECTIONS);
  const tabEl = (k) => document.getElementById(SECTIONS[k].tab);
  function selectTab(key) {
    tabKeys.forEach((k) => {
      const on = k === key;
      tabEl(k).setAttribute('aria-selected', String(on));
      tabEl(k).tabIndex = on ? 0 : -1;
      document.getElementById(SECTIONS[k].panel).hidden = !on;
    });
  }
  tabKeys.forEach((k, i) => {
    tabEl(k).addEventListener('click', () => navigate(`/${k}`, { replace: true }));
    tabEl(k).addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % tabKeys.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabKeys.length) % tabKeys.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabKeys.length - 1;
      if (next === null) return;
      e.preventDefault();
      navigate(`/${tabKeys[next]}`, { replace: true });
      tabEl(tabKeys[next]).focus();
    });
  });

  // ── Navigation ─────────────────────────────────────────────────────────────────────────────────
  const VIEWS = { gallery: document.getElementById('view-gallery'), artwork: page, selections: selView };
  const BASE_TITLE = document.title;
  let view = null;
  let section = 'fashion';
  let lastArtwork = null;

  function parse() {
    // Old links such as #fashion/artwork-2 still work: they become /fashion/artwork-2.
    const legacy = location.hash.replace(/^#\/?/, '');
    if (/^(fashion|photography)(\/|$)/.test(legacy)) history.replaceState(history.state, '', `/${legacy}`);
    const [key, id] = location.pathname.split('/').filter(Boolean);
    const s = SECTIONS[key] ? key : 'fashion';
    if (s === 'fashion' && id === 'selections') return { section: s, view: 'selections' };
    const item = id && SECTIONS[s].items.find((x) => x.id === id);
    return item ? { section: s, view: 'artwork', item } : { section: s, view: 'gallery' };
  }

  function navigate(path, { replace = false } = {}) {
    if (path === location.pathname && !location.hash) return;
    // remember where the visitor was in the gallery, so Back returns them to the same place
    if (view === 'gallery') history.replaceState({ ...(history.state || {}), scroll: window.scrollY }, '');
    const state = { fromGallery: view === 'gallery' && !replace ? true : !!(replace && history.state && history.state.fromGallery) };
    history[replace ? 'replaceState' : 'pushState'](state, '', path);
    render(false);
  }

  function backToGallery() {
    if (history.state && history.state.fromGallery) history.back(); // same as the browser's Back button
    else navigate(`/${section}`);
  }

  const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-route], a[data-back]');
    if (!link || !plainClick(e)) return;
    e.preventDefault();
    if (link.hasAttribute('data-back')) backToGallery();
    else navigate(new URL(link.href).pathname);
  });

  function render(fromHistory) {
    const r = parse();
    const before = view;
    view = r.view;
    section = r.section;
    Object.entries(VIEWS).forEach(([k, e]) => { e.hidden = k !== r.view; });
    selectTab(r.section);
    nav.querySelector('[aria-current="page"]').href = '/fashion';
    if (r.view === 'artwork') showArtwork(r.section, r.item);
    renderSelections();
    document.title = r.view === 'artwork' ? `${r.item.title} — ${BASE_TITLE}` : r.view === 'selections' ? `My selections — ${BASE_TITLE}` : BASE_TITLE;

    const top = (y) => window.scrollTo({ top: y, behavior: 'instant' });
    if (r.view === 'gallery') {
      const saved = history.state && history.state.scroll;
      if (fromHistory && typeof saved === 'number') top(saved);
      else if (before && before !== 'gallery' && lastArtwork && cards[lastArtwork] && !cards[lastArtwork].closest('[hidden]')) cards[lastArtwork].scrollIntoView({ block: 'center', behavior: 'instant' });
      else if (before !== 'gallery') top(0);
      if (before && before !== 'gallery' && lastArtwork && cards[lastArtwork]) cards[lastArtwork].focus({ preventScroll: true });
    } else {
      top(0);
      (r.view === 'artwork' ? $(page, '.page-title') : $(selView, '.page-title')).focus({ preventScroll: true });
      if (r.view === 'artwork') lastArtwork = r.item.id;
    }
  }

  fashion.forEach((a) => renderCardStatus(a.id));
  window.addEventListener('popstate', () => render(true));
  render(false);
})();
