/* Birth-chart calculations for the person pages: chart points, Vimshottari dasha, ashtakavarga, Saturn cycles and transit contacts. */
(function (root) {
  var E = root.GrahaEngine;
  var DAY = 86400000, YEAR = 365.25 * DAY;
  var IDS = ['su', 'mo', 'ma', 'me', 'ju', 've', 'sa', 'ra', 'ke'];

  function point(lon) {
    var q = lon * 27 / 360;
    return { lon: lon, sign: Math.floor(lon / 30), deg: lon % 30, nak: Math.min(26, Math.floor(q)), pada: Math.min(3, Math.floor((q % 1) * 4)), nakFrac: q % 1 };
  }
  function navamsaSign(lon) { return Math.floor(((lon * 9) % 360) / 30); }

  function chart(ms, lat, lon, node) {
    var G = {};
    IDS.forEach(function (id) {
      var p = point(E.lonAt(id, ms, node));
      p.id = id; p.speed = E.speedAt(id, ms, node); p.retro = p.speed < 0; p.nav = navamsaSign(p.lon);
      G[id] = p;
    });
    var la = point(E.lagnaAt(ms, lat, lon)); la.id = 'la'; la.nav = navamsaSign(la.lon);
    return { t: ms, G: G, la: la };
  }

  /* Chara karakas: the seven planets by degree within their sign, highest first. */
  function karakas(c) {
    var names = ['Atmakaraka', 'Amatyakaraka', 'Bhratrikaraka', 'Matrikaraka', 'Putrakaraka', 'Gnatikaraka', 'Darakaraka'], out = {};
    IDS.slice(0, 7).slice().sort(function (a, b) { return c.G[b].deg - c.G[a].deg; }).forEach(function (id, i) { out[id] = names[i]; });
    return out;
  }

  /* Vimshottari: rows are { id, dashaPos, dashaYears } from the reference table. */
  function sequence(grahas) { return grahas.slice().sort(function (a, b) { return a.dashaPos - b.dashaPos; }); }
  function subPeriods(seq, lord, start, years) {
    var from = seq.map(function (g) { return g.id; }).indexOf(lord), out = [], t = start;
    for (var i = 0; i < 9; i++) {
      var g = seq[(from + i) % 9], y = years * g.dashaYears / 120, end = t + y * YEAR;
      out.push({ lord: g.id, start: t, end: end, years: y }); t = end;
    }
    return out;
  }
  function dasha(moon, birthMs, lordOfNak, grahas) {
    var seq = sequence(grahas), ids = seq.map(function (g) { return g.id; });
    var at = ids.indexOf(lordOfNak), g0 = seq[at];
    var start = birthMs - moon.nakFrac * g0.dashaYears * YEAR, out = [], t = start;
    for (var i = 0; i < 10; i++) {
      var g = seq[(at + i) % 9], end = t + g.dashaYears * YEAR;
      out.push({ lord: g.id, start: t, end: end, years: g.dashaYears }); t = end;
    }
    return { seq: seq, list: out, balanceYears: (1 - moon.nakFrac) * g0.dashaYears };
  }
  function within(list, ms) { for (var i = 0; i < list.length; i++) if (ms >= list[i].start && ms < list[i].end) return list[i]; return null; }
  function dashaAt(d, ms) {
    var md = within(d.list, ms); if (!md) return null;
    var ad = within(subPeriods(d.seq, md.lord, md.start, md.years), ms); if (!ad) return { md: md };
    var pd = within(subPeriods(d.seq, ad.lord, ad.start, ad.years), ms);
    return { md: md, ad: ad, pd: pd };
  }

  /* Ashtakavarga: rows are { planet, from, houses }. */
  function ashtakavarga(c, rows) {
    var bav = {}, sav = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    rows.forEach(function (r) {
      var from = r.from === 'la' ? c.la.sign : c.G[r.from].sign;
      if (!bav[r.planet]) bav[r.planet] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      r.houses.forEach(function (h) { var s = (from + h - 1) % 12; bav[r.planet][s]++; sav[s]++; });
    });
    return { bav: bav, sav: sav };
  }

  /* Saturn cycles counted from the natal Moon's sign, merged across retrograde re-entries. */
  function saturnCycles(moonSign, from, to, node) {
    function kind(sign) {
      var r = (sign - moonSign + 12) % 12;
      return r === 11 || r === 0 || r === 1 ? 'sade' : r === 3 ? 'small' : r === 7 ? 'ashtama' : null;
    }
    var out = [], t = from, sign = Math.floor(E.lonAt('sa', from, node) / 30), open = kind(sign) ? { kind: kind(sign), start: from, startSign: sign } : null;
    while (t < to) {
      var n = E.nextIngress('sa', t + 60000, node);
      if (!n) break;
      var k = kind(n.sign);
      if (!open || open.kind !== k) {
        if (open) { open.end = n.at; out.push(open); }
        open = k ? { kind: k, start: n.at, startSign: n.sign } : null;
      }
      t = n.at;
    }
    return out;
  }

  /* Natal points a transiting graha touches: a conjunction or a graha aspect within orb degrees. */
  function contactsOf(id, lon, speed, natal, aspects, orb) {
    var out = [];
    [1].concat(aspects).forEach(function (n) {
      var target = E.norm(lon + (n - 1) * 30);
      natal.forEach(function (p) {
        var d = E.delta(target, p.lon), a = Math.abs(d);
        if (a <= orb) out.push({ id: id, on: p.id, n: n, orb: a, applying: speed >= 0 ? d < 0 : d > 0 });
      });
    });
    return out;
  }

  root.GrahaNatal = {
    IDS: IDS, YEAR: YEAR, point: point, navamsaSign: navamsaSign, chart: chart, karakas: karakas, dasha: dasha, subPeriods: subPeriods,
    dashaAt: dashaAt, ashtakavarga: ashtakavarga, saturnCycles: saturnCycles, contactsOf: contactsOf
  };
})(typeof window !== 'undefined' ? window : this);
