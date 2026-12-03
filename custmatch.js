function digits(p) { return String(p == null ? '' : p).replace(/\D/g, ''); }
const CL = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(IFNULL(phone,''),' ',''),'-',''),'+',''),'(',''),')','')"; /* OPT-DEDUP0 */
function find(name, phone, dbArg) {
  const db = dbArg || require('./db');
  name = String(name == null ? '' : name).trim();
  phone = String(phone == null ? '' : phone).trim();
  const dg = digits(phone);
  let c = null;
  if (dg.length >= 7) {
    c = db.prepare('SELECT id,name,phone,email FROM customers WHERE LENGTH(' + CL + ')>=7 AND substr(' + CL + ',-10)=? ORDER BY id LIMIT 1').get(dg.slice(-10)) || null;
  } else if (phone) {
    c = db.prepare('SELECT id,name,phone,email FROM customers WHERE phone=? ORDER BY id LIMIT 1').get(phone) || null;
  }
  if (c) return c;
  if (!name) return null;
  const rows = db.prepare('SELECT id,name,phone,email FROM customers WHERE name=? COLLATE NOCASE ORDER BY id').all(name);
  if (!phone) return rows[0] || null;
  const e = rows.find(r => !String(r.phone || '').trim());
  if (!e) return null;
  try { db.prepare("UPDATE customers SET phone=? WHERE id=? AND IFNULL(phone,'')=''").run(phone, e.id); e.phone = phone; } catch (x) {}
  return e;
}
module.exports = { find };