const db = require('./db');
try { db.exec('ALTER TABLE items ADD COLUMN list_price REAL'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN discount REAL'); } catch (e) {}
try { db.exec('ALTER TABLE invoices ADD COLUMN discount REAL'); } catch (e) {}

const p2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const nowStr = () => { const d = new Date(); return today() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); };
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
function addMonths(s, n) {
  const a = s.split('-').map(Number);
  const first = new Date(a[0], a[1] - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(a[2], last));
  return first.getFullYear() + '-' + p2(first.getMonth() + 1) + '-' + p2(first.getDate());
}

const Q = {
  find: db.prepare("SELECT i.id, i.status, i.product_id, i.sold_at, p.name, COALESCE(p.model,'') AS model, p.sell_price, COALESCE(p.warranty_months,0) AS wm, COALESCE(p.category,'') AS category FROM codes c JOIN items i ON i.id=c.item_id JOIN products p ON p.id=i.product_id WHERE c.code=?"),
  labels: db.prepare('SELECT label FROM codes WHERE item_id=?'),
  cust: db.prepare('SELECT id,name,phone,email,address FROM customers WHERE id=?'),
  addC: db.prepare('INSERT INTO customers(name,phone,email,address,created_by) VALUES(?,?,?,?,?)'),
  updC: db.prepare('UPDATE customers SET phone=?, email=?, address=? WHERE id=?'),
  cnt: db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE invoice_no LIKE ?'),
  has: db.prepare('SELECT 1 AS x FROM invoices WHERE invoice_no=?'),
  insInv: db.prepare('INSERT INTO invoices(invoice_no,customer,phone,created_at,total,discount) VALUES(?,?,?,?,?,?)'),
  sell: db.prepare("UPDATE items SET status='sold', sold_at=?, sold_price=?, customer=?, customer_id=?, warranty_months=?, warranty_expiry=?, sold_scanner=?, sold_time=?, list_price=?, discount=?, invoice_no=? WHERE id=? AND status='in_stock'"),
  dueIns: db.prepare('INSERT INTO customer_dues(at,customer_id,kind,amount,invoice_no,method,note,user) VALUES(?,?,?,?,?,?,?,?)'),
  bal: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?"),
  note: db.prepare('INSERT INTO cnotes(customer_id,note,created_by) VALUES(?,?,?)')
};
const labelsOf = id => Q.labels.all(id).map(r => r.label).join(' / ');

module.exports = function (app) {
  try { require('./sell2xlsx')(app); } catch (e) { console.log('sell2xlsx not loaded: ' + e.message); } /* OPT-SELL2XLSX */
  app.get('/sell2', (req, res) => {
    if (!req.user) return res.redirect('/login');
    res.render('sell2');
  });

  app.post('/api/sell2/lookup', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const list = Array.isArray((req.body || {}).codes) ? req.body.codes.slice(0, 500) : [];
      const rows = list.map(raw => {
        const code = String(raw == null ? '' : raw).trim();
        const it = code ? Q.find.get(norm(code)) : null;
        if (!it) return { ok: false, code, msg: 'not found in system' };
        if (it.status !== 'in_stock') return { ok: false, code, msg: 'already sold' };
        return { ok: true, code, id: it.id, pid: it.product_id, name: (it.name + ' ' + it.model).trim(), category: it.category, sell_price: money(it.sell_price), label: labelsOf(it.id) };
      });
      res.json({ ok: true, rows });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });

  app.post('/api/sell2/customer', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const b = req.body || {};
      const name = String(b.name || '').split('|')[0].trim().slice(0, 120);
      const phone = String(b.phone || '').trim().slice(0, 30);
      const email = String(b.email || '').trim().slice(0, 120);
      const address = String(b.address || '').trim().slice(0, 250);
      if (!name) return res.json({ ok: false, msg: 'Customer name is required.' });
      const user = (req.user.username || req.user.name || '');
      const out = db.transaction(() => {
        const c = require('./custmatch').find(name, phone);
        let cid, existed = !!c;
        if (!c) { cid = Number(Q.addC.run(name, phone, email, address, user).lastInsertRowid); }
        else { cid = c.id; const f = Q.cust.get(cid) || {}; Q.updC.run(f.phone || phone, f.email || email, f.address || address, cid); }
        const cr = Q.cust.get(cid);
        return { id: cid, name: cr.name, phone: cr.phone || '', existed };
      })();
      res.json({ ok: true, id: out.id, name: out.name, phone: out.phone, existed: out.existed });
    } catch (err) { res.json({ ok: false, msg: String(err && err.message || err) }); }
  });

  app.post('/api/sell2/checkout', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const b = req.body || {}, cu = b.customer || {};
      const name = String(cu.name || '').split('|')[0].trim().slice(0, 120);
      const phone = String(cu.phone || '').trim().slice(0, 30);
      const email = String(cu.email || '').trim().slice(0, 120);
      const address = String(cu.address || '').trim().slice(0, 250);
      const note = String(cu.note || '').trim().slice(0, 500);
      if (!name) return res.json({ ok: false, msg: 'Customer name is required.' });
      const lines = Array.isArray(b.lines) ? b.lines.slice(0, 500) : [];
      if (!lines.length) return res.json({ ok: false, msg: 'No products in the list.' });
      const paytype = b.paytype === 'due' ? 'due' : 'cash';
      const user = (req.user.username || req.user.name || '');

      const out = db.transaction(() => {
        let c = require('./custmatch').find(name, phone);
        let cid;
        if (!c) {
          cid = Number(Q.addC.run(name, phone, email, address, user).lastInsertRowid);
        } else {
          cid = c.id;
          const f = Q.cust.get(cid) || {};
          Q.updC.run(f.phone || phone, f.email || email, f.address || address, cid);
        }
        const cr = Q.cust.get(cid);

        const seen = new Set(), rows = [];
        for (const l of lines) {
          const code = String(l.code || '').trim();
          const k = norm(code);
          if (!k) throw new Error('An empty code was in the list.');
          const it = Q.find.get(k);
          if (!it) throw new Error('Not found in system: ' + code);
          if (seen.has(it.id)) continue;
          seen.add(it.id);
          if (it.status !== 'in_stock') throw new Error('Already sold: ' + code);
          let price = Number(l.price);
          if (!(price >= 0)) price = it.sell_price;
          rows.push({ it, price: money(price) });
        }
        if (!rows.length) throw new Error('No products to sell.');

        const subtotal = money(rows.reduce((s, r) => s + r.price, 0));
        const d = b.discount || {}, dv = Number(d.value) || 0;
        let disc = 0;
        if (dv > 0) disc = d.type === 'percent' ? subtotal * Math.min(dv, 100) / 100 : dv;
        disc = money(Math.min(Math.max(disc, 0), subtotal));
        const total = money(subtotal - disc);
        if (paytype === 'due' && !(total > 0)) throw new Error('Total is zero, nothing to record as due.');

        let alloc = 0;
        rows.forEach((r, i) => {
          let share = (i === rows.length - 1) ? money(disc - alloc) : (subtotal > 0 ? money(disc * r.price / subtotal) : 0);
          if (share > r.price) share = r.price;
          if (share < 0) share = 0;
          alloc = money(alloc + share);
          r.share = share; r.sold = money(r.price - share);
        });

        const day = today(), key = 'RO-' + day.replace(/-/g, '') + '-';
        let n = Q.cnt.get(key + '%').c + 1, no = key + String(n).padStart(4, '0');
        while (Q.has.get(no)) { n++; no = key + String(n).padStart(4, '0'); }
        Q.insInv.run(no, cr.name, cr.phone || phone, day, total, disc);

        const at = nowStr();
        rows.forEach(r => {
          const wm = r.it.wm || 0, exp = wm ? addMonths(day, wm) : null;
          const x = Q.sell.run(day, r.sold, cr.name, cid, wm, exp, 'Sell page v2', at, r.price, r.share, no, r.it.id);
          if (x.changes !== 1) throw new Error('Could not sell (changed by someone else): ' + r.it.name);
        });

        let paid = total;
        if (paytype === 'due') {
          paid = money(b.paid); if (paid < 0) paid = 0; if (paid > total) paid = total;
          Q.dueIns.run(at, cid, 'sale', total, no, '', 'Due sale, ' + rows.length + ' item(s)', user);
          if (paid > 0) Q.dueIns.run(at, cid, 'payment', paid, no, 'Cash', 'Paid at time of sale', user);
        }
        if (note) Q.note.run(cid, note, user);
        return { no, subtotal, disc, total, paid, due: money(total - paid), count: rows.length, balance: money(Q.bal.get(cid).b), customer: cr.name };
      })();

      if (out.disc > 0) { try { db.prepare('INSERT INTO op_costs(at,category,amount,note,user) VALUES(?,?,?,?,?)').run(nowStr().slice(0, 10), 'Discount', out.disc, 'Invoice ' + out.no + ' | Customer: ' + out.customer + ' | Discount given by: ' + (req.user.username || ''), (req.user.username || '')); } catch (e) {} }
    try { db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)').run(nowStr(), (req.user.username || ''), 'SELL2', out.no + ' | ' + out.customer + ' | ' + out.count + ' item(s) | total ' + out.total + ' | discount ' + out.disc + ' | ' + (paytype === 'due' ? 'DUE ' + out.due : 'CASH')); } catch (e) {}
      res.json({ ok: true, invoice_no: out.no, url: '/sell/invoice/' + out.no, subtotal: out.subtotal, discount: out.disc, total: out.total, paid: out.paid, due: out.due, balance: out.balance, count: out.count, customer: out.customer, paytype });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};