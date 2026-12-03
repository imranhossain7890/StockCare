const db = require('./db');
const p2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const Q = {
  cust: db.prepare('SELECT id,name,phone FROM customers WHERE id=?'),
  list: db.prepare("SELECT inv.invoice_no, inv.created_at, inv.total, (SELECT COUNT(*) FROM items x WHERE x.invoice_no=inv.invoice_no) AS n FROM invoices inv WHERE inv.invoice_no IN (SELECT invoice_no FROM items WHERE customer_id=? AND invoice_no IS NOT NULL) ORDER BY inv.invoice_no DESC LIMIT 300"),
  unb: db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(sold_price),0) AS s FROM items WHERE status='sold' AND customer_id=? AND invoice_no IS NULL"),
  unbIds: db.prepare("SELECT id, sold_price FROM items WHERE status='sold' AND customer_id=? AND invoice_no IS NULL ORDER BY id"),
  cnt: db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE invoice_no LIKE ?'),
  has: db.prepare('SELECT 1 AS x FROM invoices WHERE invoice_no=?'),
  ins: db.prepare('INSERT INTO invoices(invoice_no,customer,phone,created_at,total) VALUES(?,?,?,?,?)'),
  set: db.prepare('UPDATE items SET invoice_no=? WHERE id=?')
};
module.exports = function (app) {
  app.get('/api/crm/customer/:id/invoices', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const id = parseInt(req.params.id, 10);
      const c = Q.cust.get(id);
      if (!c) return res.json({ ok: false, msg: 'Customer not found.' });
      const u = Q.unb.get(id);
      res.json({ ok: true, invoices: Q.list.all(id), unbilled: { count: u.c, total: Math.round(u.s * 100) / 100 } });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/crm/customer/:id/make-invoice', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const id = parseInt(req.params.id, 10);
      const c = Q.cust.get(id);
      if (!c) return res.json({ ok: false, msg: 'Customer not found.' });
      const no = db.transaction(() => {
        const rows = Q.unbIds.all(id);
        if (!rows.length) return null;
        const day = today(), key = 'RO-' + day.replace(/-/g, '') + '-';
        let n = Q.cnt.get(key + '%').c + 1, inNo = key + String(n).padStart(4, '0');
        while (Q.has.get(inNo)) { n++; inNo = key + String(n).padStart(4, '0'); }
        const total = rows.reduce((a, r) => a + (r.sold_price || 0), 0);
        Q.ins.run(inNo, c.name, c.phone || '', day, total);
        rows.forEach(r => Q.set.run(inNo, r.id));
        return inNo;
      })();
      if (!no) return res.json({ ok: false, msg: 'All products of this customer already have an invoice.' });
      res.json({ ok: true, invoice_no: no, url: '/sell/invoice/' + no });
    } catch (e) { res.json({ ok: false, msg: 'Invoice error: ' + ((e && e.message) || e) }); }
  });
};