const db = require('./db');
const Q = {
  names: db.prepare("SELECT DISTINCT customer AS raw FROM items WHERE status='sold' AND customer_id IS NULL AND TRIM(COALESCE(customer,''))<>''"),
  byNP: db.prepare('SELECT id FROM customers WHERE name=? COLLATE NOCASE AND phone=? ORDER BY id LIMIT 1'),
  byN: db.prepare('SELECT id FROM customers WHERE name=? COLLATE NOCASE ORDER BY id LIMIT 1'),
  add: db.prepare('INSERT INTO customers(name,phone,created_by) VALUES(?,?,?)'),
  link: db.prepare("UPDATE items SET customer_id=? WHERE status='sold' AND customer_id IS NULL AND customer=?")
};
function run() {
  let made = 0, linked = 0;
  const rows = Q.names.all();
  if (!rows.length) return { made, linked };
  db.transaction(() => {
    rows.forEach(r => {
      const parts = String(r.raw).split('|');
      const name = parts[0].trim().slice(0, 120), phone = (parts[1] || '').trim().slice(0, 30);
      if (!name) return;
      let c = require('./custmatch').find(name, phone); /* OPT-DEDUP2 */
      if (!c) { const x = Q.add.run(name, phone, 'auto-from-sale'); c = { id: Number(x.lastInsertRowid) }; made++; }
      linked += Q.link.run(c.id, r.raw).changes;
    });
  })();
  return { made, linked };
}
module.exports = function (app) {
  try { run(); } catch (e) { console.log('custsync start error:', e.message); }
  setInterval(() => { try { run(); } catch (e) {} }, 15000);
};
module.exports.run = run;