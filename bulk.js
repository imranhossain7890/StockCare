const fs = require('fs');
const path = require('path');
const db = require('./db');

try { db.exec('ALTER TABLE items ADD COLUMN invoice_no TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN vendor TEXT'); } catch (e) {}
db.exec('CREATE TABLE IF NOT EXISTS invoices(invoice_no TEXT PRIMARY KEY, customer TEXT, phone TEXT, created_at TEXT, total REAL)');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => 'Tk ' + Number(n || 0).toFixed(2);
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

function settings() {
  const d = { name: 'Ran Online', address: '', phone: '', footer: 'Thank you for your purchase.' };
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'data', 'invoice-settings.json'), 'utf8').replace(/^\ufeff/, '');
    return Object.assign(d, JSON.parse(raw));
  } catch (e) { return d; }
}
function logo() {
  try { return 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'public', 'icon.png')).toString('base64'); } catch (e) { return ''; }
}
function splitCust(s) {
  const p = String(s || '').split(' | ');
  return { name: (p[0] || '').trim(), phone: (p[1] || '').trim() };
}
function waNumber(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 11 && d[0] === '0') d = '88' + d;
  return d;
}
function load(no) {
  const inv = db.prepare('SELECT * FROM invoices WHERE invoice_no=?').get(no);
  if (!inv) return null;
  const items = db.prepare(`SELECT i.id, i.sold_price, i.warranty_months, i.warranty_expiry, p.name, p.model,
      (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
    FROM items i JOIN products p ON p.id=i.product_id WHERE i.invoice_no=? AND i.status='sold' ORDER BY i.id`).all(no);
  return { inv, items };
}

const CSS = `
body{margin:0;background:#eef1f6;font-family:Segoe UI,Arial,sans-serif;color:#111}
.wrap{max-width:820px;margin:0 auto;padding:16px}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.bar button,.btn{padding:10px 16px;border:0;border-radius:10px;background:#0a66ff;color:#fff;font-weight:700;font-size:14px;text-decoration:none;cursor:pointer;display:inline-block}
.btn.wa{background:#16a34a}.btn.gray{background:#64748b}
.hint{color:#64748b;font-size:13px;margin:0 0 12px}
.inv{background:#fff;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(0,0,0,.08)}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #0a66ff;padding-bottom:14px;margin-bottom:16px}
.brand{display:flex;align-items:center;gap:12px}
.brand img{width:56px;height:56px;border-radius:12px;object-fit:cover}
.brand b{font-size:24px}
.brand small{display:block;color:#475569;font-size:13px;white-space:pre-line}
.meta{text-align:right;font-size:14px}
.meta h1{margin:0 0 6px;font-size:26px;color:#0a66ff;letter-spacing:1px}
.bill{margin:0 0 16px;font-size:14px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{background:#0a66ff;color:#fff;text-align:left;padding:9px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td{padding:9px;border-bottom:1px solid #e5e7eb;vertical-align:top}
.mono{font-family:Consolas,monospace;font-size:12.5px;word-break:break-all}
.r{text-align:right}
.tot td{font-weight:700;font-size:16px;border-bottom:0;border-top:2px solid #111}
.foot{margin-top:22px;text-align:center;color:#475569;font-size:13px}
@media print{body{background:#fff}.noprint{display:none !important}.wrap{padding:0;max-width:none}.inv{box-shadow:none;padding:0}}
@media (max-width:600px){.top{flex-direction:column}.meta{text-align:left}.inv{padding:16px}table{display:block;overflow-x:auto}}
`;

function render(no, download) {
  const d = load(no);
  if (!d) return null;
  const S = settings(), inv = d.inv, items = d.items;
  try { const cj = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'data', 'company.json'), 'utf8')); if (cj.name) S.name = cj.name; if (cj.address && !S.address) S.address = cj.address; if (cj.phone && !S.phone) S.phone = cj.phone; } catch (e) {} /* OPT-BRAND */
  const total = items.reduce((a, r) => a + (r.sold_price || 0), 0);
  try { const IC = require('./invoicecfg'); if (require('fs').existsSync(IC.FILE)) { const D = IC.load(); if (D.name) S.name = D.name; if (D.address) S.address = D.address; if (D.phone) S.phone = D.phone; if (D.footer) S.footer = D.footer; } } catch (e) {} /* OPT-INVCFG6 */
  const lines = ['Invoice ' + inv.invoice_no + ' - ' + S.name, 'Date: ' + inv.created_at];
  if (inv.customer) lines.push('Customer: ' + inv.customer);
  items.forEach((it, i) => lines.push((i + 1) + '. ' + it.name + (it.model ? ' ' + it.model : '') + ' [' + (it.codes || '') + '] ' + money(it.sold_price)));
  lines.push('Total: ' + money(total));
  lines.push(S.footer);
  const text = lines.join('\n');
  const wa = 'https://wa.me/' + waNumber(inv.phone) + '?text=' + encodeURIComponent(text);
  const rows = items.map((it, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(it.name) + (it.model ? ' ' + esc(it.model) : '') + '</td><td class="mono">' + esc(it.codes) + '</td><td>' +
    (it.warranty_months ? esc(it.warranty_months + ' month(s), until ' + it.warranty_expiry) : 'No warranty') + '</td><td class="r">' + money(it.sold_price) + '</td></tr>').join('');
  const lg = (function () { try { const IC = require('./invoicecfg'); if (require('fs').existsSync(IC.FILE)) { const D = IC.load(); if (D.logo) return D.logo; } } catch (e) {} return logo(); })(); /* OPT-INVCFG6B */
  const addr = [S.address, S.phone ? 'Phone: ' + S.phone : ''].filter(Boolean).map(esc).join('\n');
  const bar = download ? '' :
    '<div class="bar noprint"><button type="button" onclick="window.print()">Print / Save as PDF</button>' +
    '<a class="btn" href="/sell/invoice/' + encodeURIComponent(no) + '/download">Download invoice file</a>' +
    '<a class="btn wa" target="_blank" rel="noopener" href="' + esc(wa) + '">Send by WhatsApp</a>' +
    '<button type="button" id="sh" style="display:none">Share</button>' +
    '<a class="btn gray" href="/sell">Back to Sell</a></div>' +
    '<p class="hint noprint">To send the full invoice: press Print / Save as PDF, choose "Save as PDF", then attach the PDF in WhatsApp, Messenger or email. "Send by WhatsApp" sends a text summary.</p>';
  const shareJs = download ? '' :
    '<script>(function(){var t=' + JSON.stringify(text).replace(/</g, '\\u003c') + ';var b=document.getElementById("sh");' +
    'if(navigator.share){b.style.display="inline-block";b.onclick=function(){navigator.share({title:' + JSON.stringify('Invoice ' + no).replace(/</g, '\\u003c') + ',text:t}).catch(function(){});};}})();</script>';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ' + esc(no) + '</title><style>' + CSS + (function () { try { const IC = require('./invoicecfg'); if (!require('fs').existsSync(IC.FILE)) return ''; const D = IC.load(); return 'th{background:' + D.color + '}.tot td{border-top-color:' + D.color + '}'; } catch (e) { return ''; } })() /* OPT-INVCFG6C */ + '</style></head><body><div class="wrap">' + bar +
    '<div class="inv"><div class="top"><div class="brand">' + (lg ? '<img src="' + lg + '" alt="">' : '') + '<div><b>' + esc(S.name) + '</b>' + (addr ? '<small>' + addr + '</small>' : '') + '</div></div>' +
    '<div class="meta"><h1>INVOICE</h1><div>Invoice No: <b>' + esc(inv.invoice_no) + '</b></div><div>Date: <b>' + esc(inv.created_at) + '</b></div></div></div>' +
    '<p class="bill"><b>Billed to:</b> ' + esc(inv.customer || 'Walk-in customer') + (inv.phone ? ' &nbsp;|&nbsp; ' + esc(inv.phone) : '') + '</p>' +
    '<table><tr><th>#</th><th>Product</th><th>Serial / MAC</th><th>Warranty</th><th class="r">Price</th></tr>' + rows +
    '<tr class="tot"><td colspan="4" class="r">Total (' + items.length + ' item' + (items.length === 1 ? '' : 's') + ')</td><td class="r">' + money(total) + '</td></tr>' + (function () { try { var d0 = db.prepare("SELECT customer_id FROM customer_dues WHERE invoice_no=? AND invoice_no<>'' AND kind='sale' LIMIT 1").get(inv.invoice_no); if (!d0) return ''; var pay = db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE invoice_no=? AND kind='payment'").get(inv.invoice_no).s; var bal = db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?").get(d0.customer_id).b; bal = Math.round(bal * 100) / 100; return '<tr><td colspan="4" class="r">Paid at sale</td><td class="r">' + money(pay) + '</td></tr><tr class="tot"><td colspan="4" class="r">Balance (updates when customer pays)</td><td class="r">' + (bal > 0.004 ? '-' + money(bal) : 'PAID') + '</td></tr>'; } catch (e) { return ''; } })() + '</table>' +
    '<div class="foot">' + esc(S.footer) + '<br>Please keep this invoice for warranty claims. Warranty starts from the invoice date.</div></div></div>' + shareJs + '</body></html>';
}

module.exports = function (app) {
  app.post('/api/sell/invoice', (req, res) => {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number).filter(n => n > 0) : [];
    if (!ids.length) return res.json({ ok: false, msg: 'No sold items to invoice. Sell something first.' });
    const c = splitCust(String(req.body.customer || '').slice(0, 160));
    try {
      const no = db.transaction(() => {
        const rows = ids.map(id => db.prepare("SELECT id, sold_price FROM items WHERE id=? AND status='sold' AND invoice_no IS NULL").get(id)).filter(Boolean);
        if (!rows.length) return null;
        const day = today();
        const key = 'RO-' + day.replace(/-/g, '') + '-';
        const n = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE invoice_no LIKE ?').get(key + '%').c + 1;
        const inNo = key + String(n).padStart(4, '0');
        const total = rows.reduce((a, r) => a + (r.sold_price || 0), 0);
        db.prepare('INSERT INTO invoices(invoice_no,customer,phone,created_at,total) VALUES(?,?,?,?,?)').run(inNo, c.name, c.phone, day, total);
        for (const r of rows) db.prepare('UPDATE items SET invoice_no=? WHERE id=?').run(inNo, r.id);
        try { const cm = c.name ? require('./custmatch').find(c.name, c.phone) : null; if (cm) { const du = db.prepare("SELECT id FROM customer_dues WHERE customer_id=? AND kind='sale' AND (invoice_no IS NULL OR invoice_no='') AND ABS(amount-?)<0.005 ORDER BY id DESC LIMIT 1").get(cm.id, total); if (du) db.prepare("UPDATE customer_dues SET invoice_no=? WHERE id=? AND (invoice_no IS NULL OR invoice_no='')").run(inNo, du.id); } } catch (e) {} /* OPT-DUELINK */
        return inNo;
      })();
      if (!no) return res.json({ ok: false, msg: 'These items already have an invoice.' });
      res.json({ ok: true, invoice_no: no, url: '/sell/invoice/' + no });
    } catch (e) { res.json({ ok: false, msg: 'Invoice error: ' + e.message }); }
  });
  app.get('/sell/invoice/:no/download', (req, res) => {
    const h = (function () { try { return app.__saleInv ? app.__saleInv(req.params.no, { download: true }) : null; } catch (e) { return null; } })() || render(req.params.no, true); /* OPT-INVX */
    if (!h) return res.status(404).send('Invoice not found');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Invoice-' + String(req.params.no).replace(/[^A-Za-z0-9_-]/g, '') + '.html"');
    res.send(h);
  });
  app.get('/sell/invoice/:no', (req, res) => {
    const h = (function () { try { return app.__saleInv ? app.__saleInv(req.params.no, { from: 'sell' }) : null; } catch (e) { return null; } })() || render(req.params.no, false); /* OPT-INVX */
    if (!h) return res.status(404).send('Invoice not found');
    res.send(h);
  });
};