/* Graha Live engine: sidereal (Lahiri) positions, lagna, panchang and transit searches.
   Geocentric apparent positions come from Astronomy Engine (MIT, Don Cross). */
(function (root) {
  var A = root.Astronomy;
  var DEG = Math.PI / 180;
  var norm = function (x) { x = x % 360; return x < 0 ? x + 360 : x; };
  var DAY = 86400000;

  /* Lahiri (Chitrapaksha): 23 deg 15' 00.658" true at 1956-03-21 0h TT, i.e. the Swiss Ephemeris definition. */
  var LAHIRI_T0 = (2435553.5 - 2451545.0) / 36525;
  var LAHIRI_MEAN_T0 = 23.245524743;
  function precession(T) { return (5028.796195 * T + 1.1054348 * T * T + 0.00007964 * T * T * T) / 3600; }

  function centuries(t) { return t.tt / 36525; }
  function nutation(T) {
    var om = (125.04452 - 1934.136261 * T) * DEG, ls = (280.4665 + 36000.7698 * T) * DEG, lm = (218.3165 + 481267.8813 * T) * DEG;
    return {
      dpsi: (-17.20 * Math.sin(om) - 1.32 * Math.sin(2 * ls) - 0.23 * Math.sin(2 * lm) + 0.21 * Math.sin(2 * om)) / 3600,
      deps: (9.20 * Math.cos(om) + 0.57 * Math.cos(2 * ls) + 0.10 * Math.cos(2 * lm) - 0.09 * Math.cos(2 * om)) / 3600
    };
  }
  function ayanamsaMean(T) { return LAHIRI_MEAN_T0 + precession(T) - precession(LAHIRI_T0); }
  function ayanamsa(date) {
    var T = centuries(A.MakeTime(date));
    return ayanamsaMean(T) + nutation(T).dpsi;
  }

  var BODY = { su: A.Body.Sun, mo: A.Body.Moon, ma: A.Body.Mars, me: A.Body.Mercury, ju: A.Body.Jupiter, ve: A.Body.Venus, sa: A.Body.Saturn };

  function nodeLon(T, kind) {
    var om = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T * T * T * T / 60616000;
    if (kind === 'mean') return norm(om);
    var D = (297.8501921 + 445267.1114034 * T) * DEG, M = (357.5291092 + 35999.0502909 * T) * DEG;
    var Mp = (134.9633964 + 477198.8675055 * T) * DEG, F = (93.2720950 + 483202.0175233 * T) * DEG;
    return norm(om - 1.4979 * Math.sin(2 * (D - F)) - 0.15 * Math.sin(M) - 0.1226 * Math.sin(2 * D) + 0.1176 * Math.sin(2 * F) - 0.0801 * Math.sin(2 * (Mp - F)));
  }

  /* Sidereal longitude of one graha at a JS millisecond time. */
  function lonAt(id, ms, nodeKind) {
    var t = A.MakeTime(new Date(ms)), T = centuries(t), ay = ayanamsaMean(T);
    if (id === 'ra') return norm(nodeLon(T, nodeKind) - ay);
    if (id === 'ke') return norm(nodeLon(T, nodeKind) + 180 - ay);
    var ecl = A.Ecliptic(A.GeoVector(BODY[id], t, true));
    return norm(ecl.elon - nutation(T).dpsi - ay);
  }
  function delta(a, b) { var d = norm(a - b); return d > 180 ? d - 360 : d; }
  function speedAt(id, ms, nodeKind) {
    var h = (id === 'mo' ? 0.02 : 0.25) * DAY;
    return delta(lonAt(id, ms + h, nodeKind), lonAt(id, ms - h, nodeKind)) / (2 * h / DAY);
  }

  /* Sidereal ascendant at a moment and place. */
  function lagnaAt(ms, lat, lon) {
    var t = A.MakeTime(new Date(ms)), T = centuries(t), n = nutation(T);
    var theta = norm(A.SiderealTime(t) * 15 + lon) * DEG;
    var eps = (23.43929111 - 0.0130042 * T + n.deps) * DEG;
    var asc = Math.atan2(Math.cos(theta), -(Math.sin(theta) * Math.cos(eps) + Math.tan(lat * DEG) * Math.sin(eps))) / DEG;
    return norm(asc - ayanamsaMean(T) - n.dpsi);
  }

  /* Solve for the moment f(ms) reaches target (angle, deg) moving forward at about `rate` deg/day. */
  function solveAngle(f, ms, target, rate) {
    var t = ms + (norm(target - f(ms)) / rate) * DAY;
    for (var i = 0; i < 8; i++) {
      var d = delta(target, f(t));
      t += (d / rate) * DAY;
      if (Math.abs(d) < 1e-4) break;
    }
    return t;
  }
  function elong(ms, nk) { return norm(lonAt('mo', ms, nk) - lonAt('su', ms, nk)); }
  function yogaAngle(ms, nk) { return norm(lonAt('mo', ms, nk) + lonAt('su', ms, nk)); }
  function moonLon(ms, nk) { return lonAt('mo', ms, nk); }

  function panchang(ms) {
    var e = elong(ms), y = yogaAngle(ms), m = moonLon(ms);
    var ti = Math.floor(e / 12), ka = Math.floor(e / 6), yo = Math.floor(y / (360 / 27)), na = Math.floor(m / (360 / 27));
    return {
      elongation: e,
      tithi: ti, tithiEnd: solveAngle(elong, ms, (ti + 1) * 12, 12.19),
      karana: ka, karanaEnd: solveAngle(elong, ms, (ka + 1) * 6, 12.19),
      yoga: yo, yogaEnd: solveAngle(yogaAngle, ms, (yo + 1) * 360 / 27, 14.0),
      nakshatra: na, nakshatraEnd: solveAngle(moonLon, ms, (na + 1) * 360 / 27, 13.18)
    };
  }

  /* Karana index 0-59 to its row in the eleven names: 0-6 movable, 7-10 fixed. */
  function karanaRow(k) { if (k === 0) return 10; if (k >= 57) return k - 50; return (k - 1) % 7; }

  /* Sunrise, sunset and the Hindu day (sunrise to next sunrise) holding a moment. */
  function solarDay(ms, lat, lon) {
    var ob = new A.Observer(lat, lon, 0), d = new Date(ms);
    var rise = A.SearchRiseSet(A.Body.Sun, ob, +1, d, -2);
    var next = A.SearchRiseSet(A.Body.Sun, ob, +1, d, 2);
    if (!rise || !next) return null;
    var set = A.SearchRiseSet(A.Body.Sun, ob, -1, rise.date, 2);
    var prevSet = A.SearchRiseSet(A.Body.Sun, ob, -1, rise.date, -2);
    var mr = A.SearchRiseSet(A.Body.Moon, ob, +1, rise.date, 1.5);
    var ms2 = A.SearchRiseSet(A.Body.Moon, ob, -1, rise.date, 1.5);
    return {
      rise: rise.date.getTime(), set: set ? set.date.getTime() : null, next: next.date.getTime(),
      prevSet: prevSet ? prevSet.date.getTime() : null,
      moonrise: mr ? mr.date.getTime() : null, moonset: ms2 ? ms2.date.getTime() : null
    };
  }

  var SCAN = { su: 1, mo: 0.25, ma: 2, me: 0.5, ju: 4, ve: 1, sa: 5, ra: 5, ke: 5 };
  /* Next change of sign for one graha, scanning forward then bisecting. */
  function nextIngress(id, ms, nk) {
    var step = SCAN[id] * DAY, t0 = ms, s0 = Math.floor(lonAt(id, ms, nk) / 30), limit = ms + 1300 * DAY;
    for (var t = ms + step; t < limit; t += step) {
      var s = Math.floor(lonAt(id, t, nk) / 30);
      if (s !== s0) {
        var a = t0, b = t;
        for (var i = 0; i < 26; i++) {
          var c = (a + b) / 2;
          if (Math.floor(lonAt(id, c, nk) / 30) === s0) a = c; else b = c;
        }
        return { at: b, sign: s };
      }
      t0 = t;
    }
    return null;
  }
  /* Next station (motion reverses) for a true planet. */
  function nextStation(id, ms) {
    if (id === 'su' || id === 'mo' || id === 'ra' || id === 'ke') return null;
    var step = (id === 'me' ? 1 : id === 've' ? 2 : 4) * DAY, v0 = speedAt(id, ms), t0 = ms, limit = ms + 800 * DAY;
    for (var t = ms + step; t < limit; t += step) {
      var v = speedAt(id, t);
      if ((v < 0) !== (v0 < 0)) {
        var a = t0, b = t;
        for (var i = 0; i < 16; i++) {
          var c = (a + b) / 2;
          if ((speedAt(id, c) < 0) === (v0 < 0)) a = c; else b = c;
        }
        return { at: b, goes: v0 < 0 ? 'direct' : 'retrograde' };
      }
      t0 = t;
    }
    return null;
  }

  root.GrahaEngine = {
    norm: norm, delta: delta, ayanamsa: ayanamsa, lonAt: lonAt, speedAt: speedAt, lagnaAt: lagnaAt,
    panchang: panchang, karanaRow: karanaRow, solarDay: solarDay, nextIngress: nextIngress, nextStation: nextStation
  };
})(typeof window !== 'undefined' ? window : this);
