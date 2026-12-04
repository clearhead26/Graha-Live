/* The person page: one template for every added person. Birth details, then transits laid over the birth chart.
   On this site, added people are kept only in the visitor's own browser (localStorage). */
(function () {
  var A = window.GrahaApp, N = window.GrahaNatal, E = A.E, state = A.state, COLOR = A.COLOR, ORDER = A.ORDER;
  var make = A.make, svg = A.svg, live = A.live, setText = A.setText, DAY = 86400000;
  /* A neutral placeholder used only until someone is added; it is never shown as a page. */
  var BLANK = { id: 'none', name: '—', utc: Date.UTC(2000, 0, 1, 6, 30), base: Date.UTC(2000, 0, 1, 6, 30), tz: 'Asia/Kolkata', place: 'New Delhi', lat: 28.6139, lon: 77.209 };
  BLANK.basePlace = { place: BLANK.place, lat: BLANK.lat, lon: BLANK.lon, tz: BLANK.tz };
  var PEOPLE = [], PER = BLANK, T0 = BLANK.utc, ORB = 3;
  function pk() { return PER.id + '|' + T0 + '|' + PER.lat + ',' + PER.lon + ',' + PER.tz; }
  var SPANS = { '3m': 92 * DAY, '1y': 366 * DAY, '3y': 1096 * DAY, '12y': 4383 * DAY, '30y': 10958 * DAY };
  var U = { focus: null, focusKind: 'transit', nchart: 'd1', md: null, span: '3y', winStart: null, layers: { natal: true, transit: true, aspects: true } };
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- birth chart, cached per node type ---------- */
  var cache = {};
  function B(R) {
    var k = pk() + '|' + state.node;
    if (cache[k]) return cache[k];
    var c = N.chart(T0, PER.lat, PER.lon, state.node), grahas = ORDER.map(function (id) { return R.graha[id]; });
    var pts = [c.la].concat(ORDER.map(function (id) { return c.G[id]; }));
    cache[k] = {
      c: c, pts: pts, kar: N.karakas(c), dasha: N.dasha(c.G.mo, T0, R.nakshatra[c.G.mo.nak].lord, grahas),
      av: N.ashtakavarga(c, R.ashtaka), pan: E.panchang(T0), day: E.solarDay(T0, PER.lat, PER.lon),
      cycles: N.saturnCycles(c.G.mo.sign, T0, T0 + 100 * N.YEAR, state.node)
    };
    return cache[k];
  }
  function houseOf(b, sign) { return ((sign - b.c.la.sign + 12) % 12) + 1; }
  function sign(R, i) { return R.rashi[i].english; }
  function name(R, id) { return id === 'la' ? 'Lagna' : A.pname(R.graha[id]); }
  function shortName(R, id) { return id === 'la' ? 'Lagna' : R.graha[id].name && (id === 'ra' ? 'Rahu' : id === 'ke' ? 'Ketu' : R.graha[id].english); }
  function abbr(R, id) { return id === 'la' ? 'As' : R.graha[id].abbr; }
  function ordinal(n) { var v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  var ist = {};
  function bfmt(o) { var k = PER.tz + JSON.stringify(o); if (!ist[k]) ist[k] = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: PER.tz }, o)); return ist[k]; }
  function dateOnly(ms) { return A.fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(ms); }
  function monthYear(ms) { return A.fmt({ month: 'short', year: 'numeric' }).format(ms); }
  function ymd(ms) {
    var o = {};
    bfmt({ year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(ms).forEach(function (x) { o[x.type] = +x.value; });
    return o;
  }
  function ageText(ms) {
    if (ms < T0) return 'before birth';
    var a = ymd(T0), b = ymd(ms), y = b.year - a.year, m = b.month - a.month, d = b.day - a.day;
    if (d < 0) { m--; d += new Date(Date.UTC(b.year, b.month - 1, 0)).getUTCDate(); }
    if (m < 0) { y--; m += 12; }
    var out = [];
    if (y) out.push(y + (y === 1 ? ' year' : ' years'));
    if (m) out.push(m + (m === 1 ? ' month' : ' months'));
    if (d || !out.length) out.push(d + (d === 1 ? ' day' : ' days'));
    return out.join(' ');
  }

  /* A drawing repainted only when its key changes. `live` clears el._sig on mount. */
  function keyed(nameOf, keyFn, render) {
    live(nameOf, function (el) {
      var R = A.REF(); if (!R) { el._sig = ''; el.replaceChildren(); return; }
      var k = pk() + '|' + keyFn(R, el);
      if (el._sig === k) return;
      el._sig = k; render(el, R, B(R));
    });
  }
  function text(nameOf, fn) {
    live(nameOf, function (el) { var R = A.REF(); setText(el, R ? fn(R, B(R)) : '—'); });
  }
  function until2(el, main, sub) {
    var sig = main + '|' + sub; if (el._sig === sig) return;
    el._sig = sig; el.replaceChildren(document.createTextNode(main));
    if (sub) el.appendChild(make('span', 'gl-until', sub));
  }
  function pair(nameOf, fn) {
    live(nameOf, function (el) {
      var R = A.REF(); if (!R) { el._sig = ''; setText(el, '—'); return; }
      var v = fn(R, B(R)); until2(el, v[0], v[1]);
    });
  }

  /* ---------- birth summary ---------- */
  text('u-when', function () { return bfmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(T0) + ', ' + bfmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(T0) + ' ' + (PER.tz === 'Asia/Kolkata' ? 'IST' : PER.tz.replace(/_/g, ' ')); });
  text('p-name', function () { return PER.name; });
  text('u-place', function () { return PER.place; });
  text('u-coords', function () { return Math.abs(PER.lat).toFixed(2) + (PER.lat < 0 ? '° S, ' : '° N, ') + Math.abs(PER.lon).toFixed(2) + (PER.lon < 0 ? '° W' : '° E'); });
  text('u-ayan', function () { return A.dms(E.ayanamsa(new Date(T0))); });
  text('u-rising', function (R, b) { return sign(R, b.c.la.sign); });
  text('u-moonin', function (R, b) { return sign(R, b.c.G.mo.sign); });
  text('u-naknm', function (R, b) { return R.nakshatra[b.c.G.mo.nak].name + ' pada ' + (b.c.G.mo.pada + 1); });

  /* ---------- diamond chart, shared by the birth chart and the transit lens ---------- */
  var LORD_COL = '#e879f9';
  function diamond(nameOf, getData) {
    var HOUSES = A.HOUSES, P = A.P;
    function tipPaint(el, m) {
      var R = A.REF(); if (!R || m.over < 0) { m.tip.hidden = true; return; }
      var lines = m.data.tip(m.over, (m.data.start + m.over) % 12);
      m.tip.replaceChildren.apply(m.tip, [make('b', null, lines[0])].concat(lines.slice(1).map(function (s) { return make('div', null, s); })));
      m.tip.hidden = false;
      var sc = el.clientWidth / 404, c = HOUSES[m.over].c, tw = m.tip.offsetWidth, th = m.tip.offsetHeight;
      m.tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, c[0] * sc - tw / 2)) + 'px';
      m.tip.style.top = Math.max(0, Math.min(el.clientHeight - th, (c[1] + 30) * sc)) + 'px';
    }
    function paint(el, m) {
      var R = A.REF(); if (!R || !A.S()) return;
      var d = getData(R, B(R)); m.data = d;
      var sigNow = pk() + '|' + (d.extraKey || '') + '|' + d.sig;
      if (sigNow === m.sig) return;
      m.sig = sigNow;
      m.nums.replaceChildren(); m.labels.replaceChildren(); m.lines.replaceChildren();
      var at = {};
      HOUSES.forEach(function (h, i) {
        var sg = (d.start + i) % 12;
        m.cells[i].setAttribute('fill', d.fills[sg] || 'rgba(0,0,0,0)');
        m.cells[i].setAttribute('stroke', d.house === sg ? '#ffffff' : 'rgba(224,188,120,.72)');
        m.cells[i].setAttribute('stroke-width', d.house === sg ? 2 : 1);
        m.nums.appendChild(svg('text', { x: h.n[0], y: h.n[1] }, String(sg + 1)));
        var inside = d.items.filter(function (x) { return x.sign === sg; }), n = inside.length;
        if (!n) return;
        var compact = n > h.cap, cols = compact ? Math.min(3, h.cols + 1) : Math.min(h.cols, n), rows = Math.ceil(n / cols), rowH = 15, colW = compact ? 25 : 47;
        inside.forEach(function (x, j) {
          var row = Math.floor(j / cols), col = j % cols, inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
          var px = h.c[0] + (col - (inRow - 1) / 2) * colW, py = h.c[1] + (row - (rows - 1) / 2) * rowH;
          at[x.kind + x.id] = [px, py];
          var g = svg('g', { opacity: d.focus && x.id !== d.focus ? 0.32 : 1 });
          var w = compact ? 23 : 44;
          if (d.pick && x.id !== 'la') {
            g.setAttribute('style', 'cursor: pointer; pointer-events: all');
            g.setAttribute('role', 'button');
            g.setAttribute('aria-label', (x.kind === 'natal' ? 'Birth ' : x.kind === 'partner' ? 'Other ' : 'Transit ') + x.ab);
            g.appendChild(svg('rect', { x: px - w / 2 - 1, y: py - 7, width: w + 2, height: 14, fill: 'transparent' }));
            g.addEventListener('click', function () { d.pick(x); });
            g.addEventListener('pointerenter', function () { m.over = i; tipPaint(el, m); });
            g.addEventListener('pointerleave', function () { if (m.over === i) m.over = -1; m.tip.hidden = true; });
          }
          if (x.id === d.focus && x.kind === d.focusKind) g.appendChild(svg('rect', { x: px - w / 2 - 1.5, y: py - 8, width: w + 3, height: 16, rx: 3, fill: 'none', stroke: '#ffffff', 'stroke-width': 1.2 }));
          if (x.kind === 'transit') g.appendChild(svg('rect', { x: px - w / 2, y: py - 6.5, width: w, height: 13, rx: 6.5, fill: COLOR[x.id], 'fill-opacity': 0.14, stroke: COLOR[x.id], 'stroke-width': 1 }));
          if (x.kind === 'partner') g.appendChild(svg('rect', { x: px - w / 2, y: py - 6.5, width: w, height: 13, rx: 2, fill: COLOR[x.id], 'fill-opacity': 0.1, stroke: COLOR[x.id], 'stroke-width': 1, 'stroke-dasharray': '3 2' }));
          var t = svg('text', { x: px, y: py, fill: COLOR[x.id] });
          t.appendChild(svg('tspan', {}, compact ? x.ab : x.ab + ' ' + Math.floor(x.deg) + '°'));
          if (x.retro) t.appendChild(svg('tspan', { fill: '#f0694a', 'font-size': 8.5, dx: 1 }, 'R'));
          g.appendChild(t); m.labels.appendChild(g);
        });
      });
      if (d.house != null && d.links) {
        var hc = HOUSES[(d.house - d.start + 12) % 12].c;
        d.links.forEach(function (l) {
          var p = at[l.kind + l.id]; if (!p) return;
          var ln = svg('line', { x1: p[0], y1: p[1], x2: hc[0], y2: hc[1], stroke: COLOR[l.id], 'stroke-width': l.kind === 'natal' ? 1.8 : 1.6, 'stroke-linecap': 'round', opacity: 0.9 });
          if (l.kind !== 'natal') ln.setAttribute('stroke-dasharray', '2 4');
          m.lines.appendChild(ln);
          m.lines.appendChild(svg('circle', { cx: p[0], cy: p[1], r: 2.4, fill: COLOR[l.id] }));
        });
        if (d.lord) {
          var lp = at['natal' + d.lord.id] || HOUSES[(d.lord.sign - d.start + 12) % 12].c;
          if (lp[0] === hc[0] && lp[1] === hc[1]) m.lines.appendChild(svg('circle', { cx: hc[0], cy: hc[1], r: 11, fill: 'none', stroke: LORD_COL, 'stroke-width': 1.8, 'stroke-dasharray': '3 3' }));
          else {
            m.lines.appendChild(svg('line', { x1: hc[0], y1: hc[1], x2: lp[0], y2: lp[1], stroke: LORD_COL, 'stroke-width': 2.2, 'stroke-dasharray': '6 4', 'stroke-linecap': 'round' }));
            m.lines.appendChild(svg('circle', { cx: lp[0], cy: lp[1], r: 9, fill: 'none', stroke: LORD_COL, 'stroke-width': 1.6 }));
          }
        }
        m.lines.appendChild(svg('circle', { cx: hc[0], cy: hc[1], r: 4, fill: '#ffffff' }));
      }
      if (m.over >= 0) tipPaint(el, m);
    }
    dash.draw(nameOf, {
      mount: function (el) {
        el.replaceChildren();
        var root = svg('svg', { viewBox: '-2 -2 404 404', role: 'img', 'aria-label': 'North Indian style chart' });
        root.appendChild(svg('rect', { x: 0, y: 0, width: 400, height: 400, fill: 'rgba(12,12,34,.55)', stroke: '#e0bc78', 'stroke-width': 1.6 }));
        var m = { sig: '', over: -1, data: null };
        m.cells = HOUSES.map(function (h, i) {
          var poly = svg('polygon', { points: h.pts.map(function (k) { return P[k].join(','); }).join(' '), fill: 'rgba(0,0,0,0)', stroke: 'rgba(224,188,120,.72)', 'stroke-width': 1, 'stroke-linejoin': 'round' });
          poly.addEventListener('pointerenter', function () { m.over = i; tipPaint(el, m); });
          poly.addEventListener('pointerleave', function () { if (m.over === i) m.over = -1; m.tip.hidden = true; });
          poly.addEventListener('click', function () { if (m.data && m.data.pickHouse) m.data.pickHouse((m.data.start + i) % 12); });
          root.appendChild(poly); return poly;
        });
        m.nums = svg('g', { 'font-size': 10.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#a9a8c6', 'pointer-events': 'none' });
        m.labels = svg('g', { 'font-size': 10.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'pointer-events': 'none', style: 'font-variant-numeric: tabular-nums; font-weight: 500' });
        m.lines = svg('g', { 'pointer-events': 'none' });
        root.appendChild(m.nums); root.appendChild(m.lines); root.appendChild(m.labels); el.appendChild(root);
        m.tip = make('div', 'gl-tip'); m.tip.hidden = true; el.appendChild(m.tip);
        m.off = A.on(A.subs, function () { if (!el.closest('[hidden]')) paint(el, m); });
        return m;
      },
      update: function (el, m) { A.ensure(); m.sig = ''; paint(el, m); },
      unmount: function (el, m) { if (m && m.off) m.off(); }
    });
  }

  function natalItems(R, b, conv) {
    var out = [];
    b.pts.forEach(function (p) {
      var s = conv ? p.nav : p.sign;
      out.push({ id: p.id, kind: 'natal', sign: s, deg: conv ? (p.lon * 9) % 30 : p.deg, ab: abbr(R, p.id), retro: p.id !== 'la' && p.id !== 'ra' && p.id !== 'ke' && p.retro });
    });
    return out;
  }
  diamond('u-chart', function (R, b) {
    var d9 = U.nchart === 'd9', items = natalItems(R, b, d9), start = U.nchart === 'moon' ? b.c.G.mo.sign : d9 ? b.c.la.nav : b.c.la.sign;
    var fills = {}, links = [], asp = {}, signOf = {};
    items.forEach(function (x) { signOf[x.id] = x.sign; });
    if (U.nhouse != null) {
      ORDER.forEach(function (id) { R.graha[id].aspects.forEach(function (n) { if ((signOf[id] + n - 1) % 12 === U.nhouse) links.push({ id: id, kind: 'natal', n: n }); }); });
      fills[U.nhouse] = 'rgba(255,255,255,.1)';
    }
    if (U.nfocus) {
      var fs = signOf[U.nfocus];
      R.graha[U.nfocus].aspects.forEach(function (n) { var sg = (fs + n - 1) % 12; asp[sg] = n; fills[sg] = 'rgba(69,184,230,.3)'; });
      fills[fs] = 'rgba(' + d3Hex(COLOR[U.nfocus]) + ',.3)';
    }
    return {
      start: start, items: items, fills: fills, focus: U.nfocus, focusKind: 'natal', house: U.nhouse, links: links,
      lord: U.nhouse != null ? { id: R.rashi[U.nhouse].lord, sign: signOf[R.rashi[U.nhouse].lord] } : null,
      pick: function (x) { U.nfocus = U.nfocus === x.id ? null : x.id; if (U.nfocus) U.nhouse = null; A.touch(); },
      pickHouse: function (sg) { U.nhouse = U.nhouse === sg ? null : sg; U.nfocus = null; A.touch(); },
      sig: [U.nchart, state.node, U.nfocus, U.nhouse, 'L', links.map(function (l) { return l.id + l.n; }).join()].join('|'),
      tip: function (h, sg) {
        var inside = items.filter(function (x) { return x.sign === sg; });
        var lines = ['House ' + (h + 1) + ', ' + sign(R, sg)].concat(inside.length ? inside.map(function (x) { return name(R, x.id) + ' ' + A.dms(x.deg) + (x.retro ? ' R' : ''); }) : ['No graha here']);
        if (asp[sg]) lines.push(shortName(R, U.nfocus) + "'s " + ordinal(asp[sg]) + ' aspect falls here');
        var on = [];
        ORDER.forEach(function (id) { R.graha[id].aspects.forEach(function (n) { if ((signOf[id] + n - 1) % 12 === sg) on.push(abbr(R, id) + ' ' + ordinal(n)); }); });
        lines.push(on.length ? 'Aspected by ' + on.join(', ') : 'No aspects fall here');
        var ld = R.rashi[sg].lord; lines.push('Lord ' + shortName(R, ld) + ' sits in house ' + (((signOf[ld] - start + 12) % 12) + 1));
        return lines;
      }
    };
  });
  text('u-chart-note', function (R, b) {
    return U.nchart === 'moon' ? 'Chandra chart: houses counted from the Moon in ' + sign(R, b.c.G.mo.sign) + '.' :
      U.nchart === 'd9' ? 'Navamsa: the ninth-part chart, with its Lagna in ' + sign(R, b.c.la.nav) + '.' :
      'Rashi chart: ' + sign(R, b.c.la.sign) + ' Lagna at ' + A.dms(b.c.la.deg) + '.';
  });

  /* ---------- birth tables ---------- */
  keyed('u-table', function () { return state.node; }, function (el, R, b) {
    var lordOf = {};
    R.rashi.forEach(function (r) { (lordOf[r.lord] = lordOf[r.lord] || []).push(houseOf(b, r.n)); });
    var rows = b.pts.map(function (p) {
      var isLa = p.id === 'la', g = isLa ? null : R.graha[p.id], tr = make('tr'), nk = R.nakshatra[p.nak];
      var c0 = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw'); sw.style.background = COLOR[p.id];
      w.appendChild(sw); w.appendChild(make('span', null, name(R, p.id))); c0.appendChild(w); tr.appendChild(c0);
      tr.appendChild(make('td', null, sign(R, p.sign)));
      tr.appendChild(make('td', null, A.dms(p.deg)));
      tr.appendChild(make('td', null, nk.name));
      tr.appendChild(make('td', null, String(p.pada + 1)));
      tr.appendChild(make('td', 'gl-hide-sm', shortName(R, nk.lord)));
      tr.appendChild(make('td', null, String(houseOf(b, p.sign))));
      tr.appendChild(make('td', 'gl-hide-sm', isLa ? '—' : (lordOf[p.id] || []).slice().sort(function (x, y) { return x - y; }).join(', ') || '—'));
      tr.appendChild(make('td', null, sign(R, p.nav)));
      tr.appendChild(make('td', 'gl-hide-sm', b.kar[p.id] || '—'));
      var st = make('td'), any = false, chip = function (t, c) { st.appendChild(make('span', 'gl-chip ' + c, t)); any = true; };
      if (!isLa) {
        var di = A.dignity(p, g); if (di) chip(di.t, di.c);
        if (p.retro && p.id !== 'ra' && p.id !== 'ke') chip('Retrograde', 'bad');
        if (A.combust(p, g, b.c.G.su)) chip('Combust', 'warn');
      }
      if (p.sign === p.nav) chip('Vargottama', 'good');
      if (!any) st.appendChild(make('span', 'gl-sub', '—'));
      tr.appendChild(st);
      return tr;
    });
    el.replaceChildren.apply(el, rows);
  });
  /* ---------- birth panchang ---------- */
  pair('u-p-tithi', function (R, b) { var p = b.pan, wax = p.tithi < 15, i = p.tithi % 15, row = R.tithi[i === 14 ? (wax ? 15 : 30) : i + 1]; return [(wax ? 'शुक्ल ' : 'कृष्ण ') + row.deva, row.name]; });
  pair('u-p-vara', function (R, b) {
    if (!b.day) return ['—', 'No sunrise at this latitude on this date'];
    var w = bfmt({ weekday: 'short' }).format(b.day.rise), row = R.vara[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w)];
    var civil = bfmt({ weekday: 'long' }).format(T0), hindu = bfmt({ weekday: 'long' }).format(b.day.rise);
    return [row.deva, civil === hindu ? hindu : 'Born before sunrise, so the Hindu day is still ' + hindu + ', though the calendar says ' + civil];
  });
  pair('u-p-nak', function (R, b) { var n = R.nakshatra[b.pan.nakshatra]; return [n.deva, n.name + ', deity ' + n.deityDeva]; });
  pair('u-p-yoga', function (R, b) { var y = R.yoga[b.pan.yoga]; return [y.deva, y.name]; });
  pair('u-p-kar', function (R, b) { var k = R.karana[E.karanaRow(b.pan.karana)]; return [k.deva, k.name]; });
  pair('u-p-sun', function (R, b) { if (!b.day || b.day.set == null) return ['—', 'No sunrise or sunset at this latitude on this date']; var f = bfmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); return [f.format(b.day.rise) + ', ' + f.format(b.day.set), 'Sunrise and sunset at ' + PER.place.split(',')[0] + ', ' + bfmt({ day: 'numeric', month: 'short' }).format(b.day.rise)]; });

  /* ---------- traditional birth attributes, from the Moon ---------- */
  function moonNak(R, b) { return R.nakshatra[b.c.G.mo.nak]; }
  text('u-a-varna', function (R, b) { return R.rashi[b.c.G.mo.sign].varna; });
  text('u-a-vashya', function (R, b) { return R.rashi[b.c.G.mo.sign].vashya; });
  text('u-a-tatva', function (R, b) { return R.rashi[b.c.G.mo.sign].element; });
  text('u-a-yoni', function (R, b) { return moonNak(R, b).yoni; });
  text('u-a-gana', function (R, b) { return moonNak(R, b).gana; });
  text('u-a-nadi', function (R, b) { return moonNak(R, b).nadi; });
  text('u-a-akshara', function (R, b) { return moonNak(R, b).akshara[b.c.G.mo.pada]; });
  text('u-a-deity', function (R, b) { return moonNak(R, b).deity; });

  /* ---------- Vimshottari ---------- */
  function dashaName(R, at) { return [at.md, at.ad, at.pd].filter(Boolean).map(function (x) { return shortName(R, x.lord); }).join(' / '); }
  keyed('u-dasha', function (R) { var b = B(R), at = N.dashaAt(b.dasha, A.S().t); return (at ? at.md.lord + at.md.start : '') + '|' + U.md; }, function (el, R, b) {
    var at = N.dashaAt(b.dasha, A.S().t), list = b.dasha.list.slice(0, 9), bits = list.map(function (m, i) {
      var from = i === 0 ? T0 : m.start, btn = make('button', 'gl-dseg'); btn.type = 'button';
      btn.style.flexGrow = String((m.end - from) / N.YEAR); btn.style.background = COLOR[m.lord]; btn.style.color = '#14122e';
      var active = (U.md || (at && at.md.lord + at.md.start)) === m.lord + m.start;
      btn.setAttribute('aria-pressed', String(active));
      btn.setAttribute('aria-label', name(R, m.lord) + ' dasha, ' + dateOnly(from) + ' to ' + dateOnly(m.end));
      btn.appendChild(make('b', null, abbr(R, m.lord)));
      btn.appendChild(make('span', 'gl-dyr', new Date(m.end).getUTCFullYear() + ''));
      btn.addEventListener('click', function () { U.md = m.lord + m.start; A.touch(); });
      return btn;
    });
    el.replaceChildren.apply(el, bits);
  });
  keyed('u-antar', function (R) { var b = B(R), at = N.dashaAt(b.dasha, A.S().t); return (at && at.ad ? at.ad.lord + at.ad.start : '') + '|' + U.md + '|' + state.tz; }, function (el, R, b) {
    var t = A.S().t, at = N.dashaAt(b.dasha, t), md = null;
    b.dasha.list.forEach(function (m) { if ((U.md || (at && at.md.lord + at.md.start)) === m.lord + m.start) md = m; });
    if (!md) { el.replaceChildren(); return; }
    var rows = N.subPeriods(b.dasha.seq, md.lord, md.start, md.years).filter(function (a) { return a.end > T0; }).map(function (a) {
      var tr = make('tr', t >= a.start && t < a.end ? 'gl-now gl-go' : 'gl-go'), from = Math.max(a.start, T0);
      tr.appendChild(make('td', null, shortName(R, md.lord) + ' / ' + shortName(R, a.lord)));
      tr.appendChild(make('td', null, dateOnly(from)));
      tr.appendChild(make('td', null, dateOnly(a.end)));
      var y = (a.end - from) / N.YEAR;
      tr.appendChild(make('td', 'gl-r', y >= 1 ? y.toFixed(1) + ' y' : Math.round(y * 12) + ' m'));
      tr.addEventListener('click', function () { A.setTime(from + 3600000); });
      return tr;
    });
    el.replaceChildren.apply(el, rows);
  });

  /* ---------- panchang now, for the place chosen in the top bar ---------- */
  function phm(ms) { return ms == null ? '—' : A.fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms); }
  function pdh(ms) { return ms == null ? '—' : A.fmt({ day: 'numeric', month: 'short' }).format(ms) + ', ' + phm(ms); }
  function cur() { var S = A.S(); return S && S.pan ? S : null; }
  text('c-place', function () { return state.place; });
  pair('c-tithi', function (R) {
    var S = cur(); if (!S) return ['—', ''];
    var p = S.pan, wax = p.tithi < 15, i = p.tithi % 15, row = R.tithi[i === 14 ? (wax ? 15 : 30) : i + 1];
    return [(wax ? 'शुक्ल ' : 'कृष्ण ') + row.deva, row.name + ', until ' + pdh(p.tithiEnd)];
  });
  pair('c-vara', function (R) {
    var S = cur(); if (!S || !S.day) return ['—', ''];
    var w = A.fmt({ weekday: 'short' }).format(S.day.rise), row = R.vara[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w)];
    return [row.deva, R.graha[row.lord].english + "'s day, until sunrise " + pdh(S.day.next)];
  });
  pair('c-nak', function (R) { var S = cur(); if (!S) return ['—', '']; var n = R.nakshatra[S.pan.nakshatra]; return [n.deva, n.name + ', until ' + pdh(S.pan.nakshatraEnd)]; });
  pair('c-yoga', function (R) { var S = cur(); if (!S) return ['—', '']; var y = R.yoga[S.pan.yoga]; return [y.deva, y.name + ', until ' + pdh(S.pan.yogaEnd)]; });
  pair('c-karana', function (R) { var S = cur(); if (!S) return ['—', '']; var k = R.karana[E.karanaRow(S.pan.karana)]; return [k.deva, k.name + ', until ' + pdh(S.pan.karanaEnd)]; });
  pair('c-sun', function () { var S = cur(); return S && S.day ? [phm(S.day.rise) + ', ' + phm(S.day.set), 'Moonrise ' + phm(S.day.moonrise) + ', moonset ' + phm(S.day.moonset)] : ['—', '']; });
  pair('c-rahu', function (R) {
    var S = cur(); if (!S || !S.day || S.day.set == null) return ['—', ''];
    var d = S.day, w = A.fmt({ weekday: 'short' }).format(d.rise), row = R.vara[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w)];
    var e8 = (d.set - d.rise) / 8, muh = (d.set - d.rise) / 15, slot = function (n) { return phm(d.rise + (n - 1) * e8) + ' to ' + phm(d.rise + n * e8); };
    return [slot(row.rahu), 'Abhijit ' + phm(d.rise + 7 * muh) + ' to ' + phm(d.rise + 8 * muh) + ', Yamaganda ' + slot(row.yama)];
  });
  pair('c-moon', function (R, b) {
    var S = cur(); if (!S) return ['—', ''];
    var mo = S.G.mo, h = ((mo.sign - b.c.G.mo.sign + 12) % 12) + 1, good = [1, 3, 6, 7, 10, 11].indexOf(h) >= 0;
    return [sign(R, mo.sign) + ' ' + Math.floor(mo.deg) + '°', 'Chandra bala: house ' + h + ' from the birth Moon, ' + (good ? 'favourable' : 'not favourable')];
  });
  pair('c-tara', function (R, b) {
    var S = cur(); if (!S) return ['—', ''];
    var x = taraOf(b.c.G.mo.nak, S.G.mo.nak);
    return [x.t.n + ' (' + x.count + ')', 'Tara bala from ' + R.nakshatra[b.c.G.mo.nak].name + ': ' + (x.t.c === 'good' ? 'favourable' : x.t.c === 'bad' ? 'unfavourable' : 'mixed')];
  });

  /* ---------- the person's own taras: the 27 stars counted from the birth nakshatra ---------- */
  pair('n-tara-today', function (R, b) {
    var mo = A.S().G.mo, x = taraOf(b.c.G.mo.nak, mo.nak);
    return [x.t.n + ' (' + x.count + ')', 'Transit Moon in ' + R.nakshatra[mo.nak].name + ': ' + x.t.m.toLowerCase()];
  });
  pair('n-tara-birth', function (R, b) { var n = R.nakshatra[b.c.G.mo.nak]; return [n.name, 'Pada ' + (b.c.G.mo.pada + 1) + ', counted as tara 1, Janma']; });
  keyed('n-tara', function (R) { var S = A.S(); return state.node + ORDER.map(function (id) { return S.G[id].nak; }).join(); }, function (el, R, b) {
    var S = A.S(), j = b.c.G.mo.nak, nowMoon = taraOf(j, S.G.mo.nak).t;
    el.replaceChildren.apply(el, TARA.map(function (t, i) {
      var tr = make('tr', t === nowMoon ? 'gl-now' : ''), c0 = make('td');
      c0.appendChild(make('span', 'gl-chip ' + t.c, (i + 1) + '. ' + t.n)); c0.appendChild(make('div', 'gl-sub', t.m)); tr.appendChild(c0);
      var naks = [0, 1, 2].map(function (cyc) { return (j + i + cyc * 9) % 27; });
      tr.appendChild(make('td', null, naks.map(function (n) { return R.nakshatra[n].name; }).join(', ')));
      tr.appendChild(make('td', 'gl-hide-sm', shortName(R, R.nakshatra[naks[0]].lord)));
      var birth = b.pts.filter(function (p) { return naks.indexOf(p.nak) >= 0; }).map(function (p) { return shortName(R, p.id); });
      tr.appendChild(make('td', null, birth.join(', ') || '—'));
      var now = ORDER.filter(function (id) { return naks.indexOf(S.G[id].nak) >= 0; }).map(function (id) { return shortName(R, id); });
      tr.appendChild(make('td', null, now.join(', ') || '—'));
      return tr;
    }));
  });
  /* ---------- transit state ---------- */
  function natalHits(R, b, id) {
    var g = A.S().G[id];
    return N.contactsOf(id, g.lon, g.speed, b.pts, R.graha[id].aspects, ORB);
  }
  function allHits(R, b) {
    var out = [];
    ORDER.forEach(function (id) { out = out.concat(natalHits(R, b, id)); });
    return out.sort(function (x, y) { return x.orb - y.orb; });
  }
  function howHit(h) { return h.n === 1 ? 'Conjunction' : ordinal(h.n) + ' aspect'; }
  function cycleName(k) { return k === 'sade' ? 'Sade Sati' : k === 'small' ? 'Dhaiya, 4th from Moon' : 'Dhaiya, 8th from Moon'; }
  function cycleAt(b, t) { for (var i = 0; i < b.cycles.length; i++) if (t >= b.cycles[i].start && t < b.cycles[i].end) return b.cycles[i]; return null; }
  function nextSade(b, t) { for (var i = 0; i < b.cycles.length; i++) if (b.cycles[i].kind === 'sade' && b.cycles[i].start > t) return b.cycles[i]; return null; }

  text('t-orb1', function () { return ORB + '°'; });
  text('t-date', function () { return A.dayYearHm(A.S().t); });
  text('t-age', function () { return ageText(A.S().t); });
  pair('t-s-dasha', function (R, b) { var at = N.dashaAt(b.dasha, A.S().t); return at ? [dashaName(R, at), 'Sub-period ends ' + dateOnly(at.pd ? at.pd.end : at.md.end)] : ['—', 'Before birth']; });
  pair('t-s-hit', function (R, b) {
    var h = allHits(R, b)[0];
    return h ? [shortName(R, h.id) + ' on birth ' + shortName(R, h.on), howHit(h) + ', ' + h.orb.toFixed(1) + '° away'] : ['None', 'No transit within ' + ORB + '° of a birth point'];
  });
  pair('t-s-sat', function (R, b) {
    var t = A.S().t, c = cycleAt(b, t), n = nextSade(b, t);
    if (c) return [cycleName(c.kind), 'This stretch runs until ' + monthYear(c.end)];
    return ['No Saturn cycle running', n ? 'Sade Sati next begins ' + monthYear(n.start) : ''];
  });
  pair('t-s-jup', function (R, b) {
    var g = A.S().G.ju, h = houseOf(b, g.sign), good = R.graha.ju.gocharGood.indexOf(((g.sign - b.c.G.mo.sign + 12) % 12) + 1) >= 0;
    return ['House ' + h + ', ' + sign(R, g.sign), (good ? 'Favourable' : 'Less favourable') + ' from the Moon by tradition'];
  });
  text('t-same', function (R, b) {
    return b.c.la.sign === b.c.G.mo.sign ? PER.name + '\'s Lagna and Moon are both in ' + sign(R, b.c.la.sign) + ', so houses counted from either are the same.' :
      'Houses are counted from the Lagna. Favourable and less favourable are judged from the Moon in ' + sign(R, b.c.G.mo.sign) + '.';
  });

  function d3Hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }).join(','); }

  /* The sign the spotlit planet occupies: at birth or in transit, depending on which one was selected. */
  function focusSign(b) { return U.focusKind === 'natal' ? b.c.G[U.focus].sign : A.S().G[U.focus].sign; }

  /* ---------- transit lens ---------- */
  diamond('t-lens', function (R, b) {
    var S = A.S(), items = [], fills = {};
    if (U.layers.natal) natalItems(R, b, false).forEach(function (x) { items.push(x); });
    ORDER.forEach(function (id) {
      var g = S.G[id], x = { id: id, kind: 'transit', sign: g.sign, deg: g.deg, ab: abbr(R, id), retro: g.retro && id !== 'ra' && id !== 'ke' };
      if (U.layers.transit) items.push(x);
    });
    var asp = {}, links = [];
    if (U.house != null) {
      var hit = function (id, sgn, kind) { R.graha[id].aspects.forEach(function (n) { if ((sgn + n - 1) % 12 === U.house) links.push({ id: id, kind: kind, n: n }); }); };
      if (U.layers.natal) ORDER.forEach(function (id) { hit(id, b.c.G[id].sign, 'natal'); });
      if (U.layers.transit) ORDER.forEach(function (id) { hit(id, S.G[id].sign, 'transit'); });
      fills[U.house] = 'rgba(255,255,255,.1)';
    }
    if (U.focus) {
      var fs = focusSign(b), rgb = d3Hex(COLOR[U.focus]);
      R.graha[U.focus].aspects.forEach(function (n) { var sg = (fs + n - 1) % 12; asp[sg] = n; fills[sg] = 'rgba(69,184,230,.3)'; });
      fills[fs] = 'rgba(' + rgb + ',.3)';
    }
    return {
      start: b.c.la.sign, items: items, fills: fills, focus: U.focus, focusKind: U.focusKind,
      pick: function (x) { setFocus(U.focus === x.id && U.focusKind === x.kind ? null : x.id, x.kind); },
      house: U.house, links: links,
      lord: U.house != null ? { id: R.rashi[U.house].lord, sign: b.c.G[R.rashi[U.house].lord].sign } : null,
      pickHouse: function (sg) { U.house = U.house === sg ? null : sg; U.focus = null; A.press('data-focus', 'all'); A.touch(); },
      sig: [items.map(function (x) { return x.id + x.kind[0] + x.sign + Math.floor(x.deg) + (x.retro ? 'r' : ''); }).join(','), U.focus, U.focusKind, U.focus ? focusSign(b) : '', U.house, links.map(function (l) { return l.kind[0] + l.id + l.n; }).join(), JSON.stringify(U.layers), state.node].join('|'),
      tip: function (h, sg) {
        var nat = b.pts.filter(function (p) { return p.sign === sg; }), now = ORDER.filter(function (id) { return S.G[id].sign === sg; });
        var lines = ['House ' + (h + 1) + ', ' + sign(R, sg), 'Bindus ' + b.av.sav[sg] + ' of 56'];
        nat.forEach(function (p) { lines.push('Birth ' + shortName(R, p.id) + ' ' + A.dms(p.deg)); });
        now.forEach(function (id) { lines.push('Transit ' + shortName(R, id) + ' ' + A.dms(S.G[id].deg) + (S.G[id].retro && id !== 'ra' && id !== 'ke' ? ' R' : '')); });
        if (asp[sg]) lines.push(shortName(R, U.focus) + "'s " + ordinal(asp[sg]) + ' aspect falls here');
        var on = [];
        ORDER.forEach(function (id) {
          R.graha[id].aspects.forEach(function (n) {
            if (U.layers.natal && (b.c.G[id].sign + n - 1) % 12 === sg) on.push('birth ' + abbr(R, id) + ' ' + ordinal(n));
            if (U.layers.transit && (S.G[id].sign + n - 1) % 12 === sg) on.push('transit ' + abbr(R, id) + ' ' + ordinal(n));
          });
        });
        lines.push(on.length ? 'Aspected by ' + on.join(', ') : 'No aspects fall here');
        return lines;
      }
    };
  });

  /* ---------- orbit dial ---------- */
  function spread(items, gap) {
    var sorted = items.slice().sort(function (a, b) { return a.lon - b.lon; }), levels = [];
    sorted.forEach(function (x) {
      var l = 0;
      while (levels[l] !== undefined && Math.abs(E.delta(x.lon, levels[l])) < gap) l++;
      levels[l] = x.lon; x.level = l;
    });
    return sorted;
  }
  function transitCtx(R) {
    var S = A.S(), b = B(R);
    return {
      base: b, outerKind: 'transit', focus: U.focus, focusKind: U.focusKind, path: true, threads: U.layers.aspects,
      showInner: U.layers.natal, showOuter: U.layers.transit, top: dateOnly(S.t), sub: ageText(S.t),
      outer: ORDER.map(function (id) { var g = S.G[id]; return { id: id, lon: g.lon, sign: g.sign, deg: g.deg, nak: g.nak, pada: g.pada, retro: g.retro && id !== 'ra' && id !== 'ke' }; }),
      hits: allHits(R, b), innerName: 'Birth ', outerName: 'Transit ',
      pick: function (h) { setFocus(U.focus === h.id && U.focusKind === h.kind ? null : h.id, h.kind); }
    };
  }
  function dialDraw(el, m, time) {
    var R = A.REF(), S = A.S(); if (!R || !S) return;
    var w = el.clientWidth; if (!w) return;
    var ctx = m.ctxFn(R); if (!ctx) { m.cv.getContext('2d').clearRect(0, 0, m.cv.width, m.cv.height); m.pts = []; m.ctx = null; return; }
    m.ctx = ctx;
    var b = ctx.base, size = Math.min(w, 720), dpr = Math.min(window.devicePixelRatio || 1, 2), cv = m.cv;
    if (m.size !== size || cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); cv.style.width = size + 'px'; cv.style.height = size + 'px'; m.size = size;
    }
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, size, size);
    var cx = size / 2, cy = size / 2, RR = size / 2 - 4, TAU = Math.PI * 2, sans = 'system-ui,-apple-system,sans-serif', la = b.c.la.sign * 30;
    var ang = function (lon) { return Math.PI - (lon - la) * Math.PI / 180; };
    var at = function (a, r) { return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; };
    var rIn = RR * 0.87, rT = RR * 0.76, rN = RR * 0.5, dot = Math.max(8, RR * 0.034);
    var outerById = {}; ctx.outer.forEach(function (o) { outerById[o.id] = o; });

    c.beginPath(); c.arc(cx, cy, rIn, 0, TAU); c.fillStyle = 'rgba(13,12,41,.75)'; c.fill();
    var aspects = {}, focus = ctx.focus, own = -1;
    if (focus) {
      own = ctx.focusKind === 'natal' ? b.c.G[focus].sign : outerById[focus].sign;
      R.graha[focus].aspects.forEach(function (n) { aspects[(own + n - 1) % 12] = n; });
    }
    for (var i = 0; i < 12; i++) {
      var a1 = ang(i * 30), a2 = ang((i + 1) * 30), mid = ang(i * 30 + 15), rm = (RR + rIn) / 2, up = Math.sin(mid) < 0;
      if (i === own || aspects[i]) {
        c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, RR, a2, a1); c.closePath();
        c.fillStyle = i === own ? COLOR[focus] : '#45b8e6'; c.globalAlpha = i === own ? 0.3 : 0.26; c.fill(); c.globalAlpha = 1;
      }
      c.beginPath(); c.arc(cx, cy, RR, a2, a1); c.arc(cx, cy, rIn, a1, a2, true); c.closePath();
      c.fillStyle = i === own || aspects[i] ? 'rgba(0,0,0,0)' : (i % 2 ? 'rgba(76,68,150,.42)' : 'rgba(52,47,112,.42)');
      c.fill(); c.strokeStyle = 'rgba(224,188,120,.5)'; c.lineWidth = 1; c.stroke();
      c.save(); c.translate(cx + rm * Math.cos(mid), cy + rm * Math.sin(mid)); c.rotate(up ? mid + Math.PI / 2 : mid - Math.PI / 2);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f7ecd2'; c.font = '500 ' + Math.max(9.5, RR * 0.04) + 'px ' + sans; c.fillText(sign(R, i), 0, 0); c.restore();
      var s0 = at(a1, RR * 0.26), s1 = at(a1, rIn);
      c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y); c.strokeStyle = 'rgba(224,188,120,.16)'; c.stroke();
      var hp = at(mid, RR * 0.31); c.fillStyle = '#a9a8c6'; c.font = Math.max(9, RR * 0.032) + 'px ' + sans; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i - b.c.la.sign < 0 ? i - b.c.la.sign + 13 : i - b.c.la.sign + 1), hp.x, hp.y);
    }
    c.beginPath(); c.arc(cx, cy, rT, 0, TAU); c.strokeStyle = 'rgba(200,196,240,.14)'; c.stroke();
    c.beginPath(); c.arc(cx, cy, rN, 0, TAU); c.strokeStyle = 'rgba(224,188,120,.28)'; c.stroke();

    var nat = spread(b.pts.map(function (p) { return { id: p.id, lon: p.lon, kind: 'natal' }; }), 8);
    var tra = spread(ctx.outer.map(function (o) { return { id: o.id, lon: o.lon, kind: ctx.outerKind, retro: o.retro }; }), 8);
    var pos = { natal: {}, outer: {} };
    nat.forEach(function (x) { var r = rN - x.level * dot * 2.1; var p = at(ang(x.lon), r); x.x = p.x; x.y = p.y; pos.natal[x.id] = x; });
    tra.forEach(function (x) { var r = rT - x.level * dot * 2.1; var p = at(ang(x.lon), r); x.x = p.x; x.y = p.y; pos.outer[x.id] = x; });

    if (ctx.path && focus && ctx.focusKind === 'transit' && ctx.showOuter) {
      var span = { mo: 3, me: 30, ve: 30, su: 30, ma: 60, ju: 180, sa: 300, ra: 180, ke: 180 }[focus] * DAY, n = 44, base = rT + dot + 3;
      for (var k = 0; k < n; k++) {
        var f0 = k / n - 0.5, f1 = (k + 1) / n - 0.5, p0 = at(ang(E.lonAt(focus, S.t + f0 * span * 2, state.node)), base), p1 = at(ang(E.lonAt(focus, S.t + f1 * span * 2, state.node)), base);
        c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.strokeStyle = COLOR[focus]; c.globalAlpha = f0 < 0 ? 0.2 + (f0 + 0.5) * 0.5 : 0.9 - f0; c.lineWidth = 2; c.stroke();
      }
      c.globalAlpha = 1;
    }
    if (ctx.threads && ctx.showInner && ctx.showOuter) {
      var pulse = 0.55 + 0.35 * Math.sin(time * 2.4);
      ctx.hits.forEach(function (h) {
        var from = pos.outer[h.id], to = pos.natal[h.on]; if (!from || !to) return;
        c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(to.x, to.y);
        c.setLineDash(h.n === 1 ? [] : [4, 4]); c.strokeStyle = COLOR[h.id]; c.lineWidth = 1.6;
        c.globalAlpha = (focus && (ctx.focusKind === 'natal' ? h.on !== focus : h.id !== focus) ? 0.15 : pulse) * (1 - h.orb / (ORB * 1.6)); c.stroke();
      });
      c.setLineDash([]); c.globalAlpha = 1;
    }
    m.pts = [];
    function drawDot(x) {
      var dim = focus && x.id !== focus ? 0.35 : 1, col = COLOR[x.id];
      m.pts.push(x); c.globalAlpha = dim;
      if (x.kind === 'natal') {
        c.fillStyle = col; c.beginPath(); c.arc(x.x, x.y, dot * 0.92, 0, TAU); c.fill();
        c.fillStyle = '#14122e';
      } else {
        c.save(); c.shadowColor = col; c.shadowBlur = x.kind === 'transit' ? 12 : 4; c.fillStyle = '#17163a'; c.beginPath(); c.arc(x.x, x.y, dot, 0, TAU); c.fill(); c.restore();
        if (x.kind === 'partner') c.setLineDash([3, 2]);
        c.strokeStyle = x.retro ? '#f0694a' : col; c.lineWidth = 1.8; c.beginPath(); c.arc(x.x, x.y, dot, 0, TAU); c.stroke(); c.setLineDash([]);
        c.fillStyle = col;
      }
      if ((focus === x.id && ctx.focusKind === x.kind) || (m.hover && m.hover.id === x.id && m.hover.kind === x.kind)) { c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.arc(x.x, x.y, dot + 4, 0, TAU); c.stroke(); }
      c.font = '700 ' + Math.max(8.5, dot * 0.96) + 'px ' + sans; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(abbr(R, x.id), x.x, x.y + 0.5); c.globalAlpha = 1;
    }
    if (ctx.showInner) nat.forEach(drawDot);
    if (ctx.showOuter) tra.forEach(drawDot);
    c.fillStyle = '#f3eee2'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '500 ' + Math.max(11, RR * 0.052) + 'px ' + sans; c.fillText(ctx.top, cx, cy - RR * 0.05);
    c.fillStyle = '#a9a8c6'; c.font = Math.max(9.5, RR * 0.036) + 'px ' + sans; c.fillText(ctx.sub, cx, cy + RR * 0.04);
  }
  function dialTip(el, m) {
    var R = A.REF(); if (!m.hover || !R || !m.ctx) { m.tip.hidden = true; return; }
    var ctx = m.ctx, b = ctx.base, x = m.hover;
    var p = x.kind === 'natal' ? b.pts.filter(function (q) { return q.id === x.id; })[0] : ctx.outer.filter(function (q) { return q.id === x.id; })[0];
    if (!p) { m.tip.hidden = true; return; }
    m.tip.replaceChildren(
      make('b', null, (x.kind === 'natal' ? ctx.innerName : ctx.outerName) + shortName(R, x.id)),
      make('div', null, sign(R, p.sign) + ' ' + A.dms(p.deg) + ', house ' + houseOf(b, p.sign)),
      make('div', null, R.nakshatra[p.nak].name + ', pada ' + (p.pada + 1))
    );
    m.tip.hidden = false;
    var tw = m.tip.offsetWidth, th = m.tip.offsetHeight;
    m.tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, x.mx + 14)) + 'px';
    m.tip.style.top = Math.max(0, Math.min(el.clientHeight - th, x.my + 14)) + 'px';
  }
  function dial(nameOf, ctxFn) {
    dash.draw(nameOf, {
      mount: function (el) {
        el.replaceChildren();
        var cv = document.createElement('canvas'), tip = make('div', 'gl-tip'); tip.hidden = true;
        el.appendChild(cv); el.appendChild(tip);
        var m = { cv: cv, tip: tip, pts: [], size: 0, hover: null, ctxFn: ctxFn, ctx: null };
        function nearest(ev) {
          var r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, best = null, dist = 20;
          m.pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y); if (d < dist) { dist = d; best = p; } });
          return best ? { id: best.id, kind: best.kind, mx: x, my: y } : null;
        }
        cv.addEventListener('pointermove', function (ev) { m.hover = nearest(ev); dialTip(el, m); });
        cv.addEventListener('pointerleave', function () { m.hover = null; tip.hidden = true; });
        cv.addEventListener('click', function (ev) { var h = nearest(ev); if (h && h.id !== 'la' && m.ctx) m.ctx.pick(h); });
        m.off = A.on(A.frameSubs, function (now) { if (!el.closest('[hidden]')) dialDraw(el, m, REDUCED ? 0 : now / 1000); });
        return m;
      },
      update: function (el, m) { A.ensure(); dialDraw(el, m, 0); },
      unmount: function (el, m) { if (m && m.off) m.off(); }
    });
  }
  dial('t-dial', transitCtx);

  /* ---------- transit river ---------- */
  var rv = { key: '' };
  function windowFor(t) {
    var span = SPANS[U.span];
    if (U.winStart == null || t < U.winStart || t > U.winStart + span) U.winStart = Math.max(t - 0.15 * span, Math.min(T0, t));
    return { start: U.winStart, span: span };
  }
  function riverData(R, b, win) {
    var key = pk() + '|' + Math.round(win.start) + '|' + win.span + '|' + state.node;
    if (rv.key === key) return rv;
    var NS = 420, dt = win.span / NS, ids = ORDER.filter(function (id) { return id !== 'mo' || win.span <= 100 * DAY; });
    var moon = b.c.G.mo.sign, lanes = [], hits = [], fastOK = win.span <= 1100 * DAY;
    ids.forEach(function (id) {
      var lons = [], segs = [], retro = [], cur = null, rstart = null, row = R.graha[id];
      for (var i = 0; i <= NS; i++) lons.push(E.lonAt(id, win.start + i * dt, state.node));
      for (i = 0; i < NS; i++) {
        var sg = Math.floor(lons[i] / 30), ta = win.start + i * dt, tb = ta + dt;
        if (!cur || cur.sign !== sg) { cur = { a: ta, b: tb, sign: sg, house: houseOf(b, sg), good: row.gocharGood.indexOf(((sg - moon + 12) % 12) + 1) >= 0 }; segs.push(cur); }
        else cur.b = tb;
        var isR = id !== 'ra' && id !== 'ke' && E.delta(lons[i + 1], lons[i]) < 0;
        if (isR && rstart == null) rstart = ta;
        if (!isR && rstart != null) { retro.push([rstart, ta]); rstart = null; }
      }
      if (rstart != null) retro.push([rstart, win.start + win.span]);
      if (id !== 'mo' && (fastOK || id === 'ju' || id === 'sa' || id === 'ra' || id === 'ke')) {
        [1].concat(row.aspects).forEach(function (n) {
          var off = (n - 1) * 30;
          b.pts.forEach(function (p) {
            for (var j = 0; j < NS; j++) {
              var d0 = E.delta(lons[j] + off, p.lon), d1 = E.delta(lons[j + 1] + off, p.lon);
              if (Math.abs(d0) < 20 && Math.abs(d1) < 20 && (d0 < 0) !== (d1 < 0)) {
                var a = win.start + j * dt, z = a + dt;
                for (var q = 0; q < 14; q++) { var mid = (a + z) / 2; if ((E.delta(E.lonAt(id, mid, state.node) + off, p.lon) < 0) === (d0 < 0)) a = mid; else z = mid; }
                hits.push({ t: z, id: id, on: p.id, n: n });
              }
            }
          });
        });
      }
      lanes.push({ id: id, segs: segs, retro: retro });
    });
    hits.sort(function (x, y) { return x.t - y.t; });
    rv = { key: key, lanes: lanes, hits: hits, start: win.start, span: win.span };
    return rv;
  }
  function ticks(start, span) {
    var out = [], end = start + span, d = new Date(start), step = span > 8000 * DAY ? 5 : span > 1500 * DAY ? 2 : 1, y = d.getUTCFullYear();
    if (span > 800 * DAY) {
      for (var yr = Math.ceil(y / step) * step; ; yr += step) {
        var t = Date.UTC(yr, 0, 1);
        if (t > end) break;
        if (t >= start) out.push({ t: t, label: String(yr) });
      }
      return out;
    }
    var every = span > 200 * DAY ? 2 : 1, m = d.getUTCMonth() + 1;
    for (var i = 0; i < 40; i++) {
      var tt = Date.UTC(y, m + i * every, 1); if (tt > end) break;
      out.push({ t: tt, label: new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(tt) + (new Date(tt).getUTCMonth() < every ? ' ' + new Date(tt).getUTCFullYear() : '') });
    }
    return out;
  }
  function riverBuild(el, m, R, b, win) {
    var data = riverData(R, b, win), w = el.clientWidth || 640, L = w < 560 ? 34 : 112, RP = 6, X = function (ms) { return L + Math.max(0, Math.min(1, (ms - win.start) / win.span)) * (w - L - RP); };
    var rowH = 24, top = 22, dashaH = 20, satH = 16, H = top + dashaH + satH + 8 + data.lanes.length * rowH + 4;
    var root = svg('svg', { width: '100%', viewBox: '0 0 ' + w + ' ' + H, role: 'img', 'aria-label': 'Timeline of transits through the birth chart houses', style: 'display:block; touch-action: pan-y; cursor: ew-resize' });
    function label(y, s, col) { root.appendChild(svg('text', { x: 0, y: y, fill: col || '#a9a8c6', 'font-size': 11, 'dominant-baseline': 'central' }, s)); }
    ticks(win.start, win.span).forEach(function (t) {
      var x = X(t.t);
      root.appendChild(svg('line', { x1: x, x2: x, y1: top - 4, y2: H, stroke: 'rgba(224,188,120,.14)' }));
      root.appendChild(svg('text', { x: x + 3, y: 9, fill: '#a9a8c6', 'font-size': 10.5, 'dominant-baseline': 'central', style: 'font-variant-numeric: tabular-nums' }, t.label));
    });
    /* dasha */
    label(top + dashaH / 2 - 1, L > 40 ? 'Dasha' : 'Da');
    var periods = [];
    b.dasha.list.forEach(function (md) {
      if (md.end < win.start || md.start > win.start + win.span) return;
      if (win.span > 30 * N.YEAR * 0.9) periods.push(md); else periods = periods.concat(N.subPeriods(b.dasha.seq, md.lord, md.start, md.years));
    });
    periods.forEach(function (p) {
      if (p.end < win.start || p.start > win.start + win.span) return;
      var x0 = X(p.start), x1 = X(p.end);
      root.appendChild(svg('rect', { x: x0, y: top, width: Math.max(1, x1 - x0 - 1), height: dashaH - 3, fill: COLOR[p.lord], 'fill-opacity': 0.7, rx: 2 }));
      if (x1 - x0 > 18) root.appendChild(svg('text', { x: (x0 + x1) / 2, y: top + (dashaH - 3) / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 10, 'font-weight': 600, fill: '#14122e', 'pointer-events': 'none' }, abbr(R, p.lord)));
    });
    /* saturn cycles */
    var ySat = top + dashaH;
    label(ySat + satH / 2 - 1, L > 40 ? 'Saturn cycle' : 'SC');
    b.cycles.forEach(function (c) {
      if (c.end < win.start || c.start > win.start + win.span) return;
      var x0 = X(c.start), x1 = X(c.end);
      root.appendChild(svg('rect', { x: x0, y: ySat + 1, width: Math.max(1, x1 - x0), height: satH - 6, rx: 2, fill: c.kind === 'sade' ? '#8796f6' : 'rgba(135,150,246,.45)' }));
      if (x1 - x0 > 56) root.appendChild(svg('text', { x: (x0 + x1) / 2, y: ySat + 1 + (satH - 6) / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 9, fill: '#14122e', 'pointer-events': 'none' }, c.kind === 'sade' ? 'Sade Sati' : 'Dhaiya'));
    });
    /* lanes */
    var y0 = top + dashaH + satH + 8;
    m.laneY = y0; m.rowH = rowH; m.lanes = data.lanes; m.X0 = L; m.Xw = w - L - RP;
    data.lanes.forEach(function (lane, i) {
      var y = y0 + i * rowH, g = svg('g', { opacity: U.focus && U.focus !== lane.id ? 0.3 : 1 });
      g.appendChild(svg('circle', { cx: 5, cy: y + (rowH - 4) / 2, r: 4.5, fill: COLOR[lane.id] }));
      if (L > 40) g.appendChild(svg('text', { x: 15, y: y + (rowH - 4) / 2, fill: '#f3eee2', 'font-size': 11.5, 'dominant-baseline': 'central' }, shortName(R, lane.id)));
      else g.appendChild(svg('text', { x: 13, y: y + (rowH - 4) / 2, fill: '#f3eee2', 'font-size': 10.5, 'dominant-baseline': 'central' }, abbr(R, lane.id)));
      lane.segs.forEach(function (s) {
        var x0 = X(s.a), x1 = X(s.b);
        g.appendChild(svg('rect', { x: x0, y: y, width: Math.max(1, x1 - x0 - 1), height: rowH - 4, rx: 2, fill: s.good ? 'rgba(111,207,155,.42)' : 'rgba(240,105,74,.28)' }));
        if (x1 - x0 > 13) g.appendChild(svg('text', { x: (x0 + x1) / 2, y: y + (rowH - 4) / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 10.5, fill: '#f3eee2', 'pointer-events': 'none', style: 'font-variant-numeric: tabular-nums' }, String(s.house)));
      });
      lane.retro.forEach(function (r) { var a = X(r[0]), z = X(r[1]); g.appendChild(svg('line', { x1: a, x2: z, y1: y + rowH - 5, y2: y + rowH - 5, stroke: '#f0694a', 'stroke-width': 2 })); });
      data.hits.forEach(function (h) {
        if (h.id !== lane.id || h.n !== 1) return;
        var x = X(h.t), cy = y + 2;
        g.appendChild(svg('path', { d: 'M' + x + ' ' + (cy - 3) + 'l3 3l-3 3l-3 -3z', fill: '#ffffff', stroke: '#14122e', 'stroke-width': 0.6 }));
      });
      root.appendChild(g);
    });
    m.head = svg('line', { y1: top - 6, y2: H, stroke: '#ffffff', 'stroke-width': 2 });
    root.appendChild(m.head);
    m.root = root; m.tip = m.tip || make('div', 'gl-tip'); m.tip.hidden = true;
    el.replaceChildren(root, m.tip);
    function time(ev) { var r = root.getBoundingClientRect(), f = (ev.clientX - r.left) / r.width * w; return win.start + Math.max(0, Math.min(1, (f - L) / (w - L - RP))) * win.span; }
    var down = false;
    root.addEventListener('pointerdown', function (ev) {
      var r = root.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width * w, fy = (ev.clientY - r.top) / r.height * H;
      if (fx < L) { var i = Math.floor((fy - y0) / rowH); if (data.lanes[i]) setFocus(U.focus === data.lanes[i].id ? null : data.lanes[i].id); return; }
      down = true; try { root.setPointerCapture(ev.pointerId); } catch (e) {}
      A.setTime(time(ev));
    });
    root.addEventListener('pointermove', function (ev) {
      if (down) { A.setTime(time(ev)); }
      var r = root.getBoundingClientRect(), fy = (ev.clientY - r.top) / r.height * H, fx = (ev.clientX - r.left) / r.width * w, i = Math.floor((fy - y0) / rowH), lane = data.lanes[i];
      if (!lane || fx < L) { m.tip.hidden = true; return; }
      var t = time(ev), sg = null; lane.segs.forEach(function (s) { if (t >= s.a && t < s.b) sg = s; });
      if (!sg) { m.tip.hidden = true; return; }
      m.tip.replaceChildren(make('b', null, dateOnly(t)), make('div', null, shortName(R, lane.id) + ' in ' + sign(R, sg.sign) + ', house ' + sg.house), make('div', null, sg.good ? 'Favourable from the Moon' : 'Less favourable from the Moon'));
      m.tip.hidden = false;
      var sc = r.width / w;
      m.tip.style.left = Math.max(0, Math.min(el.clientWidth - m.tip.offsetWidth, fx * sc + 12)) + 'px';
      m.tip.style.top = Math.max(0, fy * sc - m.tip.offsetHeight - 6) + 'px';
    });
    root.addEventListener('pointerup', function () { down = false; });
    root.addEventListener('pointercancel', function () { down = false; });
    root.addEventListener('pointerleave', function () { m.tip.hidden = true; });
    m.X = X;
  }
  function riverPaint(el, m) {
    var R = A.REF(), S = A.S(); if (!R || !S || el.closest('[hidden]')) return;
    var b = B(R), win = windowFor(S.t), w = el.clientWidth || 640, k = pk() + '|' + Math.round(win.start) + '|' + win.span + '|' + state.node + '|' + w + '|' + U.focus;
    if (m.k !== k) { m.k = k; riverBuild(el, m, R, b, win); }
    var x = m.X(S.t); m.head.setAttribute('x1', x); m.head.setAttribute('x2', x);
  }
  dash.draw('t-river', {
    mount: function (el) { el.replaceChildren(); var m = { k: '' }; m.off = A.on(A.subs, function () { riverPaint(el, m); }); return m; },
    update: function (el, m) { A.ensure(); m.k = ''; riverPaint(el, m); },
    unmount: function (el, m) { if (m && m.off) m.off(); }
  });

  /* ---------- transit tables ---------- */
  live('t-gochar', function (el) {
    var R = A.REF(), S = A.S(); if (!R || !S) { el.replaceChildren(); return; }
    var b = B(R), k = ORDER.map(function (id) { var g = S.G[id]; return id + g.sign + Math.floor(g.deg * 10) + (g.retro ? 'r' : ''); }).join() + U.focus + state.node + pk();
    if (el._sig === k) return; el._sig = k;
    var rows = ORDER.map(function (id) {
      var g = S.G[id], r = R.graha[id], tr = make('tr', 'gl-go' + (U.focus === id ? ' gl-now' : '')), inside = b.pts.filter(function (p) { return p.sign === g.sign; }).map(function (p) { return shortName(R, p.id); });
      var fromMoon = ((g.sign - b.c.G.mo.sign + 12) % 12) + 1, good = r.gocharGood.indexOf(fromMoon) >= 0;
      var c0 = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw'); sw.style.background = COLOR[id];
      w.appendChild(sw); w.appendChild(make('span', null, A.pname(r))); c0.appendChild(w); tr.appendChild(c0);
      tr.appendChild(make('td', null, sign(R, g.sign) + ' ' + Math.floor(g.deg) + '°' + (g.retro && id !== 'ra' && id !== 'ke' ? ' R' : '')));
      tr.appendChild(make('td', null, String(houseOf(b, g.sign))));
      tr.appendChild(make('td', 'gl-hide-sm', inside.join(', ') || '—'));
      var e = make('td'); e.appendChild(make('span', 'gl-chip ' + (good ? 'good' : 'bad'), good ? 'Favourable' : 'Less favourable')); tr.appendChild(e);
      tr.appendChild(make('td', 'gl-r', String(b.av.sav[g.sign])));
      tr.appendChild(make('td', 'gl-r', b.av.bav[id] ? String(b.av.bav[id][g.sign]) : '—'));
      tr.addEventListener('click', function () { setFocus(U.focus === id ? null : id); });
      return tr;
    });
    el.replaceChildren.apply(el, rows);
  });
  /* Upcoming sign changes and stations, the same events as the first page, placed in this chart's houses. */
  var up = { key: '', at: 0, list: [], first: 0 };
  function upcoming(t) {
    var real = performance.now(), key = state.node;
    if (up.key === key && t >= up.from && t < up.first && (state.mode === 'live' || real - up.at < 500 || Math.abs(t - up.from) < 3600000)) return up.list;
    var list = [];
    ORDER.forEach(function (id) {
      if (id === 'ke') return;
      var ing = E.nextIngress(id, t, state.node);
      if (ing) { var e1 = E.nextIngress(id, ing.at + 60000, state.node); list.push({ at: ing.at, id: id, type: 'sign', sign: ing.sign, end: e1 ? e1.at : null }); }
      var st = E.nextStation(id, t);
      if (st) { var e2 = E.nextStation(id, st.at + 3600000); list.push({ at: st.at, id: id, type: 'station', goes: st.goes, sign: Math.floor(E.lonAt(id, st.at, state.node) / 30), end: e2 ? e2.at : null }); }
    });
    list.sort(function (x, y) { return x.at - y.at; });
    up = { key: key, at: real, from: t, list: list, first: list.length ? list[0].at : Infinity };
    return list;
  }
  function inText(ms, now) {
    var a = Math.abs(ms - now), d = Math.floor(a / DAY), h = Math.floor((a % DAY) / 3600000), m = Math.floor((a % 3600000) / 60000);
    if (d >= 60) return Math.round(d / 30.44) + ' months';
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm';
  }
  live('t-upcoming', function (el) {
    var R = A.REF(), S = A.S(); if (!R || !S) { el.replaceChildren(); return; }
    var b = B(R), list = upcoming(S.t).slice(0, 14);
    var k = pk() + state.tz + list.map(function (e) { return e.id + e.type + Math.round(e.at / 60000); }).join() + '|' + Math.floor(S.t / 60000);
    if (el._sig === k) return; el._sig = k;
    el.replaceChildren.apply(el, list.map(function (ev) {
      var tr = make('tr', 'gl-go'), g = R.graha[ev.id];
      tr.appendChild(make('td', null, A.dayYearHm(ev.at)));
      tr.appendChild(make('td', 'gl-sub', inText(ev.at, S.t)));
      var c0 = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw'); sw.style.background = COLOR[ev.id];
      w.appendChild(sw); w.appendChild(make('span', null, ev.id === 'ra' ? 'Rahu and Ketu (nodes)' : A.pname(g))); c0.appendChild(w); tr.appendChild(c0);
      var td = make('td');
      if (ev.type === 'sign') td.textContent = ev.id === 'ra' ? 'Enter ' + sign(R, ev.sign) + ' and ' + sign(R, (ev.sign + 6) % 12) : 'Enters ' + sign(R, ev.sign);
      else td.appendChild(make('span', 'gl-chip ' + (ev.goes === 'retrograde' ? 'bad' : 'good'), ev.goes === 'retrograde' ? 'Turns retrograde' : 'Turns direct'));
      tr.appendChild(td);
      var hs = make('td'), hn = houseOf(b, ev.sign);
      if (ev.id === 'ra' && ev.type === 'sign') hs.textContent = 'Houses ' + hn + ' and ' + houseOf(b, (ev.sign + 6) % 12);
      else {
        hs.appendChild(document.createTextNode('House ' + hn));
        if (ev.type === 'station') hs.appendChild(make('div', 'gl-sub', 'in ' + sign(R, ev.sign)));
      }
      tr.appendChild(hs);
      var last = make('td');
      if (ev.end) {
        var days = (ev.end - ev.at) / DAY;
        last.appendChild(document.createTextNode(A.dayYearHm(ev.end)));
        last.appendChild(make('div', 'gl-sub', (days < 10 ? days.toFixed(1) : String(Math.round(days))) + ' days'));
      } else last.textContent = '—';
      tr.appendChild(last);
      tr.addEventListener('click', function () { A.setTime(ev.at + 60000); });
      return tr;
    }));
  });

  /* ---------- people: every added page shares this one template ---------- */
  var store = null, pendingHash = location.hash.indexOf('#p-') === 0 ? location.hash.slice(3) : null;
  U.err = ''; U.hint = ''; U.storeState = 'loading';
  function zonedUtc(date, time, tz) {
    var m = /^(\d+)-(\d+)-(\d+)$/.exec(date), h = /^(\d+):(\d+)/.exec(time);
    if (!m || !h) return null;
    var want = Date.UTC(+m[1], +m[2] - 1, +m[3], +h[1], +h[2]), guess = want;
    var f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
    for (var i = 0; i < 4; i++) {
      var o = {}; f.formatToParts(guess).forEach(function (x) { o[x.type] = +x.value; });
      guess += want - Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second);
    }
    return guess;
  }
  function toPerson(id, d) {
    if (!d || typeof d.name !== 'string' || typeof d.tz !== 'string' || typeof d.lat !== 'number' || typeof d.lon !== 'number') return null;
    try {
      var utc = zonedUtc(String(d.date), String(d.time), d.tz);
      if (utc == null || isNaN(utc)) return null;
      return { id: id, name: d.name.slice(0, 40), place: String(d.place || '').slice(0, 80), lat: d.lat, lon: d.lon, tz: d.tz, utc: utc, base: utc, basePlace: { place: String(d.place || '').slice(0, 80), lat: d.lat, lon: d.lon, tz: d.tz }, added: +d.added || 0 };
    } catch (e) { return null; }
  }
  function sortPeople() { PEOPLE.sort(function (a, b) { return a.added - b.added; }); }
  function setPerson(p) {
    PER = p; T0 = p.utc; U.focus = null; U.house = null; U.nfocus = null; U.nhouse = null; if (U.syn) { U.syn.focus = null; U.syn.house = null; } U.focusKind = 'transit'; U.md = null; U.winStart = null; rv = { key: '' };
    A.press('data-focus', 'all'); A.touch();
  }
  function tabKey(p) { return 'p-' + p.id; }
  function openPerson(p) {
    setPerson(p);
    A.showPage('uc', true);
    A.press('data-page', tabKey(p));
    dash.setLink(tabKey(p));
    showDelete(false);
    each('#person-delete', function (n) { n.hidden = false; });
    U.rnote = ''; syncRectify();
  }
  function goSky() { setPerson(BLANK); A.showPage('sky', true); }
  function showDelete(asking) {
    each('#delete-ask', function (n) { n.hidden = !asking; });
    each('#delete-start', function (n) { n.hidden = asking; });
  }
  function each(sel, fn) { document.querySelectorAll(sel).forEach(fn); }
  function field(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
  function setField(id, v) { each('#' + id, function (n) { n.value = v; }); }
  function fail(msg) { U.err = msg; A.touch(); }

  keyed('p-tabs', function () { return PEOPLE.map(function (p) { return p.id + p.name; }).join() + state.page + PER.id; }, function (el) {
    el.replaceChildren.apply(el, PEOPLE.map(function (p) {
      var b = make('button', 'gl-tab', p.name); b.type = 'button';
      b.setAttribute('data-page', tabKey(p));
      b.setAttribute('aria-pressed', String(state.page === 'uc' && PER.id === p.id));
      b.addEventListener('click', function () { openPerson(p); });
      return b;
    }));
  });
  dash.draw('add-places', function (el) {
    var R = A.REF(); if (!R) { el.replaceChildren(); return; }
    el.replaceChildren.apply(el, R.city.map(function (c) { var o = document.createElement('option'); o.value = c.name + ', ' + (c.country === 'India' ? c.state : c.country); return o; }));
  });
  dash.draw('add-zones', function (el) {
    var z = []; try { z = Intl.supportedValuesOf('timeZone'); } catch (e) {}
    el.replaceChildren.apply(el, z.map(function (t) { var o = document.createElement('option'); o.value = t; return o; }));
  });
  live('add-err', function (el) { setText(el, U.err); });
  live('add-hint', function (el) { setText(el, U.hint); });
  live('add-store', function (el) {
    setText(el, U.storeState === 'none' ? 'Saving isn\'t available in this browser, so a page added here lasts only until you reload.' : '');
  });

  function placeLookup(text) {
    var R = A.REF(); if (!R) return null;
    var parts = text.toLowerCase().split(','), q = parts[0].trim(), where = (parts[1] || '').trim();
    var named = R.city.filter(function (c) { return c.name.toLowerCase() === q; });
    return named.filter(function (c) { return where && ((c.state || '').toLowerCase() === where || c.country.toLowerCase() === where); })[0] || named[0] || null;
  }
  each('#add-place', function (n) {
    n.addEventListener('change', function () {
      var c = placeLookup(field('add-place'));
      if (c) { setField('add-lat', c.lat); setField('add-lon', c.lon); setField('add-tz', c.tz); U.hint = 'Coordinates and time zone filled in. You can adjust them below.'; }
      else U.hint = 'This place isn\'t in the list, so please enter its coordinates and time zone below.';
      A.touch();
    });
  });
  function closeAdd() { each('#add-person', function (n) { n.hidden = true; }); each('#tab-add', function (n) { n.setAttribute('aria-expanded', 'false'); }); }
  each('#tab-add', function (n) {
    n.addEventListener('click', function () {
      var f = document.getElementById('add-person'), open = f && f.hidden;
      each('#add-person', function (x) { x.hidden = !open; });
      n.setAttribute('aria-expanded', String(!!open));
      U.err = ''; A.touch();
      if (open) requestAnimationFrame(function () { ['add-places', 'add-zones', 'add-err', 'add-hint', 'add-store'].forEach(function (d) { try { dash.draw(d); } catch (e) {} }); });
    });
  });
  each('#add-cancel', function (n) { n.addEventListener('click', closeAdd); });
  each('#add-save', function (n) {
    n.addEventListener('click', function () {
      var name = field('add-name'), date = field('add-date'), time = field('add-time'), place = field('add-place'), lat = parseFloat(field('add-lat')), lon = parseFloat(field('add-lon')), tz = field('add-tz');
      var c = placeLookup(place);
      if (c && isNaN(lat) && isNaN(lon)) { lat = c.lat; lon = c.lon; tz = tz || c.tz; }
      if (!name) return fail('Please enter a name.');
      if (name.length > 40) return fail('Please keep the name to 40 characters or fewer.');
      var yr = parseInt(date, 10);
      if (!date || !(yr >= 1800 && yr <= 2100)) return fail('Please enter a birth date between the years 1800 and 2100.');
      if (!time) return fail('Please enter a birth time.');
      if (!place) return fail('Please enter a birth place.');
      if (isNaN(lat) || Math.abs(lat) > 66) return fail('Please enter a latitude between −66 and 66. Charts can\'t be calculated reliably nearer the poles.');
      if (isNaN(lon) || Math.abs(lon) > 180) return fail('Please enter a longitude between −180 and 180.');
      try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { return fail('Please choose a time zone from the list, such as Asia/Kolkata.'); }
      if (!tz) return fail('Please choose a time zone from the list, such as Asia/Kolkata.');
      var body = { name: name, date: date, time: time, place: place, lat: lat, lon: lon, tz: tz, added: Date.now() };
      var ref = store ? store.doc() : null, person = toPerson(ref ? ref.id : 'local' + Date.now(), body);
      if (!person) return fail('Those birth details could not be read. Please check them.');
      n.disabled = true;
      var done = function () {
        n.disabled = false; U.err = ''; U.hint = '';
        ['add-name', 'add-date', 'add-time', 'add-place', 'add-lat', 'add-lon'].forEach(function (id) { setField(id, ''); });
        setField('add-tz', 'Asia/Kolkata');
        if (!PEOPLE.some(function (x) { return x.id === person.id; })) PEOPLE.push(person);
        sortPeople(); closeAdd(); openPerson(person);
      };
      if (!ref) return done();
      ref.set(body).then(done, function () { n.disabled = false; fail('That page could not be saved. Please try again.'); });
    });
  });
  each('#delete-start', function (n) { n.addEventListener('click', function () { showDelete(true); }); });
  each('#delete-no', function (n) { n.addEventListener('click', function () { showDelete(false); }); });
  each('#delete-yes', function (n) {
    n.addEventListener('click', function () {
      var p = PER; if (p === BLANK) return;
      PEOPLE = PEOPLE.filter(function (x) { return x.id !== p.id; });
      Object.keys(cache).forEach(function (k) { if (k.indexOf(p.id + '|') === 0) delete cache[k]; });
      goSky(); A.touch();
      if (store) store.doc(p.id).delete().catch(function () { PEOPLE.push(p); sortPeople(); A.touch(); });
    });
  });
  each('[data-page="sky"]', function (n) { n.addEventListener('click', function () { setPerson(BLANK); }); });

  /* People are kept in this browser's own storage, never sent anywhere. */
  (function connect() {
    var KEY = 'grahalive.people', raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { U.storeState = 'none'; return; }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(raw)); return Promise.resolve(); } catch (e) { return Promise.reject(e); }
    }
    store = {
      doc: function (id) {
        id = id || ('p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        return {
          id: id,
          set: function (b) { raw[id] = b; return save(); },
          update: function (patch) { raw[id] = Object.assign({}, raw[id] || {}, patch); return save(); },
          delete: function () { delete raw[id]; return save(); }
        };
      }
    };
    U.storeState = 'ok';
    var list = [];
    Object.keys(raw).forEach(function (id) { var p = toPerson(id, raw[id]); if (p) list.push(p); });
    PEOPLE = list; sortPeople();
    if (pendingHash) {
      var hit = PEOPLE.filter(function (q) { return q.id === pendingHash; })[0];
      pendingHash = null;
      if (hit) openPerson(hit);
    }
  })();

  /* ---------- birth time correction ---------- */
  U.rnote = '';
  function localParts(ms) {
    var o = {};
    bfmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).forEach(function (x) { o[x.type] = x.value; });
    return { date: o.year + '-' + o.month + '-' + o.day, time: o.hour + ':' + o.minute };
  }
  function placeChanged() { var b = PER.basePlace; return b.lat !== PER.lat || b.lon !== PER.lon || b.tz !== PER.tz || b.place !== PER.place; }
  function syncPlaceFields() {
    each('#r-place', function (n) { if (document.activeElement !== n) n.value = PER.place; });
    each('#r-lat', function (n) { if (document.activeElement !== n) n.value = PER.lat; });
    each('#r-lon', function (n) { if (document.activeElement !== n) n.value = PER.lon; });
  }
  function moved() { Object.keys(cache).forEach(function (k) { if (k.indexOf(PER.id + '|') === 0) delete cache[k]; }); rv = { key: '' }; U.rnote = ''; }
  function setPlace(place, lat, lon, tz) {
    var lp = localParts(PER.utc);
    PER.place = place; PER.lat = lat; PER.lon = lon;
    if (tz !== PER.tz) { PER.tz = tz; var u = zonedUtc(lp.date, lp.time, tz); if (u != null && !isNaN(u)) { PER.utc = u; T0 = u; } }
    moved(); syncRectify();
  }
  function syncRectify() {
    syncPlaceFields();
    var changed = PER.utc !== PER.base || placeChanged();
    each('#r-save', function (n) { n.hidden = !changed; n.disabled = false; });
    each('#r-undo', function (n) { n.hidden = !changed; });
    A.touch();
  }
  function shiftBirth(min) {
    moved();
    PER.utc += min * 60000; T0 = PER.utc;
    syncRectify();
  }
  text('r-time', function () { var p = localParts(T0); return bfmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(T0) + ', ' + p.time; });
  /* Minutes the birth clock time has moved from the saved one, read in each place's own time zone. */
  function clockShift() {
    var b = PER.basePlace, o = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: b.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(PER.base).forEach(function (x) { o[x.type] = x.value; });
    var ref = zonedUtc(o.year + '-' + o.month + '-' + o.day, o.hour + ':' + o.minute, PER.tz);
    return ref == null || isNaN(ref) ? 0 : Math.round((PER.utc - ref) / 60000);
  }
  function moonNote(R) {
    if (PER.utc === PER.base) return '';
    var was = Math.floor(E.lonAt('mo', PER.base, state.node) * 27 / 360), now = Math.floor(E.lonAt('mo', PER.utc, state.node) * 27 / 360);
    return was === now || !R ? '' : '. The Moon moves from ' + R.nakshatra[was].name + ' to ' + R.nakshatra[now].name + ', which changes the dasha and every tara';
  }
  text('r-diff', function (R) {
    return rdiffText() + moonNote(R);
  });
  function rdiffText() {
    var d = clockShift();
    if (U.rnote) return U.rnote;
    if (placeChanged()) return 'Place changed from ' + (PER.basePlace.place || 'the recorded place') + (d ? ', time ' + (d > 0 ? '+' : '−') + Math.abs(d) + ' min' : '') + ', not saved yet';
    if (!d) return 'As entered';
    return (d > 0 ? '+' : '−') + Math.abs(d) + ' min from the saved time';
  }
  each('[data-shift]', function (n) { n.addEventListener('click', function () { shiftBirth(+n.getAttribute('data-shift')); }); });
  each('#r-undo', function (n) {
    n.addEventListener('click', function () {
      var b = PER.basePlace;
      PER.place = b.place; PER.lat = b.lat; PER.lon = b.lon; PER.tz = b.tz;
      PER.utc = PER.base; T0 = PER.base; moved(); syncRectify();
    });
  });
  each('#r-place', function (n) {
    n.addEventListener('change', function () {
      var c = placeLookup(String(n.value || ''));
      if (c) setPlace(c.name + ', ' + (c.country === 'India' ? c.state : c.country), c.lat, c.lon, c.tz);
      else { U.rnote = 'That place isn\'t in the list. Enter its latitude and longitude next to it instead.'; A.touch(); }
    });
  });
  each('#r-lat, #r-lon', function (n) {
    n.addEventListener('change', function () {
      var la = parseFloat(field('r-lat')), lo = parseFloat(field('r-lon'));
      if (isNaN(la) || isNaN(lo) || Math.abs(la) > 66 || Math.abs(lo) > 180) { U.rnote = 'Latitude must be between −66 and 66, and longitude between −180 and 180.'; A.touch(); return; }
      var named = field('r-place') || PER.place;
      setPlace(named === PER.basePlace.place && (la !== PER.basePlace.lat || lo !== PER.basePlace.lon) ? named + ' (adjusted)' : named, la, lo, PER.tz);
    });
  });
  each('#r-save', function (n) {
    n.addEventListener('click', function () {
      var p = PER; if (p === BLANK) return;
      var lp = localParts(p.utc), done = function () { p.base = p.utc; p.basePlace = { place: p.place, lat: p.lat, lon: p.lon, tz: p.tz }; U.rnote = 'Saved: ' + lp.time + ' at ' + p.place; syncRectify(); };
      if (!store) return done();
      n.disabled = true;
      store.doc(p.id).update({ date: lp.date, time: lp.time, place: p.place, lat: p.lat, lon: p.lon, tz: p.tz }).then(done, function () { n.disabled = false; U.rnote = 'Could not save the correction. Please try again.'; A.touch(); });
    });
  });

  /* ---------- synastry: a second chart laid over this one ---------- */
  U.syn = { partners: {}, base: 'me', focus: null, focusKind: 'natal', house: null, role: 'groom', err: '' };
  var pcache = {};
  function chartFor(R, p) {
    var k = p.id + '|' + p.utc + '|' + p.lat + ',' + p.lon + '|' + state.node;
    if (pcache[k]) return pcache[k];
    var c = N.chart(p.utc, p.lat, p.lon, state.node), grahas = ORDER.map(function (id) { return R.graha[id]; });
    pcache[k] = { c: c, pts: [c.la].concat(ORDER.map(function (id) { return c.G[id]; })), dasha: N.dasha(c.G.mo, p.utc, R.nakshatra[c.G.mo.nak].lord, grahas), person: p };
    return pcache[k];
  }
  function partner() { return U.syn.partners[PER.id] || null; }
  function pkey() { var p = partner(); return p ? p.id + '|' + p.utc + '|' + p.lat + ',' + p.lon + '|' + U.syn.base + '|' + U.syn.role : 'none'; }
  function synPair(R) {
    var p = partner(); if (!p) return null;
    var me = B(R), them = chartFor(R, p);
    return { me: me, them: them, p: p, base: U.syn.base === 'me' ? me : them, other: U.syn.base === 'me' ? them : me,
      baseName: U.syn.base === 'me' ? PER.name : p.name, otherName: U.syn.base === 'me' ? p.name : PER.name };
  }
  function crossHits(R, from, onto) {
    var out = [];
    ORDER.forEach(function (id) { var g = from.c.G[id]; out = out.concat(N.contactsOf(id, g.lon, 0, onto.pts, R.graha[id].aspects, ORB)); });
    return out.sort(function (x, y) { return x.orb - y.orb; });
  }
  function setSynFocus(id, kind) { U.syn.focus = id; U.syn.focusKind = kind || 'natal'; if (id) U.syn.house = null; A.touch(); }

  text('s-name', function () { var p = partner(); return p ? p.name : 'a second person'; });
  text('s-name2', function () { var p = partner(); return p ? p.name : 'Second person'; });
  text('s-name3', function () { var p = partner(); return p ? p.name : 'Second person'; });
  text('s-intro', function () {
    var p = partner();
    return p ? 'Comparing ' + PER.name + ' with ' + p.name + ', born ' + new Intl.DateTimeFormat('en-GB', { timeZone: p.tz, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(p.utc) + (p.place ? ' in ' + p.place : '') + '.'
      : 'Choose a saved chart or enter a second person\'s birth details to compare the two charts.';
  });
  live('s-err', function (el) { setText(el, U.syn.err); });
  dash.draw('s-choose', function (sel) {
    var opts = [new Option('Choose a saved chart', '')];
    PEOPLE.forEach(function (p) { if (p.id !== PER.id) opts.push(new Option(p.name, p.id)); });
    sel.replaceChildren.apply(sel, opts);
    var cur = partner(); sel.value = cur && opts.some(function (o) { return o.value === cur.id; }) ? cur.id : '';
    sel.onchange = function () {
      var id = sel.value, p = PEOPLE.filter(function (q) { return q.id === id; })[0];
      if (p) { U.syn.partners[PER.id] = p; U.syn.err = ''; U.syn.focus = null; U.syn.house = null; A.touch(); }
    };
  });
  keyed('s-show', function () { return pkey() + PEOPLE.length; }, function (el) {
    each('[data-syn-body]', function (n) { n.hidden = !partner(); });
    el.replaceChildren();
    try { dash.draw('s-choose'); } catch (e) {}
  });
  each('#s-place', function (n) {
    n.addEventListener('change', function () {
      var c = placeLookup(field('s-place'));
      if (c) { setField('s-lat', c.lat); setField('s-lon', c.lon); setField('s-tz', c.tz); }
    });
  });
  each('#s-go', function (n) {
    n.addEventListener('click', function () {
      var nm = field('s-name-in'), date = field('s-date'), time = field('s-time'), place = field('s-place'), lat = parseFloat(field('s-lat')), lon = parseFloat(field('s-lon')), tz = field('s-tz') || 'Asia/Kolkata';
      var c = placeLookup(place);
      if (c && isNaN(lat) && isNaN(lon)) { lat = c.lat; lon = c.lon; tz = c.tz; }
      var bad = !nm ? 'Please enter the second person\'s name.' : !date || !(parseInt(date, 10) >= 1800 && parseInt(date, 10) <= 2100) ? 'Please enter a birth date between the years 1800 and 2100.' :
        !time ? 'Please enter a birth time.' : isNaN(lat) || Math.abs(lat) > 66 ? 'Please pick a listed place or enter a latitude between −66 and 66.' : isNaN(lon) || Math.abs(lon) > 180 ? 'Please enter a longitude between −180 and 180.' : '';
      if (!bad) { try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { bad = 'Please choose a time zone from the list, such as Asia/Kolkata.'; } }
      if (bad) { U.syn.err = bad; A.touch(); return; }
      var p = toPerson('x' + Date.now(), { name: nm.slice(0, 40), date: date, time: time, place: place, lat: lat, lon: lon, tz: tz, added: 0 });
      if (!p) { U.syn.err = 'Those birth details could not be read. Please check them.'; A.touch(); return; }
      U.syn.partners[PER.id] = p; U.syn.err = ''; U.syn.focus = null; U.syn.house = null; A.touch();
    });
  });
  each('[data-sbase]', function (n) { n.addEventListener('click', function () { U.syn.base = n.getAttribute('data-sbase'); U.syn.focus = null; U.syn.house = null; A.press('data-sbase', U.syn.base); A.touch(); }); });
  each('[data-role]', function (n) { n.addEventListener('click', function () { U.syn.role = n.getAttribute('data-role'); A.press('data-role', U.syn.role); A.touch(); }); });

  /* synastry lens */
  diamond('s-lens', function (R) {
    var x = synPair(R);
    if (!x) return { start: 0, items: [], fills: {}, sig: 'none', extraKey: 'none', tip: function (h) { return ['House ' + (h + 1)]; } };
    var items = [], fills = {}, links = [], asp = {}, base = x.base, other = x.other, so = U.syn;
    natalItems(R, base, false).forEach(function (i) { items.push(i); });
    other.pts.forEach(function (p) { if (p.id !== 'la') items.push({ id: p.id, kind: 'partner', sign: p.sign, deg: p.deg, ab: abbr(R, p.id), retro: p.retro && p.id !== 'ra' && p.id !== 'ke' }); });
    if (so.house != null) {
      ORDER.forEach(function (id) {
        R.graha[id].aspects.forEach(function (n) {
          if ((base.c.G[id].sign + n - 1) % 12 === so.house) links.push({ id: id, kind: 'natal', n: n });
          if ((other.c.G[id].sign + n - 1) % 12 === so.house) links.push({ id: id, kind: 'partner', n: n });
        });
      });
      fills[so.house] = 'rgba(255,255,255,.1)';
    }
    if (so.focus) {
      var fs = (so.focusKind === 'natal' ? base : other).c.G[so.focus].sign;
      R.graha[so.focus].aspects.forEach(function (n) { var sg = (fs + n - 1) % 12; asp[sg] = n; fills[sg] = 'rgba(69,184,230,.3)'; });
      fills[fs] = 'rgba(' + d3Hex(COLOR[so.focus]) + ',.3)';
    }
    return {
      start: base.c.la.sign, items: items, fills: fills, focus: so.focus, focusKind: so.focusKind, house: so.house, links: links, extraKey: pkey(),
      lord: so.house != null ? { id: R.rashi[so.house].lord, sign: base.c.G[R.rashi[so.house].lord].sign } : null,
      pick: function (i) { setSynFocus(so.focus === i.id && so.focusKind === i.kind ? null : i.id, i.kind); },
      pickHouse: function (sg) { so.house = so.house === sg ? null : sg; so.focus = null; A.touch(); },
      sig: [so.focus, so.focusKind, so.house, links.map(function (l) { return l.kind[0] + l.id + l.n; }).join(), state.node].join('|'),
      tip: function (h, sg) {
        var lines = ['House ' + (h + 1) + ' of ' + x.baseName + ', ' + sign(R, sg)];
        base.pts.forEach(function (p) { if (p.sign === sg) lines.push(x.baseName + ': ' + shortName(R, p.id) + ' ' + A.dms(p.deg)); });
        other.pts.forEach(function (p) { if (p.sign === sg && p.id !== 'la') lines.push(x.otherName + ': ' + shortName(R, p.id) + ' ' + A.dms(p.deg)); });
        if (asp[sg]) lines.push(shortName(R, so.focus) + "'s " + ordinal(asp[sg]) + ' aspect falls here');
        return lines;
      }
    };
  });
  dial('s-dial', function (R) {
    var x = synPair(R); if (!x) return null;
    return {
      base: x.base, outerKind: 'partner', focus: U.syn.focus, focusKind: U.syn.focusKind, path: false, threads: true, showInner: true, showOuter: true,
      outer: ORDER.map(function (id) { var g = x.other.c.G[id]; return { id: id, lon: g.lon, sign: g.sign, deg: g.deg, nak: g.nak, pada: g.pada, retro: g.retro && id !== 'ra' && id !== 'ke' }; }),
      hits: crossHits(R, x.other, x.base), top: x.baseName, sub: 'with ' + x.otherName, innerName: x.baseName + ': ', outerName: x.otherName + ': ',
      pick: function (h) { setSynFocus(U.syn.focus === h.id && U.syn.focusKind === h.kind ? null : h.id, h.kind); }
    };
  });

  /* two navamsa charts */
  function navData(R, ch) {
    var items = natalItems(R, ch, true);
    return { start: ch.c.la.nav, items: items, fills: {}, sig: 'd9', extraKey: pkey(),
      tip: function (h, sg) { return ['House ' + (h + 1) + ', ' + sign(R, sg)].concat(items.filter(function (i) { return i.sign === sg; }).map(function (i) { return name(R, i.id); })); } };
  }
  diamond('s-d9-a', function (R, b) { return navData(R, b); });
  diamond('s-d9-b', function (R) { var p = partner(); return p ? navData(R, chartFor(R, p)) : { start: 0, items: [], fills: {}, sig: 'none', extraKey: 'none', tip: function () { return ['—']; } }; });

  /* Ashtakoota guna milan. Vashya, Gana and Graha Maitri tables follow onlinejyotish.com (bride rows, groom columns). */
  var VARNA = { Brahmin: 4, Kshatriya: 3, Vaishya: 2, Shudra: 1 };
  var VASHYA_IX = { Chatushpada: 0, Manava: 1, Jalachara: 2, Vanachara: 3, Keeta: 4 };
  var VASHYA = [[2, 1, 1, 0, 1], [1, 2, 0.5, 0, 1], [1, 0.5, 2, 1, 1], [0, 0, 1, 2, 0], [1, 0, 1, 0, 2]];
  var YONI_IX = ['Horse', 'Elephant', 'Sheep', 'Serpent', 'Dog', 'Cat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Deer', 'Monkey', 'Mongoose', 'Lion'];
  var YONI = [
    [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1], [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0], [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
    [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2], [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1], [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
    [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2], [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1], [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
    [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1], [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1], [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
    [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2], [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4]];
  var MAITRI_IX = { su: 0, mo: 1, ma: 2, me: 3, ju: 4, ve: 5, sa: 6 };
  var MAITRI = [[5, 5, 5, 4, 5, 0, 0], [5, 5, 4, 1, 4, 0.5, 0.5], [5, 4, 5, 0.5, 5, 3, 0.5], [4, 1, 0.5, 5, 0.5, 5, 4], [5, 4, 5, 0.5, 5, 0.5, 3], [0, 0.5, 3, 5, 0.5, 5, 5], [0, 0.5, 0.5, 4, 3, 5, 5]];
  var GANA_IX = { Deva: 0, Manushya: 1, Rakshasa: 2 };
  var GANA = [[6, 6, 0], [5, 6, 0], [1, 0, 6]];
  function vashyaOf(R, mo) {
    if (mo.sign === 8) return mo.deg < 15 ? 'Manava' : 'Chatushpada';
    if (mo.sign === 9) return mo.deg < 15 ? 'Chatushpada' : 'Jalachara';
    return R.rashi[mo.sign].vashya;
  }
  function guna(R, groom, bride) {
    var g = groom.c.G.mo, b = bride.c.G.mo, gn = R.nakshatra[g.nak], bn = R.nakshatra[b.nak], rows = [];
    var gv = R.rashi[g.sign].varna, bv = R.rashi[b.sign].varna;
    rows.push({ k: 'Varna', what: 'Temperament and spiritual outlook', g: gv, b: bv, pts: VARNA[gv] >= VARNA[bv] ? 1 : 0, max: 1 });
    var gw = vashyaOf(R, g), bw = vashyaOf(R, b);
    rows.push({ k: 'Vashya', what: 'Mutual attraction and influence', g: gw, b: bw, pts: VASHYA[VASHYA_IX[bw]][VASHYA_IX[gw]], max: 2 });
    var t1 = ((g.nak - b.nak + 27) % 27) + 1, t2 = ((b.nak - g.nak + 27) % 27) + 1, ok = function (x) { return [3, 5, 7].indexOf(x % 9) < 0; };
    rows.push({ k: 'Tara', what: 'Health and well-being through the birth stars', g: gn.name, b: bn.name, pts: (ok(t1) ? 1.5 : 0) + (ok(t2) ? 1.5 : 0), max: 3 });
    rows.push({ k: 'Yoni', what: 'Physical and instinctive compatibility', g: gn.yoni, b: bn.yoni, pts: YONI[YONI_IX.indexOf(bn.yoni)][YONI_IX.indexOf(gn.yoni)], max: 4 });
    var gl = R.rashi[g.sign].lord, bl = R.rashi[b.sign].lord;
    rows.push({ k: 'Graha Maitri', what: 'Friendship of the Moon sign lords', g: shortName(R, gl), b: shortName(R, bl), pts: MAITRI[MAITRI_IX[bl]][MAITRI_IX[gl]], max: 5 });
    rows.push({ k: 'Gana', what: 'Nature: divine, human or fierce', g: gn.gana, b: bn.gana, pts: GANA[GANA_IX[bn.gana]][GANA_IX[gn.gana]], max: 6 });
    var d = ((g.sign - b.sign + 12) % 12) + 1, badB = [2, 12, 5, 9, 6, 8].indexOf(d) >= 0;
    rows.push({ k: 'Bhakoot', what: 'Moon sign placement: family welfare and prosperity', g: sign(R, g.sign), b: sign(R, b.sign), pts: badB ? 0 : 7, max: 7, dosha: badB ? d + '/' + (14 - d > 12 ? 14 - d - 12 : 14 - d) : null });
    rows.push({ k: 'Nadi', what: 'Constitution and health of offspring', g: gn.nadi, b: bn.nadi, pts: gn.nadi === bn.nadi ? 0 : 8, max: 8 });
    var total = rows.reduce(function (s0, x) { return s0 + x.pts; }, 0);
    return { rows: rows, total: total };
  }
  function roles(R) { var x = synPair(R); if (!x) return null; return U.syn.role === 'groom' ? { groom: x.me, bride: x.them, gName: PER.name, bName: x.p.name } : { groom: x.them, bride: x.me, gName: x.p.name, bName: PER.name }; }
  function fmtPts(v) { return v % 1 ? v.toFixed(1) : String(v); }
  text('s-guna-total', function (R) { var r0 = roles(R); return r0 ? fmtPts(guna(R, r0.groom, r0.bride).total) + ' of 36' : '—'; });
  text('s-guna-verdict', function (R) {
    var r0 = roles(R); if (!r0) return '';
    var t = guna(R, r0.groom, r0.bride).total;
    return t < 18 ? 'Below 18, the traditional minimum for a recommended match.' : t < 25 ? 'Between 18 and 24: an average match by the traditional count.' : t < 33 ? 'Between 25 and 32: a good match by the traditional count.' : '33 or more: an excellent match by the traditional count.';
  });
  keyed('s-guna', function () { return pkey(); }, function (el, R) {
    var r0 = roles(R); if (!r0) { el.replaceChildren(); return; }
    var gm = guna(R, r0.groom, r0.bride);
    var rows = gm.rows.map(function (x) {
      var tr = make('tr'), c0 = make('td'); c0.appendChild(document.createTextNode(x.k)); c0.appendChild(make('div', 'gl-sub', x.what)); tr.appendChild(c0);
      tr.appendChild(make('td', null, x.g)); tr.appendChild(make('td', null, x.b));
      var pt = make('td', 'gl-r'), bar = make('span', 'gl-gbar'), fill = make('i'); fill.style.width = Math.round(x.pts / x.max * 100) + '%';
      fill.style.background = x.pts === 0 ? '#f0694a' : x.pts === x.max ? '#6fcf9b' : '#f2c14e'; bar.appendChild(fill);
      pt.appendChild(document.createTextNode(fmtPts(x.pts) + ' / ' + x.max)); pt.appendChild(bar); tr.appendChild(pt);
      return tr;
    });
    var tt = make('tr', 'gl-total'); tt.appendChild(make('td', null, 'Total')); tt.appendChild(make('td')); tt.appendChild(make('td')); tt.appendChild(make('td', 'gl-r', fmtPts(gm.total) + ' / 36'));
    rows.push(tt);
    el.replaceChildren.apply(el, rows);
  });
  text('s-groom', function (R) { var r0 = roles(R); return r0 ? r0.gName : 'Groom'; });
  text('s-bride', function (R) { var r0 = roles(R); return r0 ? r0.bName : 'Bride'; });
  text('s-role-me', function () { return PER.name; });

  /* mutual tara: count from one person's janma nakshatra to the other's stars */
  var TARA = [
    { n: 'Janma', m: 'Birth star: a shared nature, with some friction', c: 'warn' }, { n: 'Sampat', m: 'Wealth and support', c: 'good' },
    { n: 'Vipat', m: 'Danger: setbacks and strain', c: 'bad' }, { n: 'Kshema', m: 'Well-being and comfort', c: 'good' },
    { n: 'Pratyak', m: 'Obstacles and opposition', c: 'bad' }, { n: 'Sadhana', m: 'Achievement: helps goals succeed', c: 'good' },
    { n: 'Naidhana', m: 'Destruction: the hardest tara', c: 'bad' }, { n: 'Mitra', m: 'Friendship', c: 'good' },
    { n: 'Parama Mitra', m: 'Close friendship', c: 'good' }];
  function taraOf(fromNak, toNak) { var count = ((toNak - fromNak + 27) % 27) + 1; return { count: count, t: TARA[(count - 1) % 9], cycle: Math.floor((count - 1) / 9) + 1 }; }
  function taraLine(R, fromName, fromCh, toName, toCh) {
    var x = taraOf(fromCh.c.G.mo.nak, toCh.c.G.mo.nak);
    return [x.t.n + ' (' + x.count + ')', 'From ' + fromName + "'s " + R.nakshatra[fromCh.c.G.mo.nak].name + ' to ' + toName + "'s " + R.nakshatra[toCh.c.G.mo.nak].name + ': ' + x.t.m.toLowerCase()];
  }
  pair('s-tara-ab', function (R) { var x = synPair(R); return x ? taraLine(R, PER.name, x.me, x.p.name, x.them) : ['—', '']; });
  pair('s-tara-ba', function (R) { var x = synPair(R); return x ? taraLine(R, x.p.name, x.them, PER.name, x.me) : ['—', '']; });
  text('s-tara-h1', function () { var p = partner(); return (p ? p.name : 'Second person') + "'s planet, as a tara from " + PER.name + "'s birth star"; });
  text('s-tara-h2', function () { var p = partner(); return PER.name + "'s planet, as a tara from " + (p ? p.name : 'the second person') + "'s birth star"; });
  keyed('s-tara', function () { return pkey(); }, function (el, R) {
    var x = synPair(R); if (!x) { el.replaceChildren(); return; }
    var cell = function (fromCh, p) {
      var td = make('td'), tt = taraOf(fromCh.c.G.mo.nak, p.nak);
      td.appendChild(document.createTextNode(R.nakshatra[p.nak].name + ' '));
      td.appendChild(make('span', 'gl-chip ' + tt.t.c, tt.t.n));
      return td;
    };
    el.replaceChildren.apply(el, ['la'].concat(ORDER).map(function (id) {
      var tr = make('tr'), c0 = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw'); sw.style.background = COLOR[id] || COLOR.la;
      w.appendChild(sw); w.appendChild(make('span', null, id === 'la' ? 'Lagna' : shortName(R, id))); c0.appendChild(w); tr.appendChild(c0);
      tr.appendChild(cell(x.me, id === 'la' ? x.them.c.la : x.them.c.G[id]));
      tr.appendChild(cell(x.them, id === 'la' ? x.me.c.la : x.me.c.G[id]));
      return tr;
    }));
  });

  /* doshas and Manglik */
  function manglik(ch) {
    var m = ch.c.G.ma.sign, fromL = ((m - ch.c.la.sign + 12) % 12) + 1, fromM = ((m - ch.c.G.mo.sign + 12) % 12) + 1, bad = [1, 2, 4, 7, 8, 12];
    return { l: bad.indexOf(fromL) >= 0, m: bad.indexOf(fromM) >= 0, fromL: fromL, fromM: fromM };
  }
  keyed('s-dosha', function () { return pkey(); }, function (el, R) {
    var x = synPair(R), r0 = roles(R); if (!x) { el.replaceChildren(); return; }
    var gm = guna(R, r0.groom, r0.bride), out = [], add = function (t, why, cls) { var li = make('li'); li.appendChild(make('span', 'gl-chip ' + cls, t)); li.appendChild(document.createTextNode(' ' + why)); out.push(li); };
    var nadi = gm.rows[7], bh = gm.rows[6];
    if (nadi.pts === 0) add('Nadi dosha', 'Both Moons are in ' + nadi.g + ' nadi. Tradition treats this as serious, though it is often set aside when the birth nakshatras or Moon signs differ in particular ways.', 'bad');
    else add('No Nadi dosha', 'The nadis differ: ' + nadi.g + ' and ' + nadi.b + '.', 'good');
    if (bh.pts === 0) add('Bhakoot dosha', 'The Moon signs sit ' + bh.dosha + ' from each other. It is commonly cancelled when both Moon signs share a lord or their lords are friends.', 'bad');
    else add('No Bhakoot dosha', 'The Moon signs are in a favourable relation.', 'good');
    var a = manglik(x.me), b2 = manglik(x.them), am = a.l || a.m, bm = b2.l || b2.m;
    var mtext = function (nm, k) { return nm + ': Mars in house ' + k.fromL + ' from Lagna and ' + k.fromM + ' from the Moon' + (k.l || k.m ? ' (Manglik' + (k.l && k.m ? ' from both' : k.l ? ' from Lagna' : ' from the Moon') + ')' : ' (not Manglik)'); };
    add(am && bm ? 'Both Manglik' : am || bm ? 'One is Manglik' : 'Neither is Manglik', mtext(PER.name, a) + '. ' + mtext(x.p.name, b2) + '.' + (am && bm ? ' When both are Manglik, tradition counts it as balanced.' : am || bm ? ' Tradition advises a closer look when only one is Manglik.' : ''), am !== bm ? 'warn' : 'good');
    el.replaceChildren.apply(el, out);
  });

  /* cross-chart links */
  var KEY = { 'mo-mo': 1, 'su-mo': 1, 'mo-su': 1, 've-ma': 1, 'ma-ve': 1, 'la-mo': 1, 'mo-la': 1, 'la-su': 1, 'su-la': 1, 've-la': 1, 'la-ve': 1, 'ju-mo': 1, 'mo-ju': 1, 'ju-la': 1, 'la-ju': 1 };
  live('s-links', function (el) {
    var R = A.REF(); if (!R) { el.replaceChildren(); return; }
    var x = synPair(R); if (!x) { el._sig = ''; el.replaceChildren(); return; }
    var k = pkey(); if (el._sig === k) return; el._sig = k;
    var list = crossHits(R, x.them, x.me).map(function (h) { return { from: x.p.name, to: PER.name, h: h }; })
      .concat(crossHits(R, x.me, x.them).map(function (h) { return { from: PER.name, to: x.p.name, h: h }; }))
      .sort(function (a, b) { return a.h.orb - b.h.orb; });
    var seen = {};
    list = list.filter(function (e) {
      if (e.h.n !== 1 && e.h.n !== 7) return true;
      var k = [e.from + e.h.id, e.to + e.h.on].sort().join('|') + e.h.n;
      if (seen[k]) return false; seen[k] = 1; return true;
    }).slice(0, 16);
    if (!list.length) { var tr0 = make('tr'), td0 = make('td', 'gl-sub', 'No planet of one chart is within ' + ORB + '° of a point in the other.'); td0.colSpan = 4; tr0.appendChild(td0); el.replaceChildren(tr0); return; }
    el.replaceChildren.apply(el, list.map(function (e) {
      var tr = make('tr'), c0 = make('td');
      c0.appendChild(document.createTextNode(e.from + "'s " + shortName(R, e.h.id) + (e.h.n === 1 ? ' with ' : e.h.n === 7 ? ' opposite ' : ' → ') + e.to + "'s " + shortName(R, e.h.on)));
      if (KEY[e.h.id + '-' + e.h.on]) { c0.appendChild(document.createTextNode(' ')); c0.appendChild(make('span', 'gl-chip good', 'Key pair')); }
      tr.appendChild(c0);
      tr.appendChild(make('td', null, howHit(e.h)));
      tr.appendChild(make('td', 'gl-r', e.h.orb.toFixed(1) + '°'));
      return tr;
    }));
  });
  /* house overlay */
  keyed('s-overlay', function () { return pkey(); }, function (el, R) {
    var x = synPair(R); if (!x) { el.replaceChildren(); return; }
    el.replaceChildren.apply(el, ORDER.map(function (id) {
      var tr = make('tr'), c0 = make('td'), w = make('div', 'gl-graha'), sw = make('span', 'gl-sw'); sw.style.background = COLOR[id];
      w.appendChild(sw); w.appendChild(make('span', null, shortName(R, id))); c0.appendChild(w); tr.appendChild(c0);
      var a = x.me.c.G[id], b2 = x.them.c.G[id];
      tr.appendChild(make('td', null, sign(R, a.sign) + ', in ' + x.p.name + "'s house " + (((a.sign - x.them.c.la.sign + 12) % 12) + 1)));
      tr.appendChild(make('td', null, sign(R, b2.sign) + ', in ' + PER.name + "'s house " + (((b2.sign - x.me.c.la.sign + 12) % 12) + 1)));
      return tr;
    }));
  });
  text('s-ov-a', function () { return PER.name + "'s planets"; });
  text('s-ov-b', function () { var p = partner(); return (p ? p.name : 'Second person') + "'s planets"; });
  /* dasha side by side, at the chosen time */
  function dashaLine(R, ch) { var at = N.dashaAt(ch.dasha, A.S().t); return at ? [dashaName(R, at), 'Sub-period ends ' + dateOnly(at.pd ? at.pd.end : at.md.end)] : ['—', 'Before birth']; }
  pair('s-dasha-a', function (R, b) { return dashaLine(R, b); });
  pair('s-dasha-b', function (R) { var p = partner(); return p ? dashaLine(R, chartFor(R, p)) : ['—', '']; });
  pair('s-moons', function (R) {
    var x = synPair(R); if (!x) return ['—', ''];
    var d = ((x.them.c.G.mo.sign - x.me.c.G.mo.sign + 12) % 12) + 1;
    return [sign(R, x.me.c.G.mo.sign) + ' and ' + sign(R, x.them.c.G.mo.sign), 'Moons are ' + d + '/' + (d === 1 ? 1 : 14 - d) + ' from each other, ' + R.rashi[x.me.c.G.mo.sign].element + ' with ' + R.rashi[x.them.c.G.mo.sign].element];
  });
  pair('s-lagnas', function (R) {
    var x = synPair(R); if (!x) return ['—', ''];
    var h = ((x.them.c.la.sign - x.me.c.la.sign + 12) % 12) + 1;
    return [sign(R, x.me.c.la.sign) + ' and ' + sign(R, x.them.c.la.sign), x.p.name + "'s Lagna falls in " + PER.name + "'s house " + h];
  });

  /* ---------- relationship insights: the main synastry factors, scored by simple rules ---------- */
  function signPt(ch, id) { return id === 'la' ? ch.c.la : ch.c.G[id]; }
  var THEMES = [
    { k: 'emo', t: 'Emotional bond', lead: ['The emotional bond is the heart of this match', 'There is a clear emotional connection', 'The emotional link is gentle rather than intense', 'Emotionally, the charts touch only lightly'] },
    { k: 'rom', t: 'Romance and attraction', lead: ['Attraction between you is strong and obvious', 'There is real romantic chemistry', 'Attraction is present but understated', 'Romance is not where these charts speak loudest'] },
    { k: 'com', t: 'Communication and companionship', lead: ['You talk and think easily together', 'Conversation and companionship come fairly naturally', 'Understanding each other\'s way of thinking takes some effort', 'Your minds work differently, so communication needs care'] },
    { k: 'long', t: 'Commitment and the long term', lead: ['The charts carry strong signatures of a lasting partnership', 'There are good foundations for commitment', 'Commitment rests on choice more than on chart signatures', 'The classic long-term signatures are thin here'] },
    { k: 'fric', t: 'Friction and growth', lead: ['This pairing carries real tension that will need conscious handling', 'Expect some recurring friction points', 'Friction is mild and manageable', 'Very little in the charts points to conflict'] }];
  /* Pair rules: [planet in one chart, planet in the other, theme weights, what the link means] */
  var PAIRS = [
    ['mo', 'mo', { emo: 3, com: 1 }, 'the Moons, so moods and emotional needs are felt in a similar register'],
    ['mo', 've', { emo: 3, rom: 2 }, 'Moon and Venus, one of the sweetest bonds, bringing affection, care and ease'],
    ['su', 'mo', { emo: 2, long: 2, com: 1 }, 'Sun and Moon, a classic marriage contact where one\'s purpose meets the other\'s feelings'],
    ['ve', 'ma', { rom: 3, fric: 1 }, 'Venus and Mars, the clearest sign of physical attraction and desire'],
    ['ve', 've', { rom: 2, com: 1 }, 'the two Venuses, shared tastes in love, pleasure and beauty'],
    ['su', 've', { rom: 2, emo: 1 }, 'Sun and Venus, warmth, admiration and enjoyment of each other'],
    ['la', 've', { rom: 2 }, 'Venus and the Lagna, where one is drawn to the other\'s very presence'],
    ['la', 'mo', { emo: 2 }, 'the Moon and the Lagna, an instinctive sense of comfort with each other'],
    ['me', 'me', { com: 3 }, 'the two Mercuries, minds that move at the same pace'],
    ['me', 'mo', { com: 2, emo: 1 }, 'Mercury and the Moon, the ability to put feelings into words for each other'],
    ['su', 'su', { com: 1, long: 1 }, 'the two Suns, similar aims and sense of self'],
    ['ju', 'mo', { long: 2, emo: 1 }, 'Jupiter and the Moon, generosity and emotional protection'],
    ['ju', 've', { long: 2, rom: 1 }, 'Jupiter and Venus, a blessing on love and shared happiness'],
    ['ju', 'la', { long: 2 }, 'Jupiter and the Lagna, goodwill and growth through each other'],
    ['sa', 'mo', { long: 2, fric: 2 }, 'Saturn and the Moon, a binding, dutiful tie that can feel cool or heavy at times'],
    ['sa', 've', { long: 2, fric: 2 }, 'Saturn and Venus, loyalty and seriousness in love, with times of restraint'],
    ['sa', 'su', { long: 1, fric: 2 }, 'Saturn and the Sun, respect mixed with a sense of being judged or held back'],
    ['ma', 'mo', { rom: 1, fric: 3 }, 'Mars and the Moon, passion that turns quickly into hurt feelings'],
    ['ma', 'ma', { rom: 1, fric: 2 }, 'the two Mars, high energy that can compete'],
    ['ma', 'su', { fric: 2, rom: 1 }, 'Mars and the Sun, drive and rivalry'],
    ['ra', 've', { rom: 2, fric: 2 }, 'Rahu and Venus, a magnetic, sometimes obsessive fascination'],
    ['ra', 'mo', { emo: 1, fric: 2 }, 'Rahu and the Moon, unsettled, intense emotions'],
    ['ke', 'mo', { emo: 1, fric: 1 }, 'Ketu and the Moon, a sense of old familiarity with moments of distance'],
    ['ke', 've', { rom: 1, fric: 1 }, 'Ketu and Venus, a past-life feel to the attraction, at times detached']];
  var HOUSES_MEAN = {
    1: { emo: 1, rom: 2, t: '1st house, where it is felt as part of the other\'s identity' },
    5: { rom: 3, emo: 1, t: '5th house of romance, play and children' },
    7: { long: 3, rom: 2, t: '7th house of partnership and marriage' },
    8: { rom: 2, fric: 1, t: '8th house of intimacy and shared depths' },
    4: { emo: 2, t: '4th house of home and inner comfort' },
    11: { com: 2, t: '11th house of friendship and shared hopes' },
    6: { fric: 2, t: '6th house of conflict and daily friction' },
    12: { fric: 1, emo: 1, t: '12th house of sacrifice and private bonds' } };
  function strength(R, ca, ida, cb, idb) {
    var a = signPt(ca, ida), b = signPt(cb, idb), d = Math.abs(E.delta(a.lon, b.lon));
    if (a.sign === b.sign) return { s: d <= 5 ? 3 : d <= 10 ? 2 : 1, how: 'conjunct, ' + d.toFixed(0) + '° apart' };
    var dist = ((b.sign - a.sign + 12) % 12) + 1, opp = Math.abs(180 - d);
    if (ida === 'ra' || ida === 'ke' || idb === 'ra' || idb === 'ke') return null;
    if (dist === 7) return { s: opp <= 5 ? 3 : opp <= 10 ? 2 : 1, how: 'opposite each other' };
    if (ida !== 'la' && R.graha[ida].aspects.indexOf(dist) >= 0) return { s: 1, how: 'by ' + ordinal(dist) + ' aspect' };
    return null;
  }
  function report(R, x) {
    var A1 = { ch: x.me, nm: PER.name }, B1 = { ch: x.them, nm: x.p.name }, sc = { emo: 0, rom: 0, com: 0, long: 0, fric: 0 }, ev = { emo: [], rom: [], com: [], long: [], fric: [] };
    var push = function (w, themes, txt) { for (var k in themes) { sc[k] += themes[k] * w; ev[k].push({ w: themes[k] * w, t: txt }); } };
    var nm = function (id) { return id === 'la' ? 'Lagna' : shortName(R, id); };
    PAIRS.forEach(function (rule) {
      [[A1, B1], [B1, A1]].forEach(function (pq, i) {
        if (i === 1 && rule[0] === rule[1]) return;
        var st = strength(R, pq[0].ch, rule[0], pq[1].ch, rule[1]);
        if (!st && rule[0] !== 'la' && rule[1] !== 'la' && rule[0].match(/^(mo|ve|su|me)$/) && rule[1].match(/^(mo|ve|su|me|ma)$/)) st = strength(R, pq[1].ch, rule[1], pq[0].ch, rule[0]);
        if (st) push(st.s, rule[2], pq[0].nm + "'s " + nm(rule[0]) + ' and ' + pq[1].nm + "'s " + nm(rule[1]) + ' are ' + st.how + ': ' + rule[3] + '.');
      });
    });
    [[A1, B1], [B1, A1]].forEach(function (pq) {
      ['mo', 've', 'ma', 'su', 'me'].forEach(function (id) {
        var h = ((pq[0].ch.c.G[id].sign - pq[1].ch.c.la.sign + 12) % 12) + 1, m = HOUSES_MEAN[h];
        if (!m) return;
        var themes = {}; for (var k in m) if (k !== 't') themes[k] = m[k];
        if (id === 'ma' && (h === 1 || h === 7 || h === 8)) themes.fric = (themes.fric || 0) + 1;
        push(id === 'mo' || id === 've' ? 1.5 : 1, themes, pq[0].nm + "'s " + shortName(R, id) + ' falls in ' + pq[1].nm + "'s " + m.t + '.');
      });
      var s7 = (pq[0].ch.c.la.sign + 6) % 12, lord = R.rashi[s7].lord;
      if (pq[1].ch.c.la.sign === s7 || pq[1].ch.c.G.mo.sign === s7) push(3, { long: 3 }, pq[1].nm + "'s " + (pq[1].ch.c.la.sign === s7 ? 'Lagna' : 'Moon') + ' sits in ' + pq[0].nm + "'s 7th sign, " + sign(R, s7) + ', the strongest classic marriage signature.');
      if (pq[0].ch.c.G[lord].sign === pq[1].ch.c.la.sign) push(2, { long: 2 }, pq[0].nm + "'s 7th lord " + shortName(R, lord) + ' sits in ' + pq[1].nm + "'s Lagna sign.");
    });
    var r0 = roles(R), gm = guna(R, r0.groom, r0.bride), nadi = gm.rows[7].pts === 0;
    if (nadi) push(2, { fric: 2 }, 'Guna Milan finds Nadi dosha, which tradition takes seriously for health and family.');
    var dn = ((x.them.c.la.nav - x.me.c.la.nav + 12) % 12) + 1;
    if ([1, 7, 5, 9].indexOf(dn) >= 0) push(2, { long: 2 }, 'The Navamsa Lagnas, ' + sign(R, x.me.c.la.nav) + ' and ' + sign(R, x.them.c.la.nav) + ', support the marriage promise.');
    if ([6, 8].indexOf(dn) >= 0) push(2, { fric: 1, long: -1 }, 'The Navamsa Lagnas sit 6/8 from each other, asking for extra effort in married life.');
    var cap = { emo: 16, rom: 18, com: 10, long: 16, fric: 22 };
    var levels = {};
    THEMES.forEach(function (th) { var v = Math.max(0, Math.min(1, sc[th.k] / cap[th.k])); levels[th.k] = v; });
    var lvl = function (v) { return v >= 0.7 ? 0 : v >= 0.4 ? 1 : v >= 0.18 ? 2 : 3; };
    var sections = THEMES.map(function (th) {
      var v = levels[th.k], items = ev[th.k].sort(function (p, q) { return q.w - p.w; }), seen = {}, top = [];
      items.forEach(function (i) { if (!seen[i.t] && top.length < 3) { seen[i.t] = 1; top.push(i.t); } });
      var body = th.lead[lvl(v)] + '.';
      if (top.length) body += ' ' + top.join(' ');
      else body += ' None of the main personal-planet links for this theme are present.';
      return { t: th.t, k: th.k, v: v, body: body };
    });
    var pos = ['emo', 'rom', 'com', 'long'].sort(function (p, q) { return levels[q] - levels[p]; });
    var label = { emo: 'emotional', rom: 'romantic', com: 'mental', long: 'long-term' };
    var f = levels.fric, strong = levels[pos[0]], weak = pos[3];
    var overview = 'This relationship is led by its ' + label[pos[0]] + ' side, supported by the ' + label[pos[1]] + ' connection, while the ' + label[weak] + ' side is the least emphasised. ' +
      (f >= 0.55 ? 'There is notable friction as well, so the bond is likely to feel intense: rewarding when worked with, testing when ignored.' : f >= 0.3 ? 'Some friction runs alongside, enough to keep things lively and to show where each needs to give way.' : 'Friction is low, so the relationship should feel comparatively easy day to day.') +
      (levels.long >= 0.4 && strong >= 0.4 ? ' Taken together, the charts point to a bond with both feeling and staying power.' : levels.long < 0.18 ? ' The commitment signatures are light, so lasting stability depends more on shared choice and effort than on the charts.' : '');
    var closing = (levels.rom >= 0.4 && levels.emo < 0.18 ? 'Attraction runs ahead of emotional understanding here, so investing in talking about feelings will matter. ' : '') +
      (levels.emo >= 0.4 && levels.rom < 0.18 ? 'Care and comfort run ahead of passion here; consciously making room for romance keeps the spark alive. ' : '') +
      (levels.fric >= 0.4 ? 'The friction points named above are the places to be patient, and they tend to soften when each person understands what the other planet needs. ' : '') +
      'As with all synastry, these are tendencies drawn from the charts, and how two people choose to live them matters most.';
    return { overview: overview, sections: sections, closing: closing };
  }
  keyed('s-report', function () { return pkey(); }, function (el, R) {
    var x = synPair(R); if (!x) { el.replaceChildren(); return; }
    var rp = report(R, x), kids = [make('p', 'gl-rep-lead', rp.overview)];
    rp.sections.forEach(function (sct) {
      var box = make('section', 'gl-rep-sec'), head = make('div', 'gl-rep-head');
      head.appendChild(make('h4', null, sct.t));
      var bar = make('span', 'gl-rep-bar'), fill = make('i'); fill.style.width = Math.round(sct.v * 100) + '%';
      fill.style.background = sct.k === 'fric' ? '#f0694a' : '#6fcf9b'; bar.appendChild(fill); head.appendChild(bar);
      box.appendChild(head); box.appendChild(make('p', null, sct.body)); kids.push(box);
    });
    kids.push(make('p', 'gl-rep-close', rp.closing));
    el.replaceChildren.apply(el, kids);
  });

  /* ---------- controls ---------- */
  function setFocus(id, kind) {
    U.focus = id; U.focusKind = kind || 'transit'; if (id) U.house = null; A.press('data-focus', id || 'all'); A.touch();
  }
  each('[data-focus]', function (n) { n.addEventListener('click', function () { var v = n.getAttribute('data-focus'); setFocus(v === 'all' ? null : v); }); });
  each('[data-nchart]', function (n) { n.addEventListener('click', function () { U.nchart = n.getAttribute('data-nchart'); U.nfocus = null; U.nhouse = null; A.press('data-nchart', U.nchart); A.touch(); }); });
  each('[data-layer]', function (n) {
    n.addEventListener('click', function () {
      var k = n.getAttribute('data-layer'); U.layers[k] = !U.layers[k]; n.setAttribute('aria-pressed', String(U.layers[k])); A.touch();
    });
  });
  each('[data-span]', function (n) {
    n.addEventListener('click', function () {
      U.span = n.getAttribute('data-span'); U.winStart = null; A.press('data-span', U.span); A.touch();
    });
  });
  each('[data-step]', function (n) { n.addEventListener('click', function () { A.setTime(state.t + (+n.getAttribute('data-step')) * DAY); }); });
  each('#gl-scrub', function (n) {
    n.addEventListener('input', function () { var w = windowFor(state.t); A.setTime(w.start + (+n.value / 1000) * w.span); });
  });
  A.on(A.subs, function () {
    if (state.page !== 'uc') return;
    var w = windowFor(state.t), v = String(Math.round(((state.t - w.start) / w.span) * 1000));
    each('#gl-scrub', function (n) { if (document.activeElement !== n && n.value !== v) n.value = v; });
  });
})();
