const path = require('path');
const express = require('express');
const db = require('./db');

const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const cell = v => {
  let s = v == null ? '' : String(v);
  if (/^[=+@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const toCsv = (head, rows) => '\ufeff' + [head].concat(rows).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
const send = (res, name, head, rows) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"');
  res.send(toCsv(head, rows));
};
const stamp = () => new Date().toISOString().slice(0, 10);

function parseCsv(text) {
  text = String(text || '').replace(/^\ufeff/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.some(x => x.trim() !== '')) rows.push(row);
      row = [];
    } else f += c;
  }
  row.push(f);
  if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}

module.exports = function (app) {
  // ---------- page ----------
  app.get('/tools/data', (req, res) => res.render('data-tools'));

  // ---------- exports ----------
  app.get('/export/inventory.csv', (req, res) => {
    const st = String(req.query.status || ''), q = String(req.query.q || '').trim(), ln = '%' + q + '%', lk = '%' + norm(q) + '%';
    const rows = db.prepare(`SELECT p.name, p.model,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id),
        i.status, substr(i.stocked_at,1,10), i.sold_at, i.sold_price, i.customer
      FROM items i JOIN products p ON p.id=i.product_id
      WHERE (?='' OR i.status=?) AND (p.name LIKE ? OR IFNULL(p.model,'') LIKE ? OR EXISTS(SELECT 1 FROM codes c WHERE c.item_id=i.id AND c.code LIKE ?))
      ORDER BY i.id DESC`).raw().all(st, st, ln, ln, lk);
    send(res, 'inventory-' + stamp() + '.csv', ['Product', 'Model', 'Codes', 'Status', 'Stocked', 'Sold on', 'Sold price', 'Customer'], rows);
  });
  app.get('/export/sales.csv', (req, res) => {
    const from = String(req.query.from || '0000-01-01'), to = String(req.query.to || '9999-12-31');
    const rows = db.prepare(`SELECT i.sold_at, p.name, p.model,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id),
        i.sold_price, p.buy_price, i.customer, i.warranty_months, i.warranty_expiry
      FROM items i JOIN products p ON p.id=i.product_id
      WHERE i.status='sold' AND i.sold_at BETWEEN ? AND ? ORDER BY i.sold_at DESC, i.id DESC`).raw().all(from, to);
    send(res, 'sales-' + stamp() + '.csv', ['Sold on', 'Product', 'Model', 'Codes', 'Sold price', 'Buy price', 'Customer', 'Warranty months', 'Warranty expiry'], rows);
  });
  app.get('/export/products.csv', (req, res) => {
    const rows = db.prepare(`SELECT p.name, p.model, p.buy_price, p.sell_price, p.warranty_months,
        (SELECT COUNT(*) FROM items i WHERE i.product_id=p.id AND i.status='in_stock')
      FROM products p ORDER BY p.name`).raw().all();
    send(res, 'products-' + stamp() + '.csv', ['name', 'model', 'buy_price', 'sell_price', 'warranty_months', 'in_stock'], rows);
  });
  app.get('/export/customers.csv', (req, res) => {
    const rows = db.prepare('SELECT name, phone, email, company, type, address, substr(created_at,1,10) FROM customers ORDER BY name').raw().all();
    send(res, 'customers-' + stamp() + '.csv', ['Name', 'Phone', 'Email', 'Company', 'Type', 'Address', 'Added'], rows);
  });

  app.get('/export/dashboard.csv', (req, res) => {
    const s = db.prepare(`SELECT
        IFNULL(SUM(i.status='in_stock'),0) AS in_stock,
        IFNULL(SUM(CASE WHEN i.status='in_stock' THEN p.buy_price END),0) AS stock_cost,
        IFNULL(SUM(CASE WHEN i.status='in_stock' THEN p.sell_price END),0) AS stock_sell,
        IFNULL(SUM(i.status='sold'),0) AS sold,
        IFNULL(SUM(CASE WHEN i.status='sold' THEN i.sold_price END),0) AS revenue,
        IFNULL(SUM(CASE WHEN i.status='sold' THEN p.buy_price END),0) AS cost
      FROM items i JOIN products p ON p.id=i.product_id`).get();
    const rows = [
      ['Devices in stock', s.in_stock], ['Stock value at buy price', s.stock_cost], ['Stock value at sell price', s.stock_sell],
      ['Devices sold', s.sold], ['Total sales', s.revenue], ['Cost of sold devices', s.cost], ['Profit (sold price minus buy price)', s.revenue - s.cost],
      [''], ['Product', 'Model', 'In stock', 'Sold', 'Sales', 'Profit']
    ];
    db.prepare(`SELECT p.name, p.model, IFNULL(SUM(i.status='in_stock'),0), IFNULL(SUM(i.status='sold'),0),
        IFNULL(SUM(CASE WHEN i.status='sold' THEN i.sold_price END),0),
        IFNULL(SUM(CASE WHEN i.status='sold' THEN i.sold_price-p.buy_price END),0)
      FROM products p LEFT JOIN items i ON i.product_id=p.id GROUP BY p.id ORDER BY p.name`).raw().all().forEach(r => rows.push(r));
    send(res, 'dashboard-' + stamp() + '.csv', ['Metric', 'Value'], rows);
  });

  // ---------- import templates ----------
  app.get('/import/template-products.csv', (req, res) =>
    send(res, 'template-products.csv', ['name', 'model', 'buy_price', 'sell_price', 'warranty_months'], [['ONU', 'XZ-100', 1200, 1500, 12]]));
  app.get('/import/template-stock.csv', (req, res) =>
    send(res, 'template-stock.csv', ['name', 'model', 'buy_price', 'sell_price', 'warranty_months', 'codes'],
      [['ONU', 'XZ-100', 1200, 1500, 12, 'SN123456;AA:BB:CC:DD:EE:FF'], ['ONU', 'XZ-100', 1200, 1500, 12, 'SN987654']]));

  // ---------- imports (preview, or commit with ?commit=1) ----------
  app.post('/import/:kind', express.text({ type: '*/*', limit: '10mb' }), async (req, res) => {
    const kind = req.params.kind;
    if (kind !== 'products' && kind !== 'stock') return res.status(404).json({ ok: false, msg: 'Unknown import type.' });
    if (typeof req.body !== 'string' || !req.body.trim()) return res.json({ ok: false, msg: 'The file is empty.' });
    const table = parseCsv(req.body);
    if (table.length < 2) return res.json({ ok: false, msg: 'The file has no data rows.' });
    if (table.length > 5001) return res.json({ ok: false, msg: 'Too many rows. Maximum is 5000 per file.' });
    const head = table[0].map(h => h.trim().toLowerCase());
    const need = kind === 'stock' ? ['name', 'codes'] : ['name'];
    const miss = need.filter(h => !head.includes(h));
    if (miss.length) return res.json({ ok: false, msg: 'Missing column: ' + miss.join(', ') + '. Download the template to see the right columns.' });
    const col = n => head.indexOf(n);
    const get = (r, n) => (col(n) >= 0 ? String(r[col(n)] || '').trim() : '');
    const num = (v, label, errs, line) => { if (v === '') return 0; const x = Number(v); if (!isFinite(x) || x < 0) { errs.push('Row ' + line + ': ' + label + ' "' + v + '" is not a valid number'); return null; } return x; };

    const errors = [], good = [], seen = new Set();
    for (let i = 1; i < table.length; i++) {
      const r = table[i], line = i + 1, before = errors.length;
      const name = get(r, 'name').slice(0, 150), model = get(r, 'model').slice(0, 150);
      if (!name) { errors.push('Row ' + line + ': product name is empty'); continue; }
      const bp = num(get(r, 'buy_price'), 'buy_price', errors, line);
      const sp = num(get(r, 'sell_price'), 'sell_price', errors, line);
      const wm = num(get(r, 'warranty_months'), 'warranty_months', errors, line);
      if (errors.length > before) continue;
      const item = { name, model, bp, sp, wm: Math.round(wm), labels: [] };
      if (kind === 'stock') {
        const labels = get(r, 'codes').split(/[;|]/).map(x => x.trim()).filter(x => norm(x));
        if (!labels.length) { errors.push('Row ' + line + ': no codes'); continue; }
        const dup = labels.find(l => seen.has(norm(l)) || db.prepare('SELECT 1 FROM codes WHERE code=?').get(norm(l)));
        if (dup) { errors.push('Row ' + line + ': code already exists, skipped: ' + dup); continue; }
        labels.forEach(l => seen.add(norm(l)));
        item.labels = labels;
      }
      good.push(item);
    }
    const out = { ok: true, kind, total: table.length - 1, valid: good.length, errors: errors.slice(0, 50), moreErrors: Math.max(0, errors.length - 50), committed: false };
    if (String(req.query.commit) !== '1') return res.json(out);
    if (!good.length) return res.json(Object.assign(out, { ok: false, msg: 'Nothing valid to import.' }));

    try {
      const dir = path.join(__dirname, 'data', 'backups');
      require('fs').mkdirSync(dir, { recursive: true });
      const s = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
      await db.backup(path.join(dir, 'before-import-' + s + '.db'));
    } catch (e) { return res.json(Object.assign(out, { ok: false, msg: 'Could not make the safety backup, so nothing was imported.' })); }

    let created = 0, updated = 0, devices = 0;
    try {
      db.transaction(() => {
        for (const g of good) {
          let p = db.prepare("SELECT id FROM products WHERE name=? COLLATE NOCASE AND IFNULL(model,'')=? COLLATE NOCASE").get(g.name, g.model);
          if (p) { db.prepare('UPDATE products SET buy_price=?, sell_price=?, warranty_months=? WHERE id=?').run(g.bp, g.sp, g.wm, p.id); updated++; }
          else { p = { id: db.prepare('INSERT INTO products(name,model,buy_price,sell_price,warranty_months) VALUES(?,?,?,?,?)').run(g.name, g.model, g.bp, g.sp, g.wm).lastInsertRowid }; created++; }
          if (kind === 'stock') {
            const it = db.prepare('INSERT INTO items(product_id,stocked_scanner) VALUES(?,?)').run(p.id, 'CSV import').lastInsertRowid;
            for (const l of g.labels) { const nl = norm(l); const ex = db.prepare('SELECT item_id FROM codes WHERE code=?').get(nl); if (ex && Number(ex.item_id) !== Number(it)) throw new Error('Serial / MAC already exists: ' + l); if (!ex) db.prepare('INSERT INTO codes(code,label,item_id) VALUES(?,?,?)').run(nl, l, it); } /* OPT-DEDUP7 */
            devices++;
          }
        }
      })();
    } catch (e) { return res.json(Object.assign(out, { ok: false, msg: 'Import failed and was rolled back: ' + e.message })); }
    res.json(Object.assign(out, { committed: true, created, updated, devices }));
  });
};