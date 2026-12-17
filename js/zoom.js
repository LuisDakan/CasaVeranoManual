/* Visor de zoom para el manual: botón en la barra superior + overlay a pantalla completa.
   Soporta botones +/-, rueda, pinza (2 dedos), doble clic y arrastre. */
(function(){
  'use strict';

  var MAX = 6;          // zoom máximo
  var MIN = 1;          // zoom mínimo (ajustar a pantalla)
  var STEP = 1.5;       // factor de los botones +/-

  var srcs = [];
  Array.prototype.forEach.call(document.querySelectorAll('#book .page img'), function(img){
    srcs.push(img.getAttribute('src'));
  });
  if (!srcs.length) return;
  var total = srcs.length;

  /* ---------- estilos ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.zv{position:fixed;inset:0;z-index:200;display:none;flex-direction:column;background:#0c110c;-webkit-user-select:none;user-select:none}',
    '.zv.open{display:flex}',
    '.zv-top{flex:none;display:flex;align-items:center;justify-content:space-between;gap:.6rem;padding:calc(.6rem + env(safe-area-inset-top)) clamp(.8rem,3vw,1.4rem) .6rem;border-bottom:1px solid rgba(246,241,228,.1)}',
    '.zv-count{font-family:"Fraunces",serif;font-size:.95rem;letter-spacing:.14em;color:var(--cream-dim)}',
    '.zv-count small{font-family:"Inter",sans-serif;font-size:.7rem;letter-spacing:.16em;color:var(--muted)}',
    '.zv-tools{display:flex;align-items:center;gap:.45rem}',
    '.zv-btn{height:38px;min-width:38px;padding:0 .7rem;border-radius:999px;border:1px solid rgba(246,241,228,.18);background:rgba(246,241,228,.05);color:var(--cream);font:inherit;font-size:.85rem;cursor:pointer;display:grid;place-items:center;transition:.2s}',
    '.zv-btn:hover{background:rgba(246,241,228,.12);border-color:rgba(200,169,109,.5)}',
    '.zv-btn:disabled{opacity:.3;cursor:default}',
    '.zv-pct{min-width:3.2em;text-align:center;font-size:.78rem;letter-spacing:.06em;color:var(--muted)}',
    '.zv-stage{position:relative;flex:1;min-height:0;overflow:hidden;touch-action:none;cursor:grab}',
    '.zv-stage.zoomed{cursor:grab}',
    '.zv-stage img{position:absolute;left:50%;top:50%;margin-left:0;transform-origin:center center;will-change:transform;pointer-events:none;-webkit-user-drag:none;box-shadow:0 20px 60px -18px rgba(0,0,0,.9);background:#111}',
    '.zv-nav{position:absolute;top:50%;transform:translateY(-50%);width:46px;height:46px;border-radius:50%;border:1px solid rgba(246,241,228,.2);background:rgba(16,21,16,.6);color:var(--cream);font-size:1.5rem;line-height:1;cursor:pointer;z-index:3;transition:.2s}',
    '.zv-nav:hover{background:var(--cream);color:var(--ink)}',
    '.zv-nav:disabled{opacity:.2;cursor:default}',
    '.zv-nav.prev{left:clamp(.4rem,2vw,1.2rem)}',
    '.zv-nav.next{right:clamp(.4rem,2vw,1.2rem)}',
    '.zv-hint{position:absolute;left:0;right:0;bottom:calc(.7rem + env(safe-area-inset-bottom));text-align:center;font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;color:rgba(140,154,136,.65);pointer-events:none;transition:opacity .4s}',
    '.zv-hint.hide{opacity:0}',
    '@media (max-width:640px){.zv-hint{font-size:.6rem}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- overlay ---------- */
  var root = document.createElement('div');
  root.className = 'zv';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Visor de página');
  root.innerHTML =
    '<div class="zv-top">' +
      '<span class="zv-count"><span class="cur">01</span> <small>/ ' + total + '</small></span>' +
      '<div class="zv-tools">' +
        '<button class="zv-btn" data-act="out" aria-label="Alejar">−</button>' +
        '<span class="zv-pct">100%</span>' +
        '<button class="zv-btn" data-act="in" aria-label="Acercar">+</button>' +
        '<button class="zv-btn" data-act="fit">Ajustar</button>' +
        '<button class="zv-btn" data-act="close" aria-label="Cerrar">✕</button>' +
      '</div>' +
    '</div>' +
    '<div class="zv-stage">' +
      '<img alt="">' +
      '<button class="zv-nav prev" data-nav="-1" aria-label="Página anterior">‹</button>' +
      '<button class="zv-nav next" data-nav="1" aria-label="Página siguiente">›</button>' +
      '<div class="zv-hint"></div>' +
    '</div>';
  document.body.appendChild(root);

  var stage = root.querySelector('.zv-stage');
  var img = stage.querySelector('img');
  var curEl = root.querySelector('.zv-count .cur');
  var pctEl = root.querySelector('.zv-pct');
  var hint = root.querySelector('.zv-hint');
  var prevBtn = stage.querySelector('.prev');
  var nextBtn = stage.querySelector('.next');

  var coarse = (window.matchMedia && window.matchMedia('(pointer:coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
  hint.textContent = coarse
    ? 'Pinza o doble toque para acercar'
    : 'Rueda o doble clic para acercar';

  var idx = 0, sc = 1, tx = 0, ty = 0, baseW = 0, baseH = 0;

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

  function maxT(){
    var sw = stage.clientWidth, sh = stage.clientHeight;
    return {
      x: Math.max(0, (baseW * sc - sw) / 2),
      y: Math.max(0, (baseH * sc - sh) / 2)
    };
  }

  function apply(){
    var m = maxT();
    tx = clamp(tx, -m.x, m.x);
    ty = clamp(ty, -m.y, m.y);
    img.style.transform = 'translate(-50%,-50%) translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
    pctEl.textContent = Math.round(sc * 100) + '%';
    stage.classList.toggle('zoomed', sc > 1.01);
  }

  function fit(){
    var sw = stage.clientWidth, sh = stage.clientHeight;
    var nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh || !sw || !sh) return;
    var k = Math.min(sw / nw, sh / nh);
    baseW = Math.floor(nw * k);
    baseH = Math.floor(nh * k);
    img.style.width = baseW + 'px';
    img.style.height = baseH + 'px';
    sc = 1; tx = 0; ty = 0;
    apply();
  }

  // zoom manteniendo fijo el punto (cx, cy) relativo al centro del stage
  function zoomAt(newSc, cx, cy){
    newSc = clamp(newSc, MIN, MAX);
    if (Math.abs(newSc - sc) < 1e-4) return;
    tx = cx - (cx - tx) * (newSc / sc);
    ty = cy - (cy - ty) * (newSc / sc);
    sc = newSc;
    if (sc <= 1.001) { tx = 0; ty = 0; sc = 1; }
    apply();
  }

  function show(i){
    idx = clamp(i, 0, total - 1);
    img.src = srcs[idx];
    img.alt = 'Página ' + (idx + 1);
    curEl.textContent = String(idx + 1).padStart(2, '0');
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= total - 1;
    sc = 1; tx = 0; ty = 0;
    if (img.complete && img.naturalWidth) fit();
  }

  img.addEventListener('load', fit);

  /* ---------- abrir / cerrar ---------- */
  function open(startIdx){
    if (typeof startIdx !== 'number') {
      startIdx = (window.__manual && window.__manual.getIndex) ? window.__manual.getIndex() : 0;
    }
    root.classList.add('open');
    document.body.classList.add('zv-open');
    show(startIdx);
    setTimeout(fit, 0);
    hint.classList.remove('hide');
  }

  function close(){
    root.classList.remove('open');
    document.body.classList.remove('zv-open');
    if (window.__manual && window.__manual.goTo) window.__manual.goTo(idx);
  }

  /* ---------- botón en la barra ---------- */
  var tools = document.querySelector('.topbar .tools');
  var fsBtn = document.getElementById('fsBtn');
  if (tools) {
    var zbtn = document.createElement('button');
    zbtn.className = 'btn';
    zbtn.id = 'zoomBtn';
    zbtn.type = 'button';
    zbtn.title = 'Zoom';
    zbtn.setAttribute('aria-label', 'Abrir visor con zoom');
    zbtn.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M11 8v6M8 11h6"/></svg><span class="lbl">Zoom</span>';
    zbtn.addEventListener('click', function(){ open(); });
    if (fsBtn) tools.insertBefore(zbtn, fsBtn); else tools.appendChild(zbtn);
  }

  /* ---------- controles ---------- */
  root.addEventListener('click', function(e){
    var b = e.target.closest('[data-act],[data-nav]');
    if (!b) return;
    if (b.dataset.nav) { show(idx + parseInt(b.dataset.nav, 10)); return; }
    switch (b.dataset.act) {
      case 'in':   zoomAt(sc * STEP, 0, 0); break;
      case 'out':  zoomAt(sc / STEP, 0, 0); break;
      case 'fit':  sc = 1; tx = 0; ty = 0; apply(); break;
      case 'close': close(); break;
    }
  });

  /* ---------- rueda ---------- */
  stage.addEventListener('wheel', function(e){
    e.preventDefault();
    var r = stage.getBoundingClientRect();
    var cx = e.clientX - (r.left + r.width / 2);
    var cy = e.clientY - (r.top + r.height / 2);
    var f = Math.exp(-e.deltaY * 0.0018);
    zoomAt(sc * f, cx, cy);
  }, { passive: false });

  /* ---------- doble clic ---------- */
  stage.addEventListener('dblclick', function(e){
    var r = stage.getBoundingClientRect();
    if (sc > 1.05) { sc = 1; tx = 0; ty = 0; apply(); }
    else zoomAt(2.4, e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
  });

  /* ---------- punteros: arrastre, pinza y swipe ---------- */
  var pts = new Map();
  var drag = null, pinch = null, swipe = null;

  function dist(a, b){ return Math.hypot(a.x - b.x, a.y - b.y); }
  function mid(a, b){ return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  stage.addEventListener('pointerdown', function(e){
    if (e.target.closest('.zv-nav')) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hint.classList.add('hide');
    if (pts.size === 1) {
      drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: 0 };
      swipe = { x: e.clientX, y: e.clientY, t: Date.now() };
    } else if (pts.size === 2) {
      var p = Array.from(pts.values());
      var r = stage.getBoundingClientRect();
      var m = mid(p[0], p[1]);
      pinch = {
        d0: dist(p[0], p[1]),
        s0: sc,
        cx: m.x - (r.left + r.width / 2),
        cy: m.y - (r.top + r.height / 2),
        tx0: tx, ty0: ty
      };
      drag = null;
    }
  });

  stage.addEventListener('pointermove', function(e){
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pts.size === 2 && pinch) {
      var p = Array.from(pts.values());
      var r = stage.getBoundingClientRect();
      var m = mid(p[0], p[1]);
      var cx = m.x - (r.left + r.width / 2);
      var cy = m.y - (r.top + r.height / 2);
      var newSc = clamp(pinch.s0 * (dist(p[0], p[1]) / pinch.d0), MIN, MAX);
      // conservar el punto bajo los dedos y el paneo inicial
      var k = newSc / pinch.s0;
      sc = newSc;
      tx = cx - (pinch.cx - pinch.tx0) * k;
      ty = cy - (pinch.cy - pinch.ty0) * k;
      if (sc <= 1.001) { tx = 0; ty = 0; sc = 1; }
      apply();
      return;
    }

    if (pts.size === 1 && drag) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      if (sc > 1.01) {
        tx = drag.tx + dx;
        ty = drag.ty + dy;
        apply();
      }
    }
  });

  function endPointer(e){
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);

    if (pts.size === 0) {
      // swipe para cambiar de página cuando no hay zoom
      if (swipe && sc <= 1.01) {
        var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        if (Math.abs(dx) > 60 && Math.abs(dy) < 60 && Date.now() - swipe.t < 600) {
          show(idx + (dx < 0 ? 1 : -1));
        }
      }
      drag = null; pinch = null; swipe = null; hint.classList.remove('hide');
    } else if (pts.size === 1) {
      var p = Array.from(pts.values())[0];
      drag = { x: p.x, y: p.y, tx: tx, ty: ty, moved: 0 };
      pinch = null;
    }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  /* ---------- teclado ---------- */
  document.addEventListener('keydown', function(e){
    if (!root.classList.contains('open')) return;
    if (e.key === 'Escape') { close(); e.stopPropagation(); }
    else if (e.key === 'ArrowLeft')  { show(idx - 1); e.stopPropagation(); }
    else if (e.key === 'ArrowRight') { show(idx + 1); e.stopPropagation(); }
    else if (e.key === '+' || e.key === '=') { zoomAt(sc * STEP, 0, 0); }
    else if (e.key === '-' || e.key === '_') { zoomAt(sc / STEP, 0, 0); }
    else if (e.key === '0') { sc = 1; tx = 0; ty = 0; apply(); }
  }, true);

  window.addEventListener('resize', function(){
    if (root.classList.contains('open')) fit();
  });
})();
