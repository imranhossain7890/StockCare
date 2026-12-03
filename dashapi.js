const db = require('./db');
const p2 = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const LBL = "p.name || CASE WHEN IFNULL(p.model,'')<>'' THEN ' ' || p.model ELSE '' END";

module.exports = function (app) {
  app.get('/api/dash/data', (req, res) => {
    try {
      const now = new Date();
      const today = fmt(now);
      const days = [];
      for (let i = 29; i >= 0; i--) days.push(fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));

      const s = db.prepare(`SELECT
          COALESCE(SUM(i.status='in_stock'),0) AS in_stock,
          COALESCE(SUM(i.status='sold'),0) AS sold,
          COALESCE(SUM(CASE WHEN i.status='sold' THEN i.sold_price END),0) AS sales,
          COALESCE(SUM(CASE WHEN i.status='sold' THEN p.buy_price END),0) AS cost,
          COALESCE(SUM(CASE WHEN i.status='in_stock' THEN p.buy_price END),0) AS stock_value
        FROM items i JOIN products p ON p.id=i.product_id`).get();
      const t = db.prepare("SELECT COALESCE(SUM(sold_price),0) AS v, COUNT(*) AS c FROM items WHERE status='sold' AND sold_at=?").get(today);
      const totals = { in_stock: s.in_stock, sold: s.sold, sales: money(s.sales), cost: money(s.cost), stock_value: money(s.stock_value), today: money(t.v), today_count: t.c };

      const rows = db.prepare(`SELECT i.sold_at AS d, COUNT(*) AS c, COALESCE(SUM(i.sold_price),0) AS v, COALESCE(SUM(p.buy_price),0) AS cost
        FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold' AND i.sold_at>=? GROUP BY i.sold_at`).all(days[0]);
      const m = {}; rows.forEach(r => { m[r.d] = r; });
      const trend = days.map(d => ({ d, c: m[d] ? m[d].c : 0, v: m[d] ? money(m[d].v) : 0, profit: m[d] ? money(m[d].v - m[d].cost) : 0 }));

      const mq = db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(i.sold_price),0) AS v, COALESCE(SUM(p.buy_price),0) AS cost FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold' AND i.sold_at LIKE ?");
      const ym = today.slice(0, 7);
      const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const pym = pm.getFullYear() + '-' + p2(pm.getMonth() + 1);
      const a = mq.get(ym + '%'), b = mq.get(pym + '%');
      const month = { c: a.c, v: money(a.v), profit: money(a.v - a.cost) };
      const prev = { c: b.c, v: money(b.v), profit: money(b.v - b.cost) };

      const top = db.prepare(`SELECT p.id, p.name AS q, ${LBL} AS label, COUNT(*) AS c, COALESCE(SUM(i.sold_price),0) AS v
        FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold' GROUP BY p.id ORDER BY c DESC, v DESC LIMIT 6`).all()
        .map(r => ({ id: r.id, q: r.q, label: r.label, c: r.c, v: money(r.v) }));

      const all = db.prepare(`SELECT p.id, p.name AS q, ${LBL} AS label, COALESCE(SUM(i.status='in_stock'),0) AS n
        FROM products p LEFT JOIN items i ON i.product_id=p.id GROUP BY p.id`).all();
      const stock = all.filter(r => r.n > 0).sort((x, y) => y.n - x.n).slice(0, 40);
      const low = all.filter(r => r.n <= 2).sort((x, y) => x.n - y.n).slice(0, 8);

      const recent = db.prepare(`SELECT i.id, COALESCE(i.sold_time,i.sold_at) AS at, ${LBL} AS label, i.customer, i.sold_price AS price, i.invoice_no
        FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold'
        ORDER BY COALESCE(i.sold_time,i.sold_at) DESC, i.id DESC LIMIT 8`).all();

      res.json({ ok: true, totals, trend, month, prev, top, stock, low, recent });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};