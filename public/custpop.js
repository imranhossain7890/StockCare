(function () {
  var ov = null, timer = null;
  var NS = 'http://www.w3.org/2000/svg';
  function mk(tag, txt, st) { var e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (st) e.style.cssText = st; return e; }
  function se(tag, at, par, txt) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (txt !== undefined) e.textContent = txt; if (par) par.appendChild(e); return e; }
  function tk(n) { return 'Tk ' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function ks(v) { var a = Math.abs(v); if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'; if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'; return String(Math.round(v)); }
  function nice(v) { if (v <= 0) return 1; var e = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
  function close() { if (ov) { ov.parentNode.removeChild(ov); ov = null; document.body.style.overflow = ''; } }

  function stat(par, label, val, color) {
    var c = mk('div', '', 'flex:1 1 150px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)');
    c.appendChild(mk('div', label, 'font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:#93a7c9;font-weight:700'));
    c.appendChild(mk('div', val, 'font-size:20px;font-weight:800;margin-top:3px;color:' + (color || '#fff')));
    par.appendChild(c);
  }
  function sect(box, t) { box.appendChild(mk('div', t, 'margin:20px 0 8px;font-size:14px;font-weight:700;color:#fff')); }
  function tbl(box, heads, rows, empty) {
    if (!rows.length) { box.appendChild(mk('div', empty, 'color:#7d92b6;font-size:13.5px;padding:6px 0')); return; }
    var wrap = mk('div', '', 'overflow-x:auto'), t = mk('table', '', 'width:100%;border-collapse:collapse;background:transparent;border:0;box-shadow:none;margin:0');
    var tr = mk('tr'); heads.forEach(function (h) { tr.appendChild(mk('th', h, 'text-align:left;padding:8px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:#8fa3c4;background:transparent;border-bottom:1px solid rgba(255,255,255,.1)')); });
    var th = mk('thead'); th.appendChild(tr); t.appendChild(th);
    var tb = mk('tbody');
    rows.forEach(function (r) {
      var x = mk('tr');
      r.forEach(function (c) {
        var td = mk('td', c && c.t !== undefined ? c.t : c, 'padding:8px 10px;font-size:13.5px;background:transparent;border-bottom:1px solid rgba(255,255,255,.06);color:' + (c && c.c ? c.c : '#dbe6f7') + ';white-space:nowrap');
        x.appendChild(td);
      });
      tb.appendChild(x);
    });
    t.appendChild(tb); wrap.appendChild(t); box.appendChild(wrap);
  }
  function chart(box, data) {
    var mx = 0; data.forEach(function (d) { if (d.v > mx) mx = d.v; });
    if (mx <= 0) { box.appendChild(mk('div', 'No purchases in the last 12 months.', 'color:#7d92b6;font-size:13.5px;padding:6px 0')); return; }
    var W = 760, H = 210, pl = 46, pr = 8, pt = 12, pb = 28, iw = W - pl - pr, ih = H - pt - pb, hi = nice(mx);
    var svg = se('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', style: 'display:block;height:auto' }, box);
    var df = se('defs', {}, svg), lg = se('linearGradient', { id: 'cpg', x1: 0, y1: 0, x2: 0, y2: 1 }, df);
    se('stop', { offset: 0, 'stop-color': '#00d4ff' }, lg); se('stop', { offset: 1, 'stop-color': '#16a34a' }, lg);
    for (var k = 0; k <= 4; k++) {
      var y = pt + ih * (1 - k / 4);
      se('line', { x1: pl, x2: W - pr, y1: y, y2: y, stroke: 'rgba(255,255,255,.08)', 'stroke-dasharray': k ? '3 5' : '0' }, svg);
      se('text', { x: pl - 8, y: y + 4, 'text-anchor': 'end', fill: '#7d92b6', 'font-size': 11 }, svg, ks(hi * k / 4));
    }
    var bw = iw / data.length;
    data.forEach(function (d, i) {
      var h = ih * d.v / hi, x = pl + bw * i + bw * 0.18, w = bw * 0.64;
      var r = se('rect', { x: x, y: pt + ih - h, width: w, height: Math.max(h, d.v > 0 ? 2 : 0), rx: 5, fill: 'url(#cpg)' }, svg);
      se('title', {}, r, d.label + ': ' + tk(d.v) + ' (' + d.c + ' item' + (d.c === 1 ? '' : 's') + ')');
      se('text', { x: x + w / 2, y: H - 9, 'text-anchor': 'middle', fill: '#7d92b6', 'font-size': 10.5 }, svg, d.label);
      if (d.v > 0) se('text', { x: x + w / 2, y: pt + ih - h - 5, 'text-anchor': 'middle', fill: '#cfe0f7', 'font-size': 10 }, svg, ks(d.v));
    });
  }

  function render(j) {
    if (!j || !j.ok) { alert((j && j.msg) || 'Could not load customer details.'); return; }
    close();
    var c = j.customer, s = j.stats;
    ov = mk('div', '', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:20000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(2,6,16,.78)');
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var box = mk('div', '', 'width:100%;max-width:880px;max-height:92vh;overflow:auto;border-radius:20px;padding:24px;background:linear-gradient(160deg,#0d1a36,#081226);border:1px solid rgba(124,196,255,.25);box-shadow:0 30px 80px -20px rgba(22,163,74,.5);color:#e6edf7');
    var hd = mk('div', '', 'display:flex;justify-content:space-between;gap:12px;align-items:flex-start');
    var l = mk('div');
    l.appendChild(mk('div', c.name, 'font-size:24px;font-weight:800;color:#fff'));
    l.appendChild(mk('div', [c.phone, c.company, c.type, c.email].filter(Boolean).join('  |  ') || '-', 'color:#8fa3c4;font-size:13.5px;margin-top:3px'));
    if (c.address) l.appendChild(mk('div', c.address, 'color:#6f84a8;font-size:12.5px;margin-top:2px'));
    hd.appendChild(l);
    var x = mk('button', 'Close', 'margin:0;padding:8px 14px;background:rgba(255,255,255,.1);color:#d6e2f5;box-shadow:none');
    x.type = 'button'; x.onclick = close; hd.appendChild(x);
    box.appendChild(hd);

    var st = mk('div', '', 'display:flex;flex-wrap:wrap;gap:10px;margin-top:16px');
    stat(st, 'Total purchased', tk(s.total), '#7cc4ff');
    stat(st, 'Products bought', String(s.count));
    stat(st, 'Due now', tk(s.due), s.due > 0.004 ? '#ff8a96' : '#34e0a1');
    stat(st, 'Paid back on dues', tk(s.paid), '#34e0a1');
    stat(st, 'Last purchase', s.last_buy || '-');
    if (j.complaints) stat(st, 'Open complaints', j.complaints.open + ' / ' + j.complaints.total, j.complaints.open ? '#ffd08a' : '#fff');
    if (j.rating !== null && j.rating !== undefined) stat(st, 'Avg rating', j.rating + ' / 5');
    box.appendChild(st);

    if (s.taken > 0) {
      var pct = Math.min(100, Math.round(s.paid / s.taken * 100));
      var pw = mk('div', '', 'margin-top:12px');
      pw.appendChild(mk('div', 'Due repaid: ' + pct + '%  (' + tk(s.paid) + ' of ' + tk(s.taken) + ')', 'font-size:12.5px;color:#9bb0d1;margin-bottom:5px'));
      var bar = mk('div', '', 'height:8px;border-radius:8px;background:rgba(255,255,255,.08);overflow:hidden');
      bar.appendChild(mk('div', '', 'height:100%;width:' + pct + '%;border-radius:8px;background:linear-gradient(90deg,#10b981,#34e0a1)'));
      pw.appendChild(bar); box.appendChild(pw);
    }

    sect(box, 'Purchases by month (last 12 months)');
    chart(box, j.months);

    sect(box, 'Products bought');
    tbl(box, ['Date', 'Product', 'Price', 'Invoice'], j.items.map(function (r) { return [r.sold_at, (r.pname + ' ' + r.model).trim(), tk(r.price), r.invoice_no || '-']; }), 'No products linked to this customer yet.');
    if (j.items_more) box.appendChild(mk('div', '+ ' + j.items_more + ' more. Open the full profile to see all.', 'color:#7d92b6;font-size:12.5px;margin-top:6px'));

    sect(box, 'Due and payments');
    tbl(box, ['Date', 'Type', 'Amount', 'Method', 'Note'], j.dues.map(function (d) {
      var pay = d.kind === 'payment';
      return [String(d.at || '').slice(0, 16), { t: pay ? 'Payment received' : 'Due added', c: pay ? '#34e0a1' : '#ff8a96' }, (pay ? '- ' : '+ ') + tk(d.amount), d.method || '', d.note || ''];
    }), 'No due history.');

    var ft = mk('div', '', 'display:flex;gap:10px;flex-wrap:wrap;margin-top:22px');
    var a1 = mk('a', 'Open full profile', 'display:inline-block;padding:10px 16px;border-radius:12px;font-weight:600;font-size:14px;text-decoration:none;color:#fff;background:linear-gradient(135deg,#16a34a,#4ade80)');
    a1.href = '/srm/customers/' + c.id; ft.appendChild(a1);
    var a2 = mk('a', 'Due Collection', 'display:inline-block;padding:10px 16px;border-radius:12px;font-weight:600;font-size:14px;text-decoration:none;color:#d6e2f5;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)');
    a2.href = '/dues?c=' + c.id; ft.appendChild(a2);
    var a3 = mk('a', 'Statement', 'display:inline-block;padding:10px 16px;border-radius:12px;font-weight:600;font-size:14px;text-decoration:none;color:#d6e2f5;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)');
    a3.href = '/invoice/statement/customer/' + c.id; a3.target = '_blank'; ft.appendChild(a3);
    box.appendChild(ft);

    ov.appendChild(box); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  }

  function openCust(id) {
    fetch('/api/crm/customer/' + id + '/full', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(render).catch(function () { alert('Could not load customer details.'); });
  }
  function rowId(el) {
    var tr = el.closest && el.closest('tr'); if (!tr) return 0;
    var a = tr.querySelector('a[href^="/srm/customers/"]'); if (!a) return 0;
    var m = a.getAttribute('href').match(/\/srm\/customers\/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="/srm/customers/"]');
    if (!a || !a.closest('table')) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    var href = a.getAttribute('href');
    clearTimeout(timer); timer = setTimeout(function () { location.href = href; }, 320);
  });
  document.addEventListener('dblclick', function (e) {
    var id = rowId(e.target); if (!id) return;
    e.preventDefault(); clearTimeout(timer);
    try { window.getSelection().removeAllRanges(); } catch (x) {}
    openCust(id);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  Array.prototype.forEach.call(document.querySelectorAll('table tr'), function (tr) {
    if (tr.querySelector('a[href^="/srm/customers/"]')) { tr.style.cursor = 'pointer'; tr.title = 'Double-click for full details'; }
  });
})();