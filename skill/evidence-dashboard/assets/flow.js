/* =====================================================================
   FlowChart: an animated process flow, drawn from data.
   A packet travels gate to gate, the camera follows it, each gate shows its
   decision and checks, and the context object builds up step by step.

   FlowChart.mount(element, flow) -> { stop() }
   FlowChart.checks(flow)         -> [{ name, ok, detail }]

   flow = {
     intro,                                  // **bold** allowed
     canvas: { w, h }, nodeSize: { w, h },
     nodes:  { id: { x, y, label, sub, kind, info?: { title, gate, text } } },
     kinds:  { name: { color, badge?, dashed? } },
     edges:  { main: [[a, b]], exit: [[a, b]], trace: [[a, b]] },
     legend: { main, exit, trace, badge },
     words:  { useCase, run, start, packet, contextTitle, contextEmpty, steps },
     useCases: [{ id, title, blurb, runs: [runId], showAll? }],
     runs:   [{ id, title, blurb, steps: [{ at, decision, tone, title, detail, checks?, ctx? }] }],
     enrich?: { at, title, phases: [a, b, c], structuredTitle, structured: [[k, v]],
                narrativeTitle, narrative: [{ t, fact?, field?, ref? }], factsTitle, note },
     layers?: { flowTab, tab, intro, planeWord, footer,     // adds a second tab
                tags: { NAME: { color, ink } },
                planes: [{ title, blurb, parts: [{ name, tag, note }] }] },
     hash?,                                                 // route of this page, default '#/flow'
     writers?: { key: { name, color } }                     // with step.by and step.rule, shows who wrote each step
   }
   tone is one of pass | exit | flag | info.
   ===================================================================== */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => x * x * (3 - 2 * x);
  const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k });
  const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
  const TONE = { pass: 'var(--node-policy-ink)', exit: 'var(--danger-ink)', flag: 'var(--warning-ink)', info: 'var(--primary)' };
  const toneOf = t => TONE[t] || TONE.info;
  const CAMERA = 800, PACKET_AT = 450, PACKET = 1000, DECIDE = 1100, HOLD = 700, ENRICH_HOLD = 6500, ENRICH = 7000, ZOOM_OUT = 900;
  const ICON = {
    play: '<polygon points="6 3 20 12 6 21 6 3"/>', pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    prev: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>', reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  };
  const icon = n => `<svg class="ed-icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  let uid = 0;

  function mount(root, F) {
    const id = `fc${++uid}`;
    const W = F.words, C = F.canvas, NW = (F.nodeSize || {}).w || 104, NH = (F.nodeSize || {}).h || 54;
    const FULL = { x: 0, y: 0, w: C.w, h: C.h };
    const runById = Object.fromEntries(F.runs.map(r => [r.id, r]));
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const S = { uc: F.useCases[0], run: runById[F.useCases[0].runs[0]], step: -1, el: 0, hold: 0, enrich: 0, playing: false, paused: false, speed: 1, view: FULL, from: FULL, zoom: null, announced: '' };
    let raf = 0, last = 0, shown = new Set();

    const L = F.layers, HASH = F.hash || '#/flow';
    const tabs = L ? `<div class="fc-tabs" role="tablist" aria-label="Views">${[['flow', L.flowTab], ['architecture', L.tab]].map(([v, name]) =>
      `<button type="button" role="tab" id="${id}-tab-${v}" aria-controls="${id}-${v}" data-view="${v}">${esc(name)}</button>`).join('')}</div>` : '';

    root.classList.add('fc');
    root.innerHTML = `${tabs}
      <div class="fc fc-view" data-part="flow-view" id="${id}-flow"${L ? ` role="tabpanel" aria-labelledby="${id}-tab-flow"` : ''}>
      <p class="fc-intro">${esc(F.intro).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</p>
      <div class="fc-row" data-part="usecases"></div>
      <div class="fc-row" data-part="runs"></div>
      <div class="fc-work">
      <div class="fc-main">
      <div class="ed-card fc-stage">
        <div class="fc-head"><div style="min-width:0"><div class="ed-label" data-part="runtitle"></div><div class="fc-blurb" data-part="runblurb"></div></div><div class="ed-mono fc-count num" data-part="count"></div></div>
        <div class="fc-canvas"><svg role="group" aria-label="${esc(F.ariaLabel || 'Process flow diagram')}">
          <defs><marker id="${id}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--primary)"/></marker></defs>
          <g data-part="edges"></g><g data-part="nodes"></g><g data-part="packet"></g><g data-part="card"></g></svg></div>
        <div class="fc-controls">
          <button type="button" class="ed-button" data-act="toggle"></button>
          <button type="button" class="ed-button-ghost" data-act="prev" aria-label="Previous step">${icon('prev')}</button>
          <button type="button" class="ed-button-ghost" data-act="next" aria-label="Next step">${icon('next')}</button>
          <button type="button" class="ed-button-ghost" data-act="reset" aria-label="Reset">${icon('reset')}</button>
          <div class="fc-speeds" role="group" aria-label="Speed">${[0.5, 1, 2].map(v => `<button type="button" class="ed-chip" data-speed="${v}">${v}×</button>`).join('')}</div>
        </div>
        <div class="ed-mono fc-legend">
          ${F.legend.main ? `<span><i class="l-main"></i>${esc(F.legend.main)}</span>` : ''}
          ${F.legend.exit ? `<span><i class="l-exit"></i>${esc(F.legend.exit)}</span>` : ''}
          ${F.legend.trace ? `<span><i class="l-trace"></i>${esc(F.legend.trace)}</span>` : ''}
          ${F.legend.badge ? `<span><i class="l-badge"></i>${esc(F.legend.badge)}</span>` : ''}
        </div>
        <div class="ed-mono fc-kinds" aria-label="Kinds of box">${Object.values(F.kinds).filter(k => k.label).map(k => `<span><i style="--k:${k.color}"></i>${esc(k.label)}</span>`).join('')}</div>
      </div>
      <div class="ed-card fc-info" data-part="info" hidden></div>
      <div class="ed-card fc-detail" data-part="detail" hidden></div>
      <div class="ed-card fc-enrich" data-part="enrich" hidden></div>
      <div class="ed-card fc-panel"><div class="ed-label">${esc(W.steps)}</div><ol data-part="steps"></ol></div>
      </div>
      <aside class="fc-side">
        <div class="ed-card fc-panel fc-json">
          <div class="fc-jsonhead"><span class="ed-label">${esc(W.contextTitle)}</span><span class="ed-mono fc-added num" data-part="added"></span></div>
          <pre class="ed-mono" data-part="context" tabindex="0" aria-label="${esc(W.contextTitle)}"></pre>
        </div>
      </aside>
      </div>
      <p class="sr-only" aria-live="polite" data-part="live"></p>
      </div>
      ${L ? `<div class="fc fc-view" data-part="layers-view" id="${id}-architecture" role="tabpanel" aria-labelledby="${id}-tab-architecture" hidden>${layersHtml(L)}</div>` : ''}`;

    const $ = part => root.querySelector(`[data-part="${part}"]`);
    const svg = root.querySelector('.fc-canvas svg'), stage = root.querySelector('.fc-stage');
    const put = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
    const attr = (el, map) => { for (const k in map) { if (map[k] == null) el.removeAttribute(k); else if (el.getAttribute(k) !== String(map[k])) el.setAttribute(k, map[k]); } };

    // ---------- tabs ----------
    const viewFromHash = () => (L && location.hash.startsWith(HASH) && location.hash.includes('view=architecture') ? 'architecture' : 'flow');
    function showView(v) {
      if (!L) return;
      root.querySelectorAll('[role=tab]').forEach(t => { const on = t.dataset.view === v; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      $('flow-view').hidden = v !== 'flow'; $('layers-view').hidden = v !== 'architecture';
      if (v !== 'flow') halt(); else render();
    }
    function pickView(v) {
      history.replaceState(null, '', v === 'flow' ? HASH : `${HASH}?view=architecture`);
      showView(v);
    }
    const halt = () => { if (S.playing) { S.playing = false; S.paused = true; } if (raf) cancelAnimationFrame(raf); raf = 0; if (S.step >= 0) S.paused = true; render(); };

    // ---------- state ----------
    const steps = () => S.run.steps;
    const cur = () => (S.step >= 0 ? steps()[S.step] : null);
    const prevAt = () => (S.step > 0 ? steps()[S.step - 1].at : null);
    function phase() {
      const s = cur(), p = prevAt(), travel = !!(s && p && p !== s.at), decideAt = travel ? PACKET_AT + PACKET : 350;
      const move = travel ? ease(clamp((S.el - PACKET_AT) / PACKET)) : 1;
      return { s, p, travel, move, arrived: !travel || move >= 1, decide: clamp((S.el - decideAt) / DECIDE), dur: decideAt + DECIDE, done: !!s && S.el >= decideAt + DECIDE };
    }
    const enriching = () => !!(F.enrich && cur() && cur().at === F.enrich.at && phase().arrived);
    function cameraFor(ids) {
      const ns = ids.map(i => F.nodes[i]).filter(Boolean);
      if (!ns.length) return FULL;
      const x0 = Math.min(...ns.map(n => n.x)) - 150, x1 = Math.max(...ns.map(n => n.x)) + 150;
      const y0 = Math.min(...ns.map(n => n.y)) - 120, y1 = Math.max(...ns.map(n => n.y)) + 130;
      let w = Math.max(x1 - x0, 440), h = Math.max(y1 - y0, C.h / C.w * 440);
      if (w / h > C.w / C.h) h = C.h / C.w * w; else w = C.w / C.h * h;
      return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
    }
    function go(i) {
      if (i < 0) return reset();
      if (i >= steps().length) return;
      S.step = i; S.el = 0; S.hold = 0; S.enrich = 0; S.zoom = null; S.from = S.view;
      if (still.matches) { S.el = phase().dur; S.enrich = 1; S.view = cameraFor([prevAt(), cur().at]); }
      wake();
    }
    function reset() {
      Object.assign(S, { step: -1, el: 0, hold: 0, enrich: 0, playing: false, paused: false, view: FULL, from: FULL, zoom: null, announced: '' });
      wake();
    }
    function finish() {
      S.playing = false;
      if (still.matches) S.view = FULL; else S.zoom = { t: 0, from: S.view };
    }
    function toggle() {
      if (S.playing) { S.playing = false; S.paused = true; return wake(); }
      const over = S.step >= steps().length - 1 && phase().done;
      S.playing = true; S.paused = false;
      if (S.step < 0 || over) { go(0); S.playing = true; } else wake();
    }

    // ---------- clock ----------
    const busy = () => !!S.zoom || (S.step >= 0 && !S.paused && (!phase().done || S.playing || (enriching() && S.enrich < 1)));
    function wake() {
      render();
      if (!raf && busy()) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function tick(now) {
      raf = 0;
      const dt = Math.min(100, Math.max(0, now - last)) * S.speed; last = now;
      if (S.zoom) {
        S.zoom.t += dt / S.speed;
        const k = ease(clamp(S.zoom.t / ZOOM_OUT));
        S.view = lerp(S.zoom.from, FULL, k);
        if (k >= 1) S.zoom = null;
      } else if (S.step >= 0 && !S.paused) {
        let ph = phase();
        if (!ph.done) {
          S.el = Math.min(ph.dur, S.el + dt);
          S.view = lerp(S.from, cameraFor([ph.p, ph.s.at].filter(Boolean)), ease(clamp(S.el / CAMERA)));
        } else if (S.playing) {
          S.hold += dt;
          if (S.hold >= (F.enrich && ph.s.at === F.enrich.at ? ENRICH_HOLD : HOLD)) {
            if (S.step >= steps().length - 1) finish(); else { const i = S.step + 1; S.step = i; S.el = 0; S.hold = 0; S.enrich = 0; S.from = S.view; if (still.matches) { S.el = phase().dur; S.enrich = 1; S.view = cameraFor([prevAt(), cur().at]); } }
          }
        }
        if (enriching()) S.enrich = Math.min(1, S.enrich + dt / ENRICH);
      }
      render();
      if (busy()) raf = requestAnimationFrame(tick);
    }

    // ---------- drawing ----------
    const visibleNodes = () => {
      const set = new Set(S.uc.showAll ? Object.keys(F.nodes) : []);
      S.uc.runs.forEach(r => runById[r].steps.forEach(s => set.add(s.at)));
      return set;
    };
    function build() {
      shown = visibleNodes();
      const edges = [];
      for (const type of ['main', 'exit', 'trace']) for (const [a, b] of F.edges[type] || [])
        if (shown.has(a) && shown.has(b)) edges.push(`<line data-a="${esc(a)}" data-b="${esc(b)}" data-type="${type}" x1="${F.nodes[a].x}" y1="${F.nodes[a].y}" x2="${F.nodes[b].x}" y2="${F.nodes[b].y}"/>`);
      $('edges').innerHTML = edges.join('');
      $('nodes').innerHTML = Object.entries(F.nodes).filter(([k]) => shown.has(k)).map(([k, n]) =>
        `<g class="fc-node" data-id="${esc(k)}" tabindex="0" role="button" aria-label="${esc(`${n.label}: ${(n.info && n.info.title) || n.sub}`)}"><rect class="box" x="${n.x - NW / 2}" y="${n.y - NH / 2}" width="${NW}" height="${NH}"/><g class="inner"></g></g>`).join('');
      $('usecases').innerHTML = F.useCases.map((u, i) => `<button type="button" class="ed-chip${u === S.uc ? ' ed-chip-active' : ''}" aria-pressed="${u === S.uc}" data-uc="${esc(u.id)}">${esc(W.useCase)} ${i + 1} · ${esc(u.title)}</button>`).join('');
      $('runs').innerHTML = `<span class="ed-label">${esc(S.uc.blurb)} · ${shown.size} boxes</span>` + S.uc.runs.map(r => `<button type="button" class="ed-chip${runById[r] === S.run ? ' ed-chip-active' : ''}" aria-pressed="${runById[r] === S.run}" data-run="${esc(r)}">${esc(runById[r].title)}</button>`).join('');
      $('runtitle').textContent = `${W.run} · ${S.run.title}`;
      $('runblurb').textContent = S.run.blurb;
      $('steps').innerHTML = steps().map((s, i) => `<li><button type="button" class="fc-step" data-step="${i}"><span class="ed-mono">${esc(s.at)}</span><span class="t">${esc(s.title)}</span><span class="ed-mono d" style="color:${toneOf(s.tone)}">${esc(s.decision)}</span></button></li>`).join('');
      $('info').hidden = true;
    }

    function drawEdges(ph) {
      const gone = new Set();
      for (let i = 1; i <= S.step; i++) gone.add(`${steps()[i - 1].at}>${steps()[i].at}`);
      for (const l of $('edges').children) {
        const { a, b, type } = l.dataset;
        const live = !!ph.s && ph.s.at === b && ph.p === a && !ph.arrived;
        const on = !live && gone.has(`${a}>${b}`);
        attr(l, {
          stroke: on || live ? (type === 'exit' ? 'var(--danger)' : 'var(--primary)') : type === 'trace' ? 'var(--node-sink)' : 'var(--grid)',
          'stroke-width': live ? 3 : on ? 2.4 : 1.2,
          'stroke-dasharray': live ? '8 6' : type === 'exit' ? '6 5' : type === 'trace' ? '2 4' : null,
          class: live ? 'fc-wire-live' : null,
          opacity: on || live ? 1 : type === 'main' ? 0.9 : 0.6,
          'marker-end': on ? `url(#${id}-arrow)` : null,
        });
      }
    }

    function drawNodes(ph) {
      const visited = new Map();
      for (let i = 0; i <= S.step; i++) visited.set(steps()[i].at, steps()[i]);
      for (const g of $('nodes').children) {
        const k = g.dataset.id, n = F.nodes[k], kind = F.kinds[n.kind] || {}, color = kind.color || 'var(--node-rule)';
        const active = !!ph.s && ph.s.at === k && ph.arrived, seen = visited.has(k), tone = active ? toneOf(ph.s.tone) : null;
        attr(g.firstChild, {
          fill: `color-mix(in oklab, ${color} ${active ? 24 : seen ? 16 : 7}%, var(--background))`,
          stroke: active ? tone : color, 'stroke-width': active ? 2.6 : 1, 'stroke-dasharray': kind.dashed ? '4 3' : null,
        });
        let h = kind.badge ? `<text x="${n.x + NW / 2 - 12}" y="${n.y - NH / 2 + 12}" class="fc-badge" style="fill:${color}">${esc(kind.badge)}</text>` : '';
        h += `<text x="${n.x}" y="${n.y - 3}" text-anchor="middle" class="fc-label">${esc(n.label)}</text>`;
        if (active && ph.decide < 0.45) {
          h += `<text x="${n.x}" y="${n.y + 13}" text-anchor="middle" class="fc-deciding" style="fill:${tone}">DECIDING${'.'.repeat(1 + Math.floor(S.el / 180) % 3)}</text>`;
          h += [0, 1, 2].map(i => `<rect x="${n.x - NW / 2 + 8 + (S.el / 6 + i * 30) % (NW - 22)}" y="${n.y + NH / 2 - 9}" width="6" height="3" fill="${tone}" opacity="${0.35 + i * 0.25}"/>`).join('');
          h += `<rect x="${n.x - NW / 2}" y="${n.y + NH / 2 - 3}" width="${NW * clamp(ph.decide / 0.45)}" height="3" fill="${tone}"/>`;
        } else if (active) {
          h += `<g class="fc-stamp" style="transform-origin:${n.x}px ${n.y + 10}px"><rect x="${n.x - NW / 2 + 8}" y="${n.y + 3}" width="${NW - 16}" height="16" fill="${tone}"/><text x="${n.x}" y="${n.y + 15}" text-anchor="middle" class="fc-stamptext">${esc(cut(ph.s.decision, 14))}</text></g>`;
        } else {
          h += `<text x="${n.x}" y="${n.y + 13}" text-anchor="middle" class="fc-sub">${esc(n.sub)}</text>`;
          if (seen) h += `<text x="${n.x}" y="${n.y - NH / 2 - 6}" text-anchor="middle" class="fc-done" style="fill:${toneOf(visited.get(k).tone)}">✓ ${esc(cut(visited.get(k).decision, 14))}</text>`;
        }
        if (active) h += `<rect class="fc-pulse" x="${n.x - NW / 2 - 6}" y="${n.y - NH / 2 - 6}" width="${NW + 12}" height="${NH + 12}" fill="none" stroke="${tone}" stroke-width="1.5"/>`;
        put(g.lastChild, h);
      }
    }

    function drawOverlay(ph) {
      const scale = S.view.w / C.w * Math.max(1, Math.min(2.4, 900 / (svg.clientWidth || 900)));
      let packet = '';
      if (ph.s && ph.travel && ph.move < 1 && S.el >= PACKET_AT) {
        const a = F.nodes[ph.p], b = F.nodes[ph.s.at], x = a.x + (b.x - a.x) * ph.move, y = a.y + (b.y - a.y) * ph.move;
        const pw = 14 + String(W.packet).length * 7.4;
        packet = `<g transform="translate(${x} ${y})"><circle r="${16 * scale}" fill="var(--primary)" opacity=".18"/><circle r="${8 * scale}" fill="var(--primary)" stroke="var(--background)" stroke-width="${2 * scale}"/><g transform="scale(${scale})"><rect x="14" y="-30" width="${pw}" height="20" fill="var(--primary)"/><text x="20" y="-16" class="fc-packet">${esc(W.packet)}</text></g></g>`;
      }
      put($('packet'), packet);

      let card = '';
      if (ph.s && ph.arrived && !S.zoom && S.view !== FULL) {
        const n = F.nodes[ph.s.at], checks = (ph.s.checks || []).slice(0, 3).map(c => cut(c, 44));
        const height = 70 + checks.length * 20, width = 330;
        const x = Math.max(S.view.x + 10 * scale, Math.min(S.view.x + S.view.w - (width + 10) * scale, n.x - width / 2 * scale));
        const y = n.y < C.h / 2 ? n.y + NH / 2 + 14 : n.y - NH / 2 - 14 - height * scale;
        const typed = (text, at, span) => text.slice(0, Math.floor(clamp((ph.decide - at) / span) * text.length));
        const tone = toneOf(ph.s.tone), decision = typed(String(ph.s.decision), 0, 0.35);
        card = `<g transform="translate(${x} ${y}) scale(${scale})" opacity="${clamp(ph.decide * 6)}" aria-hidden="true"><rect width="${width}" height="${height}" fill="var(--background)" stroke="${tone}" stroke-width="1.4"/><rect width="4" height="${height}" fill="${tone}"/>` +
          `<text x="16" y="22" class="fc-cardhead">${esc(cut(`${ph.s.at} · ${ph.s.title}`.toUpperCase(), 40))}</text><text x="16" y="50" class="fc-decision" style="fill:${tone}">${esc(decision)}</text>` +
          (ph.decide > 0 && ph.decide < 0.4 ? `<rect class="fc-caret" x="${17 + decision.length * 13.3}" y="33" width="2" height="21" fill="${tone}"/>` : '') +
          checks.map((c, i) => { const t = typed(c, 0.35 + i * (0.65 / checks.length), 0.65 / checks.length); return t ? `<text x="16" y="${76 + i * 20}" class="fc-check">› ${esc(t)}</text>` : ''; }).join('') + '</g>';
      }
      put($('card'), card);
    }

    function byLine(s) {
      if (!s.by || !F.writers) return '';
      return `<p class="fc-by"><span>Rule ${esc(s.rule)}</span>${s.by.map(x => `<span><i class="ed-dot" style="background:${F.writers[x.w].color}"></i>${esc(F.writers[x.w].name)} wrote at ${esc(x.t)}${x.person ? ' · set by a person' : ''}</span>`).join('')}</p>`;
    }

    function drawDetail(ph) {
      const box = $('detail');
      box.hidden = !ph.s;
      if (!ph.s) return put(box, '');
      const text = ph.arrived ? (ph.decide >= 1 ? ph.s.detail : ph.s.detail.slice(0, Math.max(1, Math.floor(ph.decide * ph.s.detail.length)))) : '…';
      put(box, `<div class="fc-detailhead"><span class="ed-mono" style="color:${toneOf(ph.s.tone)}">${esc(ph.s.decision)}</span><span class="ed-label">${esc(ph.s.at)} · ${esc(ph.s.title)}</span></div><p>${esc(text)}</p>` + byLine(ph.s) +
        (ph.s.checks && ph.done ? `<ul class="ed-mono">${ph.s.checks.map(c => `<li class="ed-cell">${esc(c)}</li>`).join('')}</ul>` : ''));
      const key = `${S.run.id}:${S.step}`;
      if (ph.arrived && S.announced !== key) { S.announced = key; $('live').textContent = `${ph.s.at} ${ph.s.title}: ${ph.s.decision}`; }
    }

    function drawEnrich() {
      const box = $('enrich'), E = F.enrich;
      box.hidden = !enriching();
      if (box.hidden) return;
      const p = S.enrich, facts = E.narrative.filter(x => x.fact);
      const nStruct = Math.floor(clamp(p / 0.2) * E.structured.length + 1e-4);
      const read = clamp((p - 0.2) / 0.65) * E.narrative.reduce((n, x) => n + x.t.length, 0);
      let at = 0; const found = new Set();
      const narrative = E.narrative.map(x => {
        const k = clamp((read - at) / x.t.length); at += x.t.length;
        if (x.fact && k >= 1) found.add(x);
        return `<span class="${x.fact && k > 0 ? (k >= 1 ? 'hit' : 'reading') : k > 0 ? '' : 'unread'}">${esc(x.t)}${x.fact && k >= 1 ? `<sup class="ed-mono">${esc(x.ref)}</sup>` : ''}</span>`;
      }).join('');
      const done = p >= 0.88;
      put(box, `<div class="fc-detailhead"><span class="ed-label">${esc(E.title)}</span><span class="ed-mono fc-phase">${esc(E.phases[p < 0.2 ? 0 : p < 0.85 ? 1 : 2])}</span></div>
        <div class="fc-bar"><div style="width:${p * 100}%"></div></div>
        <div class="fc-enrichgrid">
          <div class="ed-cell"><div class="ed-label">${esc(E.structuredTitle)}</div><ul class="ed-mono">${E.structured.map(([k, v], i) => `<li class="${i < nStruct ? '' : 'unread'}"><span>${esc(k)}</span><span>${i < nStruct ? '✓ ' : ''}${esc(v)}</span></li>`).join('')}</ul></div>
          <div class="ed-cell"><div class="ed-label">${esc(E.narrativeTitle)}</div><p>${narrative}</p></div>
          <div class="ed-cell"${done ? ' style="border-color:var(--success)"' : ''}><div class="ed-label">${esc(E.factsTitle)}</div><ul class="ed-mono fc-facts">${facts.map(x => `<li class="${found.has(x) ? '' : 'unread'}"><div><span>${esc(x.field)}</span><span class="ref">${esc(x.ref)}</span></div><b>“${esc(x.fact)}”</b></li>`).join('')}</ul>
            <div class="ed-mono fc-summary">${done ? `✓ ${E.structured.length} copied + ${facts.length} extracted · ${facts.length} evidence refs` : 'waiting…'}</div></div>
        </div><p class="fc-note">${esc(E.note)}</p>`);
    }

    function render() {
      const ph = phase(), n = steps().length;
      svg.setAttribute('viewBox', `${S.view.x} ${S.view.y} ${S.view.w} ${S.view.h}`);
      stage.classList.toggle('is-idle', S.step < 0);
      drawEdges(ph); drawNodes(ph); drawOverlay(ph); drawDetail(ph); drawEnrich();
      $('count').textContent = `${Math.max(0, S.step + 1)} / ${n}`;
      put(root.querySelector('[data-act="toggle"]'), S.playing ? `${icon('pause')} Pause` : `${icon('play')} ${S.step >= 0 ? 'Play' : esc(W.start)}`);
      root.querySelectorAll('[data-speed]').forEach(b => { const on = +b.dataset.speed === S.speed; b.classList.toggle('ed-chip-active', on); b.setAttribute('aria-pressed', String(on)); });
      $('steps').querySelectorAll('.fc-step').forEach((b, i) => { b.classList.toggle('current', i === S.step); b.classList.toggle('future', i > S.step); if (i === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      drawContext(ph);
    }

    // Beside the diagram, the JSON box ends at the window edge, so the newest line is never off screen.
    function fit() {
      const out = $('context'), side = root.querySelector('.fc-side'), main = root.querySelector('.fc-main');
      const beside = side.offsetLeft > main.offsetLeft;
      const h = beside ? `${Math.round(Math.max(240, innerHeight - Math.max(0, out.getBoundingClientRect().top) - 20))}px` : '';
      if (out.style.height !== h) { out.style.height = h; follow(out); }
    }
    const follow = out => {
      const news = out.querySelectorAll('.is-new'), tail = news[news.length - 1];
      if (tail) out.scrollTop = Math.max(0, tail.offsetTop + tail.offsetHeight - out.clientHeight + 8);
    };

    // The JSON panel: earlier keys stay, and this gate's lines arrive one by one as it decides.
    function drawContext(ph) {
      const out = $('context'), badge = $('added');
      if (S.step < 0) { badge.textContent = ''; return put(out, esc(W.contextEmpty)); }
      const before = {}, by = {};
      for (const s of steps().slice(0, S.step)) for (const [k, v] of Object.entries(s.ctx || {})) { before[k] = v; by[k] = s.at; }
      const lines = (k, v) => JSON.stringify({ [k]: v }, null, 2).split('\n').slice(1, -1);
      const fresh = Object.entries(ph.s.ctx || {}).filter(([k, v]) => JSON.stringify(before[k]) !== JSON.stringify(v));
      const total = fresh.reduce((n, [k, v]) => n + lines(k, v).length, 0);
      // at the enrich gate the lines follow the reading of the text, not the decision
      const reveal = !ph.arrived ? 0 : F.enrich && ph.s.at === F.enrich.at ? clamp((S.enrich - 0.2) / 0.65) : ph.decide;
      let budget = reveal > 0 ? Math.min(total, Math.floor(reveal * total) + 1) : 0;
      const added = budget, blocks = new Map(Object.entries(before).map(([k, v]) => [k, { rows: lines(k, v), by: by[k] }]));
      for (const [k, v] of fresh) {
        const rows = lines(k, v).slice(0, budget);
        budget -= rows.length;
        if (rows.length) blocks.set(k, { rows, by: ph.s.at, fresh: true, whole: rows.length === lines(k, v).length });
      }
      const all = [...blocks.values()];
      const row = (text, cls, who) => `<span class="fc-line${cls}"${who ? ` data-by="${esc(who)}"` : ''}>${esc(text)}\n</span>`;
      const body = all.map((b, i) => b.rows.map((t, j) =>
        row(t + (j === b.rows.length - 1 && b.whole !== false && i < all.length - 1 ? ',' : ''), b.fresh ? ' is-new' : '', j === 0 ? b.by : '')).join('')).join('');
      badge.textContent = !total ? (ph.done ? `${ph.s.at}: nothing added` : '') : added ? `+${added} ${added === 1 ? 'line' : 'lines'} from ${ph.s.at}` : '';
      const changed = out._html;
      put(out, row('{', '') + body + row('}', ''));
      fit();
      if (changed !== out._html) follow(out);
    }

    function info(k) {
      const n = F.nodes[k], box = $('info');
      const title = (n.info && n.info.title) || n.sub;
      box.hidden = false;
      box._html = null;
      put(box, `<div class="fc-detailhead"><span class="ed-mono">${esc(n.label)}</span><span class="ed-label">${esc(title)}</span><button type="button" class="ed-chip" data-act="close">Close</button></div>` +
        (n.info && n.info.gate ? `<p class="ed-mono fc-gate">${esc(n.info.gate)}</p>` : '') + `<p>${esc((n.info && n.info.text) || n.sub)}</p>`);
      box.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('button, .fc-node');
      if (!b || !root.contains(b)) return;
      const d = b.dataset;
      if (b.classList.contains('fc-node')) return info(d.id);
      if (d.view) pickView(d.view);
      else if (d.uc) { S.uc = F.useCases.find(u => u.id === d.uc); S.run = runById[S.uc.runs[0]]; build(); reset(); root.querySelector(`[data-uc="${d.uc}"]`).focus(); }
      else if (d.run) { S.run = runById[d.run]; build(); reset(); root.querySelector(`[data-run="${d.run}"]`).focus(); }
      else if (d.step) { S.playing = false; S.paused = false; go(+d.step); }
      else if (d.speed) { S.speed = +d.speed; wake(); }
      else if (d.act === 'toggle') toggle();
      else if (d.act === 'prev' || d.act === 'next') { S.playing = false; S.paused = false; go(S.step + (d.act === 'next' ? 1 : -1)); }
      else if (d.act === 'reset') reset();
      else if (d.act === 'close') $('info').hidden = true;
    });
    root.addEventListener('keydown', e => {
      const tab = e.target.closest('[role=tab]');
      if (tab && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const other = tab.dataset.view === 'flow' ? 'architecture' : 'flow';
        pickView(other); root.querySelector(`[data-view="${other}"]`).focus();
        return;
      }
      const g = e.target.closest('.fc-node');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); info(g.dataset.id); }
    });
    addEventListener('resize', () => render());
    addEventListener('scroll', fit, { passive: true });
    addEventListener('hashchange', () => { if (location.hash.startsWith(HASH)) showView(viewFromHash()); });

    build();
    render();
    showView(viewFromHash());
    return { stop: halt };
  }

  function layersHtml(L) {
    const tag = name => L.tags[name] || { color: 'var(--grid)', ink: 'var(--ink-soft)' };
    return `<p class="fc-intro">${esc(L.intro)}</p>
      <div class="ed-mono fc-tags">${Object.entries(L.tags).map(([name, c]) => `<span><i style="background:${c.color}"></i>${esc(name)}</span>`).join('')}</div>
      <div class="fc-planes">${L.planes.map((p, i) => `<section class="ed-card ed-rise fc-plane" style="animation-delay:${i * 60}ms">
        <div><div class="ed-label">${esc(L.planeWord)} ${i + 1}</div><h2 class="ed-display">${esc(p.title)}</h2><p>${esc(p.blurb)}</p></div>
        <ul>${p.parts.map(x => `<li class="ed-cell"><div class="fc-parthead"><b>${esc(x.name)}</b><span class="ed-mono" style="color:${tag(x.tag).ink}">${esc(x.tag)}</span></div><p>${esc(x.note)}</p></li>`).join('')}</ul>
      </section>`).join('')}</div>
      ${L.footer ? `<div class="ed-card fc-footer">${esc(L.footer)}</div>` : ''}`;
  }

  function checks(F) {
    const runs = new Set(F.runs.map(r => r.id));
    const badRuns = F.useCases.flatMap(u => u.runs).filter(r => !runs.has(r));
    const badSteps = F.runs.flatMap(r => r.steps.filter(s => !F.nodes[s.at] || !TONE[s.tone] || !s.decision).map(s => `${r.id}:${s.at}`));
    const edges = ['main', 'exit', 'trace'].flatMap(t => F.edges[t] || []);
    const badEdges = edges.filter(([a, b]) => !F.nodes[a] || !F.nodes[b]).map(([a, b]) => `${a}>${b}`);
    const nSteps = F.runs.reduce((n, r) => n + r.steps.length, 0);
    const parts = F.layers ? F.layers.planes.flatMap(p => p.parts) : [];
    const badTags = parts.filter(x => !F.layers.tags[x.tag]).map(x => x.name);
    return [
      ...(F.layers ? [{ name: 'Layers: every part has a known tag', ok: !badTags.length, detail: badTags.join(', ') || `${F.layers.planes.length} planes, ${parts.length} parts` }] : []),
      { name: 'Flow: every step is a box with a decision and a known tone', ok: !badSteps.length, detail: badSteps.join(', ') || `${nSteps} steps in ${runs.size} runs` },
      { name: 'Flow: every line joins two boxes', ok: !badEdges.length, detail: badEdges.join(', ') || `${Object.keys(F.nodes).length} boxes, ${edges.length} lines` },
      { name: 'Flow: every use case names an existing run', ok: !badRuns.length, detail: badRuns.join(', ') || `${F.useCases.length} use cases` },
    ];
  }

  window.FlowChart = { mount, checks };
})();
