const db = require('./db');
const pad = n => String(n).padStart(2, '0');
const nowStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const okCode = s => { const v = String(s || '').trim(); return /^[A-Za-z0-9][A-Za-z0-9:._-]{3,39}$/.test(v) && !/^(https?|ftp|www|mailto|tel|sms|smsto|geo|wifi|begin|market|intent)[:.]/i.test(v) && !/\.(com|net|org|io|co|bd|info|me|app|xyz|gov|edu|ly|tv|link|site|online|shop|store)$/i.test(v); };

const ctype = s => {
  const v = String(s || '').trim(), c = v.replace(/[\s:\-.]/g, '');
  if (/^[0-9A-F]{2}([:\-][0-9A-F]{2}){5}$/i.test(v) || /^[0-9A-F]{4}(\.[0-9A-F]{4}){2}$/i.test(v) || (/^[0-9A-F]{12}$/i.test(c) && /[A-F]/i.test(c))) return 'MAC';
  if (/^\d{15}$/.test(c)) return 'IMEI';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) || /^(DID|DEV|DEVID|DEVICE|UID|UDID)[:_-]?[A-Z0-9]/i.test(v)) return 'Device ID';
  if (/^(PID|PN|SKU|PRD|PROD|PRODUCT|ITEM)[:_-]?[A-Z0-9]/i.test(v)) return 'Product ID';
  if (/^(SN|SER|SERIAL)[:_-]?[A-Z0-9]/i.test(v)) return 'S/N';
  if (/^\d+$/.test(c)) return 'ID';
  return 'S/N';
};
module.exports = function (app) {
  app.get('/api/scaninfo', (req, res) => {
    const raw = String(req.query.code || '').trim().slice(0, 60);
    const now = nowStr();
    if (!okCode(raw)) return res.json({ ok: false, now, msg: 'Ignored: not a MAC / serial / ID' });
    const r = db.prepare('SELECT item_id FROM codes WHERE code=?').get(norm(raw));
    if (!r) return res.json({ ok: true, found: false, now });
    const it = db.prepare(`SELECT i.status, i.stocked_time, i.stocked_at, i.sold_time, i.sold_at, i.sold_price, i.customer, i.invoice_no,
        i.warranty_months, i.warranty_expiry, i.stocked_scanner, i.sold_scanner, i.vendor, p.name, p.model,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
      FROM items i JOIN products p ON p.id=i.product_id WHERE i.id=?`).get(r.item_id);
    if (!it) return res.json({ ok: true, found: false, now });
    const typed = db.prepare('SELECT label FROM codes WHERE item_id=?').all(r.item_id).map(x => ctype(x.label) + ' ' + x.label).join(' / ');
    let warranty = '';
    if (it.status === 'sold') {
      if (!it.warranty_months) warranty = 'Non-warranty';
      else warranty = (it.warranty_expiry >= now.slice(0, 10) ? 'Under warranty until ' : 'Warranty expired ') + it.warranty_expiry;
    }
    res.json({
      ok: true, found: true, now,
      name: it.name + (it.model ? ' ' + it.model : ''), codes: it.codes || '', codesTyped: typed, type: ctype(raw), status: it.status,
      stocked: it.stocked_time || it.stocked_at || '', stocked_scanner: it.stocked_scanner || '', vendor: it.vendor || '',
      sold: it.sold_time || (it.sold_at ? it.sold_at + ' (time not recorded)' : ''), sold_scanner: it.sold_scanner || '',
      price: it.sold_price || 0, customer: it.customer || '', invoice: it.invoice_no || '', warranty
    });
  });
};