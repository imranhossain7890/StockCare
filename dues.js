const db = require('./db');

db.prepare(`CREATE TABLE IF NOT EXISTS customer_dues(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  customer_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  invoice_no TEXT DEFAULT '',
  method TEXT DEFAULT '',
  note TEXT DEFAULT '',
  user TEXT DEFAULT ''
)`).run();
db.prepare('CREATE INDEX IF NOT EXISTS idx_dues_cust ON customer_dues(customer_id)').run();
try { db.exec("ALTER TABLE customer_dues ADD COLUMN proof TEXT DEFAULT ''"); } catch (e) {} /* OPT-PROOF1 */

const p2 = n => String(n).padStart(2, '0');
function nowStr() {
  const d = new Date();
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
}
const money = v => Math.round((Number(v) || 0) * 100) / 100;

const Q = {
  bal: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?"),
  ins: db.prepare('INSERT INTO customer_dues(at,customer_id,kind,amount,invoice_no,method,note,user) VALUES(?,?,?,?,?,?,?,?)'),
  cust: db.prepare('SELECT id,name,phone FROM customers WHERE id=?'),
  byNP: db.prepare('SELECT id,name,phone FROM customers WHERE name=? COLLATE NOCASE AND phone=? ORDER BY id LIMIT 1'),
  byN: db.prepare('SELECT id,name,phone FROM customers WHERE name=? COLLATE NOCASE ORDER BY id LIMIT 1'),
  addC: db.prepare('INSERT INTO customers(name,phone,created_by) VALUES(?,?,?)'),
  hist: db.prepare('SELECT id,at,kind,amount,invoice_no,method,note,user,COALESCE(proof,\'\') AS proof FROM customer_dues WHERE customer_id=? ORDER BY id DESC LIMIT 300'),
  inv: db.prepare("SELECT 1 AS x FROM customer_dues WHERE kind='sale' AND invoice_no=? AND invoice_no<>''"),
  del: db.prepare('DELETE FROM customer_dues WHERE id=?'),
  all: db.prepare(`SELECT d.customer_id AS id, COALESCE(c.name,'(deleted customer)') AS name, COALESCE(c.phone,'') AS phone,
    SUM(CASE WHEN d.kind='sale' THEN d.amount ELSE 0 END) AS taken,
    SUM(CASE WHEN d.kind='payment' THEN d.amount ELSE 0 END) AS paid,
    MAX(d.at) AS last_at
    FROM customer_dues d LEFT JOIN customers c ON c.id=d.customer_id GROUP BY d.customer_id`),
  coll: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE kind='payment' AND IFNULL(method,'')<>'Discount' AND at LIKE ?")
};

module.exports = function (app) {
  const isAdm = req => !!(req.user && req.user.admin);
  const who = req => (req.user && (req.user.username || req.user.name)) || '';
  const bal = id => money(Q.bal.get(id).b);

  function resolveCustomer(text, user) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const parts = raw.split('|');
    const name = parts[0].trim(), phone = (parts[1] || '').trim();
    if (!name) return null;
    let c = null;
    c = require('./custmatch').find(name, phone); /* OPT-DEDUP4 */
    if (!c) {
      const r = Q.addC.run(name, phone, user || '');
      c = Q.cust.get(r.lastInsertRowid);
    }
    return c;
  }

  function rowsNow() {
    return Q.all.all().map(r => ({ id: r.id, name: r.name, phone: r.phone, taken: money(r.taken), paid: money(r.paid), due: money(r.taken - r.paid), last_at: r.last_at || '' }))
      .sort((a, b) => b.due - a.due);
  }

  app.get('/dues', (req, res) => res.render('dues', { isAdmin: isAdm(req) }));

  app.get('/api/dues/list', (req, res) => {
    const rows = rowsNow();
    const d = nowStr();
    const owing = rows.filter(r => r.due > 0.004);
    res.json({
      ok: true, rows,
      summary: {
        total_due: money(owing.reduce((s, r) => s + r.due, 0)),
        customers: owing.length,
        today: money(Q.coll.get(d.slice(0, 10) + '%').s),
        month: money(Q.coll.get(d.slice(0, 7) + '%').s)
      }
    });
  });

  app.get('/api/dues/summary', (req, res) => {
    const rows = rowsNow().filter(r => r.due > 0.004);
    const d = nowStr();
    res.json({
      ok: true,
      total_due: money(rows.reduce((s, r) => s + r.due, 0)),
      customers: rows.length,
      today: money(Q.coll.get(d.slice(0, 10) + '%').s),
      month: money(Q.coll.get(d.slice(0, 7) + '%').s),
      top: rows.slice(0, 5)
    });
  });

  app.get('/api/dues/customer/:id', (req, res) => {
    const id = parseInt(req.params.id, 10);
    const c = Q.cust.get(id);
    if (!c) return res.json({ ok: false, msg: 'Customer not found.' });
    const h = Q.hist.all(id);
    const all = Q.all.all().find(r => r.id === id) || { taken: 0, paid: 0 };
    res.json({ ok: true, customer: c, taken: money(all.taken), paid: money(all.paid), due: money(all.taken - all.paid), history: h });
  });

  app.post('/api/dues/pay', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    const b = req.body || {};
    const id = parseInt(b.customer_id, 10);
    const amt = money(b.amount);
    if (!id || !Q.cust.get(id)) return res.json({ ok: false, msg: 'Customer not found.' });
    if (!(amt > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    const disc = money(b.discount); if (disc < 0) return res.json({ ok: false, msg: 'Discount cannot be negative.' });
    const cur = bal(id);
    if (amt + disc > cur + 0.001) return res.json({ ok: false, msg: 'That is more than the due (Tk ' + cur.toFixed(2) + '). Please check the amount.' });
    const method = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank', 'Other'].indexOf(b.method) >= 0 ? b.method : ''; /* OPT-PROOF2 */
    const proof = String(b.proof || '').trim().slice(0, 120);
    if (method && !proof) return res.json({ ok: false, msg: 'Payment proof is required when a method is chosen (receipt number or transaction ID).' });
    let pr = null;
    db.transaction(() => {
      const at = nowStr(), cname = Q.cust.get(id).name;
      if (disc > 0) {
        const dr = Q.ins.run(at, id, 'payment', disc, '', 'Discount', 'Discount given at due collection. ' + String(b.note || '').slice(0, 250), who(req));
        const invs = db.prepare("SELECT DISTINCT invoice_no FROM customer_dues WHERE customer_id=? AND kind='sale' AND invoice_no<>'' ORDER BY id DESC LIMIT 5").all(id).map(x => x.invoice_no).join(', ');
        const oc = db.prepare('INSERT INTO op_costs(at,category,amount,note,user) VALUES(?,?,?,?,?)').run(at.slice(0, 10), 'Discount', disc, 'Due collection discount | Customer: ' + cname + ' (ID ' + id + ') | Invoice: ' + (invs || '-') + ' | Cash received: Tk ' + amt.toFixed(2) + ' | Ref #' + dr.lastInsertRowid + ' | Discount given by: ' + who(req), who(req));
        db.prepare('UPDATE customer_dues SET proof=? WHERE id=?').run('OPC:' + oc.lastInsertRowid, dr.lastInsertRowid);
      }
      pr = Q.ins.run(at, id, 'payment', amt, '', method, String(b.note || '').slice(0, 300), who(req));
      if (proof) db.prepare('UPDATE customer_dues SET proof=? WHERE id=?').run(proof, pr.lastInsertRowid);
    })();
    try { if (disc > 0) db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)').run(nowStr(), who(req), 'DUE_DISCOUNT', 'Customer #' + id + ' | cash ' + amt + ' | discount ' + disc); } catch (e) {}
    
    res.json({ ok: true, id: Number(pr.lastInsertRowid), paid: amt, discount: disc, customer: Q.cust.get(id).name, cust_month: money(db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE kind='payment' AND IFNULL(method,'')<>'Discount' AND customer_id=? AND at LIKE ?").get(id, nowStr().slice(0, 7) + '%').s), all_month: money(Q.coll.get(nowStr().slice(0, 7) + '%').s), balance: bal(id), msg: 'Received Tk ' + amt.toFixed(2) + (disc > 0 ? ' + discount Tk ' + disc.toFixed(2) : '') + '. Due now Tk ' + bal(id).toFixed(2) + '.' });
  });

  app.post('/api/dues/record', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    const b = req.body || {};
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(n => n > 0) : [];
    if (!ids.length) return res.json({ ok: false, msg: 'No sold items to record.' });
    const c = resolveCustomer(b.customer, who(req));
    if (!c) return res.json({ ok: false, msg: 'Due sale needs a customer name.' });
    const inv = String(b.invoice_no || '');
    if (inv && Q.inv.get(inv)) return res.json({ ok: true, dup: true, balance: bal(c.id), msg: 'This invoice was already saved as due.' });
    const row = db.prepare('SELECT COALESCE(SUM(sold_price),0) AS s FROM items WHERE id IN (' + ids.map(() => '?').join(',') + ')').get(...ids);
    const total = money(row.s);
    if (!(total > 0)) return res.json({ ok: false, msg: 'Total is zero, nothing to record as due.' });
    let paid = money(b.paid);
    if (paid < 0) paid = 0;
    if (paid > total) paid = total;
    const at = nowStr();
    db.transaction(() => {
      Q.ins.run(at, c.id, 'sale', total, inv, '', 'Due sale, ' + ids.length + ' item(s)', who(req));
      if (paid > 0) Q.ins.run(at, c.id, 'payment', paid, inv, 'Cash', 'Paid at time of sale', who(req));
    })();
    res.json({ ok: true, total, paid, due: money(total - paid), balance: bal(c.id), customer: c.name });
  });

  app.post('/api/dues/manual', (req, res) => {
    if (!isAdm(req)) return res.status(403).json({ ok: false, msg: 'Admins only.' });
    const b = req.body || {};
    const amt = money(b.amount);
    const c = resolveCustomer(b.customer, who(req));
    if (!c) return res.json({ ok: false, msg: 'Pick or type a customer name.' });
    if (!(amt > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    Q.ins.run(nowStr(), c.id, 'sale', amt, '', '', 'Opening / old due. ' + String(b.note || '').slice(0, 250), who(req));
    res.json({ ok: true, balance: bal(c.id), msg: 'Added old due Tk ' + amt.toFixed(2) + ' for ' + c.name + '. Total due now Tk ' + bal(c.id).toFixed(2) + '.' });
  });

  app.post('/api/dues/entry/:id/delete', (req, res) => {
    if (!isAdm(req)) return res.status(403).json({ ok: false, msg: 'Admins only.' });
    { const did = parseInt(req.params.id, 10); try { const r0 = db.prepare('SELECT method,proof FROM customer_dues WHERE id=?').get(did); if (r0 && r0.method === 'Discount' && /^OPC:\d+$/.test(r0.proof || '')) db.prepare('DELETE FROM op_costs WHERE id=?').run(parseInt(r0.proof.slice(4), 10)); } catch (e) {} Q.del.run(did); }
    res.json({ ok: true });
  });
};