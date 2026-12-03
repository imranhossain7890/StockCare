(function () {
  try {
  if (window.__optReports) return; window.__optReports = true;
  var NS = 'http://www.w3.org/2000/svg';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var M = {
    sales: { bn: 'বিক্রি ও লাভ', en: 'Sales and profit', s: [
      { k: 'a', f: 'tk', bn: 'বিক্রির টাকা', en: 'Sales amount' },
      { k: 'b', f: 'tk', bn: 'লাভ', en: 'Profit' },
      { k: 'c', f: 'n', bn: 'বিক্রি হওয়া ডিভাইস', en: 'Devices sold' }] },
    stockin: { bn: 'মাল তোলা', en: 'Stock added', s: [
      { k: 'a', f: 'tk', bn: 'মালের দাম (কেনা দামে)', en: 'Stock added (at cost)' },
      { k: 'b', f: 'n', bn: 'তোলা ডিভাইস', en: 'Devices added' }] },
    due: { bn: 'কাস্টমারের বাকি ও আদায়', en: 'Customer dues and collection', s: [
      { k: 'a', f: 'tk', bn: 'নতুন বাকি', en: 'Due added' },
      { k: 'b', f: 'tk', bn: 'আদায়', en: 'Collected' },
      { k: 'c', f: 'tk', bn: 'মোট বাকি (শেষে)', en: 'Outstanding at end' }] },
    payables: { bn: 'সাপ্লায়ারের দেনা', en: 'Vendor payables', s: [
      { k: 'a', f: 'tk', bn: 'মোট কেনা', en: 'Purchased' },
      { k: 'b', f: 'tk', bn: 'কেনার সময় দেওয়া', en: 'Paid at purchase' },
      { k: 'c', f: 'tk', bn: 'বাকি রইল', en: 'Left due' }] }
  };
  M.dcust = { hide: true, bn: 'বাকি আছে এমন কাস্টমার', en: 'Customers with due', s: [
    { k: 'a', f: 'n', bn: 'বাকি আছে এমন কাস্টমার (শেষে)', en: 'Customers with due (at end)' }] };
  M.vdue = { bn: 'সাপ্লায়ারের বাকি ও পরিশোধ', en: 'Vendor dues and payments', s: [
    { k: 'a', f: 'tk', bn: 'নতুন বাকি', en: 'Due added' },
    { k: 'b', f: 'tk', bn: 'সাপ্লায়ারকে দেওয়া', en: 'Paid to vendors' },
    { k: 'c', f: 'tk', bn: 'মোট দেনা (শেষে)', en: 'Owed at end' }] };
  M.dvend = { hide: true, bn: 'যে সাপ্লায়ারের দেনা আছে', en: 'Vendors you owe', s: [
    { k: 'a', f: 'n', bn: 'যাদের দেনা আছে (শেষে)', en: 'Vendors you owe (at end)' }] };
  M.net = { bn: 'নেট অবস্থান', en: 'Net position', s: [
    { k: 'a', f: 'tk', bn: 'পাওনা (কাস্টমার)', en: 'To receive' },
    { k: 'b', f: 'tk', bn: 'দেনা (সাপ্লায়ার)', en: 'To pay' },
    { k: 'c', f: 'tk', bn: 'নেট অবস্থান', en: 'Net position' }] };
  var CARDS = { 'To receive (customers)': ['due', 2], 'Customers with due': ['dcust', 0], 'Recovered this month': ['due', 1], 'To pay (vendors)': ['vdue', 2], 'Vendors you owe': ['dvend', 0], 'Paid to vendors this month': ['vdue', 1], 'Net position': ['net', 2] }; /* OPT-CARDS2 */
  var FKMAP = { rcv: ['due', 2], dcust: ['dcust', 0], rec: ['due', 1], pay: ['vdue', 2], dvend: ['dvend', 0], vpd: ['vdue', 1], net: ['net', 2] };
  var KMAP = { revenue: ['sales', 0], today: ['sales', 0], profit: ['sales', 1], sold: ['sales', 2], stockvalue: ['stockin', 0], instock: ['stockin', 1], due: ['due', 2], collected: ['due', 1] };
  var SEC = { '/sales': ['sales', 0], '/stock-in': ['stockin', 0], '/inventory': ['stockin', 1], '/dues': ['due', 2], '/payables': ['payables', 0] };
  var TX = {
    bn: { view: 'View in graph', report: 'Report and graph', full: 'Full graph', close: 'Close', graph: 'Graph', list: 'List', r7d: '7 days', r30d: '30 days', r3m: '3 months', r6m: '6 months', r1y: '1 year', rall: 'All time', period: 'সময়', total: 'মোট', loading: 'লোড হচ্ছে...', err: 'তথ্য আনা যায়নি।', empty: 'এই সময়ে কোনো তথ্য নেই।', last30: 'শেষ ৩০ দিন', allm: 'সব মাস', alld: 'সব দিন', intro: 'কোন মাসে বা কোন দিনে কেমন হিসাব ছিল, গ্রাফ বা তালিকায় এখান থেকে দেখুন। এটা শুধু দেখার পেজ।', months: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'] },
    en: { view: 'View in graph', report: 'Report and graph', full: 'Full graph', close: 'Close', graph: 'Graph', list: 'List', r7d: '7 days', r30d: '30 days', r3m: '3 months', r6m: '6 months', r1y: '1 year', rall: 'All time', period: 'Period', total: 'Total', loading: 'Loading...', err: 'Could not load the data.', empty: 'No data in this period.', last30: 'Last 30 days', allm: 'All months', alld: 'All days', intro: 'See how any month or day went, as a graph or a list. This is a view-only page.', months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] }
  };
  function L() { var l = 'en'; try { l = localStorage.getItem('optima_helplang') || 'en'; } catch (e) {} return l === 'bn' ? 'bn' : 'en'; }
  function setL(l) { try { localStorage.setItem('optima_helplang', l); } catch (e) {} }
  function T(k) { return TX[L()][k]; }
  function mk(tag, txt, css, cls) { var e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (css) e.style.cssText = css; if (cls) e.className = cls; return e; }
  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function tk(n) { return 'Tk ' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function ni(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function fv(s, v) { return s.f === 'n' ? ni(v) : tk(v); }
  function ks(v) { var a = Math.abs(v); if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'; if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'; return String(Math.round(v * 100) / 100); }
  function nice(v) { if (v <= 0) return 0; var e = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
  function lab(k) { if (k.length === 7) return MON[+k.slice(5, 7) - 1] + ' ' + k.slice(2, 4); return k.slice(8, 10) + ' ' + MON[+k.slice(5, 7) - 1]; }
  function perLabel(k) { if (k.length === 7) return T('months')[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4); return k; }

  var st0 = document.createElement('style');
  st0.textContent = '.rp-vg,.rp-sec{width:auto !important;margin:10px 0 0 !important;padding:6px 13px !important;font-size:12px !important;font-weight:700 !important;border-radius:99px !important;border:1px solid rgba(124,196,255,.45) !important;background:rgba(22,163,74,.2) !important;color:#cfe6ff !important;cursor:pointer;position:relative;z-index:2;box-shadow:none !important}' +
    '.rp-sec{margin:4px 0 10px !important;font-size:13px !important;padding:8px 16px !important}' +
    '.rpb{width:auto !important;margin:0 6px 6px 0 !important;padding:7px 12px !important;border-radius:10px !important;border:1px solid rgba(124,196,255,.25) !important;background:rgba(255,255,255,.06) !important;color:#d6e2f5 !important;font-weight:600 !important;font-size:13px !important;cursor:pointer;box-shadow:none !important}' +
    '.rpb.on{background:linear-gradient(135deg,#16a34a,#4ade80) !important;color:#fff !important;border-color:transparent !important}' +
    '.rpsel{width:auto !important;margin:0 6px 6px 0 !important;padding:7px 10px !important;border-radius:10px !important;background:rgba(255,255,255,.08) !important;color:#fff !important;border:1px solid rgba(124,196,255,.25) !important;font-size:13px !important}' +
    '.rpsel option{background:#0d1a36;color:#fff}' +
    '.rpchip{cursor:pointer;border:1px solid rgba(124,196,255,.2);border-radius:12px;padding:8px 12px;margin:0 8px 8px 0;background:rgba(255,255,255,.04);min-width:130px;display:inline-block;vertical-align:top}' +
    '.rpchip.on{border-color:#4ade80;background:rgba(0,163,224,.14)}.rpchip small{display:block;color:#8fa3c4;font-size:11.5px}.rpchip b{font-size:16px;color:#fff}' +
    '.rptbl{width:100%;border-collapse:collapse;font-size:13.5px}.rptbl th{text-align:left;color:#8fa3c4;font-size:11.5px;text-transform:uppercase;padding:8px;border-bottom:1px solid rgba(255,255,255,.12)}.rptbl td{padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.06);color:#e6edf7;font-variant-numeric:tabular-nums}.rptbl tr.tot td{font-weight:800;border-top:2px solid rgba(124,196,255,.3)}';
  document.head.appendChild(st0);

  function chart(host, rows, s) {
    host.innerHTML = '';
    var W = 720, H = 280, pl = 54, pr = 12, pt = 12, pb = 32, iw = W - pl - pr, ih = H - pt - pb, n = rows.length;
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.style.cssText = 'width:100%;height:auto;display:block';
    function se(tag, at, txt, par) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (txt !== undefined && txt !== null) e.textContent = txt; (par || svg).appendChild(e); return e; }
    var mx = 0, mn = 0; rows.forEach(function (r) { var v = r[s.k] || 0; if (v > mx) mx = v; if (v < mn) mn = v; });
    var hi = nice(mx), lo = -nice(-mn); if (hi - lo <= 0) hi = 1;
    function Y(v) { return pt + ih * (1 - (v - lo) / (hi - lo)); }
    var slot = iw / Math.max(n, 1);
    function X(i) { return pl + slot * i + slot / 2; }
    for (var i = 0; i <= 4; i++) { var gv = lo + (hi - lo) * i / 4, gy = Y(gv); se('line', { x1: pl, x2: W - pr, y1: gy, y2: gy, stroke: 'rgba(255,255,255,.1)' }); se('text', { x: pl - 6, y: gy + 4, 'text-anchor': 'end', fill: '#7d92b6', 'font-size': 11 }, ks(gv)); }
    var y0 = Y(0);
    if (n <= 45) {
      rows.forEach(function (r, i) {
        var v = r[s.k] || 0, y = Y(v), h = Math.abs(y - y0); if (v !== 0 && h < 1.5) h = 1.5;
        se('rect', { x: pl + slot * i + slot * 0.15, y: v >= 0 ? y0 - h : y0, width: Math.max(slot * 0.7, 1), height: h, rx: 3, fill: v < 0 ? '#ff6b7a' : '#4ade80' });
      });
    } else {
      var d = ''; rows.forEach(function (r, i) { d += (i ? ' L ' : 'M ') + X(i).toFixed(1) + ' ' + Y(r[s.k] || 0).toFixed(1); });
      se('path', { d: d + ' L ' + X(n - 1).toFixed(1) + ' ' + y0.toFixed(1) + ' L ' + X(0).toFixed(1) + ' ' + y0.toFixed(1) + ' Z', fill: 'rgba(74,222,128,.15)', stroke: 'none' });
      se('path', { d: d, fill: 'none', stroke: '#4ade80', 'stroke-width': 2 });
    }
    var step = Math.ceil(n / 8);
    rows.forEach(function (r, i) {
      if (i % step === 0) se('text', { x: X(i), y: H - 10, 'text-anchor': 'middle', fill: '#7d92b6', 'font-size': 11 }, lab(r.k));
      var h = se('rect', { x: pl + slot * i, y: pt, width: slot, height: ih, fill: 'transparent' });
      se('title', {}, perLabel(r.k) + ': ' + fv(s, r[s.k] || 0), h);
    });
    host.appendChild(svg);
  }

  function rangeOf(st) {
    var now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate()), f, e = t, g = 'day';
    if (st.range === '7d') f = addDays(t, -6);
    else if (st.range === '30d') f = addDays(t, -29);
    else if (st.range === '3m') f = addDays(t, -89);
    else if (st.range === '6m') { f = new Date(t.getFullYear(), t.getMonth() - 5, 1); g = 'month'; }
    else if (st.range === '1y') { f = new Date(t.getFullYear(), t.getMonth() - 11, 1); g = 'month'; }
    else if (st.range === 'all') { f = new Date(2020, 0, 1); g = 'month'; }
    else {
      var y = st.year;
      if (!st.month) { f = new Date(y, 0, 1); e = new Date(y, 11, 31); g = 'month'; }
      else if (!st.day) { f = new Date(y, st.month - 1, 1); e = new Date(y, st.month, 0); }
      else { var dd = Math.min(st.day, new Date(y, st.month, 0).getDate()); f = new Date(y, st.month - 1, dd); e = f; }
    }
    return { from: ymd(f), to: ymd(e), group: g };
  }
  function fetchSeries(metric, r) {
    return fetch('/api/report/series?metric=' + metric + '&from=' + r.from + '&to=' + r.to + '&group=' + r.group, { credentials: 'same-origin' }).then(function (x) { return x.json(); });
  }

  function panel(root, metric, si0, pre) {
    var def = M[metric], st = { si: si0 || 0, range: '30d', year: new Date().getFullYear(), month: 0, day: 0, view: 'graph', data: null }; if (pre) { st.range = 'ym'; st.year = pre.year; st.month = pre.month; }
    root.innerHTML = '';
    var bar1 = mk('div', '', 'margin-top:4px'), bar2 = mk('div'), chips = mk('div', '', 'margin-top:8px'), info = mk('div', '', 'color:#8fa3c4;font-size:12.5px;margin:2px 0 8px'), body = mk('div');
    [bar1, bar2, chips, info, body].forEach(function (e) { root.appendChild(e); });
    var rb = {};
    [['7d', 'r7d'], ['30d', 'r30d'], ['3m', 'r3m'], ['6m', 'r6m'], ['1y', 'r1y'], ['all', 'rall']].forEach(function (x) {
      var b = mk('button', T(x[1]), '', 'rpb'); b.type = 'button'; rb[x[0]] = b;
      b.onclick = function () { st.range = x[0]; mark(); load(); };
      bar1.appendChild(b);
    });
    var ys = mk('select', '', '', 'rpsel'), ms = mk('select', '', '', 'rpsel'), ds = mk('select', '', '', 'rpsel');
    for (var y = new Date().getFullYear(); y >= 2020; y--) { var oy = mk('option', String(y)); oy.value = String(y); ys.appendChild(oy); }
    var om = mk('option', T('allm')); om.value = '0'; ms.appendChild(om);
    T('months').forEach(function (m, i) { var o = mk('option', m); o.value = String(i + 1); ms.appendChild(o); });
    var od = mk('option', T('alld')); od.value = '0'; ds.appendChild(od);
    for (var d = 1; d <= 31; d++) { var o2 = mk('option', String(d)); o2.value = String(d); ds.appendChild(o2); }
    ds.disabled = true; if (pre) { ys.value = String(pre.year); ms.value = String(pre.month); ds.disabled = !pre.month; }
    function onSel() { st.range = 'ym'; st.year = +ys.value; st.month = +ms.value; st.day = st.month ? +ds.value : 0; if (!st.month) ds.value = '0'; ds.disabled = !st.month; mark(); load(); }
    ys.onchange = onSel; ms.onchange = onSel; ds.onchange = onSel;
    var vg = mk('button', T('graph'), '', 'rpb'), vl = mk('button', T('list'), '', 'rpb'); vg.type = 'button'; vl.type = 'button';
    vg.onclick = function () { st.view = 'graph'; mark(); render(); };
    vl.onclick = function () { st.view = 'list'; mark(); render(); };
    [ys, ms, ds, vg, vl].forEach(function (e) { bar2.appendChild(e); });
    function mark() {
      Object.keys(rb).forEach(function (k) { rb[k].className = 'rpb' + (st.range === k ? ' on' : ''); });
      vg.className = 'rpb' + (st.view === 'graph' ? ' on' : ''); vl.className = 'rpb' + (st.view === 'list' ? ' on' : '');
    }
    function load() {
      body.textContent = T('loading');
      fetchSeries(metric, rangeOf(st)).then(function (j) {
        if (!j || !j.ok) { body.textContent = (j && j.msg) || T('err'); return; }
        st.data = j; render();
      }).catch(function () { body.textContent = T('err'); });
    }
    function render() {
      var j = st.data; if (!j) return; var s = def.s[st.si];
      info.textContent = j.from + '  \u2192  ' + j.to;
      chips.innerHTML = '';
      def.s.forEach(function (x, i) {
        var c = mk('div', '', '', 'rpchip' + (i === st.si ? ' on' : ''));
        c.appendChild(mk('small', x[L()])); c.appendChild(mk('b', fv(x, j.totals[x.k])));
        c.onclick = function () { st.si = i; render(); };
        chips.appendChild(c);
      });
      body.innerHTML = '';
      var any = j.rows.some(function (r) { return def.s.some(function (x) { return r[x.k]; }); });
      if (!any) body.appendChild(mk('div', T('empty'), 'color:#8fa3c4;padding:10px 2px'));
      if (st.view === 'graph') { var h = mk('div'); body.appendChild(h); chart(h, j.rows, s); }
      else {
        var w = mk('div', '', 'overflow-x:auto'), t = mk('table', '', '', 'rptbl'), hr = mk('tr');
        hr.appendChild(mk('th', T('period'))); def.s.forEach(function (x) { hr.appendChild(mk('th', x[L()])); });
        var th = mk('thead'); th.appendChild(hr); t.appendChild(th);
        var tb = mk('tbody');
        j.rows.forEach(function (r) { var tr = mk('tr'); tr.appendChild(mk('td', perLabel(r.k))); def.s.forEach(function (x) { tr.appendChild(mk('td', fv(x, r[x.k]))); }); tb.appendChild(tr); });
        var tt = mk('tr', '', '', 'tot'); tt.appendChild(mk('td', T('total'))); def.s.forEach(function (x) { tt.appendChild(mk('td', fv(x, j.totals[x.k]))); }); tb.appendChild(tt);
        t.appendChild(tb); w.appendChild(t); body.appendChild(w);
      }
    }
    mark(); load();
  }

  var stack = [], zi = 20700;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && stack.length) stack[stack.length - 1](); });
  function overlay(maxw) {
    var ov = mk('div', '', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:' + (zi++) + ';display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,6,16,.8)');
    var bx = mk('div', '', 'width:100%;max-width:' + maxw + 'px;max-height:94vh;overflow:auto;border-radius:20px;padding:20px;background:linear-gradient(160deg,#0d1a36,#081226);border:1px solid rgba(124,196,255,.25);box-shadow:0 30px 90px -20px rgba(22,163,74,.55);color:#e6edf7;box-sizing:border-box');
    ov.appendChild(bx);
    function close() { var i = stack.indexOf(close); if (i >= 0) stack.splice(i, 1); if (ov.parentNode) ov.parentNode.removeChild(ov); if (!stack.length) document.body.style.overflow = ''; }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    stack.push(close); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    return { bx: bx, close: close };
  }
  function openFull(metric, si, pre) {
    var o = overlay(940);
    function build() {
      o.bx.innerHTML = '';
      var hd = mk('div', '', 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px');
      hd.appendChild(mk('div', M[metric][L()], 'font-size:21px;font-weight:800;color:#fff;flex:1 1 200px'));
      var bb = mk('button', 'বাংলা', '', 'rpb' + (L() === 'bn' ? ' on' : '')), be = mk('button', 'English', '', 'rpb' + (L() === 'en' ? ' on' : '')), bx = mk('button', '\u2715', '', 'rpb');
      [bb, be, bx].forEach(function (b) { b.type = 'button'; hd.appendChild(b); });
      bb.onclick = function () { setL('bn'); build(); }; be.onclick = function () { setL('en'); build(); }; bx.onclick = o.close;
      o.bx.appendChild(hd);
      var host = mk('div'); o.bx.appendChild(host);
      panel(host, metric, si, pre);
    }
    build();
  }
  function openSmall(metric, si) {
    var o = overlay(600), s = M[metric].s[si];
    o.bx.appendChild(mk('div', M[metric][L()] + ' - ' + s[L()], 'font-size:19px;font-weight:800;color:#fff'));
    o.bx.appendChild(mk('div', T('last30'), 'color:#8fa3c4;font-size:13px;margin-bottom:8px'));
    var tot = mk('div', T('loading'), 'font-size:24px;font-weight:800;color:#7cc4ff;margin-bottom:8px'); o.bx.appendChild(tot);
    var host = mk('div'); o.bx.appendChild(host);
    var ft = mk('div', '', 'margin-top:12px;display:flex;gap:8px;flex-wrap:wrap');
    var fb = mk('button', T('full'), '', 'rpb on'), cb = mk('button', T('close'), '', 'rpb'); fb.type = 'button'; cb.type = 'button';
    fb.onclick = function () { openFull(metric, si); }; cb.onclick = o.close;
    ft.appendChild(fb); ft.appendChild(cb); o.bx.appendChild(ft);
    var now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    fetchSeries(metric, { from: ymd(addDays(t, -29)), to: ymd(t), group: 'day' }).then(function (j) {
      if (!j || !j.ok) { tot.textContent = (j && j.msg) || T('err'); return; }
      tot.textContent = fv(s, j.totals[s.k]); chart(host, j.rows, s);
    }).catch(function () { tot.textContent = T('err'); });
  }

  function addKpi() {
    Array.prototype.forEach.call(document.querySelectorAll('.kpi[data-k]'), function (el) {
      var m = KMAP[el.getAttribute('data-k')]; if (!m) return;
      var ex = el.querySelector('.rp-vg');
      if (ex) { if (ex.textContent !== T('view')) ex.textContent = T('view'); return; }
      var b = mk('button', T('view'), '', 'rp-vg'); b.type = 'button';
      b.onclick = function (e) { e.stopPropagation(); e.preventDefault(); openSmall(m[0], m[1]); };
      b.onkeydown = function (e) { e.stopPropagation(); };
      el.appendChild(b);
    });
  }
  function addCards() {
    var own = function (el) { return Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim(); };
    var good = function (x) { return x && x.children.length >= 7 && x.children.length <= 12; };
    Object.keys(CARDS).forEach(function (title) {
      Array.prototype.forEach.call(document.querySelectorAll('main.content *'), function (el) {
        if (own(el) !== title || el.closest('#mdl, #mdl2')) return;
        var card = el, n = 0;
        while (card.parentElement && n < 5 && !good(card.parentElement)) { card = card.parentElement; n++; }
        if (!good(card.parentElement) || card.querySelector('.pn-h')) return;
        var ex = card.querySelector('.rp-vg');
        if (ex) { if (ex.textContent !== T('view')) ex.textContent = T('view'); return; }
        var m = CARDS[title], b = mk('button', T('view'), '', 'rp-vg'); b.type = 'button';
        b.onclick = function (e) { e.stopPropagation(); e.preventDefault(); openSmall(m[0], m[1]); };
        b.onkeydown = function (e) { e.stopPropagation(); };
        card.appendChild(b);
      });
    });
  }
  var lastK = null, ENM = TX.en.months;
  document.addEventListener('click', function (e) {
    var c = e.target && e.target.closest ? e.target.closest('.kpi') : null;
    if (c) lastK = c.getAttribute('data-k') ? KMAP[c.getAttribute('data-k')] : (c.getAttribute('data-fk') ? FKMAP[c.getAttribute('data-fk')] : null);
  }, true);
  function yearMonth(ys, ms, withAll) {
    var now = new Date();
    for (var y = now.getFullYear(); y >= 2020; y--) { var oy = mk('option', String(y)); oy.value = String(y); ys.appendChild(oy); }
    var o0 = mk('option', 'Whole year'); o0.value = '0'; ms.appendChild(o0);
    ENM.forEach(function (m, i) { var o = mk('option', m); o.value = String(i + 1); ms.appendChild(o); });
    ms.value = String(now.getMonth() + 1);
  }
  function pickerFor(box) {
    if (!box || !lastK || box.querySelector('.rp-mp')) return;
    var m = lastK, row = mk('div', '', 'margin-top:14px;padding-top:12px;border-top:1px solid rgba(124,196,255,.2)', 'rp-mp');
    row.appendChild(mk('div', 'View a month', 'font-size:13px;font-weight:700;color:#9fd2ff;margin-bottom:6px'));
    var ys = mk('select', '', '', 'rpsel'), ms = mk('select', '', '', 'rpsel'), go = mk('button', 'Show report', '', 'rpb on'); go.type = 'button';
    yearMonth(ys, ms);
    go.onclick = function (ev) { ev.stopPropagation(); openFull(m[0], m[1], { year: +ys.value, month: +ms.value }); };
    row.appendChild(ys); row.appendChild(ms); row.appendChild(go); box.appendChild(row);
  }
  function addPickers() {
    var a = document.getElementById('mdl'), b = document.getElementById('mdl2');
    if (a && a.classList.contains('on')) pickerFor(a.firstElementChild);
    if (b && b.classList.contains('on')) pickerFor(document.getElementById('mbx2'));
  }
  function openExport() {
    var o = overlay(470);
    o.bx.appendChild(mk('div', 'Export to Excel', 'font-size:20px;font-weight:800;color:#fff'));
    o.bx.appendChild(mk('div', 'Choose the year and month. The file has sales, stock, customer dues, vendor payables and net position for that period. Amounts are in Tk.', 'color:#8fa3c4;font-size:13px;margin:6px 0 12px'));
    var ys = mk('select', '', '', 'rpsel'), ms = mk('select', '', '', 'rpsel'); yearMonth(ys, ms);
    var row = mk('div'); row.appendChild(ys); row.appendChild(ms); o.bx.appendChild(row);
    var msg = mk('div', '', 'color:#7cc4ff;font-size:13px;margin-top:8px;min-height:18px'); o.bx.appendChild(msg);
    var ft = mk('div', '', 'margin-top:10px;display:flex;gap:8px;flex-wrap:wrap'), go = mk('button', 'Download Excel', '', 'rpb on'), cb = mk('button', 'Close', '', 'rpb'); go.type = 'button'; cb.type = 'button';
    cb.onclick = o.close;
    go.onclick = function () {
      var y = ys.value, m = +ms.value; msg.textContent = 'Preparing...';
      fetch('/api/report/export?year=' + y + '&month=' + m, { credentials: 'same-origin' }).then(function (r) {
        if ((r.headers.get('content-type') || '').indexOf('json') >= 0) return r.json().then(function (j) { msg.textContent = (j && j.msg) || 'Could not export.'; });
        return r.blob().then(function (bl) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'StockCare-report-' + y + (m ? '-' + p2(m) : '') + '.xlsx';
          document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 1500); msg.textContent = 'Downloaded.';
        });
      }).catch(function () { msg.textContent = 'Could not export.'; });
    };
    ft.appendChild(go); ft.appendChild(cb); o.bx.appendChild(ft);
  }
  function addExport() {
    var path = location.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/' && path !== '/dashboard' && path !== '/reports') return;
    if (document.getElementById('rpExpBtn')) return;
    var b = mk('button', 'Export to Excel', '', 'rp-sec'); b.type = 'button'; b.id = 'rpExpBtn'; b.onclick = openExport;
    var host = document.querySelector('main.content h2, main.content h1');
    if (host) { host.insertAdjacentElement('afterend', b); return; }
    var mc = document.querySelector('main.content'); if (mc) mc.insertAdjacentElement('afterbegin', b);
  }
  function addSection() {
    var path = location.pathname.replace(/\/+$/, ''), m = SEC[path];
    if (!m) return;
    var ex = document.getElementById('rpSecBtn');
    if (ex) { if (ex.textContent !== T('report')) ex.textContent = T('report'); return; }
    var host = document.querySelector('main.content h2, main.content h1'); if (!host) return;
    var w = mk('div'); var b = mk('button', T('report'), '', 'rp-sec'); b.type = 'button'; b.id = 'rpSecBtn';
    b.onclick = function () { openFull(m[0], m[1]); };
    w.appendChild(b); host.insertAdjacentElement('afterend', w);
  }
  function initPage() {
    var mount = document.getElementById('rpmount'); if (!mount) return false;
    var tabs = document.getElementById('rptabs'), intro = document.getElementById('rpintro');
    var cur = (location.hash || '').replace('#', ''); if (!M[cur]) cur = 'sales';
    function draw() {
      intro.textContent = T('intro'); tabs.innerHTML = '';
      Object.keys(M).forEach(function (k) { if (M[k].hide) return;
        var b = mk('button', M[k][L()], '', 'rpb' + (k === cur ? ' on' : '')); b.type = 'button';
        b.onclick = function () { cur = k; location.hash = k; draw(); }; tabs.appendChild(b);
      });
      var bb = mk('button', 'বাংলা', 'margin-left:14px !important', 'rpb' + (L() === 'bn' ? ' on' : '')), be = mk('button', 'English', '', 'rpb' + (L() === 'en' ? ' on' : ''));
      bb.type = 'button'; be.type = 'button';
      bb.onclick = function () { setL('bn'); draw(); }; be.onclick = function () { setL('en'); draw(); };
      tabs.appendChild(bb); tabs.appendChild(be);
      panel(mount, cur, 0);
    }
    draw(); return true;
  }
  if (!initPage()) { addKpi(); addCards(); addSection(); addExport(); setInterval(function () { addKpi(); addCards(); addSection(); addExport(); }, 2500); setInterval(addPickers, 600); } else { addExport(); }
  } catch (err) { if (window.console) console.error('reports.js', err); }
})();
/* OPT-LANGEN */
