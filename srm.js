const db = require('./db');
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const t = (s, n) => String(s == null ? '' : s).trim().slice(0, n || 200);

db.exec(`
CREATE TABLE IF NOT EXISTS customers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, phone TEXT DEFAULT '', email TEXT DEFAULT '', company TEXT DEFAULT '',
  address TEXT DEFAULT '', type TEXT DEFAULT 'Retail',
  created_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS complaints(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL, item_id INTEGER,
  subject TEXT NOT NULL, details TEXT DEFAULT '',
  priority TEXT DEFAULT 'Normal', status TEXT DEFAULT 'Open',
  created_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP, resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS feedback(
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL,
  rating INTEGER DEFAULT 5, comment TEXT DEFAULT '',
  created_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cnotes(
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL,
  note TEXT NOT NULL, created_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
try { db.exec('ALTER TABLE items ADD COLUMN customer_id INTEGER'); } catch (e) {}

function wstate(it) {
  if (it.status !== 'sold') return 'Not sold';
  if (!it.warranty_months) return 'Non-warranty';
  const p = n => String(n).padStart(2, '0'), d = new Date();
  const today = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  return it.warranty_expiry >= today ? 'Under warranty until ' + it.warranty_expiry : 'Warranty expired ' + it.warranty_expiry;
}
const STATUS = ['Open', 'In progress', 'Resolved', 'Closed'];
const loc = r => { const f = s => { if (!s || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s)) return s; const d = new Date(s.replace(' ', 'T') + 'Z'); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }; return Object.assign({}, r, { created_at: f(r.created_at), resolved_at: f(r.resolved_at) }); };

module.exports = function (app) {
  const go = (id, m) => '/srm/customers/' + id + (m ? '?msg=' + encodeURIComponent(m) : '');
  const goList = m => '/srm?msg=' + encodeURIComponent(m);
  const cust = id => db.prepare('SELECT * FROM customers WHERE id=?').get(id);
  const back = (req, fb) => { const b = String((req.body || {}).back || ''); return /^\/srm(\/|\?|$)/.test(b) ? b : fb; };

  // names for the Sell page suggestion list
  app.get('/api/srm/names', (req, res) => res.json(db.prepare('SELECT name,phone FROM customers ORDER BY name LIMIT 3000').all()));

  // when a sale is made with a customer picked from SRM, link the item to that customer
  app.use('/api/sell', (req, res, next) => {
    const oj = res.json.bind(res);
    res.json = function (d) {
      try {
        const raw = String((req.body || {}).customer || '').trim();
        if (d && d.ok && raw) {
          const m = raw.match(/\|\s*(\S+)\s*$/);
          const phone = m ? m[1] : '';
          const name = raw.replace(/\s*\|.*$/, '').trim();
          let c = null;
          if (phone) c = db.prepare('SELECT id FROM customers WHERE phone=?').get(phone);
          if (!c && name) { const l = db.prepare('SELECT id FROM customers WHERE name=? COLLATE NOCASE').all(name); if (l.length === 1) c = l[0]; }
          const ci = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(req.body.code));
          if (ci && name) {
            if (c) db.prepare('UPDATE items SET customer_id=?, customer=? WHERE id=?').run(c.id, name, ci.item_id);
            else db.prepare('UPDATE items SET customer=? WHERE id=?').run(name, ci.item_id);
          }
        }
      } catch (e) {}
      return oj(d);
    };
    next();
  });

  // ---------- quick note from Sell / Stock In pages ----------
  function findOrCreateCustomer(raw, who) {
    raw = t(raw, 120);
    if (!raw) return null;
    const m = raw.match(/\|\s*(\S+)\s*$/);
    const phone = m ? m[1] : '';
    const name = raw.replace(/\s*\|.*$/, '').trim();
    if (!name) return null;
    let c = null;
    c = require('./custmatch').find(name, phone); /* OPT-DEDUP5 */
    if (c) return { id: c.id, name: name, created: false };
    const id = db.prepare('INSERT INTO customers(name,phone,created_by) VALUES(?,?,?)').run(name, phone, who).lastInsertRowid;
    return { id: id, name: name, created: true };
  }
  app.post('/api/srm/quicknote', (req, res) => {
    const b = req.body || {}, note = t(b.note, 3000);
    if (!note) return res.json({ ok: false, msg: 'No note' });
    const c = findOrCreateCustomer(b.customer, req.user.username);
    if (!c) return res.json({ ok: false, msg: 'Customer name needed' });
    const ctx = t(b.context, 200);
    db.prepare('INSERT INTO cnotes(customer_id,note,created_by) VALUES(?,?,?)').run(c.id, (ctx ? ctx + '\n' : '') + note, req.user.username);
    if (b.code) {
      const r = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(b.code));
      if (r) db.prepare('UPDATE items SET customer_id=?, customer=? WHERE id=?').run(c.id, c.name, r.item_id);
    }
    res.json({ ok: true, created: c.created });
  });
  app.use('/stock-in', (req, res, next) => {
    if (req.method !== 'POST') return next();
    const orr = res.render.bind(res);
    res.render = function (view, opts, cb) {
      try {
        const b = req.body || {}, note = t(b.crm_note, 3000);
        if (note && opts && opts.result && opts.result.added > 0) {
          const c = findOrCreateCustomer(b.crm_customer, req.user.username);
          if (c) db.prepare('INSERT INTO cnotes(customer_id,note,created_by) VALUES(?,?,?)')
            .run(c.id, 'Stock In: ' + t(b.name, 100) + (b.model ? ' ' + t(b.model, 100) : '') + ' (' + opts.result.added + ' device(s))\n' + note, req.user.username);
        }
      } catch (e) {}
      return orr(view, opts, cb);
    };
    next();
  });

  // ---------- Customers ----------
  app.get('/srm', (req, res) => {
    const q = t(req.query.q, 80), like = '%' + q + '%';
    const rows = db.prepare(`SELECT c.*,
        (SELECT COUNT(*) FROM items i WHERE i.customer_id=c.id) AS products,
        (SELECT COUNT(*) FROM complaints k WHERE k.customer_id=c.id AND k.status IN ('Open','In progress')) AS open_c,
        (SELECT ROUND(AVG(rating),1) FROM feedback f WHERE f.customer_id=c.id) AS rating
      FROM customers c
      WHERE (?='' OR c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.company LIKE ? OR ('C-'||printf('%04d',c.id)) LIKE ? OR CAST(c.id AS TEXT)=?)
      ORDER BY c.id DESC LIMIT 500`).all(q, like, like, like, like, like, q.replace(/^c-?0*/i, '') || '-1').map(loc); /* OPT-IDSEARCH */
    const s = db.prepare(`SELECT (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM complaints WHERE status IN ('Open','In progress')) AS open_c,
        (SELECT COUNT(*) FROM complaints) AS all_c,
        (SELECT ROUND(AVG(rating),1) FROM feedback) AS rating,
        (SELECT COUNT(*) FROM feedback) AS fb`).get();
    res.render('srm', { rows, s, q, msg: String(req.query.msg || '') });
  });
  app.post('/srm/customers/add', (req, res) => {
    const b = req.body || {}, name = t(b.name, 100), phone = t(b.phone, 30);
    if (!name) return res.redirect(goList('Customer name is required.'));
    if (phone && db.prepare('SELECT 1 FROM customers WHERE phone=?').get(phone)) return res.redirect(goList('A customer with this phone already exists.'));
    const id = db.prepare('INSERT INTO customers(name,phone,email,company,address,type,created_by) VALUES(?,?,?,?,?,?,?)')
      .run(name, phone, t(b.email, 100), t(b.company, 100), t(b.address, 300), t(b.type, 30) || 'Retail', req.user.username).lastInsertRowid;
    const n = db.prepare("UPDATE items SET customer_id=? WHERE customer_id IS NULL AND status='sold' AND lower(customer)=lower(?)").run(id, name).changes;
    res.redirect(go(id, 'Customer added.' + (n ? ' ' + n + ' earlier sale(s) linked.' : '')));
  });
  app.post('/srm/complaints/add', (req, res) => {
    const b = req.body || {}, subj = t(b.subject, 150), code = t(b.code, 80), raw = t(b.customer, 120);
    const bk2 = m => res.redirect('/srm/complaints?msg=' + encodeURIComponent(m));
    if (!subj) return bk2('Complaint subject is required.');
    let cid = null, item = null;
    if (code) {
      const r = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(code));
      if (!r) return bk2('Product code not found. Complaint not saved.');
      item = r.item_id;
    }
    if (raw) {
      const m = raw.match(/\|\s*(\S+)\s*$/), phone = m ? m[1] : '', name = raw.replace(/\s*\|.*$/, '').trim();
      let c = null;
      if (phone) c = db.prepare('SELECT id FROM customers WHERE phone=?').get(phone);
      if (!c && name) {
        const l = db.prepare('SELECT id FROM customers WHERE name=? COLLATE NOCASE').all(name);
        if (l.length > 1) return bk2('More than one customer is named "' + name + '". Pick one from the list (name | phone).');
        c = l[0];
      }
      if (!c) return bk2('Customer not found in SRM. Add the customer on the Customers tab first.');
      cid = c.id;
    } else if (item) {
      const it = db.prepare('SELECT customer_id FROM items WHERE id=?').get(item);
      cid = it && it.customer_id;
      if (!cid) return bk2('That product is not linked to a customer. Type the customer name.');
    } else return bk2('Type a customer name or a product code.');
    const pr = ['Low', 'Normal', 'High', 'Urgent'].includes(b.priority) ? b.priority : 'Normal';
    db.prepare('INSERT INTO complaints(customer_id,item_id,subject,details,priority,created_by) VALUES(?,?,?,?,?,?)').run(cid, item, subj, t(b.details, 2000), pr, req.user.username);
    bk2('Complaint added.');
  });
  app.get('/srm/complaints', (req, res) => {
    const st = t(req.query.status, 20);
    const rows = db.prepare(`SELECT k.*, c.name AS cname,
        (SELECT p.name||' '||IFNULL(p.model,'') FROM items i JOIN products p ON p.id=i.product_id WHERE i.id=k.item_id) AS product
      FROM complaints k JOIN customers c ON c.id=k.customer_id
      WHERE (?='' OR k.status=?) ORDER BY k.id DESC LIMIT 500`).all(st, st).map(loc);
    res.render('srm-complaints', { rows, st, status: STATUS, msg: String(req.query.msg || '') });
  });
  app.get('/srm/customers/:id', (req, res) => {
    const c = cust(req.params.id);
    if (!c) return res.redirect(goList('Customer not found.'));
    const items = db.prepare(`SELECT i.id,i.status,COALESCE(i.sold_time,i.sold_at) AS sold_at,i.sold_price,i.warranty_months,i.warranty_expiry,p.name,p.model,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
      FROM items i JOIN products p ON p.id=i.product_id WHERE i.customer_id=? ORDER BY i.sold_at DESC, i.id DESC`).all(c.id)
      .map(i => Object.assign({}, i, { warranty: wstate(i) }));
    const spent = items.reduce((a, i) => a + (i.sold_price || 0), 0);
    const complaints = db.prepare(`SELECT k.*,
        (SELECT p.name||' '||IFNULL(p.model,'') FROM items i JOIN products p ON p.id=i.product_id WHERE i.id=k.item_id) AS product,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=k.item_id) AS codes
      FROM complaints k WHERE k.customer_id=? ORDER BY k.id DESC`).all(c.id).map(loc);
    const feedback = db.prepare('SELECT * FROM feedback WHERE customer_id=? ORDER BY id DESC').all(c.id).map(loc);
    const notes = db.prepare('SELECT * FROM cnotes WHERE customer_id=? ORDER BY id DESC').all(c.id).map(loc);
    res.render('srm-customer', { c, items, spent, complaints, feedback, notes, status: STATUS, msg: String(req.query.msg || '') });
  });
  app.post('/srm/customers/:id/edit', (req, res) => {
    const b = req.body || {}, id = req.params.id, name = t(b.name, 100), phone = t(b.phone, 30);
    if (!cust(id)) return res.redirect(goList('Customer not found.'));
    if (!name) return res.redirect(go(id, 'Customer name is required.'));
    if (phone && db.prepare('SELECT 1 FROM customers WHERE phone=? AND id<>?').get(phone, id)) return res.redirect(go(id, 'Another customer has this phone.'));
    db.prepare('UPDATE customers SET name=?,phone=?,email=?,company=?,address=?,type=? WHERE id=?')
      .run(name, phone, t(b.email, 100), t(b.company, 100), t(b.address, 300), t(b.type, 30) || 'Retail', id);
    db.prepare('UPDATE items SET customer=? WHERE customer_id=?').run(name, id);
    res.redirect(go(id, 'Customer updated.'));
  });
  app.post('/srm/customers/:id/delete', (req, res) => {
    const id = req.params.id;
    db.prepare('UPDATE items SET customer_id=NULL WHERE customer_id=?').run(id);
    ['complaints', 'feedback', 'cnotes'].forEach(tb => db.prepare('DELETE FROM ' + tb + ' WHERE customer_id=?').run(id));
    db.prepare('DELETE FROM customers WHERE id=?').run(id);
    res.redirect(goList('Customer deleted.'));
  });
  app.post('/srm/customers/:id/link-product', (req, res) => {
    const id = req.params.id, c = cust(id);
    if (!c) return res.redirect(goList('Customer not found.'));
    const r = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(req.body.code));
    if (!r) return res.redirect(go(id, 'Product code not found in inventory.'));
    const it = db.prepare('SELECT status FROM items WHERE id=?').get(r.item_id);
    if (it.status !== 'sold') return res.redirect(go(id, 'That product is still in stock (not sold yet).'));
    db.prepare('UPDATE items SET customer_id=?, customer=? WHERE id=?').run(id, c.name, r.item_id);
    res.redirect(go(id, 'Product linked to this customer.'));
  });

  // ---------- Complaints ----------
  app.post('/srm/customers/:id/complaints/add', (req, res) => {
    const b = req.body || {}, id = req.params.id, subj = t(b.subject, 150), code = t(b.code, 80);
    if (!cust(id)) return res.redirect(goList('Customer not found.'));
    if (!subj) return res.redirect(go(id, 'Complaint subject is required.'));
    let item = null;
    if (code) {
      const r = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(code));
      if (!r) return res.redirect(go(id, 'Product code not found. Complaint not saved.'));
      item = r.item_id;
    }
    const pr = ['Low', 'Normal', 'High', 'Urgent'].includes(b.priority) ? b.priority : 'Normal';
    db.prepare('INSERT INTO complaints(customer_id,item_id,subject,details,priority,created_by) VALUES(?,?,?,?,?,?)')
      .run(id, item, subj, t(b.details, 2000), pr, req.user.username);
    res.redirect(go(id, 'Complaint added.'));
  });
  app.post('/srm/complaints/:cid/status', (req, res) => {
    const st = STATUS.includes((req.body || {}).status) ? req.body.status : 'Open';
    db.prepare("UPDATE complaints SET status=?, resolved_at=CASE WHEN ? IN ('Resolved','Closed') THEN datetime('now') ELSE NULL END WHERE id=?").run(st, st, req.params.cid);
    res.redirect(back(req, '/srm/complaints'));
  });
  app.post('/srm/complaints/:cid/delete', (req, res) => {
    db.prepare('DELETE FROM complaints WHERE id=?').run(req.params.cid);
    res.redirect(back(req, '/srm/complaints'));
  });

  // ---------- Feedback ----------
  app.post('/srm/customers/:id/feedback/add', (req, res) => {
    const b = req.body || {}, id = req.params.id;
    if (!cust(id)) return res.redirect(goList('Customer not found.'));
    const rating = Math.max(1, Math.min(5, parseInt(b.rating) || 5));
    db.prepare('INSERT INTO feedback(customer_id,rating,comment,created_by) VALUES(?,?,?,?)').run(id, rating, t(b.comment, 1000), req.user.username);
    res.redirect(go(id, 'Feedback added.'));
  });
  app.post('/srm/feedback/:fid/delete', (req, res) => {
    db.prepare('DELETE FROM feedback WHERE id=?').run(req.params.fid);
    res.redirect(back(req, '/srm'));
  });

  // ---------- Notes ----------
  app.post('/srm/customers/:id/notes/add', (req, res) => {
    const id = req.params.id, note = t((req.body || {}).note, 3000);
    if (!cust(id)) return res.redirect(goList('Customer not found.'));
    if (!note) return res.redirect(go(id, 'Write a note first.'));
    db.prepare('INSERT INTO cnotes(customer_id,note,created_by) VALUES(?,?,?)').run(id, note, req.user.username);
    res.redirect(go(id, 'Note added.'));
  });
  app.post('/srm/notes/:nid/delete', (req, res) => {
    db.prepare('DELETE FROM cnotes WHERE id=?').run(req.params.nid);
    res.redirect(back(req, '/srm'));
  });
};