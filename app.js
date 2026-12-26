/* =========================================================
   neon heart site — app
   بوابة كود + شاشة تحميل القلب بيتكوّن + خلفية نيون حيّة
   ========================================================= */
(function () {
  'use strict';

  var CODE = '1110';
  var MIN_MS = 7200;          // مدة تكوين القلب: هادية ومتئنة (٧ ثواني تقريباً)
  var HARD_CAP_MS = 11000;    // لو حصل أي عطل في الشبكة منقفلش على المستخدم
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MIN_MS_R = 1800;        // نسخة أسرع لو الجهاز طالب تقليل الحركة
  // التاريخ الأساسي بيتقرا من content.json (since)؛ ده احتياطي بس لو الملف مش موجود
  var SINCE_DEFAULT = '2025-10-11T00:00:00';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 1) شكل القلب ---------- */
  function chaikin(pts, iters) {
    for (var k = 0; k < iters; k++) {
      var out = [];
      for (var i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      pts = out;
    }
    return pts;
  }

  function heartPathData(pad, centered) {
    pad = pad == null ? 9 : pad;
    var raw = [], n = 160, i, t, x, y;
    for (i = 0; i <= n; i++) {
      t = i / n * Math.PI * 2;
      x = 16 * Math.pow(Math.sin(t), 3);
      y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      raw.push([x, -y]);
    }
    raw = chaikin(raw, 2);
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    raw.forEach(function (p) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    });
    var s = Math.min((100 - pad * 2) / (maxX - minX), (100 - pad * 2) / (maxY - minY));
    var ox = centered ? -(maxX - minX) * s / 2 : (100 - (maxX - minX) * s) / 2;
    var oy = centered ? -(maxY - minY) * s / 2 : (100 - (maxY - minY) * s) / 2;
    var d = '';
    raw.forEach(function (p, k) {
      d += (k ? 'L' : 'M') + (ox + (p[0] - minX) * s).toFixed(2) + ' ' + (oy + (p[1] - minY) * s).toFixed(2);
    });
    return d + 'Z';
  }

  // مضلّع القلب (نفس التحويل) لاختبار النقط اللي جوّاه
  function heartPolygon(pad) {
    var pts = [], n = 120, i, t, x, y, raw = [];
    for (i = 0; i <= n; i++) {
      t = i / n * Math.PI * 2;
      x = 16 * Math.pow(Math.sin(t), 3);
      y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      raw.push([x, -y]);
    }
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    raw.forEach(function (p) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    });
    var s = Math.min((100 - pad * 2) / (maxX - minX), (100 - pad * 2) / (maxY - minY));
    var ox = (100 - (maxX - minX) * s) / 2, oy = (100 - (maxY - minY) * s) / 2;
    raw.forEach(function (p) { pts.push([ox + (p[0] - minX) * s, oy + (p[1] - minY) * s]); });
    return pts;
  }

  function insidePoly(x, y, poly) {
    var inside = false, i, j, xi, yi, xj, yj;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      xi = poly[i][0]; yi = poly[i][1]; xj = poly[j][0]; yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  var D = heartPathData(9);
  var SMALL = heartPathData(0, true);
  var POLY = heartPolygon(15);

  /* ---------- 2) الخلفية الحيّة ---------- */
  var cv = $('fx');
  var ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  var W = 0, H = 0, DPR = 1, bursts = [], sprites = {}, running = false, rafBg = 0;

  function tintSprite(color) {
    var s = document.createElement('canvas');
    s.width = s.height = 64;
    var c = s.getContext('2d');
    if (sprites.halo) {
      c.drawImage(sprites.halo, 0, 0, 64, 64);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = color;
      c.fillRect(0, 0, 64, 64);
    }
    return s;
  }

  function resize() {
    if (!ctx) return;
    DPR = 1;
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.max(1, Math.round(W * DPR));
    cv.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function drawBg() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (!bursts.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = bursts.length - 1; i >= 0; i--) {
      var b = bursts[i];
      b.x += b.vx; b.y += b.vy; b.vx *= 0.965; b.vy = b.vy * 0.965 + 0.012; b.life -= 0.014;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      var spr = sprites[b.c] || sprites.m;
      if (!spr) continue;
      var size = b.r * 10 * b.life;
      ctx.globalAlpha = Math.max(0, b.life) * 0.9;
      ctx.drawImage(spr, b.x - size / 2, b.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // الكانفس مابيرسمش غير لحظة ما بتدوس على القلب الكبير، وبعدها بيقف لوحده
  var lastBgDraw = 0;
  function tickBg(now) {
    rafBg = 0;
    now = now || 0;
    if (now - lastBgDraw < 31) {              // ٣٠ فريم/ث بالكتير
      if (bursts.length && !document.hidden) rafBg = requestAnimationFrame(tickBg);
      return;
    }
    lastBgDraw = now;
    drawBg();
    if (bursts.length && !document.hidden) {
      rafBg = requestAnimationFrame(tickBg);
    } else {
      ctx.clearRect(0, 0, W, H);
      cv.style.display = 'none';
      running = false;
    }
  }

  function startBg() {
    if (!ctx || running || !bursts.length) return;
    cv.style.display = 'block';
    running = true;
    rafBg = requestAnimationFrame(tickBg);
  }

  function burstAt(x, y, n) {
    n = n || 26;
    var cols = ['m', 'c', 'v'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 3.1;
      bursts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
        r: 0.7 + Math.random() * 1.7,
        life: 1,
        c: cols[i % 3]
      });
    }
    startBg();
  }

  /* ---------- 3) شاشة التحميل ---------- */
  var loader = $('loader'), assembly = $('assembly'), weld = $('weldPath'), weldGlow = $('weldGlowPath'),
      ghost = $('ghostPath'), fillPath = $('fillPath'), coreGlow = $('coreGlow'),
      shardsG = $('shards'), bar = $('bar'), pct = $('pct'), flash = $('flash');

  var L = 0, shards = [], progress = 0, done = false;

  function clamp(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function buildAssembly() {
    if (!weld) return;
    [weld, weldGlow, ghost, fillPath].forEach(function (el) { if (el) el.setAttribute('d', D); });
    L = weld.getTotalLength();
    weld.style.strokeDasharray = L + ' ' + L;
    weld.style.strokeDashoffset = L;

    // نقط جوّه شكل القلب، من تحت لفوق
    var pts = [], step = 11.5, gx, gy, px, py;
    for (gy = 6; gy <= 96; gy += step) {
      for (gx = 4; gx <= 96; gx += step) {
        px = gx + (Math.random() - 0.5) * 3.4;
        py = gy + (Math.random() - 0.5) * 3.4;
        if (insidePoly(px, py, POLY)) pts.push([px, py]);
      }
    }
    pts.sort(function (a, b) { return b[1] - a[1]; });
    if (pts.length > 32) pts = pts.slice(0, 32);

    var N = pts.length, i, off, th, el;
    shardsG.textContent = '';
    shards = [];
    for (i = 0; i < N; i++) {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', SMALL);
      el.setAttribute('fill', 'url(#weldGrad)');
      el.setAttribute('stroke', 'rgba(255,255,255,.42)');
      el.setAttribute('stroke-width', '0.8');
      el.setAttribute('opacity', '0');
      shardsG.appendChild(el);

      off = 70 + Math.random() * 150;
      th = Math.random() * Math.PI * 2;
      shards.push({
        el: el,
        x: pts[i][0],
        y: pts[i][1],
        ox: Math.cos(th) * off,
        oy: Math.sin(th) * off,
        rot: (Math.random() * 2 - 1) * 90,
        sc: 0.062 + Math.random() * 0.016,
        t0: 0.01 + 0.70 * (i / N),
        t1: 0.01 + 0.70 * (i / N) + 0.11
      });
    }
  }

  var lastOff = -1, lastPct = -1;

  function setProgress(p) {
    p = clamp(p);
    var i, s, raw, e, x, y, rot, sc, op;
    for (i = 0; i < shards.length; i++) {
      s = shards[i];
      if (s.locked) continue;              // القلب اللي استقر مش بنعيد حسابه كل فريم
      raw = (p - s.t0) / (s.t1 - s.t0);
      if (raw <= 0) continue;              // لسه ما بدأش وهو مخفي أصلاً
      e = easeOut(clamp(raw));
      if (e >= 0.999) {
        s.locked = true;
        s.el.setAttribute('transform', 'translate(' + s.x.toFixed(2) + ' ' + s.y.toFixed(2) + ') rotate(0) scale(' + s.sc.toFixed(4) + ')');
        s.el.setAttribute('opacity', '1');
        continue;
      }
      x = s.x + s.ox * (1 - e);
      y = s.y + s.oy * (1 - e);
      rot = s.rot * (1 - e);
      sc = s.sc * (0.5 + 0.5 * e);
      op = Math.min(1, e * 1.7);
      s.el.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') rotate(' + rot.toFixed(1) + ') scale(' + sc.toFixed(4) + ')');
      s.el.setAttribute('opacity', op.toFixed(3));
    }
    var pw = clamp((p - 0.66) / 0.28);
    if (L) {
      var off = Math.round(L * (1 - pw) * 10) / 10;
      if (off !== lastOff) { weld.style.strokeDashoffset = off.toFixed(1); lastOff = off; }
    }
    var pf = clamp((p - 0.88) / 0.12);
    fillPath.style.opacity = pf.toFixed(3);
    coreGlow.style.opacity = (0.06 + 0.62 * pf).toFixed(3);
    coreGlow.style.transform = 'translate(-50%,-50%) scale(' + (0.9 + 0.22 * pf).toFixed(3) + ')';
    var pc = Math.round(p * 100);
    if (pc !== lastPct) {
      lastPct = pc;
      if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      if (pct) pct.textContent = pc + '%';
    }
  }

  /* ---------- 4) تحميل حقيقي للأصول ---------- */
  var IMG = { bloom: 'assets/bloom.jpg', noise: 'assets/noise.png', halo: 'assets/halo.png', streak: 'assets/streak.jpg' };
  var ASSETS = window.__ASSETS || [];
  var loaded = 0;
  var totalBytes = ASSETS.reduce(function (a, b) { return a + (b.s || 0); }, 0) || 1;
  var decoded = 0, toDecode = 3;

  function decodeImage(src) {
    return new Promise(function (res) {
      var im = new Image();
      function done() { decoded++; res(); }
      im.onload = function () { (im.decode ? im.decode() : Promise.resolve()).then(done, done); };
      im.onerror = done;
      im.src = src;
    });
  }

  function fetchOne(a) {
    return fetch(a.u, { credentials: 'same-origin' }).then(function (res) {
      if (!res.ok) throw new Error('http ' + res.status);
      if (!res.body || !res.body.getReader) {
        return res.arrayBuffer().then(function (b) { loaded += b.byteLength; });
      }
      var reader = res.body.getReader();
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return;
          loaded += (r.value ? r.value.length : 0);
          return pump();
        });
      }
      return pump();
    }).catch(function () {
      loaded += a.s || 0; // مانقفلش الموقع بسبب ملف واحد
    });
  }

  function applyBackgrounds() {
    var bloom = document.querySelector('.bg__bloom');
    var noise = document.querySelector('.bg__noise');
    var streak = document.querySelector('.bg__streak');
    if (bloom) bloom.style.backgroundImage = 'url(' + IMG.bloom + ')';
    if (noise) noise.style.backgroundImage = 'url(' + IMG.noise + ')';
    if (streak) streak.style.backgroundImage = 'url(' + IMG.streak + ')';
  }

  function loadContent() {
    if (window.__CONTENT) { applyContent(window.__CONTENT); return Promise.resolve(); }
    return fetch('content.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(applyContent)
      .catch(function () {});
  }

  var contentDone = false;

  // كاروسيل صور الرسالة: صورة واحدة كبيرة، أسهم + نقط + سحب طبيعي + دوسة للتكبير
  function arNum(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }

  var quietTimer = 0;
  function quietBg(ms) {
    var b = document.body;
    if (!b) return;
    b.classList.add('bg-quiet');
    if (quietTimer) clearTimeout(quietTimer);
    quietTimer = setTimeout(function () { b.classList.remove('bg-quiet'); quietTimer = 0; }, ms || 560);
  }

  function buildCarousel(gal, urls) {
    gal.textContent = '';
    var many = urls.length > 1;
    var vp = document.createElement('div');
    vp.className = 'car__viewport';
    var track = document.createElement('div');
    track.className = 'car__track';
    var dots = document.createElement('div');
    dots.className = 'car__dots';
    var idx = 0, prev, next, count, hint, slides = [];

    function fit() {
      var sl = slides[idx];
      var im = sl && sl.querySelector('img');
      if (!im || !im.naturalWidth) return;
      var sw = sl.clientWidth;
      if (sw < 40) return;
      var r = im.naturalWidth / im.naturalHeight;
      if (r > 1.6) r = 1.6;
      if (r < 0.62) r = 0.62;
      var h = Math.round(sw / r) + 'px';
      if (vp.style.height !== h) {
        vp.style.height = h;
        if (typeof placeNext === 'function') placeNext();
      }
    }
    function paint() {
      for (var d = 0; d < dots.children.length; d++) dots.children[d].className = d === idx ? 'on' : '';
      if (prev) prev.disabled = idx === 0;
      if (next) next.disabled = idx === urls.length - 1;
      if (count) count.textContent = arNum(idx + 1) + '/' + arNum(urls.length);
      if (hint && idx > 0) hint.classList.add('is-gone');
      fit();
    }
    function go(n) {
      idx = Math.max(0, Math.min(urls.length - 1, n));
      quietBg(560);
      paint();
      var target = slides[idx] ? slides[idx].offsetLeft : 0;
      if (vp.scrollTo) { try { vp.scrollTo({ left: target, behavior: 'smooth' }); } catch (e) { vp.scrollLeft = target; } }
      else vp.scrollLeft = target;
    }

    for (var i = 0; i < urls.length; i++) {
      (function (i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'car__slide';
        b.setAttribute('aria-label', 'تكبير الصورة ' + (i + 1) + ' من ' + urls.length);
        var im = document.createElement('img');
        im.src = urls[i];
        im.alt = '';
        im.decoding = 'async';
        im.draggable = false;
        b.appendChild(im);
        b.addEventListener('click', function () { openLightbox(urls[i]); });
        im.addEventListener('load', function () { if (i === idx) fit(); });
        slides.push(b);
        track.appendChild(b);
        var dt = document.createElement('i');
        dt.setAttribute('role', 'button');
        dt.setAttribute('aria-label', 'الصورة ' + (i + 1));
        dt.addEventListener('click', function () { go(i); });
        dots.appendChild(dt);
      })(i);
    }

    function preDecode() {
      for (var q = 0; q < slides.length; q++) {
        var imq = slides[q].querySelector('img');
        if (imq && imq.decode) { try { imq.decode().catch(function () {}); } catch (e) {} }
      }
    }
    if (window.requestIdleCallback) { try { requestIdleCallback(preDecode, { timeout: 2500 }); } catch (e) { setTimeout(preDecode, 1200); } }
    else setTimeout(preDecode, 1200);

    next = document.createElement('button');
    next.type = 'button';
    next.className = 'car__arrow car__arrow--next';
    next.setAttribute('aria-label', 'الصورة اللي بعدها');
    next.innerHTML = '&#8249;';
    next.addEventListener('click', function () { go(idx + 1); });

    prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'car__arrow car__arrow--prev';
    prev.setAttribute('aria-label', 'الصورة اللي قبلها');
    prev.innerHTML = '&#8250;';
    prev.addEventListener('click', function () { go(idx - 1); });

    vp.addEventListener('scroll', function () {
      var best = 0, bd = 1e9;
      for (var i = 0; i < slides.length; i++) {
        var d = Math.abs(slides[i].offsetLeft - vp.scrollLeft);
        if (d < bd) { bd = d; best = i; }
      }
      if (best !== idx) { idx = best; paint(); }
    }, { passive: true });

    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { fit(); }).observe(vp); } catch (e) {}
    }

    var zoom = document.createElement('span');
    zoom.className = 'car__zoom';
    zoom.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.4"/><path d="M15.3 15.3 20.5 20.5"/></svg><span>تكبير</span>';

    count = document.createElement('span');
    count.className = 'car__count';

    hint = document.createElement('span');
    hint.className = 'car__hint';
    hint.textContent = 'اسحب لبقية الصور';

    var frame = document.createElement('div');
    frame.className = 'car__frame';
    var bar = document.createElement('div');
    bar.className = 'car__bar';
    vp.appendChild(track);
    frame.appendChild(vp);
    frame.appendChild(zoom);
    frame.appendChild(count);
    bar.appendChild(next);
    bar.appendChild(dots);
    bar.appendChild(prev);
    gal.appendChild(frame);
    gal.appendChild(bar);
    if (many) gal.appendChild(hint);
    if (!many) {
      count.style.display = 'none';
      bar.style.display = 'none';
      hint.style.display = 'none';
    }
    paint();
  }

  // صور الرسايل: image1..image5 في content.json
  function applyImages(imgs) {
    if (!imgs) return;
    for (var i = 1; i <= 5; i++) {
      var v = imgs['image' + i];
      if (!v) continue;
      var card = document.querySelector('.msg[data-slot="' + i + '"]');
      if (!card) continue;
      var media = card.querySelector('.msg__media');
      var frame = card.querySelector('.msg__frame');
      if (typeof v === 'string') {
        // صورة واحدة → بانر عريض
        var banner = card.querySelector('.msg__banner');
        var img = banner && banner.querySelector('img');
        if (!banner || !img) continue;
        img.src = v;
        card.classList.add('has-img');
        if (frame) frame.classList.add('has-img');
        if (media) banner.appendChild(media);
      } else if (v.length) {
        // كذا صورة → كاروسيل: صورة واحدة كبيرة، سحب أو أسهم
        var gal = card.querySelector('.msg__gallery');
        if (!gal) continue;
        buildCarousel(gal, v);
        card.classList.add('has-gallery');
        if (media) gal.appendChild(media);
      }
    }
  }

  function loadContent() {
    if (window.__CONTENT) { applyContent(window.__CONTENT); return Promise.resolve(); }
    return fetch('content.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(applyContent)
      .catch(function () {});
  }

  // ---------- جاليري الصور: واحدة واحدة، بهدوء، بتلاشي ناعم ----------
  function buildGallery(box, items) {
    if (!box || !items || !items.length) return;
    var idx = -1, front = 0, vh = window.innerHeight || 800;
    box.textContent = '';

    var stage = document.createElement('div');
    stage.className = 'gal__stage';
    var layers = [];
    for (var k = 0; k < 2; k++) {
      var im = document.createElement('img');
      im.className = 'gal__img';
      im.alt = '';
      im.decoding = 'async';
      im.draggable = false;
      stage.appendChild(im);
      layers.push(im);
    }

    var cap = document.createElement('p');
    cap.className = 'gal__cap';

    var bar = document.createElement('div');
    bar.className = 'gal__bar';
    var nextB = document.createElement('button');
    nextB.type = 'button';
    nextB.className = 'gal__arrow gal__arrow--next';
    nextB.setAttribute('aria-label', 'الصورة اللي بعدها');
    nextB.innerHTML = '&#8249;';
    var prevB = document.createElement('button');
    prevB.type = 'button';
    prevB.className = 'gal__arrow gal__arrow--prev';
    prevB.setAttribute('aria-label', 'الصورة اللي قبلها');
    prevB.innerHTML = '&#8250;';
    var count = document.createElement('span');
    count.className = 'gal__count';
    count.setAttribute('aria-live', 'polite');
    bar.appendChild(nextB);
    bar.appendChild(count);
    bar.appendChild(prevB);

    var dots = document.createElement('div');
    dots.className = 'gal__dots';
    for (var d = 0; d < items.length; d++) {
      var dot = document.createElement('i');
      (function (n) { dot.addEventListener('click', function () { go(n); }); })(d);
      dots.appendChild(dot);
    }

    var rail = document.createElement('div');
    rail.className = 'gal__rail';
    var railFill = document.createElement('span');
    rail.appendChild(railFill);

    box.appendChild(stage);
    box.appendChild(cap);
    box.appendChild(bar);
    box.appendChild(dots);
    box.appendChild(rail);

    // الصورة كاملة بنسبها الطبيعية: مفيش قص ولا سواد حوالينها
    var stageW = 0;
    function fitHeight() {
      var im = layers[front];
      if (!im || !im.naturalWidth) return;
      var w = stageW || stage.clientWidth;
      if (w < 40) return;
      var r = im.naturalWidth / im.naturalHeight;
      var maxH = vh * 0.60;
      var dw = w, dh = w / r;
      if (dh > maxH) { dh = maxH; dw = maxH * r; }
      dh = Math.round(dh);
      dw = Math.round(dw);
      stage.style.height = dh + 'px';
      for (var k = 0; k < layers.length; k++) {
        var L = layers[k];
        L.style.width = dw + 'px';
        L.style.height = dh + 'px';
        L.style.left = Math.round((w - dw) / 2) + 'px';
        L.style.top = '0';
      }
      if (typeof placeNext === 'function') placeNext();
    }

    function paint() {
      if (mapAPIs[0] && idx >= 0) mapLight(0, idx);
      count.textContent = arNum(idx + 1) + ' / ' + arNum(items.length);
      railFill.style.width = (((idx + 1) / items.length) * 100) + '%';
      var ds = dots.children;
      for (var n = 0; n < ds.length; n++) ds[n].className = n === idx ? 'on' : '';
      var c = items[idx] && items[idx].cap;
      cap.textContent = c || '';
      cap.classList.toggle('is-on', !!c);
      nextB.disabled = idx === items.length - 1;
      prevB.disabled = idx === 0;
    }

    var sweep = document.createElement('span');
    sweep.className = 'gal__sweep';
    stage.appendChild(sweep);

    function go(n) {
      if (n < 0 || n >= items.length || n === idx) return;
      quietBg(900);
      sweep.classList.remove('is-run');
      void sweep.offsetWidth;
      sweep.classList.add('is-run');
      var back = layers[front];
      var front2 = layers[1 - front];
      front2.src = items[n].src;
      front2.onload = function () { fitHeight(); };
      front2.classList.add('is-on');
      back.classList.remove('is-on');
      front = 1 - front;
      idx = n;
      paint();
    }

    nextB.addEventListener('click', function () { go(idx + 1); });
    prevB.addEventListener('click', function () { go(idx - 1); });

    var sx = 0, sy = 0, moved = false;
    stage.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY; moved = false;
    }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0];
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
        moved = true;
        if (dx < 0) go(idx + 1); else go(idx - 1);
      }
    }, { passive: true });

    stage.addEventListener('click', function () {
      if (moved) { moved = false; return; }
      if (items[idx]) openLightbox(items[idx].src);
    });

    if (window.ResizeObserver) {
      try {
        new ResizeObserver(function () {
          var w = stage.clientWidth;
          if (w > 40) stageW = w;
          fitHeight();
        }).observe(stage);
      } catch (e) {}
    }

    function warm() {
      for (var q = 0; q < items.length; q++) {
        var wm = new Image();
        wm.src = items[q].src;
        if (wm.decode) { try { wm.decode().catch(function () {}); } catch (e) {} }
      }
    }
    if (window.requestIdleCallback) { try { requestIdleCallback(warm, { timeout: 2200 }); } catch (e) { setTimeout(warm, 900); } }
    else setTimeout(warm, 900);

    galAPI = { go: go, index: function () { return idx; } };
    idx = 0;
    layers[0].src = items[0].src;
    layers[0].onload = function () { fitHeight(); setTimeout(fitHeight, 120); };
    layers[0].classList.add('is-on');
    paint();
    setTimeout(fitHeight, 60);
    setTimeout(fitHeight, 500);
  }


  // ---------- قسم الريكوردات: مشغّل صوت ----------
  function pauseAudio() {
    if (recAudio) { try { recAudio.pause(); } catch (e) {} }
  }

  function mmss(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.round(sec);
    var m = Math.floor(sec / 60), s2 = sec % 60;
    return m + ':' + (s2 < 10 ? '0' : '') + s2;
  }

  function buildRecords(box, items) {
    if (!box || !items || !items.length) return;
    box.textContent = '';
    var idx = 0, i, dur = 0;

    var audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.setAttribute('playsinline', '');
    audio.style.display = 'none';
    box.appendChild(audio);
    recAudio = audio;

    var frame = document.createElement('div');
    frame.className = 'rec__frame';

    var top = document.createElement('div');
    top.className = 'rec__top';

    var cover = document.createElement('div');
    cover.className = 'rec__cover';
    cover.innerHTML = '<span class="rec__coverblur" aria-hidden="true"></span><img alt="">';
    frame.appendChild(cover);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rec__btn';
    btn.setAttribute('aria-label', 'تشغيل');
    btn.innerHTML = '<span class="rec__ring" aria-hidden="true"></span>' +
      '<svg class="rec__ico rec__ico--play" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.6 6.4v11.2L19.2 12z" fill="currentColor"/></svg>' +
      '<svg class="rec__ico rec__ico--pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 6h2.5v12H8.6zM12.9 6h2.5v12h-2.5z" fill="currentColor"/></svg>';
    var meta = document.createElement('div');
    meta.className = 'rec__meta';
    meta.innerHTML = '<span class="rec__num">ريكورد <b id="recNum">١</b></span>' +
      '<span class="rec__time"><b id="recCur">0:00</b><i>/</i><span id="recDur">0:00</span></span>';
    top.appendChild(btn);
    top.appendChild(meta);
    frame.appendChild(top);

    var wave = document.createElement('div');
    wave.className = 'rec__wave';
    var fill = document.createElement('div');
    fill.className = 'rec__fill';
    var wrap = document.createElement('div');
    wrap.className = 'rec__wavewrap';
    wrap.appendChild(wave);
    wrap.appendChild(fill);
    frame.appendChild(wrap);

    var line = document.createElement('div');
    line.className = 'rec__line';
    line.innerHTML = '<span></span>';
    frame.appendChild(line);
    box.appendChild(frame);

    var list = null;
    if (items.length > 1) {
      list = document.createElement('div');
      list.className = 'rec__list';
      box.appendChild(list);
    }

    function paintWave(peaks) {
      var bars = '', bars2 = '', j;
      for (j = 0; j < peaks.length; j++) {
        bars += '<i style="height:' + peaks[j] + '%"></i>';
        bars2 += '<i style="height:' + peaks[j] + '%"></i>';
      }
      wave.innerHTML = bars;
      fill.innerHTML = bars2;
    }

    function setProgress(p) {
      if (p < 0) p = 0;
      if (p > 1) p = 1;
      fill.style.clipPath = 'inset(0 ' + ((1 - p) * 100).toFixed(2) + '% 0 0)';
      if (line.firstElementChild) line.firstElementChild.style.width = (p * 100).toFixed(2) + '%';
    }

    function load(k) {
      idx = k;
      var it = items[k] || {};
      try { audio.pause(); } catch (e) {}
      audio.src = it.src;
      try { audio.load(); } catch (e) {}
      dur = it.dur || 0;
      paintWave(it.peaks || []);
      setProgress(0);
      frame.classList.remove('is-playing');
      btn.setAttribute('aria-label', 'تشغيل');
      var dEl = frame.querySelector('#recDur');
      if (dEl) dEl.textContent = mmss(dur);
      var cEl = frame.querySelector('#recCur');
      if (cEl) cEl.textContent = '0:00';
      var nEl = frame.querySelector('#recNum');
      if (nEl) nEl.textContent = arNum(k + 1);
      var cov = it.cover || '';
      var cimg = frame.querySelector('.rec__cover img');
      var cblur = frame.querySelector('.rec__coverblur');
      if (cimg) cimg.src = cov;
      var bcv = it.coverBlur || '';
      if (cblur) cblur.style.backgroundImage = bcv ? 'url("' + bcv + '")' : 'none';
      mapLight(2, k);
      if (list) {
        var bs = list.children;
        for (var j = 0; j < bs.length; j++) bs[j].classList.toggle('is-on', j === k);
      }
    }

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      if (audio.paused) {
        var p = audio.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        audio.pause();
      }
    });

    audio.addEventListener('play', function () { frame.classList.add('is-playing'); });
    audio.addEventListener('pause', function () { frame.classList.remove('is-playing'); });
    audio.addEventListener('ended', function () {
      frame.classList.remove('is-playing');
      setProgress(0);
      var cEl = frame.querySelector('#recCur');
      if (cEl) cEl.textContent = '0:00';
    });
    audio.addEventListener('timeupdate', function () {
      var d = audio.duration && isFinite(audio.duration) ? audio.duration : dur;
      setProgress(d ? audio.currentTime / d : 0);
      var cEl = frame.querySelector('#recCur');
      if (cEl) cEl.textContent = mmss(audio.currentTime);
    });
    audio.addEventListener('loadedmetadata', function () {
      if (isFinite(audio.duration) && audio.duration > 0) {
        dur = audio.duration;
        var dEl = frame.querySelector('#recDur');
        if (dEl) dEl.textContent = mmss(dur);
      }
    });

    function seekAt(clientX) {
      var r = wave.getBoundingClientRect();
      var p = (clientX - r.left) / r.width;
      if (p < 0) p = 0;
      if (p > 1) p = 1;
      var d = audio.duration && isFinite(audio.duration) ? audio.duration : dur;
      if (d) {
        try { audio.currentTime = p * d; } catch (e) {}
        setProgress(p);
        var cEl = frame.querySelector('#recCur');
        if (cEl) cEl.textContent = mmss(p * d);
      }
    }
    var dragging = false;
    wave.addEventListener('pointerdown', function (e) {
      dragging = true;
      seekAt(e.clientX);
      if (e.preventDefault) e.preventDefault();
    });
    window.addEventListener('pointermove', function (e) { if (dragging) seekAt(e.clientX); });
    window.addEventListener('pointerup', function () { dragging = false; });
    wave.addEventListener('click', function (e) { seekAt(e.clientX); });

    if (list) {
      for (i = 0; i < items.length; i++) {
        (function (k) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'rec__chip';
          b.setAttribute('aria-label', 'ريكورد ' + (k + 1));
          var cov = items[k].cover || '';
          b.innerHTML = '<span class="rec__chipcov"><img src="' + cov + '" alt=""></span>' +
            '<span class="rec__chipmeta"><span class="rec__chipnum">' + arNum(k + 1) + '</span>' +
            '<span class="rec__chipdur">' + mmss(items[k].dur || 0) + '</span></span>';
          b.addEventListener('click', function () { if (k !== idx) load(k); });
          list.appendChild(b);
        })(i);
      }
    }

    recAPI = { load: load, index: function () { return idx; } };
    load(0);
  }

  // ---------- قسم الفيديو: مشغّل جوه إطار الموقع + اختيار بين الفيديوهات ----------
  function pauseVideo() {
    if (vidPlayer) { try { vidPlayer.pause(); } catch (e) {} }
    pauseAudio();
  }

  function buildVideos(box, items) {
    if (!box || !items || !items.length) return;
    box.textContent = '';
    var idx = 0, i;

    var frame = document.createElement('div');
    frame.className = 'vid__frame';
    var inner = document.createElement('div');
    inner.className = 'vid__inner';

    var v = document.createElement('video');
    v.className = 'vid__el';
    v.controls = true;
    v.preload = 'metadata';
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.setAttribute('controlslist', 'nodownload');
    inner.appendChild(v);

    var play = document.createElement('button');
    play.type = 'button';
    play.className = 'vid__play';
    play.setAttribute('aria-label', 'تشغيل الفيديو');
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M9.4 6.2v11.6L19.4 12z" fill="currentColor"/></svg>';
    inner.appendChild(play);

    frame.appendChild(inner);
    box.appendChild(frame);

    var list = null;
    if (items.length > 1) {
      list = document.createElement('div');
      list.className = 'vid__list';
      box.appendChild(list);
      for (i = 0; i < items.length; i++) {
        (function (k) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'vid__chip';
          b.setAttribute('aria-label', 'فيديو ' + (k + 1));
          b.innerHTML = '<img src="' + (items[k].poster || '') + '" alt="">' +
            '<span class="vid__num">' + arNum(k + 1) + '</span>';
          b.addEventListener('click', function () { if (k !== idx) load(k); });
          list.appendChild(b);
        })(i);
      }
    }

    function fitFrame() {
      var w = v.videoWidth, h = v.videoHeight;
      if (!w || !h) return;
      var r = w / h;
      if (r >= 1) {
        inner.style.aspectRatio = String(Math.min(r, 2.4));
        frame.style.width = 'min(100%,304px)';
      } else {
        inner.style.aspectRatio = '9 / 16';
        frame.style.width = 'min(100%,248px)';
      }
    }
    v.addEventListener('loadedmetadata', fitFrame);
    v.addEventListener('loadeddata', fitFrame);

    function load(k) {
      idx = k;
      var it = items[k] || {};
      try { v.pause(); } catch (e) {}
      v.poster = it.poster || '';
      v.src = it.src;
      try { v.load(); } catch (e) {}
      play.classList.remove('is-off');
      mapLight(1, k);
      if (v.readyState >= 1) fitFrame();
      if (list) {
        var bs = list.children;
        for (var j = 0; j < bs.length; j++) bs[j].classList.toggle('is-on', j === k);
      }
    }

    play.addEventListener('click', function (e) {
      e.preventDefault();
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    });
    v.addEventListener('play', function () { play.classList.add('is-off'); });
    v.addEventListener('pause', function () { if (!v.ended) play.classList.remove('is-off'); });
    v.addEventListener('ended', function () { play.classList.remove('is-off'); });

    vidPlayer = v;
    vidAPI = { load: load, index: function () { return idx; } };
    load(0);
  }

  function applyContent(data) {
    if (!data) return;
    if (data.since) setSince(data.since);
    if (contentDone) return;
    contentDone = true;
    if (data.gallery && data.gallery.length) {
      mapAPIs[0] = buildStarMap(0, data.gallery.length, function (i) { if (galAPI) galAPI.go(i); });
      buildGallery($('galBox'), data.gallery);
    }
    if (data.videos && data.videos.length) {
      mapAPIs[1] = buildStarMap(1, data.videos.length, function (i) { if (vidAPI) vidAPI.load(i); });
      buildVideos($('vidBox'), data.videos);
    }
    if (data.records && data.records.length) {
      mapAPIs[2] = buildStarMap(2, data.records.length, function (i) { if (recAPI) recAPI.load(i); });
      buildRecords($('recBox'), data.records);
    }
    mapAPIs[3] = buildStarMap(3, 1, function () { mapLight(3, 0); flashLetter(); });
    starTotals = [
      (data.gallery && data.gallery.length) || 1,
      (data.videos && data.videos.length) || 1,
      (data.records && data.records.length) || 1,
      1
    ];
    if (heartsBuilt) { for (var si = 0; si < 4; si++) paintStars(si); }
  }

  var closeBtn = $('closeBtn'), siteEl = $('site'), pickEl = $('pick'), pickField = $('pickField');
  var HEART_COLS = ['#f8487f', '#3f6dff', '#1fd6a4', '#ffb02e'];
  var HEART_DARK = ['#6d0830', '#0b1c60', '#04503c', '#7d4000'];
  var HEART_GLOW = ['#ffa2c4', '#9dbcff', '#a8ffe4', '#ffe4a8'];
  var HEART_PATH = 'M12 19.4C7.5 16.1 4.8 13.3 4.8 10a3.9 3.9 0 0 1 7.2-2.5A3.9 3.9 0 0 1 19.2 10c0 3.3-2.7 6.1-7.2 9.4z';
  var cardsCache = null, hearts = [], order = [0, 1, 2, 3], opened = {}, vidPlayer = null, recAudio = null,
      mapAPIs = [null, null, null, null], galAPI = null, vidAPI = null, recAPI = null,
      filled = [0, 0, 0, 0], starTotals = [7, 2, 2, 1],
      activeCard = -1, heartsBuilt = false, lastLit = -1, lastClosed = -1, activeHeart = -1;

  function msgCards() {
    if (!cardsCache) cardsCache = [].slice.call(document.querySelectorAll('#messages .msg'));
    return cardsCache;
  }

  function openedCount() {
    var n = 0;
    for (var i = 0; i < 4; i++) { if (opened[i]) n++; }
    return n;
  }

  var SECTION_LABELS = ['صور', 'فيديو', 'ريكوردات', 'رسالة'];

  var ICONS = [
    // صور: ركمة صور
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="7.6" y="3.2" width="13.2" height="11.2" rx="1.8"/>' +
      '<rect x="3.2" y="9.6" width="13.2" height="11.2" rx="1.8" fill="rgba(255,255,255,.16)"/>' +
      '<circle cx="7.3" cy="13.6" r="1.1"/>' +
      '<path d="M3.5 18.7l3.5-3.3 3 2.8 2.5-2.2 3.9 3.5"/>' +
    '</svg>',
    // فيديو: مثلث تشغيل رفيع
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M9.3 7.5l7.4 4.5-7.4 4.5z"/>' +
    '</svg>',
    // ريكوردات: مايك
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="9.3" y="3" width="5.4" height="10.4" rx="2.7"/>' +
      '<path d="M6.4 11.6a5.6 5.6 0 0 0 11.2 0"/>' +
      '<path d="M12 17.2v3.2M9.4 20.4h5.2"/>' +
    '</svg>',
    // رسالة
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3.2" y="5.6" width="17.6" height="12.8" rx="2.2"/>' +
      '<path d="M3.9 7.2L12 13l8.1-5.8"/>' +
    '</svg>'
  ];

  var HEART_D = 'M50 88C26 72 12 58 12 41 12 27 23 17 35 17c7 0 12 3 15 8 3-5 8-8 15-8 12 0 23 10 23 24 0 17-14 31-38 47z';
  var FACET_PTS = [[50,17],[28,21],[14,40],[22,63],[50,87],[78,63],[86,40],[72,21]];

  function facetLayer() {
    var C = [50, 44], out = '', k, a, b, a2, b2, T = [], ring = '';
    for (k = 0; k < FACET_PTS.length; k++) {
      T.push([C[0] + (FACET_PTS[k][0] - C[0]) * 0.56, C[1] + (FACET_PTS[k][1] - C[1]) * 0.56]);
    }
    for (k = 0; k < FACET_PTS.length; k++) {
      a = FACET_PTS[k]; b = FACET_PTS[(k + 1) % FACET_PTS.length];
      a2 = T[k]; b2 = T[(k + 1) % T.length];
      out += '<polygon points="' + a.join(',') + ' ' + b.join(',') + ' ' + b2.join(',') + ' ' + a2.join(',') +
        '" fill="' + (k % 2 ? '#000000' : '#ffffff') + '" opacity="' + (k % 2 ? '.27' : '.16') + '"/>';
      out += '<polygon points="' + a.join(',') + ' ' + b.join(',') + ' ' + b2.join(',') + ' ' + a2.join(',') +
        '" fill="none" stroke="rgba(255,255,255,.17)" stroke-width=".45"/>';
    }
    for (k = 0; k < T.length; k++) ring += T[k].join(',') + ' ';
    out += '<polygon points="' + ring.trim() + '" fill="#ffffff" opacity=".13"/>';
    for (k = 0; k < T.length; k++) {
      out += '<polygon points="' + C.join(',') + ' ' + T[k].join(',') + ' ' + T[(k + 1) % T.length].join(',') +
        '" fill="' + (k % 2 ? '#000000' : '#ffffff') + '" opacity="' + (k % 2 ? '.16' : '.10') + '"/>';
    }
    out += '<polygon points="' + ring.trim() + '" fill="none" stroke="rgba(255,255,255,.32)" stroke-width=".55"/>';
    return out;
  }

  // قلب جوهرة مقطوعة: قاعدة متدرجة + أوجه + لمعة + انعكاس داخلي + حزام معدني
  function heartSvg(i, col, dark, glow) {
    return '<svg class="pick__shape" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<clipPath id="hcp' + i + '"><path d="' + HEART_D + '"/></clipPath>' +
        '<radialGradient id="hg' + i + '" cx=".34" cy=".24" r=".96">' +
          '<stop offset="0" stop-color="' + glow + '"/>' +
          '<stop offset=".32" stop-color="' + col + '"/>' +
          '<stop offset=".74" stop-color="' + dark + '"/>' +
          '<stop offset="1" stop-color="#07020f"/>' +
        '</radialGradient>' +
        '<radialGradient id="hca' + i + '" cx=".5" cy=".5" r=".5">' +
          '<stop offset="0" stop-color="' + glow + '" stop-opacity=".8"/>' +
          '<stop offset="1" stop-color="' + glow + '" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<radialGradient id="hsp' + i + '" cx=".5" cy=".5" r=".5">' +
          '<stop offset="0" stop-color="#ffffff" stop-opacity=".8"/>' +
          '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="hsw' + i + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#ffffff" stop-opacity="0"/>' +
          '<stop offset=".5" stop-color="#ffffff" stop-opacity=".62"/>' +
          '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>' +
        '</linearGradient>' +
        '<linearGradient id="hm' + i + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#fffdf5"/>' +
          '<stop offset=".17" stop-color="#e8c884"/>' +
          '<stop offset=".4" stop-color="#fff9e6"/>' +
          '<stop offset=".6" stop-color="#b58f4a"/>' +
          '<stop offset=".82" stop-color="#f7e7c0"/>' +
          '<stop offset="1" stop-color="#8f6f34"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<g clip-path="url(#hcp' + i + ')">' +
        '<rect x="0" y="0" width="100" height="100" fill="url(#hg' + i + ')"/>' +
        facetLayer() +
        '<ellipse cx="50" cy="70" rx="26" ry="20" fill="#000000" opacity=".22"/>' +
        '<ellipse cx="50" cy="64" rx="15" ry="11" fill="url(#hca' + i + ')" opacity=".5"/>' +
        '<ellipse cx="34" cy="30" rx="12" ry="7.5" fill="url(#hsp' + i + ')" opacity=".9" transform="rotate(-32 34 30)"/>' +
        '<ellipse cx="36" cy="28" rx="4.4" ry="2.3" fill="#ffffff" opacity=".92" transform="rotate(-32 36 28)"/>' +
        '<path d="M20 39c2-9 8-14 15-16" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>' +
        '<path d="M50 84c13-9 22-18 27-27" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".2"/>' +
        '<path d="M33.5 24.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z" fill="#ffffff" opacity=".9"/>' +
        '<circle cx="33.5" cy="31.2" r="1.5" fill="#ffffff" opacity=".95"/>' +
        '<rect class="pick__sweep" x="-58" y="0" width="42" height="100" fill="url(#hsw' + i + ')"/>' +
      '</g>' +
      '<path d="' + HEART_D + '" fill="none" stroke="#04010a" stroke-width="4.2" stroke-linejoin="round" opacity=".95"/>' +
      '<path d="' + HEART_D + '" fill="none" stroke="url(#hm' + i + ')" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="' + HEART_D + '" fill="none" stroke="#ffffff" stroke-width=".5" stroke-linejoin="round" opacity=".42" transform="translate(50 50) scale(.955) translate(-50 -50)"/>' +
      '<path d="' + HEART_D + '" fill="none" stroke="rgba(0,0,0,.55)" stroke-width=".9" stroke-linejoin="round" transform="translate(50 50) scale(1.06) translate(-50 -50)"/>' +
    '</svg>';
  }


  /* ---------- آخر الموقع: قلب دهبي 3D بيلف + زرار ---------- */
  var spinImgs = [], spinTotal = 0, spinCv = null, spinCtx = null;
  var spinRun = false, spinT0 = 0, spinFlyT = -1, spinRaf = 0;
  var SPIN_PERIOD = 9000, SPIN_FLY = 1350, SPIN_SIZE = 320;

  function spinStart() {
    if (spinRun) return;
    spinRun = true;
    spinT0 = (window.performance && performance.now) ? performance.now() : Date.now();
    spinRaf = requestAnimationFrame(spinDraw);
  }

  function spinStop() {
    spinRun = false;
    if (spinRaf) cancelAnimationFrame(spinRaf);
    spinRaf = 0;
  }

  function spinDraw(now) {
    if (!spinRun) return;
    var p;
    if (spinFlyT >= 0) {
      var fp = (now - spinFlyT) / SPIN_FLY;
      if (fp >= 1) { spinFlyT = -1; spinT0 = now; p = 0; }
      else p = fp;
    } else {
      var el = (now - spinT0) / SPIN_PERIOD;
      p = el - Math.floor(el);
    }
    // بيلف بسرعة ثابتة في النص، ويهدى وهو مواجّه — فالقلب باين معظم الوقت
    var e = p - (0.34 / (2 * Math.PI)) * Math.sin(4 * Math.PI * p);
    var idx = Math.round(e * spinTotal) % spinTotal;
    if (idx < 0) idx += spinTotal;
    var im = spinImgs[idx];
    if (im && im.complete && im.naturalWidth && spinCtx) {
      spinCtx.clearRect(0, 0, SPIN_SIZE, SPIN_SIZE);
      spinCtx.drawImage(im, 0, 0, SPIN_SIZE, SPIN_SIZE);
    }
    spinRaf = requestAnimationFrame(spinDraw);
  }

  function initSpin() {
    spinCv = $('spinCv');
    var frames = window.__SPIN || [];
    if (!spinCv || !frames.length) return;
    spinCtx = spinCv.getContext('2d');
    spinTotal = frames.length;
    var ready = 0, started = false;
    function kick() {
      if (started) return;
      started = true;
      spinStart();
    }
    for (var i = 0; i < frames.length; i++) {
      (function (k) {
        var im = new Image();
        im.onload = im.onerror = function () { ready++; if (ready >= spinTotal) kick(); };
        im.src = frames[k];
        spinImgs[k] = im;
      })(i);
    }
    setTimeout(kick, 2500);
    // بيقف وهو برّه الشاشة، عشان البطارية
    if (window.IntersectionObserver) {
      var box = $('closing');
      if (box) {
        new IntersectionObserver(function (rows) {
          if (rows[0].isIntersecting) spinStart(); else spinStop();
        }, { rootMargin: '120px' }).observe(box);
      }
    }
  }

  // تثبيت القلب على زاوية معيّنة (للسكرين شوتس)
  window.__spinFreeze = function (deg) {
    spinStop(); spinFlyT = -1;
    if (!spinTotal || !spinCtx) return 0;
    var idx = Math.round(deg / 360 * spinTotal) % spinTotal;
    if (idx < 0) idx += spinTotal;
    var im = spinImgs[idx];
    if (im && im.complete && im.naturalWidth) {
      spinCtx.clearRect(0, 0, SPIN_SIZE, SPIN_SIZE);
      spinCtx.drawImage(im, 0, 0, SPIN_SIZE, SPIN_SIZE);
    }
    return idx;
  };

  var PUFF_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="' + HEART_D + '"/></svg>';

  function puffBurst(btn) {
    for (var i = 0; i < 11; i++) {
      (function (k) {
        var el = document.createElement('i');
        el.className = 'puff';
        el.style.setProperty('--dx', ((Math.random() * 2 - 1) * 96).toFixed(0) + 'px');
        el.style.setProperty('--dy', (-44 - Math.random() * 86).toFixed(0) + 'px');
        el.style.setProperty('--sc', (0.5 + Math.random() * 0.95).toFixed(2));
        el.style.animationDelay = (Math.random() * 0.14).toFixed(2) + 's';
        el.innerHTML = PUFF_SVG;
        btn.appendChild(el);
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1500);
      })(i);
    }
  }

  function initClosing() {
    var btn = $('closingBtn');
    initSpin();
    if (!btn) return;
    btn.addEventListener('click', function () {
      btn.classList.remove('is-tap');
      void btn.offsetWidth;
      btn.classList.add('is-tap');
      setTimeout(function () { btn.classList.remove('is-tap'); }, 1000);
      // لفة سريعة واحدة
      spinStart();
      spinFlyT = (window.performance && performance.now) ? performance.now() : Date.now();
      puffBurst(btn);
    });
  }

  function buildHearts() {
    if (!pickField || heartsBuilt) return;
    heartsBuilt = true;
    for (var i = 0; i < 4; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick__heart';
      b.style.color = HEART_COLS[i];
      var nm = SECTION_LABELS[i];
      b.innerHTML =
        '<span class="pick__art">' +
          '<span class="pick__halo" aria-hidden="true"></span>' +
          heartSvg(i, HEART_COLS[i], HEART_DARK[i], HEART_GLOW[i]) +
          '<span class="pick__ico" aria-hidden="true">' + ICONS[i] + '</span>' +
          '<span class="pick__stars" aria-hidden="true"></span>' +
          '<span class="pick__count" aria-hidden="true"><b>٠</b><i>/</i><em>٧</em></span>' +
          '<span class="pick__refl" aria-hidden="true"></span>' +
        '</span>' +
        '<span class="pick__tick" aria-hidden="true">&#10003;</span>';
      b.setAttribute('aria-label', nm);
      (function (k) { b.addEventListener('click', function () { pickHeart(k); }); })(i);
      var art = b.querySelector('.pick__art');
      if (art) art.style.animationDelay = (-i * 1.4).toFixed(1) + 's';
      pickField.appendChild(b);
      hearts.push(b);
    }
    for (i = 0; i < 4; i++) paintStars(i);
    refreshPick();
  }

  // قلب واحد بس منوّر: اللي عليه الدور. اللي اتفتح بيتطفّي، والباقي يضلم.
  function refreshPick() {
    var lit = -1, i, start = lastClosed >= 0 ? lastClosed : 0;
    // الترتيب بيمشي: اللي بعد القلب اللي اتقفل، وبعدين يلف على اللي فاضل
    for (i = 0; i < 4; i++) {
      var k = (start + i) % 4;
      if (!opened[k]) { lit = k; break; }
    }
    for (i = 0; i < 4; i++) {
      var h = hearts[i];
      if (!h) continue;
      h.classList.toggle('is-done', !!opened[i]);
      h.classList.toggle('is-lit', i === lit);
    }
    if (pickEl) pickEl.classList.toggle('is-all', lit < 0);
    // القلب اللي بيولّع دلوقتي بيهبط ويستقر في مكانه
    if (lit >= 0 && lit !== lastLit && hearts[lit]) {
      lastLit = lit;
      var hl = hearts[lit];
      hl.classList.remove('is-settle');
      void hl.offsetWidth;
      hl.classList.add('is-settle');
      setTimeout(function () { hl.classList.remove('is-settle'); }, 950);
    } else if (lit < 0) {
      lastLit = -1;
    }
  }

  function showHearts() {
    if (!pickEl) return;
    buildHearts();
    refreshPick();
    pickEl.classList.add('is-on');
    if (siteEl) siteEl.classList.add('is-pick');
  }

  function hideHearts() {
    if (pickEl) pickEl.classList.remove('is-on');
    if (siteEl) siteEl.classList.remove('is-pick');
    document.body.classList.remove('in-sec');
  }

  // زرار «كلوس» بيقف تحت الرسالة المفتوحة
  function placeNext() {
    if (!closeBtn || activeCard < 0) return;
    var c = msgCards()[activeCard];
    if (!c) return;
    closeBtn.style.top = Math.round(c.offsetTop + c.offsetHeight + 16) + 'px';
  }

  // لمعة كشف الرسالة: بتشتغل أول ما قسم الرسالة يتفتح أو النجمه تتلمس
  function flashLetter() {
    var l = document.querySelector('.msg--letter .letter');
    if (!l) return;
    l.classList.remove('is-flash');
    void l.offsetWidth;
    l.classList.add('is-flash');
    clearTimeout(flashLetter.t);
    flashLetter.t = setTimeout(function () { l.classList.remove('is-flash'); }, 1500);
  }

  function openCard(ci, hi) {
    var cards = msgCards(), i, c;
    pauseVideo();
    if (!cards[ci]) return;
    for (i = 0; i < cards.length; i++) {
      c = cards[i];
      c.classList.remove('is-shown', 'is-past', 'is-out', 'is-live');
      if (i === ci) c.classList.add('is-live');
    }
    activeCard = ci;
    activeHeart = hi;
    c = cards[ci];
    void c.offsetWidth;          // إعادة تشغيل حركة الدخول من أول
    c.classList.add('is-shown');
    hideHearts();
    if (siteEl) siteEl.classList.add('is-card');
    document.body.classList.add('in-sec');   // نوقف حركة الخلفية، الفريمات للصور
    if (hi >= 0 && hearts[hi]) {
      opened[ci] = true;
      refreshPick();
    }
    if (hi === 0 && galAPI) mapLight(0, galAPI.index());
    if (hi === 1 && vidAPI) mapLight(1, vidAPI.index());
    if (hi === 2 && recAPI) mapLight(2, recAPI.index());
    if (hi === 3) { mapLight(3, 0); flashLetter(); }
    if (closeBtn) {
      closeBtn.classList.add('is-on');
      placeNext();
      setTimeout(placeNext, 420);
    }
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }



  /* ---------- خريطة النجوم: شكل نجمة كبيرة متكوّن من نجوم صغيرة ---------- */
  var STAR5 = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">' +
    '<path d="M6 .7l1.72 3.5 3.86.56-2.79 2.72.66 3.84L6 9.5l-3.45 1.82.66-3.84L.42 4.76l3.86-.56z"/></svg>';

  // نجوم متساوية المسافات على محيط نجمة خماسية — الشكل كله نجمة من نجوم
  function starVerts() {
    var cx = 50, cy = 50, R = 41, r = 16.5, verts = [], i, a, rad;
    for (i = 0; i < 10; i++) {
      a = -Math.PI / 2 + i * Math.PI / 5;
      rad = (i % 2 === 0) ? R : r;
      verts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
    }
    return verts;
  }

  function starOutline(n) {
    if (n <= 1) return [[50, 50]];
    var verts = starVerts(), i;
    var segs = [], total = 0;
    for (i = 0; i < 10; i++) {
      var p = verts[i], q = verts[(i + 1) % 10];
      var L = Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]));
      segs.push(L);
      total += L;
    }
    var pts = [], step = total / n, k, d, acc, j, t;
    for (k = 0; k < n; k++) {
      d = k * step; acc = 0; j = 0;
      while (j < 9 && acc + segs[j] < d) { acc += segs[j]; j++; }
      t = (d - acc) / segs[j];
      var p2 = verts[j], q2 = verts[(j + 1) % 10];
      pts.push([p2[0] + (q2[0] - p2[0]) * t, p2[1] + (q2[1] - p2[1]) * t]);
    }
    return pts;
  }

  function buildStarMap(slot, n, onPick) {
    var box = document.getElementById('mapBox' + (slot + 1));
    if (!box || !n) return null;
    box.textContent = '';
    box.classList.remove('is-done');
    box.classList.toggle('smap--one', n === 1);
    var stage = document.createElement('div');
    stage.className = 'smap__stage';
    var pts = starOutline(n);

    if (n > 1) {
      var verts = starVerts(), poly = '', i;
      for (i = 0; i < verts.length; i++) poly += verts[i][0].toFixed(1) + ',' + verts[i][1].toFixed(1) + ' ';
      poly += verts[0][0].toFixed(1) + ',' + verts[0][1].toFixed(1);
      stage.innerHTML = '<svg class="smap__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
        '<polygon points="' + poly.trim() + '" fill="rgba(232,200,132,.10)" stroke="rgba(232,200,132,.55)" stroke-width=".6" ' +
        'stroke-dasharray="2 2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<polygon class="smap__shine" points="' + poly.trim() + '" fill="none" stroke="#fff8dd" stroke-width="1.7" ' +
        'stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }

    var api = { nodes: [], onPick: onPick, total: n };
    for (var k = 0; k < n; k++) {
      (function (idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'smap__s';
        b.style.left = pts[idx][0].toFixed(2) + '%';
        b.style.top = pts[idx][1].toFixed(2) + '%';
        b.setAttribute('aria-label', 'نجمة ' + (idx + 1));
        b.innerHTML = STAR5;
        b.addEventListener('click', function () {
          if (api.onPick) api.onPick(idx);
        });
        stage.appendChild(b);
        api.nodes.push(b);
      })(k);
    }
    box.appendChild(stage);

    api.light = function (i, silent) {
      var b = api.nodes[i];
      if (!b) return;
      var was = b.classList.contains('is-on');
      b.classList.add('is-on');
      if (!was && !silent) {
        b.classList.remove('is-pop');
        void b.offsetWidth;
        b.classList.add('is-pop');
      }
    };
    api.count = function () {
      var c = 0;
      for (var i = 0; i < api.nodes.length; i++) if (api.nodes[i].classList.contains('is-on')) c++;
      return c;
    };
    api.sync = function () {
      filled[slot] = api.count();
      paintStars(slot);
      box.classList.toggle('is-done', filled[slot] >= api.total);
    };
    return api;
  }

  function mapLight(slot, i) {
    var m = mapAPIs[slot];
    if (!m) return;
    if (!opened[slot]) return;   // النجمة بتنوّر لما القسم يتفتح
    m.light(i);
    m.sync();
  }

  /* ---------- نجوم القلب: عدّاد تقدّم ---------- */
  var SPARK = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">' +
    '<path d="M6 .8C6.7 4 8 5.3 11.2 6 8 6.7 6.7 8 6 11.2 5.3 8 4 6.7 .8 6 4 5.3 5.3 4 6 .8Z"/></svg>';

  var STAR_LAYOUT = {
    1: [[50, 28]],
    2: [[39, 32], [61, 32]],
    3: [[50, 26], [33, 44], [67, 44]],
    4: [[40, 28], [60, 28], [33, 47], [67, 47]],
    5: [[50, 24], [31, 39], [69, 39], [38, 56], [62, 56]],
    6: [[44, 24], [56, 24], [30, 38], [70, 38], [38, 56], [62, 56]],
    7: [[50, 22], [34, 28], [66, 28], [27, 43], [73, 43], [38, 57], [62, 57]],
    8: [[44, 21], [56, 21], [30, 31], [70, 31], [26, 45], [74, 45], [39, 58], [61, 58]],
    9: [[44, 20], [56, 20], [30, 30], [70, 30], [25, 44], [75, 44], [37, 57], [63, 57], [50, 67]]
  };

  function starPositions(n) {
    if (STAR_LAYOUT[n]) return STAR_LAYOUT[n];
    var out = [], i, a, r = 23;
    for (i = 0; i < n; i++) {
      a = -Math.PI / 2 + i * 2 * Math.PI / n;
      out.push([50 + r * Math.cos(a), 46 + r * Math.sin(a)]);
    }
    return out;
  }

  function paintStars(k) {
    var h = hearts[k];
    if (!h) return;
    var box = h.querySelector('.pick__stars');
    var total = starTotals[k] || 1;
    if (box && box.childElementCount !== total) {
      var pos = starPositions(total), html = '', i;
      for (i = 0; i < total; i++) {
        html += '<i style="left:' + pos[i][0].toFixed(1) + '%;top:' + pos[i][1].toFixed(1) + '%">' + SPARK + '</i>';
      }
      box.innerHTML = html;
    }
    var st = box ? box.children : [];
    var f = filled[k] || 0, j;
    for (j = 0; j < st.length; j++) {
      var on = j < f;
      if (on !== st[j].classList.contains('is-on')) {
        st[j].classList.toggle('is-on', on);
        if (on) {
          st[j].classList.remove('is-pop');
          void st[j].offsetWidth;
          st[j].classList.add('is-pop');
        }
      }
    }
    var cnt = h.querySelector('.pick__count');
    if (cnt) cnt.innerHTML = '<b>' + arNum(f) + '</b><i>/</i><em>' + arNum(total) + '</em>';
    h.classList.toggle('is-full', f >= total);
  }

  function pickHeart(k) {
    if (k < 0 || k >= 4) return;
    var h = hearts[k];
    if (h) {
      h.classList.add('is-win');
      setTimeout(function () { h.classList.remove('is-win'); }, 640);
    }
    setTimeout(function () { openCard(order[k], k); }, 240);
  }

  function closeCard() {
    if (activeCard < 0) return;
    pauseVideo();
    var c = msgCards()[activeCard];
    if (closeBtn) closeBtn.classList.remove('is-on');
    if (c) {
      c.classList.add('is-out');
      setTimeout(function () { c.classList.remove('is-live', 'is-shown', 'is-out'); }, 360);
    }
    lastClosed = activeHeart;
    activeCard = -1;
    if (siteEl) siteEl.classList.remove('is-card');
    setTimeout(showHearts, 200);
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) { e.preventDefault(); closeCard(); });
  }

  /* ---------- 4أ) كارت الجملة بعد الباسورد ---------- */
  var noteEl = $('note'), noteGo = $('noteGo'), noteDone = false;

  // يصغّر الخط بالتدريج لحد ما كل سطر يبقى في سطر واحد على شاشة الموبايل
  function fitNote() {
    var box = noteEl && noteEl.querySelector('.note__text');
    if (!box) return;
    var lns = box.querySelectorAll('.note__ln');
    var size = 19, guard, i, ok;
    box.style.whiteSpace = 'nowrap';
    for (guard = 0; guard < 14; guard++) {
      box.style.fontSize = size + 'px';
      ok = true;
      for (i = 0; i < lns.length; i++) {
        if (lns[i].scrollWidth > box.clientWidth + 1) { ok = false; break; }
      }
      if (ok) break;
      size -= 0.5;
      if (size <= 14.5) { box.style.fontSize = '14.5px'; break; }
    }
    if (!ok) box.style.whiteSpace = 'normal';
  }

  function showNote() {
    if (!noteEl) { runLoader(); return; }
    noteEl.classList.add('is-on');
    requestAnimationFrame(fitNote);
    setTimeout(fitNote, 60);
    if (noteGo) setTimeout(function () { noteGo.classList.add('is-on'); }, 2350);
  }
  window.addEventListener('resize', function () { if (noteEl && noteEl.classList.contains('is-on')) setTimeout(fitNote, 120); });

  function closeNote() {
    if (noteDone) return;
    noteDone = true;
    if (!noteEl) { runLoader(); return; }
    noteEl.classList.add('is-out');
    setTimeout(function () {
      noteEl.classList.remove('is-on', 'is-out');
      runLoader();
    }, 520);
  }

  if (noteGo) {
    noteGo.addEventListener('click', function (e) { e.preventDefault(); closeNote(); });
  }

  function runLoader() {
    loader.classList.add('is-on');
    var dur = reduce ? MIN_MS_R : MIN_MS;
    var t0 = performance.now();
    var jobs = ASSETS.map(fetchOne);
    jobs.push(decodeImage(IMG.bloom));
    jobs.push(decodeImage(IMG.noise));
    jobs.push(decodeImage(IMG.streak));
    jobs.push(document.fonts && document.fonts.ready ? document.fonts.ready.catch(function () {}) : Promise.resolve());
    jobs.push(loadContent());

    var raf = 0, started = false, lastSet = 0;
    function frame() {
      if (window.__neon && window.__neon.freeze) { raf = requestAnimationFrame(frame); return; }
      var elapsed = performance.now() - t0;
      var timeP = easeInOut(clamp(elapsed / dur));
      var bytesP = ASSETS.length ? clamp(loaded / totalBytes) : 1;
      var realP = 0.5 * bytesP + 0.5 * (decoded / toDecode);
      var target = Math.min(realP, timeP);
      if (elapsed > HARD_CAP_MS) target = 1;
      // تحديث القلوب ٣٠ مرة في التانية بدل ٦٠ — نفس الشكل بالظبط، نص الشغل
      if (target > progress && elapsed - lastSet > 33) {
        progress = target; lastSet = elapsed; setProgress(progress);
      }
      if (progress >= 0.9999) { finish(); return; }
      raf = requestAnimationFrame(frame);
    }
    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      setProgress(1);
      applyBackgrounds();
      assembly.classList.add('is-beat');
      if (flash) flash.classList.add('is-go');
      if (navigator.vibrate) { try { navigator.vibrate([12, 40, 26]); } catch (e) {} }
      setTimeout(function () {
        loader.classList.add('is-off');
        var site = $('site');
        site.classList.add('is-in');
        site.setAttribute('aria-hidden', 'false');
        showHearts();
        setTimeout(function () { loader.style.display = 'none'; }, 700);
      }, reduce ? 350 : 1020);
    }
    Promise.all(jobs).then(function () {
      // ضمن إن الحلقة شغالة حتى لو الأصول خلصت بسرعة
      if (!started) { started = true; raf = requestAnimationFrame(frame); }
    });
    started = true;
    raf = requestAnimationFrame(frame);
  }

  /* ---------- 5) بوابة الكود ---------- */
  var gate = $('gate'), form = $('gateForm'), input = $('code'),
      row = $('codeRow'), errEl = $('gateErr'), slots = [].slice.call(document.querySelectorAll('.slot')),
      busy = false, errTimer = 0;

  function paint() {
    var v = input.value;
    slots.forEach(function (s, i) {
      s.textContent = v[i] || '';
      s.classList.toggle('is-filled', !!v[i]);
      s.classList.toggle('is-active', i === v.length);
    });
  }

  function clearState() {
    slots.forEach(function (s) { s.classList.remove('is-bad', 'is-good'); });
    errEl.classList.remove('is-shown');
  }

  function fail() {
    row.classList.remove('is-shake');
    void row.offsetWidth;
    row.classList.add('is-shake');
    slots.forEach(function (s) { s.classList.add('is-bad'); });
    errEl.classList.add('is-shown');
    clearTimeout(errTimer);
    errTimer = setTimeout(function () {
      errEl.classList.remove('is-shown');
      slots.forEach(function (s) { s.classList.remove('is-bad'); });
    }, 2600);
    input.value = '';
    paint();
    if (navigator.vibrate) { try { navigator.vibrate(60); } catch (e) {} }
  }

  function ok() {
    busy = true;
    document.body.classList.remove('is-locked');
    slots.forEach(function (s) { s.classList.remove('is-bad'); s.classList.add('is-good'); });
    input.blur();
    try { sessionStorage.setItem('unlocked', '1'); } catch (e) {}
    setTimeout(function () {
      gate.classList.add('is-out');
      setTimeout(function () { gate.style.display = 'none'; }, 620);
      showNote();
    }, 260);
  }

  function submit() {
    if (busy) return;
    if (input.value === CODE) ok();
    else fail();
  }

  if (form) {
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  }
  if (input) {
    input.addEventListener('input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, 4);
      clearState();
      paint();
      if (input.value.length === 4) setTimeout(submit, 130);
    });
    input.addEventListener('focus', paint);
    input.addEventListener('blur', function () { setTimeout(paint, 10); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
  }
  if (row) {
    row.addEventListener('click', function () { if (input) input.focus(); });
  }

  /* ---------- 6) القلب في الموقع ---------- */
  var heroWrap = $('heroHeartWrap');
  function initHero() {
    ['heroGlow', 'heroFill', 'heroLine'].forEach(function (id) {
      var el = $(id);
      if (el) el.setAttribute('d', D);
    });
  }
  function tapHeart() {
    if (!heroWrap) return;
    heroWrap.classList.remove('is-beat');
    void heroWrap.offsetWidth;
    heroWrap.classList.add('is-beat');
    var r = heroWrap.getBoundingClientRect();
    burstAt(r.left + r.width / 2, r.top + r.height / 2, 28);
    if (navigator.vibrate) { try { navigator.vibrate(14); } catch (e) {} }
  }
  if (heroWrap) {
    heroWrap.addEventListener('click', function () { tapHeart(); });
    heroWrap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapHeart(); }
    });
  }

  /* ---------- 6ب) العدّاد من تاريخ البداية ---------- */
  var tDay = $('tDay'), tH = $('tH'), tM = $('tM'), tS = $('tS'), tSince = $('tallySince');
  var sinceMs = 0, tallyTimer = 0;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function tickTally() {
    if (!sinceMs) return;
    var ms = Date.now() - sinceMs;
    if (ms < 0) ms = 0;
    var sec = Math.floor(ms / 1000);
    var days = Math.floor(sec / 86400);
    var hh = Math.floor((sec % 86400) / 3600);
    var mm = Math.floor((sec % 3600) / 60);
    var ss = sec % 60;
    if (tDay) tDay.textContent = String(days);
    if (tH) tH.textContent = pad2(hh);
    if (tM) tM.textContent = pad2(mm);
    if (tS) tS.textContent = pad2(ss);
  }

  function setSince(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return;
    sinceMs = d.getTime();
    if (tSince) {
      try {
        tSince.textContent = 'من ' + new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
      } catch (e) {
        tSince.textContent = 'من ' + String(v).slice(0, 10);
      }
    }
    tickTally();
    if (!tallyTimer) tallyTimer = setInterval(tickTally, 1000);
  }

  /* ---------- 7) الإقلاع ---------- */
  // أداة صغيرة للفحص البصري وقت التطوير
  window.__neon = {
    freeze: false,
    set: function (v) { progress = clamp(v); setProgress(progress); },
    open: function (k) { pickHeart(k); },
    close: function () { closeCard(); },
    opened: function () { return openedCount(); },
    order: function () { return order.slice(); },
    nextOn: function () { return !!(closeBtn && closeBtn.classList.contains('is-on')); },
    pal: function (name) { document.body.classList.toggle('pal-b', name === 'b'); return document.body.className; },
    tally: function () { return { since: sinceMs, day: tDay && tDay.textContent, h: tH && tH.textContent, m: tM && tM.textContent, s: tS && tS.textContent }; },
    state: function () { return { p: progress, loaded: loaded, total: totalBytes, done: done, shown: openedCount(), active: activeCard }; }
  };

  /* ---------- 6.5) نجوم الخلفية: كانفس واحد ثابت + شوية نجوم بتلمع ---------- */
  function paintStarfield() {
    var cv = $('starfield');
    if (!cv || !cv.getContext) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth || 390, h = window.innerHeight || 844;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    var c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    var n = 190, i, x, y, r, a, g;
    for (i = 0; i < n; i++) {
      x = Math.random() * w;
      y = Math.random() * h;
      r = (i % 11 === 0) ? (1.5 + Math.random() * 1.4) : (0.5 + Math.random() * 0.9);
      a = 0.22 + Math.random() * 0.62;
      g = c.createRadialGradient(x, y, 0, x, y, r * 4.4);
      g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
      g.addColorStop(0.34, 'rgba(214,228,255,' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(150,180,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * 4.4, 0, 6.2832);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,' + Math.min(1, a + 0.28).toFixed(3) + ')';
      c.beginPath();
      c.arc(x, y, r, 0, 6.2832);
      c.fill();
    }
  }

  function buildStars() {
    paintStarfield();
    var box = $('twinkles');
    if (box) {
      box.textContent = '';
      var frag = document.createDocumentFragment(), i, el, sz;
      for (i = 0; i < 8; i++) {
        el = document.createElement('i');
        el.style.left = (4 + Math.random() * 92).toFixed(2) + '%';
        el.style.top = (3 + Math.random() * 92).toFixed(2) + '%';
        sz = 2.6 + Math.random() * 2.2;
        if (i === 3) sz = 6.4;
        el.style.width = sz.toFixed(1) + 'px';
        el.style.height = sz.toFixed(1) + 'px';
        el.style.animationDuration = (3.4 + Math.random() * 3.2).toFixed(1) + 's';
        el.style.animationDelay = (-Math.random() * 6).toFixed(1) + 's';
        frag.appendChild(el);
      }
      box.appendChild(frag);
    }
    var sh = $('shooters');
    if (sh && !sh.children.length) {
      var s1 = document.createElement('i');
      s1.className = 'shoot shoot--a';
      var s2 = document.createElement('i');
      s2.className = 'shoot shoot--b';
      sh.appendChild(s1);
      sh.appendChild(s2);
    }
    var t = 0;
    window.addEventListener('resize', function () {
      if (t) clearTimeout(t);
      t = setTimeout(paintStarfield, 260);
    });
  }

  /* ---------- 6.6) تكبير صورة ---------- */
  var LB = { el: null, img: null };
  function openLightbox(src) {
    if (!LB.el || !LB.img) return;
    LB.img.src = src;
    LB.el.hidden = false;
  }
  function closeLightbox() {
    if (!LB.el) return;
    LB.el.hidden = true;
    LB.img.removeAttribute('src');
  }
  function initLightbox() {
    LB.el = $('lightbox');
    LB.img = $('lightboxImg');
    if (!LB.el || !LB.img) return;
    LB.el.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !LB.el.hidden) closeLightbox();
    });
  }

  function boot() {
    var gh = $('gateHeart');
    if (gh) gh.setAttribute('d', D);
    buildStars();
    initLightbox();
    initClosing();
    initHero();
    // زرار «كلوس» جوه الرسايل
    var msgBox = $('messages');
    if (msgBox && closeBtn && closeBtn.parentNode !== msgBox) msgBox.appendChild(closeBtn);
    buildAssembly();
    setProgress(0);

    setSince(SINCE_DEFAULT);
    loadContent();

    applyBackgrounds();

    var halo = new Image();
    halo.onload = function () {
      sprites.halo = halo;
      sprites.m = tintSprite('#ff2ea6');
      sprites.c = tintSprite('#22e9ff');
      sprites.v = tintSprite('#e8c884');
      startBg();
    };
    halo.onerror = function () { startBg(); };
    halo.src = IMG.halo;

    resize();
    window.addEventListener('resize', function () {
      clearTimeout(window.__rz);
      window.__rz = setTimeout(function () { resize(); placeNext(); }, 180);
    });
    document.addEventListener('visibilitychange', function () {
      document.body.classList.toggle('page-hidden', document.hidden);
      if (document.hidden) {
        document.body.classList.add('is-paused');
        if (rafBg) { cancelAnimationFrame(rafBg); rafBg = 0; running = false; }
        if (tallyTimer) { clearInterval(tallyTimer); tallyTimer = 0; }
      } else {
        document.body.classList.remove('is-paused');
        tickTally();
        if (!tallyTimer) tallyTimer = setInterval(tickTally, 1000);
      }
    });

    // لو فتح الصفحة قبل كده في نفس الجلسة، يعدّي البوابة على طول
    var unlocked = false;
    try { unlocked = sessionStorage.getItem('unlocked') === '1'; } catch (e) {}
    if (unlocked) {
      gate.style.display = 'none';
      runLoader();
    } else {
      document.body.classList.add('is-locked');
      startBg();
      paint();
      setTimeout(function () { if (input) { input.focus(); paint(); } }, 650);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
