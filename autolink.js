const db = require('./db');
function run() {
  try {
    const rows = db.prepare("SELECT id, customer FROM items WHERE status='sold' AND customer_id IS NULL AND customer IS NOT NULL AND TRIM(customer)<>'' LIMIT 200").all();
    if (!rows.length) return 0;
    const byP = db.prepare("SELECT id FROM customers WHERE phone=? AND phone<>'' ORDER BY id LIMIT 1");
    const byN = db.prepare('SELECT id FROM customers WHERE name=? COLLATE NOCASE ORDER BY id LIMIT 1');
    const add = db.prepare('INSERT INTO customers(name,phone,created_by) VALUES(?,?,?)');
    const up = db.prepare('UPDATE items SET customer_id=? WHERE id=?');
    let n = 0;
    db.transaction(() => {
      rows.forEach(r => {
        const parts = String(r.customer).split('|');
        const name = parts[0].trim(), phone = (parts[1] || '').trim();
        if (!name) return;
        let c = require('./custmatch').find(name, phone); /* OPT-DEDUP3 */
        const id = c ? c.id : Number(add.run(name, phone, 'auto').lastInsertRowid);
        up.run(id, r.id); n++;
      });
    })();
    return n;
  } catch (e) { return 0; }
}
module.exports = function (app) { run(); setInterval(run, 2000); };
module.exports.run = run;