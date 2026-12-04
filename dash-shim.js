/* A small stand-in for the dashboard runtime, so Graha Live runs as a plain static page.
   It loads the reference table, keeps a registry of named drawings and runs them. */
(function () {
  var regs = {}, made = new WeakMap(), ready = false;
  var ref = { status: 'loading', data: [], message: '', refreshing: false, truncated: false, meta: null };

  function els(name) { return document.querySelectorAll('[data-draw="' + name + '"]'); }
  function run(name) {
    var spec = regs[name];
    if (!spec || !ready) return;
    els(name).forEach(function (el) {
      if (typeof spec === 'function') { try { spec(el); } catch (e) { console.error(e); } return; }
      var m = made.get(el);
      if (!m) {
        try { m = { v: spec.mount ? spec.mount(el) : undefined }; made.set(el, m); }
        catch (e) { console.error(e); return; }
      }
      try { if (spec.update) spec.update(el, m.v); } catch (e) { console.error(e); }
    });
  }
  function runAll() { Object.keys(regs).forEach(run); }

  window.dash = {
    data: function (id) { return id === 'vedic-reference' ? ref : { status: 'missing', data: [] }; },
    draw: function (name, spec) {
      if (spec === undefined) { run(name); return; }
      regs[name] = spec;
      if (ready) run(name);
    },
    setLink: function (name) {
      try { history.replaceState(null, '', name === 'sky' ? location.pathname + location.search : '#' + name); } catch (e) {}
    },
    onData: function (fn) { try { fn(); } catch (e) { console.error(e); } },
    params: function () { return {}; }, setParams: function () {}, resetParams: function () {},
    calc: function () {}, loader: function () {}, refresh: function () {}, colors: []
  };

  function start() { ready = true; runAll(); }
  fetch('vedic-reference.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (rows) {
      ref = { status: 'ok', data: rows, message: '', refreshing: false, truncated: false, meta: null };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    })
    .catch(function (e) { ref = { status: 'error', data: [], message: String(e) }; console.error('Could not load reference data', e); });

  var t = null;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(runAll, 150); });
})();
