const db = require('./db');
const COMPANY = 'Rain Online';
const p2 = n => String(n).padStart(2, '0');
function nowStr() {
  const d = new Date();
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
}
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tkf = n => 'Tk ' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };

const Q = {
  cust: db.prepare('SELECT id,name,phone,email,company,address,type,created_at FROM customers WHERE id=?'),
  items: db.prepare(`SELECT i.id, p.name AS pname, COALESCE(p.model,'') AS model, COALESCE(i.sold_at,'') AS sold_at,
      COALESCE(i.sold_price,0) AS price, COALESCE(i.invoice_no,'') AS invoice_no
    FROM items i JOIN products p ON p.id=i.product_id
    WHERE i.status='sold' AND (i.customer_id=? OR (i.customer_id IS NULL AND i.customer=? COLLATE NOCASE))
    ORDER BY COALESCE(i.sold_time,i.sold_at) DESC, i.id DESC LIMIT 600`),
  dues: db.prepare('SELECT id,at,kind,amount,invoice_no,method,note FROM customer_dues WHERE customer_id=? ORDER BY id DESC LIMIT 400'),
  entry: db.prepare('SELECT id,at,kind,customer_id,amount,invoice_no,method,note,user FROM customer_dues WHERE id=?'),
  balUpTo: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=? AND id<=?")
};

const RCSS = 'body{margin:0;background:#eef1f6;font-family:"Segoe UI",Arial,sans-serif;color:#111}' +
  '.paper{max-width:760px;margin:24px auto;background:#fff;padding:36px 42px;border-radius:6px;box-shadow:0 6px 30px rgba(0,0,0,.12)}' +
  '.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0a5cff;padding-bottom:14px;margin-bottom:22px}' +
  '.co{font-size:30px;font-weight:800;color:#0a3fb0;letter-spacing:-.5px}.co small{display:block;font-size:12px;color:#667;font-weight:600;letter-spacing:2px;text-transform:uppercase;margin-top:2px}' +
  '.rt{text-align:right;font-size:13px;color:#445}.rt b{display:block;font-size:20px;color:#111;margin-bottom:4px}' +
  '.bx{display:flex;gap:30px;margin-bottom:20px}.bx>div{flex:1}.lb{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#778;margin-bottom:3px}.vl{font-size:16px;font-weight:700}' +
  'table{width:100%;border-collapse:collapse;margin:8px 0 18px}td,th{padding:10px 12px;border-bottom:1px solid #e3e7ee;text-align:left;font-size:14px;color:#111;background:#fff}th{background:#f4f6fb;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:#556}' +
  '.amt{background:#f0f6ff;border:1px solid #bcd3ff;border-radius:8px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin:14px 0}.amt b{font-size:26px;color:#0a3fb0}' +
  '.sg{display:flex;justify-content:space-between;margin-top:60px}.sg div{width:40%;border-top:1px solid #333;padding-top:6px;text-align:center;font-size:13px;color:#445}' +
  '.ft{margin-top:30px;text-align:center;font-size:11.5px;color:#889}.np{text-align:center;margin:18px}.np button{padding:10px 22px;border:0;border-radius:8px;background:#0a5cff;color:#fff;font-size:15px;cursor:pointer}' +
  '@media print{body{background:#fff}.paper{box-shadow:none;margin:0;max-width:none}.np{display:none}}';

function receiptHtml(e, c, before, after) { try { return require('./invoicecfg').receipt(receiptHtml0(e, c, before, after), esc); } catch (x) { return receiptHtml0(e, c, before, after); } } /* OPT-INVCFG7 */
function receiptHtml0(e, c, before, after) {
  const ref = 'RCV-' + String(e.id).padStart(6, '0');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Receipt ' + esc(ref) + '</title><style>' + RCSS + '</style></head><body>' +
    '<div class="np"><button onclick="window.print()">Print receipt</button></div>' +
    '<div class="paper">' +
    '<div class="hd"><div class="co">' + esc(COMPANY) + '<small>Payment Receipt</small></div>' +
    '<div class="rt"><b>' + esc(ref) + '</b>Date: ' + esc(String(e.at || '').slice(0, 16)) + '</div></div>' +
    '<div class="bx"><div><div class="lb">Received from (customer)</div><div class="vl">' + esc(c.name) + '</div><div>' + esc(c.phone || '') + '</div></div>' +
    '<div><div class="lb">Received by</div><div class="vl">' + esc(COMPANY) + '</div><div>Recorded by: ' + esc(e.user || '') + '</div></div></div>' +
    '<div class="amt"><span>Amount received</span><b>' + tkf(e.amount) + '</b></div>' +
    '<table><thead><tr><th>Detail</th><th>Value</th></tr></thead><tbody>' +
    '<tr><td>Payment method</td><td>' + esc(e.method || 'Cash') + '</td></tr>' +
    '<tr><td>Note</td><td>' + esc(e.note || '-') + '</td></tr>' +
    '<tr><td>Due before this payment</td><td>' + tkf(before) + '</td></tr>' +
    '<tr><td>Received now (cash)</td><td>' + tkf(e.amount) + '</td></tr>' + (e.disc > 0 ? '<tr><td>Discount given</td><td>' + tkf(e.disc) + '</td></tr><tr><td>Total cleared from due</td><td>' + tkf(e.amount + e.disc) + '</td></tr>' : '') +
    '<tr><td><b>Balance still due</b></td><td><b>' + tkf(after) + '</b></td></tr>' +
    '</tbody></table>' +
    '<div class="sg"><div>Customer signature</div><div>For ' + esc(COMPANY) + '</div></div>' +
    '<div class="ft">Thank you. This receipt was generated by ' + esc(COMPANY) + ' on ' + esc(nowStr().slice(0, 16)) + ' and can be re-printed at any time.</div>' +
    '</div></body></html>';
}

module.exports = function (app) {
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  app.get('/api/crm/customer/:id/full', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const id = parseInt(req.params.id, 10);
      const c = Q.cust.get(id);
      if (!c) return res.json({ ok: false, msg: 'Customer not found.' });
      const items = Q.items.all(id, c.name);
      const total = money(items.reduce((s, r) => s + r.price, 0));

      const now = new Date(), months = [], idx = {};
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const k = d.getFullYear() + '-' + p2(d.getMonth() + 1);
        idx[k] = months.length;
        months.push({ k, label: MN[d.getMonth()] + (d.getMonth() === 0 || i === 11 ? " '" + String(d.getFullYear()).slice(2) : ''), v: 0, c: 0 });
      }
      items.forEach(r => { const k = String(r.sold_at).slice(0, 7); if (idx[k] !== undefined) { months[idx[k]].v = money(months[idx[k]].v + r.price); months[idx[k]].c++; } });

      const dues = Q.dues.all(id);
      let taken = 0, paid = 0;
      dues.forEach(d => { if (d.kind === 'payment') paid += d.amount; else taken += d.amount; });
      taken = money(taken); paid = money(paid);

      const comp = safe(() => db.prepare('SELECT status FROM complaints WHERE customer_id=?').all(id), null);
      const fb = safe(() => db.prepare('SELECT rating FROM feedback WHERE customer_id=?').all(id), null);

      res.json({
        ok: true, customer: c,
        stats: { total, count: items.length, taken, paid, due: money(taken - paid), last_buy: items.length ? String(items[0].sold_at).slice(0, 10) : '' },
        months,
        items: items.slice(0, 15), items_more: Math.max(0, items.length - 15),
        dues: dues.slice(0, 8),
        complaints: comp ? { total: comp.length, open: comp.filter(x => x.status === 'Open' || x.status === 'In progress').length } : null,
        rating: fb && fb.length ? Math.round(fb.reduce((a, f) => a + Number(f.rating || 0), 0) / fb.length * 10) / 10 : null
      });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });

  app.get('/dues/receipt/:id', (req, res) => {
    if (!req.user) return res.status(401).send('Please sign in.');
    const e = Q.entry.get(parseInt(req.params.id, 10));
    if (!e || e.kind !== 'payment') return res.status(404).send('Receipt not found.');
    const c = Q.cust.get(e.customer_id) || { name: '(deleted customer)', phone: '' };
    if (e.method === 'Discount') return res.status(404).send('Discount entries have no receipt. Open the cash payment receipt instead.');
    e.disc = 0; try { const dr = db.prepare("SELECT amount FROM customer_dues WHERE id=? AND customer_id=? AND kind='payment' AND method='Discount'").get(e.id - 1, e.customer_id); if (dr) e.disc = money(dr.amount); } catch (x) {}
    const after = money(Q.balUpTo.get(e.customer_id, e.id).b);
    const before = money(after + e.amount + (e.disc || 0));
    res.type('html').send(receiptHtml(e, c, before, after));
  });
};