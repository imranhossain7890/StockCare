// SERVER LOG (data\server.log)
(function () {
  const fs = require('fs'), p = require('path');
  fs.mkdirSync(p.join(__dirname, 'data'), { recursive: true });
  const f = p.join(__dirname, 'data', 'server.log');
  const w = m => { try { fs.appendFileSync(f, new Date().toISOString() + ' ' + m + '\n'); } catch (e) {} };
  const ol = console.log; console.log = (...a) => { ol(...a); w(a.join(' ')); };
  const oe = console.error; console.error = (...a) => { oe(...a); w('ERROR ' + a.join(' ')); };
  process.on('uncaughtException', e => { w('CRASH ' + (e && e.stack)); process.exit(1); });
})();
const express = require('express');
const path = require('path');
const db = require('./db');
const app = express();
const PORT = 4015;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
require('./lifecycle')(app); /* OPT-LIFE */
require('./auth')(app);
require('./srm')(app);
require('./exports')(app);
require('./bulk')(app);
require('./logs')(app);
require('./scaninfo')(app);
try { require('./scanlog')(app); } catch (e) { console.log('scanlog not loaded: ' + e.message); } /* OPT-SCANLOG */
require('./migrate')(app); /* OPT-MIGRATE */
require('./costs')(app); /* OPT-COSTS */
require('./system')(app); /* OPT-SYSTEM */
require('./dues')(app); /* OPT-DUES */
require('./dashapi')(app); /* OPT-DASH2 */
require('./payables')(app); /* OPT-PAY */
try { require('./returns')(app); } catch (e) { console.log('ReturnDesk not loaded: ' + e.message); } /* OPT-RETURNS */
require('./custfull')(app); /* OPT-CUST */
require('./invoices')(app); /* OPT-INV */
require('./custsync')(app); /* OPT-SYNC */
require('./custensure')(app); /* OPT-ENSURE */
require('./autolink')(app); /* OPT-AUTOLINK */
require('./custinv')(app); /* OPT-CUSTINV */
require('./categories')(app); /* OPT-CAT0 */
require('./catmanage')(app); /* OPT-CATMGR */
require('./xlsximport')(app); /* OPT-XLSX */
require('./reportapi')(app); /* OPT-REPORTS */
require('./reportexport')(app); /* OPT-REPEXPORT */
require('./invoicecfg')(app); /* OPT-INVCFG */
require('./invoicex')(app); /* OPT-INVX */
try { require('./sell2')(app); } catch (e) { console.log('sell2 not loaded: ' + e.message); } /* OPT-SELL2 */
app.locals.money = n => 'Tk ' + Number(n || 0).toFixed(2);

const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => fmt(new Date());
const nowStr = () => { const d = new Date(); return fmt(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addMonths = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(d, last));
  return fmt(first);
};
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const validCode = s => { const v = String(s || '').trim(); return /^[A-Za-z0-9][A-Za-z0-9:._-]{3,39}$/.test(v) && !/^(https?|ftp|www|mailto|tel|sms|smsto|geo|wifi|begin|market|intent)[:.]/i.test(v) && !/\.(com|net|org|io|co|bd|info|me|app|xyz|gov|edu|ly|tv|link|site|online|shop|store)$/i.test(v); }; /* OPT-NO-URL */

function findItem(code) {
  return db.prepare(`SELECT i.*, p.name, p.model, p.sell_price, p.buy_price, p.warranty_months AS default_warranty
    FROM codes c JOIN items i ON i.id=c.item_id JOIN products p ON p.id=i.product_id WHERE c.code=?`).get(norm(code));
}
function codesOf(id) {
  return db.prepare('SELECT label FROM codes WHERE item_id=?').all(id).map(r => r.label);
}
function warranty(it) {
  if (it.status !== 'sold') return { state: 'not_sold' };
  if (!it.warranty_months) return { state: 'none' };
  const start = parse(it.sold_at), exp = parse(it.warranty_expiry), now = parse(today());
  const total = Math.round((exp - start) / 86400000);
  const left = Math.round((exp - now) / 86400000);
  return left >= 0 ? { state: 'active', total, left } : { state: 'expired', total, left: -left };
}

// ---------- Dashboard ----------
app.get('/', (req, res) => {
  const s = db.prepare(`SELECT
      COALESCE(SUM(i.status='in_stock'),0) AS in_stock,
      COALESCE(SUM(i.status='sold'),0) AS sold,
      COALESCE(SUM(CASE WHEN i.status='sold' THEN i.sold_price END),0) AS total_sales,
      COALESCE(SUM(CASE WHEN i.status='sold' THEN p.buy_price END),0) AS cost_sold,
      COALESCE(SUM(CASE WHEN i.status='in_stock' THEN p.buy_price END),0) AS stock_value
    FROM items i JOIN products p ON p.id=i.product_id`).get();
  const t = db.prepare(`SELECT COALESCE(SUM(sold_price),0) AS v, COUNT(*) AS c FROM items WHERE status='sold' AND sold_at=?`).get(today());
  s.today_sales = t.v; s.today_count = t.c;
  const products = db.prepare(`SELECT p.id,p.name,p.model,p.sell_price,p.warranty_months,
      COALESCE(SUM(i.status='in_stock'),0) AS in_stock, COALESCE(SUM(i.status='sold'),0) AS sold
    FROM products p LEFT JOIN items i ON i.product_id=p.id GROUP BY p.id ORDER BY p.name`).all();
  res.render('dashboard', { s, products });
});

// ---------- Stock in ----------
function renderStock(res, result) {
  const products = db.prepare('SELECT DISTINCT name FROM products ORDER BY name').all();
  res.render('stockin', { result, products, vendors: db.prepare('SELECT name FROM vendors ORDER BY name').all() });
}
app.get('/stock-in', (req, res) => renderStock(res, null));
app.post('/stock-in', (req, res) => {
  const n = String(req.body.name || '').trim();
  const m = String(req.body.model || '').trim();
  const bp = parseFloat(req.body.buy_price) || 0;
  const sp = parseFloat(req.body.sell_price) || 0;
  const wm = parseInt(req.body.warranty_months) || 0;
  const scn = String(req.body.scanner || '').trim().slice(0, 60);
  const vendor = String(req.body.vendor || '').trim().slice(0, 80);
  const result = { added: 0, errors: [] };
  if (!n) { result.errors.push('Product name is required'); return renderStock(res, result); }
  /* OPT-FIN2 */
  const payStatus = ['paid', 'due', 'partial'].includes(req.body.pay_status) ? req.body.pay_status : 'due'; /* OPT-DUEDEFAULT */
  if (!vendor) { result.errors.push('Vendor name is required for every stock in. Nothing was saved.'); return renderStock(res, result); }
  let vid = null, pref = '';
  const tx = db.transaction(() => {
    let p = db.prepare("SELECT * FROM products WHERE name=? COLLATE NOCASE AND IFNULL(model,'')=? COLLATE NOCASE").get(n, m);
    if (p) {
      db.prepare('UPDATE products SET buy_price=?, sell_price=?, warranty_months=? WHERE id=?').run(bp, sp, wm, p.id); /* OPT-CAT1 */
      if (req.body.category && req.body.category !== '__new') { const cg = String(req.body.category).trim().slice(0, 60); db.prepare('INSERT OR IGNORE INTO categories(name) VALUES(?)').run(cg); db.prepare('UPDATE products SET category=? WHERE id=?').run(cg, p.id); }
    } else {
      const r = db.prepare('INSERT INTO products(name,model,buy_price,sell_price,warranty_months) VALUES(?,?,?,?,?)').run(n, m, bp, sp, wm);
      p = { id: r.lastInsertRowid }; /* OPT-CAT2 */
      if (req.body.category && req.body.category !== '__new') { const cg = String(req.body.category).trim().slice(0, 60); db.prepare('INSERT OR IGNORE INTO categories(name) VALUES(?)').run(cg); db.prepare('UPDATE products SET category=? WHERE id=?').run(cg, p.id); }
    }
    for (const line of String(req.body.codes || '').split(/\r?\n/)) {
      const labels = line.split(',').map(x => x.trim()).filter(x => norm(x));
      if (!labels.length) continue; const badc = labels.find(l => !validCode(l)); if (badc) { result.errors.push('Not a MAC / serial / ID (skipped): ' + String(badc).slice(0, 40)); continue; }
      const dup = labels.find(l => db.prepare('SELECT 1 FROM codes WHERE code=?').get(norm(l)));
      if (dup) { result.errors.push('Already exists (skipped): ' + dup); continue; }
      const r = db.prepare('INSERT INTO items(product_id,stocked_scanner,vendor,stocked_time,vendor_id,buy_cost,purchase_ref) VALUES(?,?,?,?,?,?,?)').run(p.id, scn, vendor, nowStr(), vid, bp, pref);
      for (const l of labels) db.prepare('INSERT OR IGNORE INTO codes(code,label,item_id) VALUES(?,?,?)').run(norm(l), l, r.lastInsertRowid);
      result.added++;
    }
  });
  /* OPT-FIN2-TX */
  try {
    db.transaction(() => {
      if (vendor) { db.prepare('INSERT OR IGNORE INTO vendors(name) VALUES(?)').run(vendor); vid = db.prepare('SELECT id FROM vendors WHERE name=?').get(vendor).id; }
      pref = 'PO-' + today().replace(/-/g, '') + '-' + String(db.prepare("SELECT COUNT(*) AS c FROM ledger WHERE kind='purchase' AND at=?").get(today()).c + 1).padStart(3, '0');
      tx();
      if (result.added > 0) {
        const total = Math.round(bp * result.added * 100) / 100;
        const paid = payStatus === 'paid' ? total : (payStatus === 'due' ? 0 : Math.min(Math.max(parseFloat(req.body.paid_amount) || 0, 0), total));
        db.prepare('INSERT INTO ledger(at,kind,party_type,party_id,party_name,ref,total,paid,due,method,note,user) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(today(), 'purchase', vendor ? 'vendor' : '', vid, vendor, pref, total, paid, Math.round((total - paid) * 100) / 100, payStatus, n + (m ? ' ' + m : '') + ' x' + result.added, (req.user && req.user.username) || '');
      }
    })();
  } catch (e) { result.added = 0; result.errors.push('Save failed, nothing was saved: ' + e.message); }
  renderStock(res, result);
});

// ---------- Sell ----------
app.get('/sell', (req, res) => res.render('sell2'));
app.get('/sell-old', (req, res) => res.render('sell'));
app.post('/api/sell', (req, res) => {
  const it = findItem(req.body.code);
  if (!it) return res.json({ ok: false, msg: (validCode(req.body.code) ? 'NOT FOUND in system: ' : 'Not a valid MAC / serial / ID: ') + req.body.code });
  if (it.status === 'sold') return res.json({ ok: false, msg: 'ALREADY SOLD on ' + it.sold_at + ' (' + it.name + ')' });
  let price = parseFloat(req.body.price);
  if (isNaN(price)) price = it.sell_price;
  const date = today();
  const wm = it.default_warranty || 0;
  const exp = wm ? addMonths(date, wm) : null;
  db.prepare("UPDATE items SET status='sold', sold_at=?, sold_price=?, customer=?, warranty_months=?, warranty_expiry=?, sold_scanner=?, sold_time=? WHERE id=?")
    .run(date, price, String(req.body.customer || '').trim(), wm, exp, String(req.body.scanner || '').trim().slice(0, 60), nowStr(), it.id);
  res.json({
    ok: true, id: it.id, msg: 'SOLD: ' + it.name, name: it.name + (it.model ? ' ' + it.model : ''), price,
    codes: codesOf(it.id).join(' / '),
    warranty: wm ? wm + ' month(s), expires ' + exp : 'Non-warranty'
  });
});

// ---------- Check / warranty ----------
app.get('/check', (req, res) => {
  const code = String(req.query.code || '').trim();
  let it = null, w = null, codes = [];
  if (code) { it = findItem(code); if (it) { w = warranty(it); codes = codesOf(it.id); } }
  res.render('check', { code, it, w, codes, searched: !!code });
});

// ---------- Inventory ----------
app.get('/inventory', (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || '');
  const like = '%' + norm(q) + '%';
  const likeName = '%' + q + '%';
  const rows = db.prepare(`SELECT i.id, i.status, COALESCE(i.sold_time, i.sold_at) AS sold_at, COALESCE(i.stocked_time, datetime(i.stocked_at,'localtime')) AS stocked, i.stocked_scanner, i.sold_scanner, i.customer AS sold_customer, (SELECT y.customer_id FROM customer_dues y WHERE y.invoice_no=i.invoice_no AND y.invoice_no<>'' AND y.kind='sale' LIMIT 1) AS due_cid, p.name, p.model, COALESCE(p.category,'') AS category,
      (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
    FROM items i JOIN products p ON p.id=i.product_id
    WHERE i.status<>'refunded' AND (?='' OR i.status=?) AND (p.name LIKE ? OR IFNULL(p.model,'') LIKE ? OR EXISTS(SELECT 1 FROM codes c WHERE c.item_id=i.id AND c.code LIKE ?))
    ORDER BY i.id DESC LIMIT 500`).all(status, status, likeName, likeName, like);
  const balQ = db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?");
  rows.forEach(r => { if (r.due_cid) r.cust_bal = Math.round(balQ.get(r.due_cid).b * 100) / 100; });
  try { require('./returns').tagRows(rows); } catch (e) {} /* OPT-RETURNS-INV */
  const cn = db.prepare("SELECT status, COUNT(*) AS c FROM items GROUP BY status").all();
  const counts = { in_stock: 0, sold: 0 }; cn.forEach(x => { counts[x.status] = x.c; });
  res.render('inventory', { rows, q, status, counts });
});

// ---------- Sales ----------
app.get('/sales', (req, res) => {
  const from = req.query.from || '0000-01-01';
  const to = req.query.to || '9999-12-31';
  const rows = db.prepare(`SELECT i.id, i.sold_at, i.sold_time, i.sold_scanner, i.sold_price, i.customer, i.invoice_no, i.warranty_expiry, i.warranty_months, p.name, p.model, COALESCE(p.category,'') AS category, p.buy_price,
      (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
    FROM items i JOIN products p ON p.id=i.product_id
    WHERE i.status='sold' AND i.sold_at BETWEEN ? AND ?
    ORDER BY i.sold_at DESC, i.id DESC`).all(from, to);
  res.render('sales', { rows, from: req.query.from || '', to: req.query.to || '' });
});
app.post('/undo/:id', (req, res) => {
  db.prepare("UPDATE items SET status='in_stock', sold_at=NULL, sold_price=NULL, customer=NULL, warranty_months=0, warranty_expiry=NULL, invoice_no=NULL, sold_time=NULL WHERE id=?").run(req.params.id);
  res.redirect('/sales');
});

// ---------- Scanner page + HTTPS (phone camera needs https) ----------
const os = require('os');
const HTTPS_PORT = 4016;
function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of (list || [])) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}
const allScanners = () => db.prepare('SELECT * FROM scanners ORDER BY id').all();
app.get('/scanner', async (req, res) => {
  const all = lanIps();
  const priv = all.filter(ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  const ips = priv.length ? priv : all;
  const QR = require('qrcode');
  const qrs = await Promise.all(ips.map(ip => QR.toDataURL('https://' + ip + ':' + HTTPS_PORT, { margin: 1, width: 240 }).catch(() => '')));
  res.render('scanner', { ips, qrs, httpsPort: HTTPS_PORT, scanners: allScanners() });
});
app.get('/api/scanners', (req, res) => res.json(allScanners()));
app.post('/api/scanners/:id/ping', (req, res) => {
  db.prepare("UPDATE scanners SET scans=scans+1, last_used=datetime('now','localtime') WHERE id=?").run(req.params.id);
  res.json({ ok: true });
});
app.post('/scanners/save', (req, res) => {
  const b = req.body;
  const f = [String(b.name || '').trim() || 'Scanner', String(b.type || 'Handheld laser'), String(b.connection || 'usb'), String(b.role || 'any'),
    String(b.prefix || '').trim(), String(b.suffix || '').trim(), parseInt(b.baud) || 9600];
  if (b.id) db.prepare('UPDATE scanners SET name=?,type=?,connection=?,role=?,prefix=?,suffix=?,baud=? WHERE id=?').run(...f, b.id);
  else db.prepare('INSERT INTO scanners(name,type,connection,role,prefix,suffix,baud) VALUES(?,?,?,?,?,?,?)').run(...f);
  res.redirect('/scanner');
});
app.post('/scanners/:id/toggle', (req, res) => { db.prepare('UPDATE scanners SET enabled=1-enabled WHERE id=?').run(req.params.id); res.redirect('/scanner'); });
app.post('/scanners/:id/delete', (req, res) => { db.prepare('DELETE FROM scanners WHERE id=?').run(req.params.id); res.redirect('/scanner'); });

app.listen(PORT, () => console.log('StockCare running on http://localhost:' + PORT));

try {
  const fs = require('fs');
  const https = require('https');
  const selfsigned = require('selfsigned');
  const dir = path.join(__dirname, 'data');
  fs.mkdirSync(dir, { recursive: true });
  const kf = path.join(dir, 'key.pem'), cf = path.join(dir, 'cert.pem');
  if (!fs.existsSync(kf) || !fs.existsSync(cf)) {
    const alt = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }];
    lanIps().forEach(ip => alt.push({ type: 7, ip }));
    const p = selfsigned.generate([{ name: 'commonName', value: 'StockCare' }], { days: 3650, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames: alt }] });
    fs.writeFileSync(kf, p.private);
    fs.writeFileSync(cf, p.cert);
  }
  https.createServer({ key: fs.readFileSync(kf), cert: fs.readFileSync(cf) }, app)
    .listen(HTTPS_PORT, () => console.log('StockCare HTTPS (phone camera) on port ' + HTTPS_PORT));
} catch (e) { console.log('HTTPS not started: ' + e.message); }
// ---------- EXTRA_PORTS: plain http://PC-IP and https://PC-IP ----------
try {
  const http2 = require('http'), https2 = require('https'), fs2 = require('fs');
  const attach = (srv, port, label) => {
    srv.on('error', e => console.log(label + ' port ' + port + ' not used: ' + e.code));
    srv.listen(port, () => console.log(label + ' also on port ' + port));
  };
  /* port 80 left to Caddy */
  const kf2 = path.join(__dirname, 'data', 'key.pem'), cf2 = path.join(__dirname, 'data', 'cert.pem');
  if (false) attach(https2.createServer({ key: fs2.readFileSync(kf2), cert: fs2.readFileSync(cf2) }, app), 443, 'HTTPS');
} catch (e) { console.log('Extra ports skipped: ' + e.message); }

