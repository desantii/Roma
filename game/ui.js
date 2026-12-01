// ROMA browser interface: setup, map, panels, modals and the turn loop.
(function () {
  const E = globalThis.ROMA_ENGINE, AI = globalThis.ROMA_AI;
  const { MAP, RULES, RES, RES_NAME, other } = E;
  const { CIVS } = RULES;
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SAVE_KEY = 'roma-save-v1', PREF_KEY = 'roma-prefs-v1';
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };

  let g = null, sel = null, tab = 'sel', busy = false, preview = null, endTurnResolve = null;
  let prefs = Object.assign({ speed: 'watch' }, store.get(PREF_KEY) || {});
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const delay = () => sleep(prefs.speed === 'fast' ? 0 : 260);

  // ---------- modals ----------
  function modal(html, wide) {
    return new Promise(resolve => {
      const root = $('modalRoot');
      const el = document.createElement('div'); el.className = 'scrim';
      el.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
      root.appendChild(el);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        el.remove(); resolve(JSON.parse(b.dataset.v));
      });
      const first = el.querySelector('[data-v]'); first && first.focus();
    });
  }
  function toast(msg) { const t = $('toast'); t.textContent = msg; clearTimeout(toast.h); toast.h = setTimeout(() => (t.textContent = ''), 3200); }
  const isHuman = pid => g && g.P(pid).human;

  const io = {
    async choose(pid, req) {
      if (!isHuman(pid)) return req.best;
      const opts = req.options.map(o => `<button type="button" data-v='${esc(JSON.stringify(o.value))}' class="${o.value === req.best ? 'rec' : ''}">${esc(o.label)}</button>`).join('');
      return modal(`<h3>${esc(g.P(pid).name)}</h3><h2>${esc(req.title)}</h2>${req.text ? `<p class="sub">${esc(req.text)}</p>` : ''}<div class="opts">${opts}</div>`);
    },
    async card(pid, deck, card, ctx) {
      const label = { gods: 'Will of the Gods', peril: 'Sea Peril', combat: 'Combat', conquest: 'Conquest' }[deck];
      if (!isHuman(pid)) { toast(`${g.P(pid).name} draws ${label}: ${card.title}`); render(); return delay(); }
      render();
      return modal(`<h3>${esc(g.P(pid).name)} draws</h3><div class="card ${deck}"><div class="deck">${label}</div><div class="title">${esc(card.title)}</div><div>${esc(card.text)}</div></div><button class="btn" type="button" data-v="1">Continue</button>`);
    },
    async event(ev) {
      if (ev.type === 'battle') {
        if (!isHuman(ev.att) && !isHuman(ev.def)) return;
        const side = (pid, x, cls) => `<div class="${cls}"><div class="row ${cls === 'side-b' ? '' : ''}" style="${cls === 'side-b' ? 'justify-content:flex-end' : ''}"><span class="swatch" style="background:${CIVS[g.P(pid).civ].color}"></span><b>${esc(g.P(pid).name)}</b></div><div class="big">${x.cp}</div><ul>${x.parts.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
        const where = ev.pos.n != null ? g.nodeName(ev.pos.n) : g.posLabel(ev.pos);
        return modal(`<h3>Battle at ${esc(where)}</h3><div class="vs">${side(ev.att, ev.A, 'side-a')}<div class="big muted">vs</div>${side(ev.def, ev.D, 'side-b')}</div><p><b>${esc(g.P(ev.attackerWon ? ev.att : ev.def).name)} wins.</b> ${ev.attackerWon ? '' : 'Defender wins ties.'} The loser draws a Combat card.</p><button class="btn" type="button" data-v="1">Continue</button>`, true);
      }
      if (ev.type === 'hero') toast(`${ev.hero.name} joins ${g.P(ev.pid).name}!`);
      if (ev.type === 'win') { render(); store.del(SAVE_KEY); }
    },
    log() { if (tab === 'log') renderPane(); },
  };

  // ---------- setup ----------
  const ORDER = ['rome', 'greece', 'gaul', 'carthage', 'egypt'];
  function civsFor(n, fourth) { return n === 3 ? ['rome', 'greece', 'gaul'] : n === 4 ? ['rome', 'greece', 'gaul', fourth] : ORDER.slice(); }
  function showSetup() {
    const saved = store.get(SAVE_KEY);
    let n = 5, fourth = 'carthage';
    let seats = ORDER.map((c, i) => ({ civ: c, human: i === 0 }));
    const draw = () => {
      const civs = civsFor(n, fourth);
      seats = seats.filter(s => civs.includes(s.civ));
      for (const c of civs) if (!seats.some(s => s.civ === c)) seats.push({ civ: c, human: false });
      const rows = seats.map((s, i) => `<div class="seat"><span class="swatch" style="background:${CIVS[s.civ].color}"></span>
        <div><b>${CIVS[s.civ].name}</b> <span class="muted">· ${i + 1}${['st', 'nd', 'rd'][i] || 'th'} to play</span></div>
        <div class="seg"><button type="button" data-a="human" data-i="${i}" class="${s.human ? 'on' : ''}">Human</button><button type="button" data-a="ai" data-i="${i}" class="${s.human ? '' : 'on'}">Computer</button></div>
        <button type="button" class="btn ghost" data-a="up" data-i="${i}" aria-label="Move ${CIVS[s.civ].name} earlier in turn order" ${i ? '' : 'disabled'}>↑</button></div>`).join('');
      box.innerHTML = `<div class="setup" style="display:flex;flex-direction:column;gap:14px">
        <h1>ROMA</h1><div class="tag">Who will dominate the Mediterranean? You decide.</div>
        ${saved ? `<button class="btn" type="button" data-a="resume">Continue saved game (turn ${saved.turn})</button>` : ''}
        <div><h3>Players</h3><div class="seg">${[3, 4, 5].map(k => `<button type="button" data-a="n" data-n="${k}" class="${n === k ? 'on' : ''}">${k} players</button>`).join('')}</div></div>
        ${n === 4 ? `<div><h3>Fourth civilization</h3><div class="seg">${['carthage', 'egypt'].map(c => `<button type="button" data-a="fourth" data-c="${c}" class="${fourth === c ? 'on' : ''}">${CIVS[c].name}</button>`).join('')}</div></div>` : ''}
        <div><h3>Civilizations and turn order</h3><div class="list">${rows}</div></div>
        <div class="row"><button type="button" class="btn ghost" data-a="shuffle">Random order</button><span class="spacer"></span><button type="button" class="btn" data-a="start">Begin the game</button></div>
        <p class="sub">The last seat in turn order starts with 1 extra Grain. Several humans can share this screen and take turns.</p></div>`;
    };
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const box = document.createElement('div'); box.className = 'modal wide'; scrim.appendChild(box); $('modalRoot').appendChild(scrim);
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, i = +b.dataset.i;
      if (a === 'n') n = +b.dataset.n;
      if (a === 'fourth') fourth = b.dataset.c;
      if (a === 'human') seats[i].human = true;
      if (a === 'ai') seats[i].human = false;
      if (a === 'up' && i > 0) [seats[i - 1], seats[i]] = [seats[i], seats[i - 1]];
      if (a === 'shuffle') for (let k = seats.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [seats[k], seats[j]] = [seats[j], seats[k]]; }
      if (a === 'resume') { scrim.remove(); g = new E.Game(null, io, saved); afterLoad(); return; }
      if (a === 'start') {
        if (!seats.some(s => s.human)) seats[0].human = true;
        scrim.remove();
        g = new E.Game({ players: seats.map(s => ({ civ: s.civ, human: s.human })), lastPickBonus: seats.length - 1 }, io);
        afterLoad(); return;
      }
      draw();
    });
    draw();
  }
  function afterLoad() {
    const me = g.s.players.find(p => p.human);
    if (me) { const cap = g.capitalOf(me.id); if (cap) { sel = { type: 'city', id: cap.id }; } }
    fit(); render(); loop();
  }

  // ---------- turn loop ----------
  async function loop() {
    while (g.s.winner == null) {
      busy = true; render();
      const p = g.cur;
      if (p.human && g.s.players.filter(x => x.human).length > 1) await modal(`<h3>Turn ${g.s.turn}</h3><h2>${esc(p.name)} to play</h2><p class="sub">Pass the device to the ${esc(CIVS[p.civ].adj)} player.</p><button class="btn" type="button" data-v="1">Begin turn</button>`);
      await g.beginTurn();
      if (g.s.winner != null) break;
      if (!p.alive) continue;
      if (p.human) {
        busy = false;
        const cap = g.capitalOf(p.id); if (cap && (!sel || sel.type !== 'city' || g.s.cities[sel.id]?.owner !== p.id)) sel = { type: 'city', id: cap.id };
        render();
        await new Promise(r => (endTurnResolve = r));
        busy = true;
      } else {
        render(); await delay();
        await AI.act(g);
        render(); await delay();
      }
      if (g.s.winner != null) break;
      await g.endTurn();
      store.set(SAVE_KEY, g.s);
    }
    busy = false; render();
    const w = g.P(g.s.winner);
    const rows = g.s.players.map(p => `<tr><td><span class="swatch" style="display:inline-block;vertical-align:middle;background:${CIVS[p.civ].color}"></span> ${esc(p.name)}</td><td class="n">${g.citiesOf(p.id).length}</td><td class="n">${g.totalUnits(p.id)}</td><td class="n">${g.score(p.id)}</td></tr>`).join('');
    const again = await modal(`<h3>Turn ${Math.min(g.s.turn, RULES.TURN_LIMIT)}</h3><h2>Ave, ${esc(w.name)}!</h2><p>${esc(g.s.winReason)}</p><table><tr><th>Nation</th><th class="n">Cities</th><th class="n">Units</th><th class="n">Points</th></tr>${rows}</table><div class="row"><button class="btn ghost" type="button" data-v="0">Look at the map</button><button class="btn" type="button" data-v="1">New game</button></div>`, true);
    if (again) { store.del(SAVE_KEY); location.reload(); }
  }
  async function act(fn) {
    if (busy) return; busy = true;
    try { await fn(); } catch (e) { toast(e.message); }
    busy = false; render();
  }

  // ---------- map view ----------
  const VB = { x: 0, y: 0, w: 3060, h: 2160 };
  function applyVB() { $('map').setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`); }
  function fit() { Object.assign(VB, { x: 0, y: 0, w: 3060, h: 2160 }); applyVB(); }
  function zoom(f, cx, cy) {
    const nw = Math.min(3060, Math.max(420, VB.w * f)), k = nw / VB.w;
    cx = cx ?? VB.x + VB.w / 2; cy = cy ?? VB.y + VB.h / 2;
    VB.x = cx - (cx - VB.x) * k; VB.y = cy - (cy - VB.y) * k; VB.w = nw; VB.h = VB.h * k; applyVB();
  }
  function svgPoint(e) { const svg = $('map'); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
  function setupPanZoom() {
    const svg = $('map'); const pts = new Map(); let drag = null, moved = false, pinch = null;
    svg.addEventListener('wheel', e => { e.preventDefault(); const p = svgPoint(e); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; return; }
      drag = { x: e.clientX, y: e.clientY, vx: VB.x, vy: VB.y }; moved = false;
    });
    svg.addEventListener('pointermove', e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const mid = svgPoint({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); zoom(pinch.d / d, mid.x, mid.y); pinch.d = d; moved = true; return; }
      if (!drag) { hover(e); return; }
      const r = svg.getBoundingClientRect(), s = Math.max(VB.w / r.width, VB.h / r.height);
      const dx = (e.clientX - drag.x) * s, dy = (e.clientY - drag.y) * s;
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) { moved = true; svg.classList.add('dragging'); try { svg.setPointerCapture(e.pointerId); } catch (_) { } }
      if (moved) { VB.x = drag.vx - dx; VB.y = drag.vy - dy; applyVB(); }
    });
    const up = e => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      svg.classList.remove('dragging');
      if (drag && !moved) click(e);
      drag = null;
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { pts.clear(); drag = null; pinch = null; });
    $('zin').onclick = () => zoom(1 / 1.4); $('zout').onclick = () => zoom(1.4); $('zfit').onclick = fit;
  }
  function targetAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
    const t = el.closest('[data-army],[data-node]'); if (!t) return null;
    return t.dataset.army ? { type: 'army', id: +t.dataset.army } : { type: 'node', id: +t.dataset.node };
  }
  function myArmySelected() { if (!sel || sel.type !== 'army') return null; const a = g.s.armies.find(x => x.id === sel.id); return a && a.owner === g.s.cur && isHuman(a.owner) && g.s.phase === 'move' ? a : null; }
  function hover(e) {
    const a = myArmySelected(); if (!a || busy) { if (preview) { preview = null; drawMap(); } return; }
    const t = targetAt(e); const n = t && t.type === 'node' ? t.id : null;
    if (n === (preview && preview.n)) return;
    preview = n != null ? { n, path: g.findPath(a, n) } : null; drawMap();
  }
  async function click(e) {
    if (!g || busy) return;
    const t = targetAt(e);
    const a = myArmySelected();
    if (t && t.type === 'node' && a && t.id !== a.pos.n) {
      if (!g.canMove(a)) { toast(a.fresh ? 'New units cannot move until next turn.' : 'Your armies are stuck in the mud.'); return; }
      const path = g.findPath(a, t.id); if (!path) { toast('No route there. Long sea routes (5+ segments) must start from your own city with a Port.'); return; }
      preview = null;
      return act(async () => { await g.order(a, t.id); if (!g.s.armies.includes(a)) sel = null; });
    }
    if (t && t.type === 'army') { sel = t; tab = 'sel'; }
    else if (t && t.type === 'node') {
      const here = g.s.armies.filter(x => x.pos.n === t.id);
      const mine = here.find(x => x.owner === g.s.cur && isHuman(x.owner));
      if (g.s.cities[t.id] && !(sel && sel.type === 'city' && sel.id === t.id && mine)) sel = { type: 'city', id: t.id };
      else if (mine) sel = { type: 'army', id: mine.id };
      else if (here.length) sel = { type: 'army', id: here[0].id };
      else sel = { type: 'site', id: t.id };
      tab = 'sel';
    } else sel = null;
    render();
  }

  function routePts(r) { const A = MAP.nodes[r.a], B = MAP.nodes[r.b]; return [[A.x, A.y], ...r.pts, [B.x, B.y]]; }
  function pointOnRoute(r, k) {
    const pts = routePts(r); const seg = []; let tot = 0;
    for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(d); tot += d; }
    let want = tot * k / r.len;
    for (let i = 0; i < seg.length; i++) { if (want <= seg[i] || i === seg.length - 1) { const t = seg[i] ? Math.min(1, want / seg[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; } want -= seg[i]; }
  }
  function partialRoute(r, fromNode, segs) {
    // polyline from fromNode covering `segs` of r.len
    const out = []; const steps = 12;
    for (let i = 0; i <= steps; i++) { const k = segs * i / steps; out.push(pointOnRoute(r, fromNode === r.a ? k : r.len - k)); }
    return out;
  }
  function posXY(pos) { if (pos.n != null) { const n = MAP.nodes[pos.n]; return [n.x, n.y]; } return pointOnRoute(MAP.routes[pos.r], pos.k); }
  function pathPoints(a, path) {
    const out = [posXY(a.pos)]; let pos = a.pos;
    for (const st of path) {
      const r = MAP.routes[st.r];
      if (pos.n != null) out.push(...partialRoute(r, pos.n, r.len).slice(1));
      else { const segs = st.to === r.a ? pos.k : r.len - pos.k; const from = st.to === r.a ? r.b : r.a; const startK = st.to === r.a ? r.len - pos.k : pos.k; for (let i = 1; i <= 8; i++) { const k = startK + segs * i / 8; out.push(pointOnRoute(r, from === r.a ? k : r.len - k)); } }
      pos = { n: st.to };
    }
    return out;
  }

  function el(tag, attrs, parent) { const e = document.createElementNS(svgNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; }
  function drawMap() {
    const svg = $('map'); svg.innerHTML = '';
    el('image', { href: 'map.jpg', x: 0, y: 0, width: 3060, height: 2160 }, svg);
    // roads built
    for (const [rid, n] of Object.entries(g.s.roads)) {
      const r = MAP.routes[rid]; if (!n) continue;
      const pts = n >= r.len ? routePts(r) : partialRoute(r, r.a, n);
      el('polyline', { points: pts.map(p => p.join(',')).join(' '), class: 'road', style: n >= r.len ? '' : 'stroke-dasharray:18 14' }, svg);
    }
    // selected army path / preview
    const sa = sel && sel.type === 'army' && g.s.armies.find(x => x.id === sel.id);
    if (sa && sa.path.length) el('polyline', { points: pathPoints(sa, sa.path).map(p => p.join(',')).join(' '), class: 'path' }, svg);
    if (sa && preview && preview.path) el('polyline', { points: pathPoints(sa, preview.path).map(p => p.join(',')).join(' '), class: 'path preview' }, svg);
    // sites and cities
    for (const n of MAP.nodes) {
      const c = g.s.cities[n.id], gEl = el('g', { 'data-node': n.id }, svg);
      if (c) {
        const col = CIVS[g.P(c.owner).civ].color, r = 22 + c.pop * 1.6;
        if (c.b.walls) el('circle', { cx: n.x, cy: n.y, r: r + 9, fill: 'none', stroke: '#2a2420', 'stroke-width': 5, 'stroke-dasharray': '7 5' }, gEl);
        el('circle', { cx: n.x, cy: n.y, r, fill: col, stroke: '#fff', 'stroke-width': 5 }, gEl);
        if (c.b.masterpiece) el('circle', { cx: n.x, cy: n.y, r: r + 4, fill: 'none', stroke: '#ffd36b', 'stroke-width': 4 }, gEl);
        const t = el('text', { x: n.x, y: n.y, class: 'pop-label' }, gEl); t.textContent = c.mil ? '⚔' : c.pop;
        if (c.capitalOf) { const s = el('text', { x: n.x, y: n.y - r - 12, class: 'pop-label', style: 'fill:#ffd36b;font-size:30px;stroke:#2a2420;stroke-width:4px;paint-order:stroke' }, gEl); s.textContent = '★'; }
      } else if (n.name) el('circle', { cx: n.x, cy: n.y, r: 10, class: 'site' }, gEl);
      else el('circle', { cx: n.x, cy: n.y, r: 8, fill: '#2c6f8f', stroke: '#fff', 'stroke-width': 3 }, gEl);
      el('circle', { cx: n.x, cy: n.y, r: 34, class: 'hit' }, gEl);
      if (sel && ((sel.type === 'city' || sel.type === 'site') && sel.id === n.id)) el('circle', { cx: n.x, cy: n.y, r: 40, class: 'sel-ring' }, gEl);
      if (preview && preview.n === n.id) el('circle', { cx: n.x, cy: n.y, r: 40, class: 'sel-ring', style: 'stroke:#fff' }, gEl);
    }
    // armies, grouped per position
    const groups = {};
    for (const a of g.s.armies) (groups[g.posKey(a.pos)] = groups[g.posKey(a.pos)] || []).push(a);
    for (const list of Object.values(groups)) {
      list.forEach((a, i) => {
        const [x0, y0] = posXY(a.pos), onCity = a.pos.n != null;
        const x = x0 + (onCity ? 34 : 0) + i * 30, y = y0 + (onCity ? 26 : 0) - i * 6;
        const col = CIVS[g.P(a.owner).civ].color;
        const gEl = el('g', { 'data-army': a.id, style: 'cursor:pointer' }, svg);
        const isSel = sel && sel.type === 'army' && sel.id === a.id;
        el('path', { d: `M${x - 20},${y - 22} h40 v20 q0,22 -20,30 q-20,-8 -20,-30 z`, fill: col, stroke: isSel ? '#ffd36b' : '#fff', 'stroke-width': isSel ? 7 : 4 }, gEl);
        const n = g.unitCount(a);
        const t = el('text', { x, y: y - 2, class: 'army-label' }, gEl); t.textContent = n ? n : '';
        if (a.u.col) { const c = el('text', { x: x + 22, y: y - 22, class: 'army-label', style: 'font-size:20px;fill:#2a2420;stroke:#fff;stroke-width:5px;paint-order:stroke' }, gEl); c.textContent = '⚑' + (a.u.col > 1 ? a.u.col : ''); }
        if (a.heroes.length) { const h = el('text', { x: x - 22, y: y - 22, class: 'army-label', style: 'font-size:22px;fill:#ffd36b;stroke:#2a2420;stroke-width:4px;paint-order:stroke' }, gEl); h.textContent = '♛'; }
      });
    }
    // labels on top
    for (const n of MAP.nodes) {
      if (!n.name) continue;
      const c = g.s.cities[n.id];
      if (!c && VB.w > 1700) continue;
      const t = el('text', { x: n.x + 30, y: n.y - 20, class: 'city-label', style: VB.w > 2400 ? 'font-size:30px' : '' }); t.textContent = n.name; svg.appendChild(t);
    }
  }

  // ---------- panels ----------
  const costHtml = (pid, item) => { const c = g.cost(pid, item); if (!c) return '—'; return ['P', 'W', 'O', 'G'].filter(k => c[k]).map(k => `<i class="${k}">${c[k]}${k}</i>`).join(' '); };
  function siloHtml(c) {
    return `<div class="silo"><div class="res"><b>${c.pop}</b><small>Population</small></div>${RES.map(k => `<div class="res ${k}"><b>${c.silo[k]}</b><small>${RES_NAME[k]}${c.dbl[k] ? ' ×2' : ''}${c.famine[k] ? ' ✕' : ''}</small></div>`).join('')}</div>`;
  }
  let allocDraft = null;
  function cityPane(c) {
    const p = g.P(c.owner), civ = CIVS[p.civ], mine = c.owner === g.s.cur && p.human && !busy;
    const n = MAP.nodes[c.id];
    const chips = [];
    if (c.capitalOf) chips.push(`<span class="chip">★ Capital of ${CIVS[c.capitalOf].name}</span>`);
    if (n.terr && n.terr !== p.civ) chips.push(`<span class="chip">${CIVS[n.terr] ? CIVS[n.terr].name : ''} territory</span>`);
    if (c.suspended) chips.push(`<span class="chip bad">Anarchy: ${c.suspended} turns</span>`);
    if (c.mil) chips.push(`<span class="chip bad">Militarized: ${c.mil} turns left</span>`);
    if (c.fresh) chips.push(`<span class="chip warn">Produces next turn</span>`);
    const block = g.growthBlockReason(c);
    chips.push(block ? `<span class="chip warn">Growth blocked: ${block}. Storage capped at ${c.pop}.</span>` : RES.every(k => c.silo[k] >= 1) ? `<span class="chip good">Ready to grow${c.pop >= 8 && !g.growthRules(c).noBigCityCost ? ' (consumes 3 extra)' : ''}</span>` : `<span class="chip">Needs a full Wine+Oil+Grain set to grow</span>`);
    const bl = [];
    if (c.b.aqueduct) bl.push(`Aqueduct${c.b.aqueduct > 1 ? ' ×2' : ''}`); if (c.b.colosseum) bl.push('Colosseum'); if (c.b.port) bl.push('Port'); if (c.b.walls) bl.push('Walls (+5 CP within 3)'); if (c.b.masterpiece) bl.push(`${CIVS[c.b.masterpiece].masterpiece} (+3 res, +3 CP within 5)`);
    let html = `<div><h3 class="row"><span class="swatch" style="background:${civ.color};border-color:var(--rule)"></span>${esc(p.name)}</h3><h2>${esc(n.name)}</h2></div>
      <div class="row">${chips.join('')}</div>${siloHtml(c)}
      <div><h3>Buildings</h3><div class="sub">${bl.length ? bl.map(esc).join(' · ') : 'None yet'}</div></div>`;
    if (!mine) return html + armiesHereHtml(c.id);
    // production
    if (g.s.phase === 'prod') html += passHtml();
    if (g.s.phase === 'move') html += `<div class="sub">Production comes after movement. Press <b>To production</b> when your armies are done.</div>${passHtml()}`;
    else if (g.canProduce(c)) {
      const amt = g.prodAmount(c);
      if (!allocDraft || allocDraft.id !== c.id) allocDraft = { id: c.id, a: g.defaultAlloc(c) };
      const a = allocDraft.a, used = RES.reduce((t, k) => t + a[k], 0);
      html += `<div><h3>Produce ${amt} resources</h3><div class="alloc">${RES.map(k => `<div class="step"><button type="button" data-do="dec" data-k="${k}" aria-label="Less ${RES_NAME[k]}">−</button><span><b>${a[k]}</b> ${k}</span><button type="button" data-do="inc" data-k="${k}" aria-label="More ${RES_NAME[k]}" ${c.famine[k] ? 'disabled' : ''}>+</button></div>`).join('')}</div>
        <div class="row" style="margin-top:8px"><span class="sub">${used}/${amt} allocated</span><span class="spacer" style="flex:1"></span><button type="button" class="btn" data-do="produce" ${used === amt ? '' : 'disabled'}>Produce</button></div></div>`;
    } else if (!c.produced && (c.suspended || c.mil || c.fresh)) html += `<div class="sub">No production this turn.</div>`;
    if (g.s.phase === 'prod' && c.produced && !c.mil) {
      const items = ['colony', 'inf', 'elite', 'aqueduct', 'colosseum', 'port', 'walls', 'road', 'masterpiece'];
      html += `<div><h3>Purchase</h3><div class="shop">${items.map(it => { const why = g.whyNot(c, it); if (why && /Not available/.test(why)) return ''; return `<button type="button" class="buy" data-do="buy" data-item="${it}" ${why ? 'disabled' : ''}><span class="nm">${esc(g.itemName(c.owner, it))}</span><span class="cost">${costHtml(c.owner, it)}${it === 'masterpiece' ? ' <span class="muted">pooled</span>' : ''}</span>${why ? `<span class="why">${esc(why)}</span>` : ''}</button>`; }).join('')}</div></div>`;
    }
    if (g.s.phase === 'prod' && !c.mil && c.pop >= 2) html += `<button type="button" class="btn ghost" data-do="militarize" title="Converts all Population to Infantry, 2 to 1">Militarize (${Math.floor(c.pop / 2)} Infantry, Population → 0)</button>`;
    if (c.mil && !g.demobilizeWhyNot(c)) html += `<button type="button" class="btn" data-do="demob">Stand down the soldiers (restore Population)</button>`;
    return html + armiesHereHtml(c.id);
  }
  // One tap: every city that hasn't produced yet produces with the suggested split, nothing is bought, the turn ends.
  function passHtml() {
    const pending = g.citiesOf(g.s.cur).filter(c => g.canProduce(c)).length;
    return `<div class="pass"><button type="button" class="btn" data-do="pass">Pass: grow cities and end turn</button><span class="sub">${pending ? `Your ${pending === 1 ? 'city produces' : pending + ' cities produce'} with the suggested split. ` : ''}Buying is optional.</span></div>`;
  }
  function armiesHereHtml(n) {
    const here = g.s.armies.filter(a => a.pos.n === n); if (!here.length) return '';
    return `<div><h3>Armies here</h3><div class="list">${here.map(armyItem).join('')}</div></div>`;
  }
  function armyItem(a) {
    const p = g.P(a.owner), civ = CIVS[p.civ];
    const parts = []; if (a.u.inf) parts.push(`${a.u.inf} Infantry`); if (a.u.elite) parts.push(`${a.u.elite} ${civ.elite.name}`); if (a.u.col) parts.push(`${a.u.col} Colonist`); a.heroes.forEach(h => parts.push(h.name));
    return `<button type="button" class="item" data-sel-army="${a.id}"><span class="swatch" style="background:${civ.color};border-color:var(--rule)"></span><span>${esc(parts.join(', '))}<br><span class="sub">${esc(g.posLabel(a.pos))}${a.dest != null ? ' → ' + esc(g.nodeName(a.dest)) : ''}</span></span><span class="muted">›</span></button>`;
  }
  let splitDraft = null;
  function armyPane(a) {
    const p = g.P(a.owner), civ = CIVS[p.civ], mine = a.owner === g.s.cur && p.human && !busy;
    const atk = g.cp([a], a.owner, 'attack', a.pos), def = g.cp([a], a.owner, 'defend', a.pos);
    let html = `<div><h3 class="row"><span class="swatch" style="background:${civ.color};border-color:var(--rule)"></span>${esc(p.name)}</h3><h2>Army at ${esc(g.posLabel(a.pos))}</h2></div>
      <table><tr><th>Unit</th><th class="n">Count</th><th class="n">CP each</th></tr>
      <tr><td>Infantry</td><td class="n">${a.u.inf}</td><td class="n">${civ.inf.cp}</td></tr>
      <tr><td>${esc(civ.elite.name)}</td><td class="n">${a.u.elite}</td><td class="n">${civ.elite.cp}</td></tr>
      ${a.u.col ? `<tr><td>Colonist</td><td class="n">${a.u.col}</td><td class="n">0</td></tr>` : ''}
      ${a.heroes.map(h => `<tr><td>♛ ${esc(h.name)}</td><td class="n">1</td><td class="n">+${h.cp}</td></tr>`).join('')}</table>
      <div class="row"><span class="chip">Attack ${atk.cp} CP</span><span class="chip">Defend ${def.cp} CP</span>${a.dest != null ? `<span class="chip">Marching to ${esc(g.nodeName(a.dest))}</span>` : ''}${a.fresh ? '<span class="chip warn">Raised this turn</span>' : ''}</div>`;
    if (!mine) return html;
    if (g.s.phase === 'move') {
      html += `<div class="sub">${!g.canMove(a) ? (a.fresh ? 'New units move next turn.' : 'Stuck in the mud.') : a.moves > 0 ? '<b>Tap a city or site on the map</b> to march there. A white line previews the route. Each turn an army moves 1 segment, or 2 on a full road, at sea for Carthage and Egypt, or for cavalry-only armies.' : 'This army has moved this turn.'}</div>`;
      const fw = g.foundWhyNot(a);
      if (a.u.col) html += fw ? `<div class="sub">Colonist: ${esc(fw)}</div>` : `<button type="button" class="btn" data-do="found">Found ${esc(g.nodeName(a.pos.n))}</button>`;
      if (a.dest != null) html += `<button type="button" class="btn ghost" data-do="halt">Cancel march orders</button>`;
    }
    const total = g.unitCount(a) + a.u.col;
    if (total > 1 && a.pos.n != null) {
      if (!splitDraft || splitDraft.id !== a.id) splitDraft = { id: a.id, inf: 0, elite: 0, col: 0 };
      const row = (k, label) => a.u[k] ? `<div class="step"><button type="button" data-do="sdec" data-k="${k}" aria-label="Fewer">−</button><span><b>${splitDraft[k]}</b> ${label}</span><button type="button" data-do="sinc" data-k="${k}" aria-label="More">+</button></div>` : '';
      html += `<div><h3>Split off a detachment</h3><div class="alloc">${row('inf', 'Inf')}${row('elite', civ.elite.name)}${row('col', 'Colonist')}</div><div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-do="split">Split</button></div></div>`;
    }
    return html;
  }
  function sitePane(n) {
    const node = MAP.nodes[n];
    if (!node.name) return `<h2>Open sea</h2><p class="sub">A junction of sea routes.</p>`;
    const terr = node.terr && CIVS[node.terr] ? CIVS[node.terr].name : 'Neutral';
    return `<div><h3>${esc(terr)} territory</h3><h2>${esc(node.name)}</h2></div><p class="sub">An empty city site. Bring a Colonist here to found a city.</p>` + armiesHereHtml(n);
  }
  function empirePane() {
    const pid = g.s.cur, p = g.cur;
    if (!p.human) return `<p class="sub">${esc(p.name)} (computer) is playing.</p>`;
    const cities = g.citiesOf(pid).sort((a, b) => b.pop - a.pop);
    const heroes = CIVS[p.civ].heroes.map(h => `<li><b>${h.name}</b> +${h.cp} CP: ${esc(h.req)} ${p.heroes.includes(h.name) ? '<span class="chip good">earned</span>' : ''}</li>`).join('');
    const mp = p.masterpiece != null ? (p.masterpiece >= 0 ? `Built in ${esc(g.nodeName(p.masterpiece))}` : 'Lost') : `Not built (pooled cost ${['P', 'W', 'O', 'G'].map(k => RULES.MASTERPIECE_COST[k] + k).join(' ')})`;
    return `<div><h3>${esc(p.name)}</h3><h2>Your empire</h2></div>
      <div class="row"><span class="chip">Prayer tokens: ${p.prayers}</span><span class="chip">Score ${g.score(pid)}</span>${p.effects.haste ? `<span class="chip good">Haste ${p.effects.haste}</span>` : ''}${p.effects.mud ? `<span class="chip bad">Mud ${p.effects.mud}</span>` : ''}${g.s.paxUntil >= g.s.turn ? '<span class="chip warn">Pax Deorum</span>' : ''}</div>
      ${passHtml()}
      ${g.s.phase === 'prod' ? `<button type="button" class="btn ghost" data-do="produceAll">Produce in all cities (suggested split)</button>` : ''}
      <div class="list">${cities.map(c => `<button type="button" class="item" data-sel-city="${c.id}"><span class="swatch" style="background:${CIVS[p.civ].color};border-color:var(--rule)"></span><span><b>${esc(g.nodeName(c.id))}</b> · Pop ${c.pop}<br><span class="sub">W${c.silo.W} O${c.silo.O} G${c.silo.G}${g.growthBlockReason(c) ? ' · ' + esc(g.growthBlockReason(c)) : ''}</span></span><span class="chip ${c.produced ? 'good' : ''}">${c.produced ? 'done' : g.canProduce(c) ? 'to produce' : 'idle'}</span></button>`).join('')}</div>
      <div><h3>Armies</h3><div class="list">${g.armiesOf(pid).map(armyItem).join('') || '<span class="sub">None</span>'}</div></div>
      <div><h3>${esc(CIVS[p.civ].masterpiece)}</h3><div class="sub">${mp}</div></div>
      <div><h3>Heroes</h3><ul class="sub" style="margin:0;padding-left:18px">${heroes}</ul></div>`;
  }
  function nationsPane() {
    const rows = g.s.players.map(p => {
      const cities = g.citiesOf(p.id), pop = cities.reduce((t, c) => t + c.pop, 0);
      const caps = cities.filter(c => c.capitalOf && c.capitalOf !== p.civ).length;
      return `<tr style="${p.alive ? '' : 'opacity:.5'}"><td><span class="swatch" style="display:inline-block;vertical-align:middle;background:${CIVS[p.civ].color};border-color:var(--rule)"></span> ${esc(p.name)}${p.human ? '' : ' <span class="muted">(cpu)</span>'}</td><td class="n">${cities.length}</td><td class="n">${pop}</td><td class="n">${g.totalUnits(p.id)}</td><td class="n">${caps}</td><td class="n">${p.prayers}</td><td class="n"><b>${g.score(p.id)}</b></td></tr>`;
    }).join('');
    return `<div><h3>Turn ${g.s.turn} of ${RULES.TURN_LIMIT}</h3><h2>The nations</h2></div>
      <div style="overflow-x:auto"><table><tr><th>Nation</th><th class="n">Cities</th><th class="n">Pop</th><th class="n">Units</th><th class="n">Capitals</th><th class="n">Prayer</th><th class="n">Score</th></tr>${rows}</table></div>
      <div><h3>Ways to win</h3><ul class="sub" style="margin:0;padding-left:18px">
        <li><b>The Long Road:</b> highest score after turn ${RULES.TURN_LIMIT}. Infantry 1, Elite and heroes 2, each city 10 plus its Population.</li>
        <li><b>Conquest:</b> hold ${g.s.players.length === 3 ? 2 : 3} enemy capitals.</li>
        <li><b>Overwhelming Force:</b> more than double every rival's units, with at least 50 units and at least 10 cities.</li>
        <li><b>Pax Mediterranea:</b> at least 15 cities and more than double every rival, or two-thirds of all cities.</li>
        <li><b>Master of Knowledge:</b> control 3 Masterpieces, including your own.</li></ul></div>
      <button type="button" class="btn ghost" data-do="newgame">Abandon and start a new game</button>`;
  }
  function logPane() {
    const pc = pid => CIVS[g.P(pid).civ].color;
    return `<div><h3>Turn ${g.s.turn}</h3><h2>Chronicle</h2></div><div class="log">${g.s.log.slice(-150).reverse().map(l => `<div><span class="t">${l.t}</span><span style="border-left:3px solid ${pc(l.p)};padding-left:6px">${esc(l.m)}</span></div>`).join('')}</div>`;
  }
  function renderPane() {
    const pane = $('pane');
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    let html = '';
    if (tab === 'sel') {
      if (sel && sel.type === 'city' && g.s.cities[sel.id]) html = cityPane(g.s.cities[sel.id]);
      else if (sel && sel.type === 'army' && g.s.armies.find(a => a.id === sel.id)) html = armyPane(g.s.armies.find(a => a.id === sel.id));
      else if (sel && (sel.type === 'site' || sel.type === 'city')) html = sitePane(sel.id);
      else html = `<h2>Nothing selected</h2><p class="sub">Tap a city to see its stores and buy units or buildings. Tap an army shield, then tap a destination to march.</p>`;
    } else if (tab === 'empire') html = empirePane();
    else if (tab === 'nations') html = nationsPane();
    else html = logPane();
    const st = pane.scrollTop; pane.innerHTML = html; pane.scrollTop = st;
  }
  function renderBar() {
    const p = g.cur, civ = CIVS[p.civ];
    $('turn').innerHTML = `Turn ${g.s.turn} / ${RULES.TURN_LIMIT}${g.s.turn % 5 === 0 ? ' <span class="risk">· Risk</span>' : ''}`;
    $('who').innerHTML = `<span class="swatch" style="background:${civ.color}"></span>${esc(p.name)}${p.human ? '' : ' <span style="font-weight:400;opacity:.7">(computer)</span>'}`;
    document.querySelectorAll('#phases span').forEach(s => s.classList.toggle('on', s.dataset.p === g.s.phase));
    const b = $('phaseBtn');
    if (g.s.winner != null) { b.textContent = 'Game over'; b.disabled = true; }
    else if (!p.human || busy) { b.textContent = p.human ? 'Resolving…' : 'Computer playing…'; b.disabled = true; }
    else if (g.s.phase === 'move') { b.textContent = 'To production →'; b.disabled = false; }
    else { b.textContent = 'End turn (grow, no buying)'; b.disabled = false; }
    $('speedBtn').textContent = prefs.speed === 'fast' ? 'Computer: fast' : 'Computer: watch';
    const hint = $('hint');
    const a = myArmySelected();
    hint.textContent = a && !busy ? (g.canMove(a) && a.moves > 0 ? 'Tap a destination to march this army.' : '') : (p.human && !busy && g.s.phase === 'move' && !sel ? 'Select an army to move it, or a city to inspect it.' : '');
  }
  function render() { if (!g) return; renderBar(); drawMap(); renderPane(); }

  // ---------- panel actions ----------
  $('pane').addEventListener('click', e => {
    const b = e.target.closest('[data-do],[data-sel-army],[data-sel-city]'); if (!b || b.disabled) return;
    if (b.dataset.selArmy) { sel = { type: 'army', id: +b.dataset.selArmy }; tab = 'sel'; render(); return; }
    if (b.dataset.selCity) { sel = { type: 'city', id: +b.dataset.selCity }; tab = 'sel'; const n = MAP.nodes[sel.id]; VB.w = Math.min(VB.w, 1500); VB.h = VB.w * 2160 / 3060; VB.x = n.x - VB.w / 2; VB.y = n.y - VB.h / 2; applyVB(); render(); return; }
    const d = b.dataset.do;
    const c = sel && sel.type === 'city' ? g.s.cities[sel.id] : null;
    const a = sel && sel.type === 'army' ? g.s.armies.find(x => x.id === sel.id) : null;
    if (d === 'inc' || d === 'dec') { const k = b.dataset.k, amt = g.prodAmount(c), used = RES.reduce((t, x) => t + allocDraft.a[x], 0); if (d === 'inc' && used < amt) allocDraft.a[k]++; if (d === 'dec' && allocDraft.a[k] > 0) allocDraft.a[k]--; renderPane(); return; }
    if (d === 'produce') return act(async () => { const r = g.produce(c, allocDraft.a); allocDraft = null; toast(r && r.grew ? `${g.nodeName(c.id)} grows to ${c.pop}.` : `${g.nodeName(c.id)} produced.`); });
    if (d === 'produceAll') return act(async () => { for (const x of g.citiesOf(g.s.cur)) if (g.canProduce(x)) g.produce(x); });
    if (d === 'pass') { if (g.s.phase === 'move') g.startProduction(); return endTurnNow(); }
    if (d === 'buy') return act(async () => { await g.buy(c, b.dataset.item); });
    if (d === 'militarize') return act(async () => { const ok = await modal(`<h2>Militarize ${esc(g.nodeName(c.id))}?</h2><p>All ${c.pop} Population become ${Math.floor(c.pop / 2)} Infantry. The city stops producing. If no Infantry return within 10 turns, the city is destroyed.</p><div class="row"><button class="btn ghost" type="button" data-v="false">Keep the city as it is</button><button class="btn" type="button" data-v="true">Militarize</button></div>`); if (ok) g.militarize(c); });
    if (d === 'demob') return act(async () => g.demobilize(c));
    if (d === 'found') return act(async () => { const n = a.pos.n; g.found(a); sel = { type: 'city', id: n }; });
    if (d === 'halt') { a.path = []; a.dest = null; render(); return; }
    if (d === 'sinc' || d === 'sdec') { const k = b.dataset.k; if (d === 'sinc' && splitDraft[k] < a.u[k]) splitDraft[k]++; if (d === 'sdec' && splitDraft[k] > 0) splitDraft[k]--; renderPane(); return; }
    if (d === 'split') return act(async () => { const nb = g.split(a, splitDraft); splitDraft = null; sel = { type: 'army', id: nb.id }; toast('Detachment formed. Tap a destination to send it.'); });
    if (d === 'newgame') return modal(`<h2>Abandon this game?</h2><p>The saved game will be deleted.</p><div class="row"><button class="btn ghost" type="button" data-v="false">Keep playing</button><button class="btn" type="button" data-v="true">Abandon</button></div>`).then(ok => { if (ok) { store.del(SAVE_KEY); location.reload(); } });
  });
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; renderPane(); });
  function endTurnNow() {
    if (busy || !g || !g.cur.human || !endTurnResolve) return;
    const pending = g.citiesOf(g.s.cur).filter(c => g.canProduce(c)).length;
    if (pending) toast(`${pending} cit${pending > 1 ? 'ies' : 'y'} produced with the suggested split.`);
    endTurnResolve(); endTurnResolve = null;
  }
  $('phaseBtn').addEventListener('click', () => {
    if (busy || !g || !g.cur.human) return;
    if (g.s.phase === 'move') { g.startProduction(); allocDraft = null; if (sel && sel.type === 'army') { const cap = g.capitalOf(g.s.cur); if (cap) sel = { type: 'city', id: cap.id }; } render(); return; }
    endTurnNow();
  });
  $('speedBtn').addEventListener('click', () => { prefs.speed = prefs.speed === 'fast' ? 'watch' : 'fast'; store.set(PREF_KEY, prefs); renderBar(); });

  setupPanZoom();
  showSetup();
})();
