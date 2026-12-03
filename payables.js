const db = require('./db');
const COMPANY = 'Rain Online';
const p2 = n => String(n).padStart(2, '0');
function nowStr() {
  const d = new Date();
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
}
const compact = () => nowStr().replace(/[^0-9]/g, '');
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tkf = n => 'Tk ' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function atFor(dateStr) {
  const t = nowStr();
  return /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) + ' ' + t.slice(11) : t;
}

const Q = {
  all: db.prepare(`SELECT v.id, v.name, COALESCE(v.phone,'') AS phone,
    COALESCE(SUM(CASE WHEN l.kind='purchase' THEN l.total ELSE 0 END),0) AS bought,
    COALESCE(SUM(CASE WHEN l.kind='purchase' THEN l.paid ELSE 0 END),0) AS paid_buy,
    COALESCE(SUM(CASE WHEN l.kind='purchase' THEN l.due ELSE 0 END),0) AS due_buy,
    COALESCE(SUM(CASE WHEN l.kind='vendor_payment' THEN l.paid ELSE 0 END),0) AS paid_later,
    MAX(l.at) AS last_at
    FROM vendors v LEFT JOIN ledger l ON l.party_type='vendor' AND l.party_id=v.id GROUP BY v.id`),
  bal: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='purchase' THEN due WHEN kind='vendor_payment' THEN -paid ELSE 0 END),0) AS b FROM ledger WHERE party_type='vendor' AND party_id=?"),
  balUpTo: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='purchase' THEN due WHEN kind='vendor_payment' THEN -paid ELSE 0 END),0) AS b FROM ledger WHERE party_type='vendor' AND party_id=? AND id<=?"),
  one: db.prepare('SELECT id,name,phone FROM vendors WHERE id=?'),
  byName: db.prepare('SELECT id,name,phone FROM vendors WHERE name=? COLLATE NOCASE'),
  addV: db.prepare('INSERT INTO vendors(name) VALUES(?)'),
  setPhone: db.prepare('UPDATE vendors SET phone=? WHERE id=?'),
  hist: db.prepare("SELECT id,at,kind,ref,total,paid,due,method,note,user FROM ledger WHERE party_type='vendor' AND party_id=? ORDER BY id DESC LIMIT 300"),
  entry: db.prepare("SELECT id,at,kind,party_id,party_name,ref,total,paid,due,method,note,user FROM ledger WHERE id=? AND party_type='vendor'"),
  ins: db.prepare('INSERT INTO ledger(at,kind,party_type,party_id,party_name,ref,total,paid,due,method,note,user) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'),
  del: db.prepare("DELETE FROM ledger WHERE id=? AND party_type='vendor' AND (kind='vendor_payment' OR ref LIKE 'OPEN-%' OR ref LIKE 'BILL-%')"),
  vpay: db.prepare("SELECT COALESCE(SUM(paid),0) AS s FROM ledger WHERE kind='vendor_payment' AND at LIKE ?"),
  vpayOne: db.prepare("SELECT COALESCE(SUM(paid),0) AS s FROM ledger WHERE kind='vendor_payment' AND party_type='vendor' AND party_id=? AND at LIKE ?")
};
let CQ = null;
function cq() {
  if (!CQ) CQ = {
    cust: db.prepare(`SELECT d.customer_id AS id, COALESCE(c.name,'(deleted customer)') AS name, COALESCE(c.phone,'') AS phone,
      SUM(CASE WHEN d.kind='sale' THEN d.amount ELSE -d.amount END) AS due, MAX(d.at) AS last_at
      FROM customer_dues d LEFT JOIN customers c ON c.id=d.customer_id GROUP BY d.customer_id`),
    coll: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE kind='payment' AND IFNULL(method,'')<>'ReturnCredit' AND IFNULL(method,'')<>'Discount' AND at LIKE ?")
  };
  return CQ;
}

const RCSS = 'body{margin:0;background:#eef1f6;font-family:"Segoe UI",Arial,sans-serif;color:#111}' +
  '.paper{max-width:760px;margin:24px auto;background:#fff;padding:36px 42px;border-radius:6px;box-shadow:0 6px 30px rgba(0,0,0,.12)}' +
  '.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0a5cff;padding-bottom:14px;margin-bottom:22px}' +
  '.co{font-size:30px;font-weight:800;color:#0a3fb0;letter-spacing:-.5px}.co small{display:block;font-size:12px;color:#667;font-weight:600;letter-spacing:2px;text-transform:uppercase;margin-top:2px}' +
  '.rt{text-align:right;font-size:13px;color:#445}.rt b{display:block;font-size:20px;color:#111;margin-bottom:4px}' +
  '.bx{display:flex;gap:30px;margin-bottom:20px}.bx>div{flex:1}.lb{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#778;margin-bottom:3px}.vl{font-size:16px;font-weight:700}' +
  'table{width:100%;border-collapse:collapse;margin:8px 0 18px}td,th{padding:10px 12px;border-bottom:1px solid #e3e7ee;text-align:left;font-size:14px}th{background:#f4f6fb;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:#556}' +
  '.amt{background:#f0f6ff;border:1px solid #bcd3ff;border-radius:8px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin:14px 0}.amt b{font-size:26px;color:#0a3fb0}' +
  '.sg{display:flex;justify-content:space-between;margin-top:60px}.sg div{width:40%;border-top:1px solid #333;padding-top:6px;text-align:center;font-size:13px;color:#445}' +
  '.ft{margin-top:30px;text-align:center;font-size:11.5px;color:#889}.np{text-align:center;margin:18px}.np button{padding:10px 22px;border:0;border-radius:8px;background:#0a5cff;color:#fff;font-size:15px;cursor:pointer}' +
  '@media print{body{background:#fff}.paper{box-shadow:none;margin:0;max-width:none}.np{display:none}}';

function receiptHtml(e, v, before, after) { try { return require('./invoicecfg').receipt(receiptHtml0(e, v, before, after), esc); } catch (x) { return receiptHtml0(e, v, before, after); } } /* OPT-INVCFG7 */
function receiptHtml0(e, v, before, after) {
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Receipt ' + esc(e.ref) + '</title><style>' + RCSS + '</style></head><body>' +
    '<div class="np"><button onclick="window.print()">Print receipt</button></div>' +
    '<div class="paper">' +
    '<div class="hd"><div class="co">' + esc(COMPANY) + '<small>Payment Receipt / Voucher</small></div>' +
    '<div class="rt"><b>' + esc(e.ref) + '</b>Date: ' + esc(String(e.at || '').slice(0, 16)) + '</div></div>' +
    '<div class="bx"><div><div class="lb">Paid to (vendor)</div><div class="vl">' + esc(v.name) + '</div><div>' + esc(v.phone || '') + '</div></div>' +
    '<div><div class="lb">Paid by</div><div class="vl">' + esc(COMPANY) + '</div><div>Recorded by: ' + esc(e.user || '') + '</div></div></div>' +
    '<div class="amt"><span>Amount paid</span><b>' + tkf(e.paid) + '</b></div>' +
    '<table><thead><tr><th>Detail</th><th>Value</th></tr></thead><tbody>' +
    '<tr><td>Payment method</td><td>' + esc(e.method || 'Cash') + '</td></tr>' +
    '<tr><td>Note</td><td>' + esc(e.note || '-') + '</td></tr>' +
    '<tr><td>Amount owed before this payment</td><td>' + tkf(before) + '</td></tr>' +
    '<tr><td>Paid now</td><td>' + tkf(e.paid) + '</td></tr>' +
    '<tr><td><b>Balance still owed to vendor</b></td><td><b>' + tkf(after) + '</b></td></tr>' +
    '</tbody></table>' +
    '<div class="sg"><div>Paid by (' + esc(COMPANY) + ')</div><div>Received by (vendor)</div></div>' +
    '<div class="ft">This receipt was generated by ' + esc(COMPANY) + ' on ' + esc(nowStr().slice(0, 16)) + '. It can be re-printed at any time.</div>' +
    '</div></body></html>';
}

module.exports = function (app) {
  const adm = req => !!(req.user && req.user.admin);
  const who = req => (req.user && (req.user.username || req.user.name)) || '';
  const bal = id => money(Q.bal.get(id).b);
  const denied = res => res.status(403).json({ ok: false, msg: 'Admins only.' });

  function vendorRows() {
    return Q.all.all().map(r => ({ id: r.id, name: r.name, phone: r.phone, bought: money(r.bought), paid: money(r.paid_buy + r.paid_later), due: money(r.due_buy - r.paid_later), last_at: r.last_at || '' }))
      .sort((a, b) => b.due - a.due);
  }

  app.get('/payables', (req, res) => {
    if (!adm(req)) return res.status(403).send('Only an admin can open this page.');
    res.render('payables', { isAdmin: true });
  });

  app.get('/payables/receipt/:id', (req, res) => {
    if (!adm(req)) return res.status(403).send('Only an admin can open this page.');
    const e = Q.entry.get(parseInt(req.params.id, 10));
    if (!e || e.kind !== 'vendor_payment') return res.status(404).send('Receipt not found.');
    const v = Q.one.get(e.party_id) || { name: e.party_name, phone: '' };
    const after = money(Q.balUpTo.get(e.party_id, e.id).b);
    const before = money(after + e.paid);
    res.type('html').send(receiptHtml(e, v, before, after));
  });

  app.get('/api/payables/list', (req, res) => {
    if (!adm(req)) return denied(res);
    const rows = vendorRows();
    const d = nowStr();
    const owing = rows.filter(r => r.due > 0.004);
    res.json({ ok: true, rows, summary: {
      total_due: money(owing.reduce((s, r) => s + r.due, 0)), vendors: owing.length,
      today: money(Q.vpay.get(d.slice(0, 10) + '%').s), month: money(Q.vpay.get(d.slice(0, 7) + '%').s) } });
  });

  app.get('/api/payables/vendor/:id', (req, res) => {
    if (!adm(req)) return denied(res);
    const id = parseInt(req.params.id, 10);
    const v = Q.one.get(id);
    if (!v) return res.json({ ok: false, msg: 'Vendor not found.' });
    const r = vendorRows().find(x => x.id === id) || { bought: 0, paid: 0, due: 0 };
    res.json({ ok: true, vendor: v, bought: r.bought, paid: r.paid, due: r.due, month_paid: money(Q.vpayOne.get(id, nowStr().slice(0, 7) + '%').s), history: Q.hist.all(id) });
  });

  app.post('/api/payables/vendor/add', (req, res) => {
    if (!adm(req)) return denied(res);
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 80), phone = String(b.phone || '').trim().slice(0, 30);
    if (!name) return res.json({ ok: false, msg: 'Type the vendor / company name.' });
    if (Q.byName.get(name)) return res.json({ ok: false, msg: 'This vendor already exists.' });
    if (phone && phone.replace(/\D/g, '').length >= 7) { const pv = db.prepare("SELECT name FROM vendors WHERE LENGTH(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(IFNULL(phone,''),' ',''),'-',''),'+',''),'(',''),')',''))>=7 AND substr(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(IFNULL(phone,''),' ',''),'-',''),'+',''),'(',''),')',''),-10)=?").get(phone.replace(/\D/g, '').slice(-10)); if (pv) return res.json({ ok: false, msg: 'A vendor with this phone already exists: ' + pv.name + '.' }); } /* OPT-DEDUP6 */
    const r = Q.addV.run(name);
    const id = Number(r.lastInsertRowid);
    if (phone) { try { Q.setPhone.run(phone, id); } catch (e) {} }
    res.json({ ok: true, id, msg: 'Vendor "' + name + '" added. Now add the bill you owe them.' });
  });

  app.post('/api/payables/bill', (req, res) => {
    if (!adm(req)) return denied(res);
    const b = req.body || {};
    const id = parseInt(b.vendor_id, 10), amt = money(b.amount);
    const v = Q.one.get(id);
    if (!v) return res.json({ ok: false, msg: 'Select a vendor.' });
    if (!(amt > 0)) return res.json({ ok: false, msg: 'Enter a valid bill amount.' });
    const billNo = String(b.bill_no || '').trim().slice(0, 40);
    const note = (billNo ? 'Bill ' + billNo + '. ' : 'Bill. ') + String(b.note || '').slice(0, 250);
    Q.ins.run(atFor(b.date), 'purchase', 'vendor', id, v.name, 'BILL-' + compact(), amt, 0, amt, 'due', note, who(req));
    res.json({ ok: true, balance: bal(id), msg: 'Bill of Tk ' + amt.toFixed(2) + ' added for ' + v.name + '. You now owe Tk ' + bal(id).toFixed(2) + ' in total.' });
  });

  app.post('/api/payables/pay', (req, res) => {
    if (!adm(req)) return denied(res);
    const b = req.body || {};
    const id = parseInt(b.vendor_id, 10), amt = money(b.amount);
    const v = Q.one.get(id);
    if (!v) return res.json({ ok: false, msg: 'Vendor not found.' });
    if (!(amt > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    const cur = bal(id);
    if (amt > cur + 0.001) return res.json({ ok: false, msg: 'That is more than you owe this vendor (Tk ' + cur.toFixed(2) + '). Please check the amount.' });
    const method = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank', 'Other'].indexOf(b.method) >= 0 ? b.method : 'Cash';
    const r = Q.ins.run(atFor(b.date), 'vendor_payment', 'vendor', id, v.name, 'PAY-' + compact(), 0, amt, 0, method, String(b.note || '').slice(0, 300), who(req));
    const mo = nowStr().slice(0, 7) + '%';
    res.json({ ok: true, id: Number(r.lastInsertRowid), balance: bal(id), paid: amt, vendor_month: money(Q.vpayOne.get(id, mo).s), all_month: money(Q.vpay.get(mo).s),
      msg: 'Saved. Paid Tk ' + amt.toFixed(2) + ' to ' + v.name + '. You still owe Tk ' + bal(id).toFixed(2) + '.' });
  });

  app.post('/api/payables/manual', (req, res) => {
    if (!adm(req)) return denied(res);
    const b = req.body || {};
    const name = String(b.vendor || '').trim().slice(0, 80), amt = money(b.amount);
    if (!name) return res.json({ ok: false, msg: 'Type the vendor name.' });
    if (!(amt > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    let v = Q.byName.get(name);
    if (!v) { const r = Q.addV.run(name); v = Q.one.get(r.lastInsertRowid); }
    Q.ins.run(nowStr(), 'purchase', 'vendor', v.id, v.name, 'OPEN-' + compact(), amt, 0, amt, 'due', 'Opening / old payable. ' + String(b.note || '').slice(0, 250), who(req));
    res.json({ ok: true, balance: bal(v.id), msg: 'Added old payable Tk ' + amt.toFixed(2) + ' for ' + v.name + '.' });
  });

  app.post('/api/payables/entry/:id/delete', (req, res) => {
    if (!adm(req)) return denied(res);
    const r = Q.del.run(parseInt(req.params.id, 10));
    res.json({ ok: r.changes > 0, msg: r.changes > 0 ? 'Deleted.' : 'Only payments, bills and opening entries can be deleted.' });
  });

  app.get('/api/fin/summary', (req, res) => {
    if (!adm(req)) return denied(res);
    try {
      const d = nowStr(), td = d.slice(0, 10) + '%', mo = d.slice(0, 7) + '%';
      const vr = vendorRows().filter(r => r.due > 0.004);
      let cr = [], cToday = 0, cMonth = 0;
      try {
        cr = cq().cust.all().map(r => ({ id: r.id, name: r.name, phone: r.phone, due: money(r.due), last_at: r.last_at || '' })).filter(r => r.due > 0.004).sort((a, b) => b.due - a.due);
        cToday = money(cq().coll.get(td).s); cMonth = money(cq().coll.get(mo).s);
      } catch (e) {}
      const rcv = money(cr.reduce((s, r) => s + r.due, 0)), pay = money(vr.reduce((s, r) => s + r.due, 0));
      let cash = { sales_cash: 0, collected: 0, in_total: 0, in_today: 0, in_month: 0, paid_out: 0, in_hand: 0 }, stockVal = 0; /* OPT-CASH1 */
      try {
        const qCash = db.prepare("SELECT COALESCE(SUM(total),0) AS s FROM invoices WHERE invoice_no NOT IN (SELECT invoice_no FROM customer_dues WHERE kind='sale' AND invoice_no<>'') AND created_at LIKE ?"), qColl = db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE kind='payment' AND IFNULL(method,'')<>'ReturnCredit' AND IFNULL(method,'')<>'Discount' AND at LIKE ?");
        const cs = x => money(qCash.get(x).s), cl = x => money(qColl.get(x).s);
        cash.sales_cash = cs('%'); cash.collected = cl('%'); cash.in_total = money(cash.sales_cash + cash.collected);
        cash.in_today = money(cs(td) + cl(td)); cash.in_month = money(cs(mo) + cl(mo));
        cash.paid_out = money(db.prepare("SELECT COALESCE(SUM(paid),0) AS s FROM ledger WHERE party_type='vendor'").get().s);
        try { const rr = db.prepare("SELECT COALESCE(SUM(cash_refund),0) AS r, COALESCE(SUM(extra_paid),0) AS e FROM returndesk WHERE decision='approved'").get(); cash.refunded = money(rr.r); cash.extra_in = money(rr.e); } catch (e) { cash.refunded = 0; cash.extra_in = 0; } try { cash.op_cost = money(db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM op_costs WHERE category<>'Discount'").get().s); } catch (e) { cash.op_cost = 0; } cash.in_hand = money(cash.in_total + cash.extra_in - cash.paid_out - cash.refunded - cash.op_cost); /* OPT-RETURNS */
        stockVal = money(db.prepare("SELECT COALESCE(SUM(p.buy_price),0) AS s FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='in_stock'").get().s);
      } catch (e) {}
      const equity = money(rcv + stockVal + cash.in_hand - pay);
      res.json({ ok: true,
        rcv: { total: rcv, count: cr.length, today: cToday, month: cMonth, rows: cr.slice(0, 200) },
        pay: { total: pay, count: vr.length, today: money(Q.vpay.get(td).s), month: money(Q.vpay.get(mo).s), rows: vr.slice(0, 200) },
        net: money(rcv - pay), cash: cash, stock: stockVal, equity: equity });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};