const db = require('./db');
try { db.exec('ALTER TABLE products ADD COLUMN category TEXT'); } catch (e) {}
db.exec('CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE)');
const SEED = ['ONU', 'Router', 'Switch', 'OLT', 'Patch Cord', 'Fiber Cable', 'Media Converter', 'SFP Module', 'Access Point', 'Laptop', 'Computer / PC', 'Networking Accessory', 'Other'];
const ins = db.prepare('INSERT OR IGNORE INTO categories(name) VALUES(?)');
SEED.forEach(n => ins.run(n));
function guess(s) {
  s = String(s || '').toLowerCase();
  if (/\b(onu|ont|pon|xpon|gpon|epon)\b/.test(s)) return 'ONU';
  if (/olt/.test(s)) return 'OLT';
  if (/router/.test(s)) return 'Router';
  if (/switch/.test(s)) return 'Switch';
  if (/patch|pass\s*cord|passcord/.test(s)) return 'Patch Cord';
  if (/fiber|fibre|ofc/.test(s)) return 'Fiber Cable';
  if (/converter/.test(s)) return 'Media Converter';
  if (/sfp/.test(s)) return 'SFP Module';
  if (/access\s*point|\bap\b/.test(s)) return 'Access Point';
  if (/laptop|notebook/.test(s)) return 'Laptop';
  if (/computer|desktop|\bpc\b/.test(s)) return 'Computer / PC';
  return 'Other';
}
try {
  const up = db.prepare('UPDATE products SET category=? WHERE id=?');
  db.prepare("SELECT id,name,model FROM products WHERE category IS NULL OR TRIM(category)=''").all().forEach(p => up.run(guess(p.name + ' ' + (p.model || '')), p.id));
} catch (e) {}
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const Q = {
  cats: db.prepare("SELECT c.name, (SELECT COUNT(*) FROM products p WHERE p.category=c.name COLLATE NOCASE) AS products FROM categories c ORDER BY c.name"),
  canon: db.prepare('SELECT name FROM categories WHERE name=? COLLATE NOCASE'),
  prods: db.prepare("SELECT p.id, p.name, COALESCE(p.model,'') AS model, p.buy_price, p.sell_price, p.warranty_months, COALESCE(p.category,'') AS category, (SELECT COUNT(*) FROM items i WHERE i.product_id=p.id AND i.status='in_stock') AS in_stock FROM products p WHERE (?='' OR p.category=? COLLATE NOCASE) ORDER BY p.name, p.model"),
  units: db.prepare("SELECT i.id, (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes, (SELECT label FROM codes WHERE item_id=i.id ORDER BY rowid LIMIT 1) AS first FROM items i WHERE i.product_id=? AND i.status='in_stock' ORDER BY i.id LIMIT 300"),
  sug: db.prepare("SELECT p.id, p.name, COALESCE(p.model,'') AS model, COALESCE(p.category,'') AS category, p.buy_price, p.sell_price, p.warranty_months, COUNT(*) AS c FROM codes cd JOIN items i ON i.id=cd.item_id JOIN products p ON p.id=i.product_id WHERE cd.code LIKE ? GROUP BY p.id ORDER BY c DESC LIMIT 3"),
  exists: db.prepare('SELECT 1 AS x FROM codes WHERE code=?')
};
module.exports = function (app) {
  const need = (req, res) => { if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; } return true; };
  app.get('/api/categories', (req, res) => {
    if (!need(req, res)) return;
    try {
      const rows = Q.cats.all().sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || a.name.localeCompare(b.name));
      res.json({ ok: true, rows });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/categories/add', (req, res) => {
    if (!need(req, res)) return;
    try {
      const name = String((req.body || {}).name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!name) return res.json({ ok: false, msg: 'Type the category name.' });
      ins.run(name);
      res.json({ ok: true, name: Q.canon.get(name).name });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.get('/api/products/list', (req, res) => {
    if (!need(req, res)) return;
    try { const c = String((req.query || {}).category || '').trim(); res.json({ ok: true, rows: Q.prods.all(c, c) }); }
    catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.get('/api/products/:id/units', (req, res) => {
    if (!need(req, res)) return;
    try { res.json({ ok: true, rows: Q.units.all(parseInt(req.params.id, 10)) }); }
    catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.get('/api/suggest', (req, res) => {
    if (!need(req, res)) return;
    try {
      const n = norm((req.query || {}).code);
      if (n.length < 6) return res.json({ ok: true, exists: false, matches: [] });
      res.json({ ok: true, exists: !!Q.exists.get(n), matches: Q.sug.all(n.slice(0, 6).replace(/[^A-Z0-9]/g, '') + '%') });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};