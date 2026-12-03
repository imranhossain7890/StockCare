const db = require('./db');
const Q = {
  byNP: db.prepare('SELECT id,phone,email FROM customers WHERE name=? COLLATE NOCASE AND phone=? ORDER BY id LIMIT 1'),
  byN: db.prepare('SELECT id,phone,email FROM customers WHERE name=? COLLATE NOCASE ORDER BY id LIMIT 1'),
  add: db.prepare('INSERT INTO customers(name,phone,email,created_by) VALUES(?,?,?,?)'),
  upd: db.prepare('UPDATE customers SET phone=?, email=? WHERE id=?')
};
module.exports = function (app) {
  app.post('/api/sell/customer-ensure', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const b = req.body || {};
      const name = String(b.name || '').split('|')[0].trim().slice(0, 120);
      const phone = String(b.phone || '').trim().slice(0, 30);
      const email = String(b.email || '').trim().slice(0, 120);
      if (!name) return res.json({ ok: false, msg: 'Customer name is required.' });
      let c = require('./custmatch').find(name, phone); /* OPT-DEDUP1 */
      let id, made = false;
      if (!c) {
        id = Number(Q.add.run(name, phone, email, (req.user.username || req.user.name || '')).lastInsertRowid); made = true;
      } else {
        id = c.id;
        const np = (c.phone || '') || phone, ne = (c.email || '') || email;
        if (np !== (c.phone || '') || ne !== (c.email || '')) Q.upd.run(np, ne, id);
      }
      res.json({ ok: true, id, created: made });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};