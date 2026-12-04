(function () {
  var E = window.GrahaEngine;
  var ORDER = ['su', 'mo', 'ma', 'me', 'ju', 've', 'sa', 'ra', 'ke'];
  var COLOR = { su: '#f6a93b', mo: '#eef1f8', ma: '#ee5d43', me: '#62cf94', ju: '#f7d85f', ve: '#f4a9cf', sa: '#8796f6', ra: '#a4a9c2', ke: '#c49a72', la: '#e0bc78' };
  var RING = ['mo', 'me', 've', 'su', 'ma', 'ju', 'sa', 'ra'];
  var TRAIL_DAYS = { mo: 2.5, me: 40, ve: 45, su: 30, ma: 60, ju: 150, sa: 200, ra: 90, ke: 90 };
  var STATION = { me: 0.12, ve: 0.06, ma: 0.04, ju: 0.012, sa: 0.008 };
  var DAY = 86400000;
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DEVICE_TZ = 'UTC';
  try { DEVICE_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) {}

  var state = {
    mode: 'live', rate: 1, t: Date.now(), lat: 28.6139, lon: 77.209, tz: 'Asia/Kolkata', place: 'New Delhi',
    node: 'mean', chart: 'd1', hl: null, placeSet: false, custom: false, page: 'sky'
  };

  /* ---------- reference tables ---------- */
  /* Nested cells may arrive as JSON text and numbers as text, so restore their types here. */
  var LIST_FIELDS = ['own', 'gocharGood', 'aspects', 'houses', 'akshara'];
  var NUM_FIELDS = ['n', 'exalt', 'debil', 'mt', 'mtFrom', 'mtTo', 'combust', 'combustRetro', 'lat', 'lon', 'rahu', 'yama', 'gulika', 'dashaPos', 'dashaYears'];
  function cleanRow(raw) {
    var r = Object.assign({}, raw);
    LIST_FIELDS.forEach(function (k) {
      if (r[k] == null || Array.isArray(r[k])) return;
      if (typeof r[k] === 'string') { try { r[k] = JSON.parse(r[k]); } catch (e) { r[k] = []; } }
      if (!Array.isArray(r[k])) r[k] = r[k] && typeof r[k] === 'object' ? Object.values(r[k]) : [];
    });
    NUM_FIELDS.forEach(function (k) {
      if (typeof r[k] === 'string') r[k] = r[k] === '' ? null : Number(r[k]);
    });
    return r;
  }
  var refCache = { src: null, val: null };
  function REF() {
    var d = dash.data('vedic-reference');
    if (d.status !== 'ok') return null;
    if (refCache.src === d.data) return refCache.val;
    var v = { rashi: [], nakshatra: [], graha: {}, tithi: {}, yoga: [], karana: [], vara: [], city: [], ashtaka: [], place: [] };
    d.data.forEach(function (raw) {
      var r = cleanRow(raw);
      if (r.kind === 'graha') v.graha[r.id] = r;
      else if (r.kind === 'tithi') v.tithi[r.n] = r;
      else if (r.kind === 'city') v.city.push(r);
      else if (r.kind === 'ashtaka') v.ashtaka.push(r);
      else if (r.kind === 'place') v.place.push(r);
      else if (v[r.kind]) v[r.kind][r.n] = r;
    });
    refCache = { src: d.data, val: v };
    return v;
  }

  function pname(r) { return r.id === 'ra' ? 'Rahu (North Node)' : r.id === 'ke' ? 'Ketu (South Node)' : r.english; }

  /* ---------- formatting in the chosen place's time zone ---------- */
  var fmtCache = {};
  function fmt(opts) {
    var key = state.tz + JSON.stringify(opts);
    if (!fmtCache[key]) fmtCache[key] = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: state.tz }, opts));
    return fmtCache[key];
  }
  function hm(ms) { return ms == null ? '—' : fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms); }
  function dayHm(ms) { return ms == null ? '—' : fmt({ day: 'numeric', month: 'short' }).format(ms) + ', ' + hm(ms); }
  function dayYearHm(ms) { return fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(ms) + ', ' + hm(ms); }
  function parts(ms) {
    var o = {};
    fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(ms).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function zonedToUtc(str) {
    var m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(str);
    if (!m) return null;
    var want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), guess = want;
    for (var i = 0; i < 3; i++) {
      var p = parts(guess);
      var shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
      guess += want - shown;
    }
    return guess;
  }
  function dms(d) {
    var total = Math.floor(d * 3600 + 1e-6), D = Math.floor(total / 3600), M = Math.floor((total % 3600) / 60), S = total % 60;
    return D + '° ' + String(M).padStart(2, '0') + '′ ' + String(S).padStart(2, '0') + '″';
  }
  function until(ms, now) {
    var a = Math.abs(ms - now), d = Math.floor(a / DAY), h = Math.floor((a % DAY) / 3600000), m = Math.floor((a % 3600000) / 60000);
    if (d >= 60) return Math.round(d / 30.44) + ' months';
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm';
  }

  /* ---------- the live snapshot ---------- */
  var S = null, subs = [], frameSubs = [], dirty = true, lastEmit = 0, lastFrame = 0, lastReal = 0;
  var slow = { pan: null, panAt: 0, day: null, ev: null, evAt: 0, evFrom: 0, key: '' };

  function point(lon) {
    var q = lon * 27 / 360;
    return { lon: lon, sign: Math.floor(lon / 30), deg: lon % 30, nak: Math.min(26, Math.floor(q)), pada: Math.min(3, Math.floor((q % 1) * 4)) };
  }
  function compute() {
    var t = state.t, G = {};
    ORDER.forEach(function (id) {
      var p = point(E.lonAt(id, t, state.node));
      p.id = id; p.speed = E.speedAt(id, t, state.node);
      p.retro = id === 'ra' || id === 'ke' ? p.speed < 0 : p.speed < 0;
      G[id] = p;
    });
    var la = point(E.lagnaAt(t, state.lat, state.lon)); la.id = 'la';
    S = { t: t, G: G, la: la, ayan: E.ayanamsa(new Date(t)) };
    var real = performance.now(), key = state.lat + ',' + state.lon + ',' + state.node;
    var keyChanged = key !== slow.key;
    if (keyChanged) { slow.key = key; slow.day = null; slow.ev = null; }
    if (!slow.pan || dirty || real - slow.panAt > 200 || t >= slow.pan.minEnd) {
      slow.pan = E.panchang(t);
      slow.pan.minEnd = Math.min(slow.pan.tithiEnd, slow.pan.karanaEnd, slow.pan.yogaEnd, slow.pan.nakshatraEnd);
      slow.panAt = real;
    }
    if (!slow.day || t < slow.day.rise || t >= slow.day.next) {
      try { slow.day = E.solarDay(t, state.lat, state.lon); } catch (e) { slow.day = null; }
    }
    S.pan = slow.pan; S.day = slow.day;
    if (state.page === 'sky' && (!slow.ev || (slow.ev.first && t >= slow.ev.first) || (state.mode !== 'live' && (dirty || real - slow.evAt > 500)))) {
      var list = [];
      ORDER.forEach(function (id) {
        if (id === 'ke') return;
        var ing = E.nextIngress(id, t, state.node);
        if (ing) {
          var ingEnd = E.nextIngress(id, ing.at + 60000, state.node);
          list.push({ at: ing.at, id: id, type: 'sign', sign: ing.sign, end: ingEnd ? ingEnd.at : null });
        }
        var st = E.nextStation(id, t);
        if (st) {
          var stEnd = E.nextStation(id, st.at + 3600000);
          list.push({ at: st.at, id: id, type: 'station', goes: st.goes, end: stEnd ? stEnd.at : null });
        }
      });
      list.sort(function (a, b) { return a.at - b.at; });
      slow.ev = { list: list, first: list.length ? list[0].at : 0 };
      slow.evAt = real;
    }
    S.ev = slow.ev ? slow.ev.list : null;
  }
  function emit() {
    compute();
    dirty = false;
    subs.slice().forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    syncWhen();
  }
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = lastReal ? Math.min(now - lastReal, 1000) : 0;
    lastReal = now;
    if (state.mode === 'live') state.t = Date.now();
    else if (state.rate) state.t += state.rate * dt;
    var due = state.mode === 'live' ? 1000 : (state.rate ? 50 : Infinity);
    if (dirty || now - lastEmit >= due) { lastEmit = now; emit(); }
    if (now - lastFrame >= 80) {
      lastFrame = now;
      frameSubs.slice().forEach(function (fn) { try { fn(now); } catch (e) { console.error(e); } });
    }
  }
  function on(list, fn) { list.push(fn); return function () { var i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); }; }
  function ensure() { if (!S) compute(); }

  /* A drawing that repaints with each snapshot. */
  function live(name, render) {
    dash.draw(name, {
      mount: function (el) { el._sig = ''; return { off: on(subs, function () { if (!el.closest('[hidden]')) render(el); }) }; },
      update: function (el) { ensure(); render(el); },
      unmount: function (el, made) { if (made && made.off) made.off(); }
    });
  }
  function setText(el, s) { if (el.textContent !== s) el.textContent = s; }
  function textDraw(name, fn) {
    live(name, function (el) {
      var R = REF();
      setText(el, R ? fn(R) : '—');
    });
  }
  function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- header ---------- */
  textDraw('lede-place', function () { return (state.mode === 'live' ? 'this moment' : dayYearHm(S.t)) + ' in ' + state.place; });
  textDraw('lede-lagna', function (R) { return R.rashi[S.la.sign].english + ' ' + Math.floor(S.la.deg) + '°'; });
  textDraw('lede-moon', function (R) { return R.nakshatra[S.G.mo.nak].name + ', pada ' + (S.G.mo.pada + 1); });
  textDraw('lede-retro', function (R) {
    var names = ['ma', 'me', 'ju', 've', 'sa'].filter(function (id) { return S.G[id].retro; }).map(function (id) { return R.graha[id].english; });
    if (!names.length) return 'no planet is retrograde';
    var txt = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    return txt + (names.length === 1 ? ' is retrograde' : ' are retrograde');
  });
  live('clock-time', function (el) { var p = parts(S.t); setText(el, p.hour + ':' + p.minute + ':' + p.second); });
  live('clock-date', function (el) {
    setText(el, fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(S.t) + ' · ' + state.tz.replace(/_/g, ' '));
  });
  live('status', function (el) {
    var txt = state.mode === 'live' ? 'Live, updating every second' : state.rate === 0 ? 'Paused at chosen time' :
      'Time running at ' + (state.rate < 0 ? 'minus ' : '') + (Math.abs(state.rate) >= 864000 ? '10 days' : Math.abs(state.rate) >= 604800 ? '7 days' : Math.abs(state.rate) >= 86400 ? '1 day' : '1 hour') + ' per second';
    setText(el, txt);
  });
  live('ayan', function (el) { setText(el, dms(S.ayan)); });

  /* ---------- place picker ---------- */
  dash.draw('city', function (sel) {
    var R = REF();
    if (!R) { sel.replaceChildren(); return; }
    if (sel.options.length !== R.city.length + 1) {
      var groups = {}, order = [];
      R.city.forEach(function (c, i) {
        var g = c.country === 'India' ? c.state || 'India' : 'Outside India';
        if (!groups[g]) { groups[g] = []; order.push(g); }
        groups[g].push(new Option(c.country === 'India' ? c.name : c.name + ', ' + c.country, String(i)));
      });
      order.sort(function (x, y) { return x === 'Outside India' ? 1 : y === 'Outside India' ? -1 : x.localeCompare(y); });
      var kids = order.map(function (g) {
        var og = document.createElement('optgroup'); og.label = g;
        groups[g].sort(function (x, y) { return x.text.localeCompare(y.text); }).forEach(function (o) { og.appendChild(o); });
        return og;
      });
      kids.push(new Option('Custom coordinates', '__custom'));
      sel.replaceChildren.apply(sel, kids);
    }
    if (!state.placeSet) {
      state.placeSet = true;
      var pick = -1;
      R.city.forEach(function (x, i) { if (pick < 0 && x.name === 'New Delhi' && DEVICE_TZ === 'Asia/Kolkata') pick = i; });
      if (pick < 0) R.city.forEach(function (x, i) { if (pick < 0 && x.tz === DEVICE_TZ) pick = i; });
      if (pick < 0) R.city.forEach(function (x, i) { if (pick < 0 && x.name === 'New Delhi') pick = i; });
      applyCity(R.city[Math.max(0, pick)], Math.max(0, pick));
    }
    sel.value = state.custom ? '__custom' : String(state.cityIdx);
    sel.onchange = function () {
      if (sel.value === '__custom') {
        state.custom = true; state.place = 'custom coordinates'; state.tz = DEVICE_TZ;
        document.querySelectorAll('#gl-custom').forEach(function (n) { n.hidden = false; });
      } else {
        state.custom = false;
        document.querySelectorAll('#gl-custom').forEach(function (n) { n.hidden = true; });
        var i = +sel.value; if (R.city[i]) applyCity(R.city[i], i);
      }
      syncCoords(); dirty = true;
    };
  });
  function applyCity(c, i) {
    state.cityIdx = i; state.lat = c.lat; state.lon = c.lon; state.tz = c.tz; state.place = c.name;
    syncCoords(); slow.day = null; dirty = true;
  }
  function syncCoords() {
    document.querySelectorAll('#gl-lat').forEach(function (n) { n.value = state.lat; });
    document.querySelectorAll('#gl-lon').forEach(function (n) { n.value = state.lon; });
  }
  function syncWhen() {
    document.querySelectorAll('#gl-when').forEach(function (n) {
      if (document.activeElement === n) return;
      var p = parts(S.t), v = p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
      if (n.value !== v) n.value = v;
    });
  }

  /* ---------- controls ---------- */
  function press(attr, val) {
    document.querySelectorAll('[' + attr + ']').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val)); });
  }
  function setRate(val) {
    if (val === 'live') { state.mode = 'live'; state.rate = 1; state.t = Date.now(); slow.ev = null; slow.day = null; }
    else { state.mode = 'sim'; state.rate = +val; }
    press('data-rate', val);
    document.querySelectorAll('#gl-dot').forEach(function (d) { d.classList.toggle('is-live', state.mode === 'live'); });
    dirty = true;
  }
  document.querySelectorAll('[data-rate]').forEach(function (b) { b.addEventListener('click', function () { setRate(b.getAttribute('data-rate')); }); });
  document.querySelectorAll('[data-node]').forEach(function (b) {
    b.addEventListener('click', function () { state.node = b.getAttribute('data-node'); press('data-node', state.node); dirty = true; });
  });
  document.querySelectorAll('[data-chart]').forEach(function (b) {
    b.addEventListener('click', function () { state.chart = b.getAttribute('data-chart'); press('data-chart', state.chart); dirty = true; });
  });
  document.querySelectorAll('#gl-when').forEach(function (n) {
    n.addEventListener('change', function () {
      var ms = zonedToUtc(n.value);
      if (ms == null) return;
      setRate('0'); state.t = ms; slow.day = null; slow.ev = null; dirty = true;
    });
  });
  function coordChange() {
    var a = document.getElementById('gl-lat'), b = document.getElementById('gl-lon');
    if (!a || !b) return;
    var la = parseFloat(a.value), lo = parseFloat(b.value);
    if (isNaN(la) || isNaN(lo) || Math.abs(la) > 66 || Math.abs(lo) > 180) return;
    state.lat = la; state.lon = lo; slow.day = null; dirty = true;
  }
  document.querySelectorAll('#gl-lat, #gl-lon').forEach(function (n) { n.addEventListener('change', coordChange); });

  /* ---------- North Indian chart ---------- */
  var P = { A: [0, 0], B: [400, 0], C: [400, 400], D: [0, 400], T: [200, 0], Rr: [400, 200], Bm: [200, 400], L: [0, 200], p1: [100, 100], p2: [300, 100], p3: [300, 300], p4: [100, 300], O: [200, 200] };
  var HOUSES = [
    { pts: ['T', 'p2', 'O', 'p1'], c: [200, 92], n: [200, 172], cols: 2, cap: 6 },
    { pts: ['A', 'T', 'p1'], c: [100, 34], n: [100, 84], cols: 2, cap: 6 },
    { pts: ['A', 'p1', 'L'], c: [34, 100], n: [84, 100], cols: 1, cap: 5 },
    { pts: ['L', 'p1', 'O', 'p4'], c: [92, 200], n: [172, 200], cols: 2, cap: 6 },
    { pts: ['L', 'p4', 'D'], c: [34, 300], n: [84, 300], cols: 1, cap: 5 },
    { pts: ['D', 'p4', 'Bm'], c: [100, 368], n: [100, 316], cols: 2, cap: 6 },
    { pts: ['Bm', 'p4', 'O', 'p3'], c: [200, 308], n: [200, 232], cols: 2, cap: 6 },
    { pts: ['Bm', 'p3', 'C'], c: [300, 368], n: [300, 316], cols: 2, cap: 6 },
    { pts: ['C', 'p3', 'Rr'], c: [366, 300], n: [316, 300], cols: 1, cap: 5 },
    { pts: ['Rr', 'p3', 'O', 'p2'], c: [308, 200], n: [232, 200], cols: 2, cap: 6 },
    { pts: ['Rr', 'p2', 'B'], c: [366, 100], n: [316, 100], cols: 1, cap: 5 },
    { pts: ['B', 'p2', 'T'], c: [300, 34], n: [300, 84], cols: 2, cap: 6 }
  ];
  function chartData() {
    var kind = state.chart, conv = function (p) {
      if (kind === 'd9') { var l = (p.lon * 9) % 360; return { sign: Math.floor(l / 30), deg: l % 30 }; }
      return { sign: p.sign, deg: p.deg };
    };
    var start = kind === 'moon' ? S.G.mo.sign : conv(S.la).sign;
    var items = [], la = conv(S.la);
    if (kind !== 'moon') items.push({ id: 'la', sign: la.sign, deg: la.deg, retro: false });
    else items.push({ id: 'la', sign: S.la.sign, deg: S.la.deg, retro: false });
    ORDER.forEach(function (id) { var c = conv(S.G[id]); items.push({ id: id, sign: c.sign, deg: c.deg, retro: S.G[id].retro && id !== 'ra' && id !== 'ke' }); });
    return { start: start, items: items };
  }
  function chartMount(el) {
    el.replaceChildren();
    var root = svg('svg', { viewBox: '-2 -2 404 404', role: 'img', 'aria-label': 'North Indian style chart' });
    var defs = svg('defs', {});
    var grad = svg('radialGradient', { id: 'gl-h1', cx: '50%', cy: '50%', r: '60%' });
    grad.appendChild(svg('stop', { offset: '0%', 'stop-color': '#e0bc78', 'stop-opacity': '.22' }));
    grad.appendChild(svg('stop', { offset: '100%', 'stop-color': '#e0bc78', 'stop-opacity': '.04' }));
    defs.appendChild(grad); root.appendChild(defs);
    root.appendChild(svg('rect', { x: 0, y: 0, width: 400, height: 400, fill: 'rgba(12,12,34,.55)', stroke: '#e0bc78', 'stroke-width': 1.6 }));
    var cells = HOUSES.map(function (h, i) {
      var poly = svg('polygon', {
        points: h.pts.map(function (k) { return P[k].join(','); }).join(' '),
        fill: i === 0 ? 'url(#gl-h1)' : 'rgba(0,0,0,0)', stroke: 'rgba(224,188,120,.72)', 'stroke-width': 1, 'stroke-linejoin': 'round'
      });
      poly.style.cursor = 'default';
      root.appendChild(poly);
      return poly;
    });
    var nums = svg('g', { 'font-size': 11, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#a9a8c6', 'pointer-events': 'none', style: 'font-variant-numeric: tabular-nums' });
    var labels = svg('g', { 'font-size': 11.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'pointer-events': 'none', style: 'font-variant-numeric: tabular-nums; font-weight: 500' });
    root.appendChild(nums); root.appendChild(labels); el.appendChild(root);
    var tip = make('div', 'gl-tip'); tip.hidden = true; el.appendChild(tip);
    var made = { root: root, nums: nums, labels: labels, tip: tip, cells: cells, sig: '', over: -1 };
    cells.forEach(function (poly, i) {
      poly.addEventListener('pointerenter', function () { made.over = i; poly.setAttribute('fill', 'rgba(224,188,120,.16)'); paintTip(el, made); });
      poly.addEventListener('pointerleave', function () {
        if (made.over === i) made.over = -1;
        poly.setAttribute('fill', i === 0 ? 'url(#gl-h1)' : 'rgba(0,0,0,0)'); tip.hidden = true;
      });
    });
    made.off = on(subs, function () { if (!el.closest('[hidden]')) chartPaint(el, made); });
    return made;
  }
  function paintTip(el, made) {
    var R = REF(); if (!R || made.over < 0 || !S) { made.tip.hidden = true; return; }
    var d = chartData(), h = made.over, sign = (d.start + h) % 12, inside = d.items.filter(function (x) { return x.sign === sign; });
    var title = make('b', null, 'House ' + (h + 1) + ', ' + R.rashi[sign].english);
    var lines = inside.length ? inside.map(function (x) {
      var nm = x.id === 'la' ? 'Lagna' : pname(R.graha[x.id]);
      return make('div', null, nm + ' ' + dms(x.deg) + (x.retro ? ' R' : ''));
    }) : [make('div', null, 'No graha here')];
    made.tip.replaceChildren.apply(made.tip, [title].concat(lines));
    made.tip.hidden = false;
    var sc = el.clientWidth / 404, c = HOUSES[h].c, tw = made.tip.offsetWidth, th = made.tip.offsetHeight;
    made.tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, c[0] * sc - tw / 2)) + 'px';
    made.tip.style.top = Math.max(0, Math.min(el.clientHeight - th, (c[1] + 30) * sc)) + 'px';
  }
  function chartPaint(el, made) {
    var R = REF(); if (!R || !S) return;
    var d = chartData();
    var sig = d.start + '|' + d.items.map(function (x) { return x.id + x.sign + Math.floor(x.deg) + (x.retro ? 'r' : ''); }).join(',');
    if (sig === made.sig) return;
    made.sig = sig;
    made.nums.replaceChildren(); made.labels.replaceChildren();
    HOUSES.forEach(function (h, i) {
      var sign = (d.start + i) % 12;
      made.nums.appendChild(svg('text', { x: h.n[0], y: h.n[1] }, String(sign + 1)));
      var inside = d.items.filter(function (x) { return x.sign === sign; });
      var n = inside.length; if (!n) return;
      var compact = n > h.cap, cols = compact ? Math.min(3, h.cols + 1) : Math.min(h.cols, n), rows = Math.ceil(n / cols);
      var rowH = compact ? 13 : 15, colW = compact ? 24 : 48;
      inside.forEach(function (x, j) {
        var row = Math.floor(j / cols), col = j % cols, inRow = row === rows - 1 ? (n - cols * (rows - 1)) : cols;
        var px = h.c[0] + (col - (inRow - 1) / 2) * colW, py = h.c[1] + (row - (rows - 1) / 2) * rowH;
        var ab = x.id === 'la' ? 'As' : R.graha[x.id].abbr;
        var txt = compact ? ab : ab + ' ' + Math.floor(x.deg) + '°';
        var t = svg('text', { x: px, y: py, fill: COLOR[x.id] });
        t.appendChild(svg('tspan', {}, txt));
        if (x.retro) t.appendChild(svg('tspan', { fill: '#f0694a', 'font-size': 9, dx: 1.5 }, 'R'));
        made.labels.appendChild(t);
      });
    });
    if (made.over >= 0) paintTip(el, made);
  }
  dash.draw('chart', {
    mount: chartMount,
    update: function (el, made) { ensure(); made.sig = ''; chartPaint(el, made); },
    unmount: function (el, made) { if (made && made.off) made.off(); }
  });
  live('chart-note', function (el) {
    var R = REF(); if (!R) { setText(el, '—'); return; }
    var head = state.chart === 'moon' ? 'Chandra lagna: houses counted from the Moon in ' + R.rashi[S.G.mo.sign].english + '. As marks the Lagna.' :
      state.chart === 'd9' ? 'Navamsa: each rashi divided into nine parts, with the navamsa Lagna in house 1.' :
      'Rashi chart: ' + R.rashi[S.la.sign].english + ' Lagna at ' + dms(S.la.deg) + ' for ' + state.place + '.';
    setText(el, head);
  });

  /* ---------- sky wheel ---------- */
  function seeded(n) {
    var out = [], s = 91;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < n; i++) out.push({ lon: r() * 360, r: Math.sqrt(r()) * 0.76, m: 0.25 + r() * 0.75, ph: r() * 6.28, sz: 0.5 + r() * 0.8 });
    return out;
  }
  var STARS = seeded(150);
  function wheelMount(el) {
    el.replaceChildren();
    var cv = document.createElement('canvas'), tip = make('div', 'gl-tip');
    tip.hidden = true; el.appendChild(cv); el.appendChild(tip);
    var made = { cv: cv, tip: tip, pts: [], size: 0, hover: null };
    cv.addEventListener('pointermove', function (ev) {
      var b = cv.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top, best = null, dist = 22;
      made.pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y); if (d < dist) { dist = d; best = p; } });
      made.hover = best ? { id: best.id, x: x, y: y } : null;
      wheelTip(el, made);
    });
    cv.addEventListener('pointerleave', function () { made.hover = null; tip.hidden = true; });
    made.off = on(subs, function () { wheelTip(el, made); });
    made.offF = on(frameSubs, function (now) { wheelDraw(el, made, REDUCED ? 0 : now / 1000); });
    return made;
  }
  function wheelTip(el, made) {
    var R = REF(); if (!made.hover || !R || !S) { made.tip.hidden = true; return; }
    var g = S.G[made.hover.id], gr = R.graha[g.id];
    made.tip.replaceChildren(
      make('b', null, pname(gr)),
      make('div', null, R.rashi[g.sign].english + ' ' + dms(g.deg)),
      make('div', null, R.nakshatra[g.nak].name + ', pada ' + (g.pada + 1)),
      make('div', null, (g.speed >= 0 ? '+' : '−') + Math.abs(g.speed).toFixed(3) + '° per day')
    );
    made.tip.hidden = false;
    var tw = made.tip.offsetWidth, th = made.tip.offsetHeight;
    made.tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, made.hover.x + 14)) + 'px';
    made.tip.style.top = Math.max(0, Math.min(el.clientHeight - th, made.hover.y + 14)) + 'px';
  }
  function wheelDraw(el, made, time) {
    var R = REF(); if (!R || !S) return;
    var w = el.clientWidth; if (!w) return;
    var size = Math.min(w, 720), dpr = Math.min(window.devicePixelRatio || 1, 2), cv = made.cv;
    if (made.size !== size || cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
      cv.style.width = size + 'px'; cv.style.height = size + 'px'; made.size = size;
    }
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, size, size);
    var cx = size / 2, cy = size / 2, RR = size / 2 - 4, la = S.la.lon, TAU = Math.PI * 2;
    var ang = function (lon) { return Math.PI - (lon - la) * Math.PI / 180; };
    var sans = 'system-ui,-apple-system,sans-serif';

    /* sky: above the horizon is lighter, below is deep */
    var r0 = RR * 0.78;
    c.save(); c.beginPath(); c.arc(cx, cy, r0, 0, TAU); c.clip();
    var sky = c.createLinearGradient(0, cy - r0, 0, cy + r0);
    sky.addColorStop(0, '#2b2767'); sky.addColorStop(0.5, '#1e1b4f'); sky.addColorStop(0.5, '#0d0c29'); sky.addColorStop(1, '#090820');
    c.fillStyle = sky; c.fillRect(cx - r0, cy - r0, r0 * 2, r0 * 2);
    STARS.forEach(function (st) {
      var a = ang(st.lon), al = st.m * (0.55 + 0.45 * Math.sin(time * 1.1 + st.ph));
      c.fillStyle = 'rgba(240,236,255,' + al.toFixed(3) + ')';
      c.beginPath(); c.arc(cx + st.r * RR * Math.cos(a), cy + st.r * RR * Math.sin(a), st.sz, 0, TAU); c.fill();
    });
    c.restore();

    /* rashi band */
    var rIn = RR * 0.86, sFont = Math.max(10.5, RR * 0.046);
    for (var i = 0; i < 12; i++) {
      var a1 = ang(i * 30), a2 = ang((i + 1) * 30);
      c.beginPath(); c.arc(cx, cy, RR, a2, a1); c.arc(cx, cy, rIn, a1, a2, true); c.closePath();
      c.fillStyle = i === S.la.sign ? 'rgba(224,188,120,.28)' : i % 2 ? 'rgba(76,68,150,.42)' : 'rgba(52,47,112,.42)';
      c.fill(); c.strokeStyle = 'rgba(224,188,120,.5)'; c.lineWidth = 1; c.stroke();
      var mid = ang(i * 30 + 15), rm = (RR + rIn) / 2, up = Math.sin(mid) < 0;
      c.save(); c.translate(cx + rm * Math.cos(mid), cy + rm * Math.sin(mid));
      c.rotate(up ? mid + Math.PI / 2 : mid - Math.PI / 2);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#f3e6c6'; c.font = '500 ' + sFont + 'px ' + sans; c.fillText(R.rashi[i].english, 0, 0);
      c.restore();
    }
    /* nakshatra band */
    var rN = RR * 0.78, nS = 360 / 27;
    var mA1 = ang(S.G.mo.nak * nS), mA2 = ang((S.G.mo.nak + 1) * nS);
    c.beginPath(); c.arc(cx, cy, rIn, mA2, mA1); c.arc(cx, cy, rN, mA1, mA2, true); c.closePath();
    c.fillStyle = 'rgba(238,241,248,.2)'; c.fill();
    for (var k = 0; k < 108; k++) {
      var aK = ang(k * nS / 4), major = k % 4 === 0, inner = major ? rN : rIn - (rIn - rN) * 0.26;
      c.beginPath(); c.moveTo(cx + rIn * Math.cos(aK), cy + rIn * Math.sin(aK)); c.lineTo(cx + inner * Math.cos(aK), cy + inner * Math.sin(aK));
      c.strokeStyle = major ? 'rgba(224,188,120,.6)' : 'rgba(224,188,120,.22)'; c.lineWidth = 1; c.stroke();
      if (major && RR > 170) {
        var aM = ang((k / 4 + 0.5) * nS), rT = rN + (rIn - rN) * 0.42;
        c.fillStyle = k / 4 === S.G.mo.nak ? '#ffffff' : '#a9a8c6'; c.font = Math.max(8, RR * 0.026) + 'px ' + sans;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(k / 4 + 1), cx + rT * Math.cos(aM), cy + rT * Math.sin(aM));
      }
    }
    c.beginPath(); c.arc(cx, cy, rN, 0, TAU); c.strokeStyle = 'rgba(224,188,120,.5)'; c.stroke();

    /* horizon and Rahu-Ketu axis */
    c.beginPath(); c.moveTo(cx - rN, cy); c.lineTo(cx + rN, cy); c.strokeStyle = 'rgba(224,188,120,.45)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#e0bc78'; c.font = '600 ' + Math.max(9, RR * 0.032) + 'px ' + sans; c.textAlign = 'left'; c.textBaseline = 'bottom';
    c.fillText('Lagna', cx - rN + 4, cy - 3);
    var ringR = function (i) { return RR * (0.235 + i * 0.072); };
    var aR = ang(S.G.ra.lon), rNode = ringR(7);
    c.setLineDash([3, 5]); c.beginPath(); c.moveTo(cx + rNode * Math.cos(aR), cy + rNode * Math.sin(aR)); c.lineTo(cx - rNode * Math.cos(aR), cy - rNode * Math.sin(aR));
    c.strokeStyle = 'rgba(164,169,194,.4)'; c.stroke(); c.setLineDash([]);

    /* orbit rings and tails */
    RING.forEach(function (id, i) {
      c.beginPath(); c.arc(cx, cy, ringR(i), 0, TAU);
      var hot = state.hl === id || (id === 'ra' && state.hl === 'ke');
      c.strokeStyle = hot ? COLOR[id] : 'rgba(200,196,240,.13)'; c.lineWidth = 1; c.stroke();
    });
    var tailIds = RING.concat(['ke']), samples = 26;
    tailIds.forEach(function (id) {
      var i = id === 'ke' ? 7 : RING.indexOf(id), span = TRAIL_DAYS[id] * DAY, base = ringR(i), col = COLOR[id], px = null, py = null;
      for (var s = samples; s >= 0; s--) {
        var f = s / samples, lon = E.lonAt(id, S.t - f * span, state.node);
        var rr = base - f * Math.min(7, RR * 0.024), a = ang(lon), x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
        if (px != null) {
          c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.strokeStyle = col; c.globalAlpha = (1 - f) * 0.75; c.lineWidth = 1 + (1 - f) * 1.6; c.lineCap = 'round'; c.stroke();
        }
        px = x; py = y;
      }
      c.globalAlpha = 1;
    });

    /* moon phase at the centre */
    var e = S.pan.elongation, rPh = RR * 0.135, cosE = Math.cos(e * Math.PI / 180), rx = rPh * Math.abs(cosE);
    var glow = c.createRadialGradient(cx, cy, rPh * 0.6, cx, cy, rPh * 1.6);
    glow.addColorStop(0, 'rgba(238,241,248,.2)'); glow.addColorStop(1, 'rgba(238,241,248,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(cx, cy, rPh * 1.6, 0, TAU); c.fill();
    c.fillStyle = '#23224a'; c.beginPath(); c.arc(cx, cy, rPh, 0, TAU); c.fill();
    c.beginPath();
    if (e < 180) { c.arc(cx, cy, rPh, -Math.PI / 2, Math.PI / 2, false); c.ellipse(cx, cy, Math.max(rx, 0.01), rPh, 0, Math.PI / 2, -Math.PI / 2, e < 90); }
    else { c.arc(cx, cy, rPh, -Math.PI / 2, Math.PI / 2, true); c.ellipse(cx, cy, Math.max(rx, 0.01), rPh, 0, Math.PI / 2, -Math.PI / 2, e - 180 < 90); }
    c.closePath(); c.fillStyle = '#f2efe2'; c.fill();

    /* grahas */
    var dotR = Math.max(8, RR * 0.033); made.pts = [];
    var drawOrder = RING.concat(['ke']);
    drawOrder.forEach(function (id) {
      var g = S.G[id], i = id === 'ke' ? 7 : RING.indexOf(id), a = ang(g.lon), rr = ringR(i), x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a), col = COLOR[id];
      made.pts.push({ id: id, x: x, y: y });
      var pulse = 1 + 0.12 * Math.sin(time * 1.6 + i);
      c.save(); c.shadowColor = col; c.shadowBlur = 14 * pulse; c.fillStyle = col; c.beginPath(); c.arc(x, y, dotR, 0, TAU); c.fill(); c.restore();
      if (g.retro && id !== 'ra' && id !== 'ke') {
        c.beginPath(); c.arc(x, y, dotR + 2.5, 0, TAU); c.strokeStyle = '#f0694a'; c.lineWidth = 1.6; c.stroke();
      }
      if (state.hl === id || (made.hover && made.hover.id === id)) {
        c.beginPath(); c.arc(x, y, dotR + 5, 0, TAU); c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke();
      }
      c.fillStyle = '#14122e'; c.font = '700 ' + Math.max(8.5, dotR * 0.98) + 'px ' + sans; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(R.graha[id].abbr, x, y + 0.5);
    });
  }
  dash.draw('wheel', {
    mount: wheelMount,
    update: function (el, made) { ensure(); wheelDraw(el, made, 0); },
    unmount: function (el, made) { if (made) { if (made.off) made.off(); if (made.offF) made.offF(); } }
  });

  /* ---------- graha table ---------- */
  function dignity(g, r) {
    if (r.exalt == null) return null;
    if (g.sign === r.exalt) return { t: 'Exalted', c: 'good' };
    if (g.sign === r.debil) return { t: 'Debilitated', c: 'bad' };
    if (g.sign === r.mt && g.deg >= r.mtFrom && g.deg < r.mtTo) return { t: 'Moolatrikona', c: 'good' };
    if (r.own && r.own.indexOf(g.sign) >= 0) return { t: 'Own sign', c: 'good' };
    return null;
  }
  function combust(g, r, sun) {
    if (r.combust == null) return false;
    var orb = g.retro ? r.combustRetro : r.combust;
    return Math.abs(E.delta(g.lon, sun.lon)) < orb;
  }
  function motion(g) {
    if (STATION[g.id] && Math.abs(g.speed) < STATION[g.id]) return { t: 'Stationary', c: 'warn' };
    if (g.id === 'ra' || g.id === 'ke') return g.speed < 0 ? { t: 'Retrograde', c: '' } : { t: 'Direct', c: 'warn' };
    if (g.speed < 0) return { t: 'Retrograde', c: 'bad' };
    return { t: 'Direct', c: '' };
  }
  function grahaCell(color, name, deva, sub) {
    var td = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw');
    sw.style.background = color; w.appendChild(sw);
    var box = make('div'); box.appendChild(document.createTextNode(name));
    if (deva) box.appendChild(make('span', 'gl-devan', deva));
    if (sub) box.appendChild(make('div', 'gl-sub', sub));
    w.appendChild(box); td.appendChild(w); return td;
  }
  function rowFor(R, p, isLa) {
    var r = isLa ? null : R.graha[p.id], tr = make('tr');
    tr.setAttribute('data-id', p.id);
    tr.appendChild(isLa ? grahaCell(COLOR.la, 'Lagna', null, 'Ascendant') : grahaCell(COLOR[p.id], pname(r)));
    var rs = R.rashi[p.sign], nk = R.nakshatra[p.nak], td = make('td');
    td.appendChild(document.createTextNode(rs.english)); tr.appendChild(td);
    tr.appendChild(make('td', null, dms(p.deg)));
    tr.appendChild(make('td', null, nk.name));
    var lord = make('td', 'gl-hide-sm', pname(R.graha[nk.lord])); tr.appendChild(lord);
    tr.appendChild(make('td', null, String(p.pada + 1)));
    tr.appendChild(make('td', null, String(((p.sign - S.la.sign + 12) % 12) + 1)));
    tr.appendChild(make('td', 'gl-r gl-hide-sm', isLa ? '—' : (p.speed >= 0 ? '+' : '−') + Math.abs(p.speed).toFixed(3)));
    var mo = make('td'); if (!isLa) { var m = motion(p); mo.appendChild(make('span', 'gl-chip ' + m.c, m.t)); } else mo.textContent = '—';
    tr.appendChild(mo);
    var di = make('td'), shown = false;
    if (!isLa) {
      var d = dignity(p, r);
      if (d) { di.appendChild(make('span', 'gl-chip ' + d.c, d.t)); shown = true; }
      if (combust(p, r, S.G.su)) { di.appendChild(make('span', 'gl-chip warn', 'Combust')); shown = true; }
    }
    if (!shown) di.appendChild(make('span', 'gl-sub', '—'));
    tr.appendChild(di);
    return tr;
  }
  var tableBound = new WeakSet();
  live('table', function (el) {
    var R = REF(); if (!R) { el.replaceChildren(); return; }
    var rows = [rowFor(R, S.la, true)].concat(ORDER.map(function (id) { return rowFor(R, S.G[id], false); }));
    el.replaceChildren.apply(el, rows);
    if (!tableBound.has(el)) {
      tableBound.add(el);
      el.addEventListener('pointerover', function (ev) { var tr = ev.target.closest && ev.target.closest('tr'); state.hl = tr ? tr.getAttribute('data-id') : null; });
      el.addEventListener('pointerleave', function () { state.hl = null; });
    }
  });

  /* ---------- panchang ---------- */
  function untilLine(el, main, end) {
    var sig = main + '|' + end;
    if (el._sig === sig) return;
    el._sig = sig; el.replaceChildren(document.createTextNode(main));
    if (end) el.appendChild(make('span', 'gl-until', end));
  }
  function endText(ms) { return 'until ' + dayHm(ms); }
  function panchangDraw(name, fn) {
    live(name, function (el) {
      var R = REF(); if (!R || !S.pan) { el._sig = ''; setText(el, '—'); return; }
      var v = fn(R, S.pan); untilLine(el, v[0], v[1]);
    });
  }
  panchangDraw('p-tithi', function (R, p) {
    var waxing = p.tithi < 15, i = p.tithi % 15, row = R.tithi[i === 14 ? (waxing ? 15 : 30) : i + 1];
    return [(waxing ? 'शुक्ल ' : 'कृष्ण ') + row.deva, endText(p.tithiEnd)];
  });
  panchangDraw('p-vara', function (R) {
    if (!S.day) return ['—', ''];
    var w = fmt({ weekday: 'short' }).format(S.day.rise), n = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w), row = R.vara[n];
    return [row.deva, R.graha[row.lord].english + "'s day, until sunrise " + dayHm(S.day.next)];
  });
  panchangDraw('p-nak', function (R, p) { var n = R.nakshatra[p.nakshatra]; return [n.deva, 'Lord ' + pname(R.graha[n.lord]) + ', deity ' + n.deityDeva + ', ' + endText(p.nakshatraEnd)]; });
  panchangDraw('p-yoga', function (R, p) { return [R.yoga[p.yoga].deva, endText(p.yogaEnd)]; });
  panchangDraw('p-karana', function (R, p) { return [R.karana[E.karanaRow(p.karana)].deva, endText(p.karanaEnd)]; });
  panchangDraw('p-lit', function (R, p) {
    var lit = (1 - Math.cos(p.elongation * Math.PI / 180)) / 2;
    return [Math.round(lit * 100) + '%', (p.elongation < 180 ? 'Waxing' : 'Waning') + ', elongation ' + Math.floor(p.elongation) + '°'];
  });

  /* ---------- day timings ---------- */
  function periods(R) {
    var d = S.day; if (!d || d.set == null) return null;
    var w = fmt({ weekday: 'short' }).format(d.rise), row = R.vara[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w)];
    var len = d.set - d.rise, eighth = len / 8, night = d.next - d.set;
    var slot = function (n) { return [d.rise + (n - 1) * eighth, d.rise + n * eighth]; };
    var muh = len / 15, nm = night / 15;
    return {
      rahu: slot(row.rahu), yama: slot(row.yama), gulika: slot(row.gulika),
      abhijit: [d.rise + 7 * muh, d.rise + 8 * muh], brahma: [d.next - 2 * nm, d.next - nm]
    };
  }
  function range(a) { return hm(a[0]) + ' to ' + hm(a[1]); }
  textDraw('d-sun', function () { return S.day ? hm(S.day.rise) + ', ' + hm(S.day.set) : '—'; });
  textDraw('d-moon', function () { return S.day ? hm(S.day.moonrise) + ', ' + hm(S.day.moonset) : '—'; });
  ['rahu', 'yama', 'gulika', 'abhijit', 'brahma'].forEach(function (k) {
    textDraw('d-' + k, function (R) { var p = periods(R); return p ? range(p[k]) : '—'; });
  });
  live('strip', function (el) {
    var R = REF(), p = R && periods(R), d = S.day;
    if (!p) { el.replaceChildren(); return; }
    var W = 640, H = 76, top = 8, bh = 30, x = function (ms) { return Math.max(0, Math.min(W, (ms - d.rise) / (d.next - d.rise) * W)); };
    var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Timeline from sunrise to the next sunrise' });
    root.appendChild(svg('rect', { x: 0, y: top, width: x(d.set), height: bh, fill: 'rgba(242,193,78,.2)' }));
    root.appendChild(svg('rect', { x: x(d.set), y: top, width: W - x(d.set), height: bh, fill: 'rgba(100,110,200,.16)' }));
    var band = function (a, col, label) {
      var x0 = x(a[0]), wd = x(a[1]) - x0;
      root.appendChild(svg('rect', { x: x0, y: top, width: wd, height: bh, fill: col, rx: 2 }));
      root.appendChild(svg('text', { x: x0 + wd / 2, y: top + bh / 2 + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: '#14122e' }, label));
    };
    band(p.gulika, '#d9a54a', 'Gu');
    band(p.yama, '#e08b4a', 'Ya');
    band(p.rahu, '#f0694a', 'Ra');
    band(p.abhijit, '#6fcf9b', 'Ab');
    band(p.brahma, '#8796f6', 'Br');
    var lbl = function (ms, txt, anchor) { root.appendChild(svg('text', { x: Math.max(0, Math.min(W, x(ms))), y: H - 16, 'text-anchor': anchor, 'font-size': 12, fill: '#a9a8c6', style: 'font-variant-numeric: tabular-nums' }, txt)); };
    lbl(d.rise, 'Rise ' + hm(d.rise), 'start');
    lbl(d.set, 'Set ' + hm(d.set), 'middle');
    lbl(d.next, 'Rise ' + hm(d.next), 'end');
    var nx = x(S.t);
    root.appendChild(svg('line', { x1: nx, x2: nx, y1: 2, y2: top + bh + 5, stroke: '#ffffff', 'stroke-width': 2, 'stroke-linecap': 'round' }));
    el.replaceChildren(root);
  });

  /* ---------- coming up ---------- */
  live('events', function (el) {
    var R = REF(); if (!R || !S.ev) { el.replaceChildren(); return; }
    var rows = S.ev.slice(0, 14).map(function (ev) {
      var tr = make('tr'), g = R.graha[ev.id];
      tr.appendChild(make('td', null, dayYearHm(ev.at)));
      tr.appendChild(make('td', 'gl-sub', until(ev.at, S.t)));
      var name = ev.id === 'ra' ? 'Rahu and Ketu (nodes)' : pname(g);
      tr.appendChild(grahaCell(COLOR[ev.id], name));
      var td = make('td');
      if (ev.type === 'sign') {
        var rs = R.rashi[ev.sign];
        td.textContent = 'Enters ' + rs.english;
      } else {
        td.appendChild(make('span', 'gl-chip ' + (ev.goes === 'retrograde' ? 'bad' : 'good'), ev.goes === 'retrograde' ? 'Turns retrograde' : 'Turns direct'));
      }
      tr.appendChild(td);
      var last = make('td');
      if (ev.end) {
        var days = (ev.end - ev.at) / DAY;
        last.appendChild(document.createTextNode(dayYearHm(ev.end)));
        last.appendChild(make('div', 'gl-sub', (days < 10 ? days.toFixed(1) : String(Math.round(days))) + ' days'));
      } else last.textContent = '—';
      tr.appendChild(last);
      return tr;
    });
    el.replaceChildren.apply(el, rows);
  });

  /* ---------- pages ---------- */
  function showPage(name, link) {
    state.page = name;
    document.querySelectorAll('[data-page-section]').forEach(function (n) { n.hidden = n.getAttribute('data-page-section') !== name; });
    press('data-page', name);
    slow.ev = null; dirty = true;
    if (link && window.dash && dash.setLink) dash.setLink(name);
    if (link) requestAnimationFrame(function () {
      document.querySelectorAll('[data-page-section="' + name + '"] [data-draw]').forEach(function (n) {
        try { dash.draw(n.getAttribute('data-draw')); } catch (e) {}
      });
    });
  }
  document.querySelectorAll('[data-page]').forEach(function (b) {
    b.addEventListener('click', function () { showPage(b.getAttribute('data-page'), true); });
  });

  window.GrahaApp = {
    E: E, state: state, COLOR: COLOR, ORDER: ORDER, HOUSES: HOUSES, P: P, subs: subs, frameSubs: frameSubs, on: on, live: live, ensure: ensure,
    setText: setText, make: make, svg: svg, REF: REF, pname: pname, fmt: fmt, dayYearHm: dayYearHm, dms: dms, dignity: dignity, combust: combust, press: press, showPage: showPage,
    S: function () { return S; },
    touch: function () { dirty = true; },
    setTime: function (ms) { setRate('0'); state.t = ms; slow.day = null; slow.ev = null; dirty = true; }
  };

  /* ---------- start ---------- */
  requestAnimationFrame(loop);
})();
