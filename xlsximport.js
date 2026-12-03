const db = require('./db');
const ExcelJS = require('exceljs');
const express = require('express');
const p2 = n => String(n).padStart(2, '0');
function nowStr() { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
const today = () => nowStr().slice(0, 10);
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const okCode = l => /^[A-Za-z0-9][A-Za-z0-9:._-]{3,39}$/.test(l) && !/^(https?|ftp|www|mailto|tel|sms|smsto|geo|wifi|begin|market|intent)[:.]/i.test(l) && !/\.(com|net|org|io|co|bd|info|me|app|xyz|gov|edu|ly|tv|link|site|online|shop|store)$/i.test(l);
const money = v => Math.round((Number(v) || 0) * 100) / 100;
function cv(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (v.richText) return v.richText.map(x => x.text).join('').trim();
    if (v.result !== undefined) return cv(v.result);
    if (v.text !== undefined) return cv(v.text);
    if (v.hyperlink) return String(v.hyperlink);
    return '';
  }
  return String(v).trim();
}
const num = v => { const n = parseFloat(String(cv(v)).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? 0 : n; };
const ALIAS = {
  category: ['category', 'type', 'producttype'],
  name: ['productname', 'product', 'name'],
  model: ['model'],
  buy: ['buyprice', 'buy', 'cost', 'purchaseprice'],
  sell: ['sellprice', 'sell', 'sellingprice'],
  warranty: ['warrantymonths', 'warranty'],
  codes: ['serialmac', 'serial', 'sn', 'mac', 'codes', 'serialnumber', 'serialormac'],
  vendor: ['vendor', 'supplier', 'vendorsupplier'],
  pay: ['payment', 'paymentstatus', 'paystatus'],
  paid: ['paidamount', 'paid', 'paidnow']
};
const HEAD = ['Category', 'Product Name', 'Model', 'Buy Price', 'Sell Price', 'Warranty (Months)', 'Serial / MAC', 'Vendor', 'Payment', 'Paid Amount'];

const Q = {
  cats: db.prepare('SELECT name FROM categories'),
  codeEx: db.prepare('SELECT 1 AS x FROM codes WHERE code=?'),
  prod: db.prepare("SELECT id FROM products WHERE name=? COLLATE NOCASE AND IFNULL(model,'')=? COLLATE NOCASE"),
  prodAdd: db.prepare('INSERT INTO products(name,model,buy_price,sell_price,warranty_months,category) VALUES(?,?,?,?,?,?)'),
  prodUp: db.prepare('UPDATE products SET buy_price=?, sell_price=?, warranty_months=?, category=? WHERE id=?'),
  venAdd: db.prepare('INSERT OR IGNORE INTO vendors(name) VALUES(?)'),
  venGet: db.prepare('SELECT id,name FROM vendors WHERE name=? COLLATE NOCASE'),
  itemAdd: db.prepare('INSERT INTO items(product_id,stocked_scanner,vendor,stocked_time,vendor_id,buy_cost,purchase_ref) VALUES(?,?,?,?,?,?,?)'),
  codeAdd: { run: function (c, l, i) { const ex = db.prepare('SELECT item_id FROM codes WHERE code=?').get(c); if (ex && Number(ex.item_id) !== Number(i)) throw new Error('Serial / MAC already exists: ' + l); if (ex) return { changes: 0 }; return db.prepare('INSERT INTO codes(code,label,item_id) VALUES(?,?,?)').run(c, l, i); } }, /* OPT-DEDUP9 */
  poCnt: db.prepare("SELECT COUNT(*) AS c FROM ledger WHERE kind='purchase' AND at=?"),
  led: db.prepare('INSERT INTO ledger(at,kind,party_type,party_id,party_name,ref,total,paid,due,method,note,user) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
};

async function buildTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Stock');
  const ls = wb.addWorksheet('Lists');
  const cats = Q.cats.all().map(r => r.name).sort();
  cats.forEach((c, i) => { ls.getCell(i + 1, 1).value = c; });
  ls.state = 'hidden';
  ws.addRow(HEAD);
  ws.addRow(['ONU', 'DBC X PON 1G', 'DBC', 700, 900, 12, 'DEMO-0001, DE:MO:00:00:00:01', 'ABC Traders', 'Paid', '']);
  ws.addRow(['Router', 'TP-Link Archer C6', 'C6', 2500, 3200, 12, 'DEMO-0002', 'ABC Traders', 'Due', '']);
  ws.addRow(['Switch', 'Tenda 8 Port', 'SG108', 1200, 1600, 6, 'DEMO-0003', 'XYZ Networks', 'Partial', 500]);
  const w = [20, 28, 16, 12, 12, 18, 38, 24, 12, 14];
  w.forEach((x, i) => { ws.getColumn(i + 1).width = x; });
  ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A5CFF' } }; });
  ws.getColumn(7).numFmt = '@';
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (let r = 2; r <= 500; r++) {
    if (cats.length) ws.getCell(r, 1).dataValidation = { type: 'list', allowBlank: true, formulae: ['Lists!$A$1:$A$' + cats.length] };
    ws.getCell(r, 9).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Paid,Due,Partial"'] };
    ws.getCell(r, 7).numFmt = '@';
  }
  const hs = wb.addWorksheet('Instructions');
  [
    'HOW TO USE',
    '1. Fill the Stock sheet. One row = one device. Delete the 3 DEMO rows (rows with DEMO- codes are skipped anyway).',
    '2. Category: choose from the list. It must match a category created in Inventory > Manage categories.',
    '3. Serial / MAC: if one device has both, write them in the same cell separated by a comma.',
    '4. Vendor: required on every row. A new vendor is created automatically.',
    '5. Payment: Paid = paid in full, Due = all on credit, Partial = write how much you paid for that device in Paid Amount.',
    '6. Buy Price and Paid Amount are per device (one row).',
    '7. Save as .xlsx, then upload it on the Stock In page: press Check file first, then Import now.'
  ].forEach(t => hs.addRow([t]));
  hs.getColumn(1).width = 120; hs.getRow(1).font = { bold: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function parse(buf) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return { fatal: 'The file has no sheet.' };
  let hr = 0, map = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const m = {};
    ws.getRow(r).eachCell((c, ci) => {
      const k = cv(c.value).toLowerCase().replace(/[^a-z]/g, '');
      Object.keys(ALIAS).forEach(f => { if (ALIAS[f].indexOf(k) >= 0 && !m[f]) m[f] = ci; });
    });
    if (m.name && m.codes) { hr = r; map = m; break; }
  }
  if (!hr) return { fatal: 'Header row not found. Use the demo file: it needs at least "Product Name" and "Serial / MAC" columns.' };
  const cats = {}; Q.cats.all().forEach(c => { cats[c.name.toLowerCase()] = c.name; });
  const seen = {}, rows = [], errors = []; let skippedDemo = 0, total = 0;
  for (let r = hr + 1; r <= ws.rowCount; r++) {
    const g = f => (map[f] ? ws.getRow(r).getCell(map[f]).value : '');
    const name = cv(g('name')), codesRaw = cv(g('codes'));
    if (!name && !codesRaw && !cv(g('vendor')) && !cv(g('category'))) continue;
    total++;
    const bad = m => errors.push({ line: r, msg: m });
    if (/^demo-/i.test(codesRaw.trim())) { skippedDemo++; continue; }
    if (!name) { bad('Product Name is empty.'); continue; }
    if (!codesRaw) { bad('Serial / MAC is empty.'); continue; }
    const cat = cats[cv(g('category')).toLowerCase()];
    if (!cv(g('category'))) { bad('Category is empty.'); continue; }
    if (!cat) { bad('Category "' + cv(g('category')) + '" not found. Create it in Inventory > Manage categories.'); continue; }
    const vendor = cv(g('vendor')).replace(/\s+/g, ' ').slice(0, 80);
    if (!vendor) { bad('Vendor is empty.'); continue; }
    const labels = codesRaw.split(/[,;\r\n]+/).map(x => x.trim()).filter(x => norm(x));
    if (!labels.length) { bad('Serial / MAC is empty.'); continue; }
    const badc = labels.find(l => !okCode(l));
    if (badc) { bad('Not a valid MAC / serial / ID: ' + badc.slice(0, 40)); continue; }
    const dup = labels.find(l => Q.codeEx.get(norm(l)) || seen[norm(l)]);
    if (dup) { bad('Already exists (in stock database or earlier in this file): ' + dup); continue; }
    let pay = cv(g('pay')).toLowerCase(); pay = pay.indexOf('due') === 0 ? 'due' : (pay.indexOf('part') === 0 ? 'partial' : 'paid');
    const buy = money(num(g('buy'))); let paid = pay === 'paid' ? buy : (pay === 'due' ? 0 : money(Math.min(Math.max(num(g('paid')), 0), buy)));
    labels.forEach(l => { seen[norm(l)] = 1; });
    rows.push({ line: r, cat, name: name.slice(0, 120), model: cv(g('model')).slice(0, 120), buy, sell: money(num(g('sell'))), wm: parseInt(num(g('warranty'))) || 0, labels, vendor, paid });
  }
  return { rows, errors, skippedDemo, total };
}

function summarize(rows) {
  const v = {}, c = {};
  rows.forEach(r => {
    const k = r.vendor.toLowerCase(); v[k] = v[k] || { vendor: r.vendor, items: 0, total: 0, paid: 0 };
    v[k].items++; v[k].total = money(v[k].total + r.buy); v[k].paid = money(v[k].paid + r.paid);
    c[r.cat] = (c[r.cat] || 0) + 1;
  });
  return { vendors: Object.keys(v).map(k => Object.assign(v[k], { due: money(v[k].total - v[k].paid) })), categories: c, total: money(rows.reduce((s, r) => s + r.buy, 0)) };
}

function commit(rows, who) {
  const at = today(), seq = Q.poCnt.get(at).c;
  let n = 0;
  const vend = {};
  db.transaction(() => {
    const prods = {};
    rows.forEach(r => {
      const pk = (r.name + '|' + r.model).toLowerCase();
      if (!prods[pk]) {
        const ex = Q.prod.get(r.name, r.model);
        if (ex) { Q.prodUp.run(r.buy, r.sell, r.wm, r.cat, ex.id); prods[pk] = ex.id; }
        else prods[pk] = Number(Q.prodAdd.run(r.name, r.model, r.buy, r.sell, r.wm, r.cat).lastInsertRowid);
      }
      const vk = r.vendor.toLowerCase();
      if (!vend[vk]) {
        Q.venAdd.run(r.vendor); const v = Q.venGet.get(r.vendor);
        vend[vk] = { id: v.id, name: v.name, ref: 'PO-' + at.replace(/-/g, '') + '-' + String(seq + Object.keys(vend).length + 1).padStart(3, '0'), total: 0, paid: 0, items: 0 };
      }
      const V = vend[vk];
      const it = Q.itemAdd.run(prods[pk], 'Excel import', V.name, nowStr(), V.id, r.buy, V.ref);
      r.labels.forEach(l => Q.codeAdd.run(norm(l), l, it.lastInsertRowid));
      V.total = money(V.total + r.buy); V.paid = money(V.paid + r.paid); V.items++; n++;
    });
    Object.keys(vend).forEach(k => {
      const V = vend[k], due = money(V.total - V.paid);
      Q.led.run(at, 'purchase', 'vendor', V.id, V.name, V.ref, V.total, V.paid, due, due <= 0 ? 'paid' : (V.paid <= 0 ? 'due' : 'partial'), 'Excel import x' + V.items, who);
    });
  })();
  return n;
}

module.exports = function (app) {
  const can = req => !!(req.user && (req.user.admin || (req.user.perms || []).includes('stockin')));
  app.get('/api/import/template', async (req, res) => {
    if (!can(req)) return res.status(403).send('Not allowed.');
    try {
      const b = await buildTemplate();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="StockIn-Demo.xlsx"');
      res.send(b);
    } catch (e) { res.status(500).send('Could not build the file: ' + ((e && e.message) || e)); }
  });
  app.post('/api/import/xlsx', express.raw({ type: '*/*', limit: '30mb' }), async (req, res) => {
    if (!can(req)) return res.status(403).json({ ok: false, msg: 'Not allowed.' });
    try {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) return res.json({ ok: false, msg: 'No file received.' });
      const p = await parse(buf);
      if (p.fatal) return res.json({ ok: false, msg: p.fatal });
      const sm = summarize(p.rows), dry = String((req.query || {}).dry) === '1';
      const base = { ok: true, dry, rows_in_file: p.total, valid: p.rows.length, devices: p.rows.length, skipped_demo: p.skippedDemo, errors: p.errors.slice(0, 100), error_count: p.errors.length, summary: sm };
      if (dry) return res.json(base);
      if (!p.rows.length) return res.json(Object.assign(base, { ok: false, msg: 'Nothing valid to import.' }));
      const n = commit(p.rows, (req.user && (req.user.username || req.user.name)) || '');
      res.json(Object.assign(base, { added: n, msg: n + ' device(s) added to stock.' }));
    } catch (e) { res.json({ ok: false, msg: 'Import failed, nothing was saved: ' + ((e && e.message) || e) }); }
  });
};
module.exports.buildTemplate = buildTemplate;