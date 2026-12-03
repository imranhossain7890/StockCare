const db = require('./db');
const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d.getTime()) ? null : d; };
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const SQL = {
  sales: "SELECT substr(COALESCE(i.sold_time,i.sold_at),1,10) AS d, SUM(COALESCE(i.sold_price,0)) AS a, SUM(COALESCE(i.sold_price,0)-COALESCE(i.buy_cost,p.buy_price,0)) AS b, COUNT(*) AS c FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold' AND substr(COALESCE(i.sold_time,i.sold_at),1,10) BETWEEN ? AND ? GROUP BY d ORDER BY d",
  stockin: "SELECT substr(COALESCE(i.stocked_time,i.stocked_at),1,10) AS d, SUM(COALESCE(i.buy_cost,p.buy_price,0)) AS a, COUNT(*) AS b, 0 AS c FROM items i JOIN products p ON p.id=i.product_id WHERE substr(COALESCE(i.stocked_time,i.stocked_at),1,10) BETWEEN ? AND ? GROUP BY d ORDER BY d",
  payables: "SELECT substr(at,1,10) AS d, SUM(total) AS a, SUM(paid) AS b, SUM(due) AS c FROM ledger WHERE kind='purchase' AND substr(at,1,10) BETWEEN ? AND ? GROUP BY d ORDER BY d",
  dueAll: "SELECT substr(at,1,10) AS d, SUM(CASE WHEN kind='sale' THEN amount ELSE 0 END) AS a, SUM(CASE WHEN kind='payment' THEN amount ELSE 0 END) AS b FROM customer_dues GROUP BY d ORDER BY d"
};
module.exports = function (app) {
  const can = req => !!(req.user && (req.user.admin || (req.user.perms || []).some(p => ['dashboard', 'sales', 'inventory', 'stockin'].indexOf(p) >= 0)));
  app.get('/reports', (req, res) => {
    if (!can(req)) return res.redirect('/');
    res.render('reports', {});
  });
  app.get('/api/report/series', app.__repSeries = (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    if (!can(req)) return res.status(403).json({ ok: false, msg: 'Not allowed.' });
    try {
      const q = req.query || {}, metric = String(q.metric || '');
      if (['sales', 'stockin', 'due', 'payables', 'dcust', 'vdue', 'dvend', 'net'].indexOf(metric) < 0) return res.json({ ok: false, msg: 'Unknown report.' });
      const f = parse(q.from), t = parse(q.to);
      if (!f || !t || f > t) return res.json({ ok: false, msg: 'Wrong dates.' });
      let group = q.group === 'month' ? 'month' : 'day';
      if (group === 'day' && (t - f) / 86400000 > 800) group = 'month';
      const fs = fmt(f), ts = fmt(t);
      const keys = [];
      let d = new Date(f.getFullYear(), f.getMonth(), group === 'month' ? 1 : f.getDate());
      while (d <= t && keys.length < 1500) {
        keys.push(group === 'month' ? fmt(d).slice(0, 7) : fmt(d));
        d = group === 'month' ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      }
      /* OPT-DCUST */
      if (metric === 'dcust') {
        const rowsC = db.prepare("SELECT substr(at,1,10) AS d, customer_id AS cid, SUM(CASE WHEN kind='sale' THEN amount WHEN kind='payment' THEN -amount ELSE 0 END) AS x FROM customer_dues GROUP BY d, customer_id ORDER BY d").all();
        const bal = {}; let ptr = 0; const outC = [];
        keys.forEach(k => {
          let end = group === 'month' ? k + '-31' : k; if (end > ts) end = ts;
          while (ptr < rowsC.length && (rowsC[ptr].d || '') <= end) { const r = rowsC[ptr++]; bal[r.cid] = (bal[r.cid] || 0) + (r.x || 0); }
          let n = 0; for (const id in bal) if (bal[id] > 0.004) n++;
          outC.push({ k, a: n, b: 0, c: 0 });
        });
        const last = outC.length ? outC[outC.length - 1].a : 0;
        return res.json({ ok: true, metric, group, from: fs, to: ts, rows: outC, totals: { a: last, b: 0, c: 0 } });
      }
      /* OPT-VEND */
      if (metric === 'vdue' || metric === 'dvend' || metric === 'net') {
        const vrows = db.prepare("SELECT substr(at,1,10) AS d, party_id AS pid, SUM(CASE WHEN kind='purchase' THEN due ELSE 0 END) AS a, SUM(CASE WHEN kind='vendor_payment' THEN paid ELSE 0 END) AS b FROM ledger WHERE party_type='vendor' GROUP BY d, party_id ORDER BY d").all();
        const crows = metric === 'net' ? db.prepare("SELECT substr(at,1,10) AS d, customer_id AS cid, SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END) AS x FROM customer_dues GROUP BY d, customer_id ORDER BY d").all() : [];
        const vb = {}, cb = {}; let vp = 0, cp = 0; const outV = [];
        const pos = o => { let s = 0, n = 0; for (const id in o) if (o[id] > 0.004) { s += o[id]; n++; } return { s, n }; };
        keys.forEach(k => {
          let end = group === 'month' ? k + '-31' : k; if (end > ts) end = ts;
          let pa = 0, pb = 0;
          while (vp < vrows.length && (vrows[vp].d || '') <= end) { const r = vrows[vp++]; vb[r.pid] = (vb[r.pid] || 0) + (r.a || 0) - (r.b || 0); if ((r.d || '') >= fs) { pa += r.a || 0; pb += r.b || 0; } }
          while (cp < crows.length && (crows[cp].d || '') <= end) { const r = crows[cp++]; cb[r.cid] = (cb[r.cid] || 0) + (r.x || 0); }
          const V = pos(vb), C = pos(cb);
          if (metric === 'vdue') outV.push({ k, a: money(pa), b: money(pb), c: money(V.s) });
          else if (metric === 'dvend') outV.push({ k, a: V.n, b: 0, c: 0 });
          else outV.push({ k, a: money(C.s), b: money(V.s), c: money(C.s - V.s) });
        });
        const L = outV.length ? outV[outV.length - 1] : { a: 0, b: 0, c: 0 };
        const tot = metric === 'vdue' ? { a: money(outV.reduce((s, r) => s + r.a, 0)), b: money(outV.reduce((s, r) => s + r.b, 0)), c: L.c } : { a: L.a, b: L.b, c: L.c };
        return res.json({ ok: true, metric, group, from: fs, to: ts, rows: outV, totals: tot });
      }
      const map = {}; keys.forEach(k => { map[k] = { k, a: 0, b: 0, c: 0 }; });
      const keyOf = ds => group === 'month' ? ds.slice(0, 7) : ds;
      let opening = 0;
      if (metric === 'due') {
        db.prepare(SQL.dueAll).all().forEach(r => {
          if (!r.d) return;
          if (r.d < fs) { opening += (r.a || 0) - (r.b || 0); return; }
          if (r.d > ts) return;
          const m = map[keyOf(r.d)]; if (m) { m.a += r.a || 0; m.b += r.b || 0; }
        });
        let bal = opening;
        keys.forEach(k => { bal += map[k].a - map[k].b; map[k].c = bal; });
      } else {
        db.prepare(SQL[metric]).all(fs, ts).forEach(r => {
          if (!r.d) return;
          const m = map[keyOf(r.d)]; if (m) { m.a += r.a || 0; m.b += r.b || 0; m.c += r.c || 0; }
        });
      }
      const rows = keys.map(k => ({ k, a: money(map[k].a), b: money(map[k].b), c: money(map[k].c) }));
      const totals = { a: money(rows.reduce((s, r) => s + r.a, 0)), b: money(rows.reduce((s, r) => s + r.b, 0)), c: money(rows.reduce((s, r) => s + r.c, 0)) };
      if (metric === 'due') totals.c = rows.length ? rows[rows.length - 1].c : 0;
      res.json({ ok: true, metric, group, from: fs, to: ts, rows, totals });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};