const db = require('./db');
const Q = {
  cats: db.prepare("SELECT c.name, (SELECT COUNT(*) FROM products p WHERE p.category=c.name COLLATE NOCASE) AS products FROM categories c ORDER BY c.name"),
  prods: db.prepare("SELECT id, name, COALESCE(model,'') AS model, COALESCE(category,'') AS category FROM products ORDER BY name, model LIMIT 1500"),
  canon: db.prepare('SELECT name FROM categories WHERE name=? COLLATE NOCASE'),
  cnt: db.prepare('SELECT COUNT(*) AS c FROM products WHERE category=? COLLATE NOCASE'),
  renC: db.prepare('UPDATE categories SET name=? WHERE name=? COLLATE NOCASE'),
  renP: db.prepare('UPDATE products SET category=? WHERE category=? COLLATE NOCASE'),
  delC: db.prepare('DELETE FROM categories WHERE name=? COLLATE NOCASE'),
  setP: db.prepare('UPDATE products SET category=? WHERE id=?'),
  prod: db.prepare('SELECT id FROM products WHERE id=?')
};
module.exports = function (app) {
  const user = (req, res) => { if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; } return true; };
  const admin = (req, res) => { if (!user(req, res)) return false; if (!req.user.admin) { res.json({ ok: false, msg: 'Only an admin can do this.' }); return false; } return true; };
  const nm = v => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  app.get('/api/categories/manage', (req, res) => {
    if (!user(req, res)) return;
    try {
      const rows = Q.cats.all().sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || a.name.localeCompare(b.name));
      res.json({ ok: true, admin: !!req.user.admin, rows, products: Q.prods.all() });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/categories/rename', (req, res) => {
    if (!admin(req, res)) return;
    try {
      const b = req.body || {}, old = nm(b.name), nn = nm(b.new_name);
      const cur = Q.canon.get(old);
      if (!cur) return res.json({ ok: false, msg: 'Category not found.' });
      if (cur.name === 'Other') return res.json({ ok: false, msg: 'The category "Other" cannot be renamed.' });
      if (!nn) return res.json({ ok: false, msg: 'Type the new name.' });
      const ex = Q.canon.get(nn);
      if (ex && ex.name.toLowerCase() !== cur.name.toLowerCase()) return res.json({ ok: false, msg: 'A category with this name already exists.' });
      db.transaction(() => { Q.renC.run(nn, cur.name); Q.renP.run(nn, cur.name); })();
      res.json({ ok: true, msg: 'Renamed to ' + nn + '.' });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/categories/delete', (req, res) => {
    if (!admin(req, res)) return;
    try {
      const cur = Q.canon.get(nm((req.body || {}).name));
      if (!cur) return res.json({ ok: false, msg: 'Category not found.' });
      if (cur.name === 'Other') return res.json({ ok: false, msg: 'The category "Other" cannot be deleted.' });
      const c = Q.cnt.get(cur.name).c;
      if (c > 0) return res.json({ ok: false, msg: 'This category still has ' + c + ' product(s). Move them to another category first.' });
      Q.delC.run(cur.name);
      res.json({ ok: true, msg: 'Category deleted.' });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/products/:id/category', (req, res) => {
    if (!user(req, res)) return;
    try {
      const id = parseInt(req.params.id, 10), cur = Q.canon.get(nm((req.body || {}).category));
      if (!Q.prod.get(id)) return res.json({ ok: false, msg: 'Product not found.' });
      if (!cur) return res.json({ ok: false, msg: 'Choose a category from the list.' });
      Q.setP.run(cur.name, id);
      res.json({ ok: true, msg: 'Product moved to ' + cur.name + '.' });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};