/* OPT-RETURNS ReturnDesk: product returns, refunds and warranty replacements */
const db = require('./db');
const STAFF_ALLOWED = true; /* true = every signed-in user can use ReturnDesk; false = admins only */
db.exec(`CREATE TABLE IF NOT EXISTS returndesk(
id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, kind TEXT NOT NULL, decision TEXT NOT NULL DEFAULT 'approved',
item_id INTEGER NOT NULL, product_name TEXT DEFAULT '', codes TEXT DEFAULT '', customer_id INTEGER, customer_name TEXT DEFAULT '', invoice_no TEXT DEFAULT '',
sold_price REAL NOT NULL DEFAULT 0, in_warranty INTEGER NOT NULL DEFAULT 0, reason TEXT DEFAULT '', came_back INTEGER NOT NULL DEFAULT 0, item_state TEXT DEFAULT '',
refund_amount REAL NOT NULL DEFAULT 0, credit_applied REAL NOT NULL DEFAULT 0, cash_refund REAL NOT NULL DEFAULT 0, method TEXT DEFAULT '',
new_item_id INTEGER, new_codes TEXT DEFAULT '', new_product_name TEXT DEFAULT '', extra_paid REAL NOT NULL DEFAULT 0, note TEXT DEFAULT '', user TEXT DEFAULT '',
created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_returndesk_item ON returndesk(item_id);`);

const p2 = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const today = () => fmt(new Date());
const nowStr = () => { const d = new Date(); return fmt(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); };
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const norm = s => String(s || '').trim().toUpperCase().replace(/[\s:\-.]/g, '');
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n);
const dt = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '';
const METHODS = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank', 'Other'];
const badReason = r => r.length < 3 || /^other:?\s*$/i.test(r);
function addMonths(s, n) {
  const a = s.split('-').map(Number), first = new Date(a[0], a[1] - 1 + n, 1);
  first.setDate(Math.min(a[2], new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()));
  return fmt(first);
}
const ICOLS = db.prepare('PRAGMA table_info(items)').all().map(c => c.name);
const RESET = ['sold_at', 'sold_price', 'customer', 'customer_id', 'invoice_no', 'sold_time', 'sold_scanner', 'list_price', 'discount'].filter(c => ICOLS.indexOf(c) >= 0);
const CLEAR_SQL = 'UPDATE items SET status=?, ' + RESET.map(c => c + '=NULL').join(', ') + ", warranty_months=0, warranty_expiry=NULL WHERE id=? AND status='sold'";

const SEL = "SELECT i.*, p.name AS pname, COALESCE(p.model,'') AS pmodel, COALESCE(p.sell_price,0) AS psell, COALESCE(p.buy_price,0) AS pbuy, COALESCE(p.warranty_months,0) AS pwm FROM items i JOIN products p ON p.id=i.product_id ";
const Q = {
  byCode: db.prepare(SEL + 'JOIN codes c ON c.item_id=i.id WHERE c.code=?'),
  byId: db.prepare(SEL + 'WHERE i.id=?'),
  labels: db.prepare('SELECT label FROM codes WHERE item_id=?'),
  dueSale: db.prepare("SELECT customer_id FROM customer_dues WHERE kind='sale' AND invoice_no=? AND invoice_no<>'' LIMIT 1"),
  bal: db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?"),
  dueIns: db.prepare('INSERT INTO customer_dues(at,customer_id,kind,amount,invoice_no,method,note,user) VALUES(?,?,?,?,?,?,?,?)'),
  hist: db.prepare('SELECT ref,at,kind,decision,reason FROM returndesk WHERE item_id=? ORDER BY id DESC LIMIT 20'),
  refCount: db.prepare('SELECT COUNT(*) AS c FROM returndesk WHERE ref LIKE ?'),
  refHas: db.prepare('SELECT 1 AS x FROM returndesk WHERE ref=?'),
  clear: db.prepare(CLEAR_SQL),
  log: db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)'),
  ins: db.prepare('INSERT INTO returndesk(ref,at,kind,decision,item_id,product_name,codes,customer_id,customer_name,invoice_no,sold_price,in_warranty,reason,came_back,item_state,refund_amount,credit_applied,cash_refund,method,new_item_id,new_codes,new_product_name,extra_paid,note,user) VALUES(@ref,@at,@kind,@decision,@item_id,@product_name,@codes,@customer_id,@customer_name,@invoice_no,@sold_price,@in_warranty,@reason,@came_back,@item_state,@refund_amount,@credit_applied,@cash_refund,@method,@new_item_id,@new_codes,@new_product_name,@extra_paid,@note,@user)')
};
const labelsOf = id => Q.labels.all(id).map(r => r.label).join(' / ');
const custName = s => String(s || '').split('|')[0].trim();

function sellNew(id, v) {
  const set = ["status='sold'"], p = [];
  Object.keys(v).forEach(k => { if (ICOLS.indexOf(k) >= 0) { set.push(k + '=?'); p.push(v[k]); } });
  ['list_price', 'discount', 'sold_scanner'].forEach(c => { if (ICOLS.indexOf(c) >= 0) set.push(c + '=NULL'); });
  p.push(id);
  return db.prepare('UPDATE items SET ' + set.join(', ') + " WHERE id=? AND status='in_stock'").run(...p);
}

function info(it) {
  const t = today(), sold = it.status === 'sold', exp = String(it.warranty_expiry || ''), wm = Number(it.warranty_months) || 0;
  let w = { state: 'none', days: 0 };
  if (sold && wm && /^\d{4}-\d{2}-\d{2}$/.test(exp)) {
    const days = Math.round((new Date(exp + 'T00:00:00') - new Date(t + 'T00:00:00')) / 86400000);
    w = days >= 0 ? { state: 'active', days } : { state: 'expired', days: -days };
  }
  const due = sold && it.invoice_no ? Q.dueSale.get(it.invoice_no) : null;
  const cid = due ? due.customer_id : (it.customer_id || null);
  return {
    id: it.id, status: it.status, name: (it.pname + ' ' + it.pmodel).trim(), codes: labelsOf(it.id),
    customer: custName(it.customer), customer_id: cid, invoice_no: String(it.invoice_no || ''),
    sold_at: String(it.sold_time || it.sold_at || ''), sold_price: money(it.sold_price),
    warranty_months: wm, warranty_expiry: exp, warranty: w,
    pay: due ? 'due' : 'cash', balance: due ? money(Q.bal.get(cid).b) : 0, history: Q.hist.all(it.id)
  };
}
function nextRef() {
  const key = 'RET-' + today().replace(/-/g, '') + '-';
  let n = Q.refCount.get(key + '%').c + 1, ref = key + String(n).padStart(3, '0');
  while (Q.refHas.get(ref)) { n++; ref = key + String(n).padStart(3, '0'); }
  return ref;
}
function row(f, o) {
  return Object.assign({
    ref: '', at: nowStr(), kind: '', decision: 'approved', item_id: f.id, product_name: f.name, codes: f.codes,
    customer_id: f.customer_id, customer_name: f.customer, invoice_no: f.invoice_no, sold_price: f.sold_price,
    in_warranty: f.warranty.state === 'active' ? 1 : 0, reason: '', came_back: 0, item_state: '',
    refund_amount: 0, credit_applied: 0, cash_refund: 0, method: '', new_item_id: null, new_codes: '', new_product_name: '',
    extra_paid: 0, note: '', user: ''
  }, o);
}

function tagRows(rows) { /* used by the Inventory page: adds a "Returned" tag and the reason */
  const ids = rows.filter(r => r.status !== 'sold').map(r => r.id);
  if (!ids.length) return;
  const got = db.prepare("SELECT item_id, kind, item_state, reason FROM returndesk WHERE decision='approved' AND came_back=1 AND item_id IN (" + ids.map(() => '?').join(',') + ') ORDER BY id').all(...ids);
  const m = {}; got.forEach(g => { m[g.item_id] = g; });
  rows.forEach(r => {
    const g = m[r.id]; if (!g || r.status === 'sold') return;
    r.ret_tag = g.kind === 'replace' ? 'Replaced (faulty unit)' : g.item_state === 'defective' ? 'Returned (defective)' : 'Returned';
    r.ret_reason = g.reason;
  });
}

module.exports = function (app) {
  const who = req => (req.user && (req.user.username || req.user.name)) || '';
  const gate = (req, res) => {
    if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; }
    if (!req.user.admin && !STAFF_ALLOWED) { res.status(403).json({ ok: false, msg: 'Admins only.' }); return false; }
    return true;
  };
  const fail = (res, e) => res.json({ ok: false, msg: String((e && e.message) || e) });
  const log = (req, action, detail) => { try { Q.log.run(nowStr(), who(req), action, detail); } catch (e) {} };
  const clearSold = (id, st) => { if (Q.clear.run(st, id).changes !== 1) throw new Error('The item was changed by someone else. Nothing was saved. Please scan it again.'); };

  app.get('/returns', (req, res) => {
    if (!req.user) return res.redirect('/login');
    if (!req.user.admin && !STAFF_ALLOWED) return res.redirect('/');
    res.render('returns', { isAdmin: !!req.user.admin });
  });

  app.post('/api/returns/lookup', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const raw = (req.body || {}).code, k = norm(raw);
      if (!k) return res.json({ ok: false, msg: 'Scan or type the serial / MAC of the product.' });
      const it = Q.byCode.get(k);
      if (!it) return res.json({ ok: false, msg: 'Not found in the system: ' + clip(raw, 60) });
      res.json({ ok: true, item: info(it) });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/returns/lookup-new', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const k = norm((req.body || {}).code);
      if (!k) return res.json({ ok: false, msg: 'Scan the replacement unit.' });
      const it = Q.byCode.get(k);
      if (!it) return res.json({ ok: false, msg: 'Replacement not found in the system.' });
      if (it.status !== 'in_stock') return res.json({ ok: false, msg: 'This unit is not in stock (status: ' + it.status + '). Pick a unit that is in stock.' });
      res.json({ ok: true, item: { id: it.id, name: (it.pname + ' ' + it.pmodel).trim(), codes: labelsOf(it.id), sell_price: money(it.psell) } });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/returns/refund', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const b = req.body || {}, id = parseInt(b.item_id, 10);
      const reason = clip(b.reason, 200), note = clip(b.note, 300);
      const method = METHODS.indexOf(b.method) >= 0 ? b.method : 'Cash';
      const mode = ['back_good', 'back_damaged', 'refund_only'].indexOf(b.mode) >= 0 ? b.mode : 'back_good';
      const st = mode === 'back_good' ? 'in_stock' : mode === 'back_damaged' ? 'defective' : 'refunded';
      if (badReason(reason)) return res.json({ ok: false, msg: 'Please give the reason (required).' });
      const user = who(req);
      const out = db.transaction(() => {
        const it = Q.byId.get(id);
        if (!it) throw new Error('Item not found.');
        if (it.status !== 'sold') throw new Error('This item is not marked as sold, so it cannot be refunded.');
        const f = info(it);
        const amount = (b.amount === undefined || b.amount === null || b.amount === '') ? f.sold_price : money(b.amount);
        if (!(amount >= 0)) throw new Error('Enter a valid refund amount.');
        if (amount > f.sold_price + 0.001) throw new Error('Refund cannot be more than the customer paid (Tk ' + f.sold_price.toFixed(2) + ').');
        let credit = 0;
        if (f.pay === 'due' && f.customer_id) credit = money(Math.min(amount, Math.max(f.balance, 0)));
        const cash = money(amount - credit), ref = nextRef(), at = nowStr();
        if (credit > 0) Q.dueIns.run(at, f.customer_id, 'payment', credit, f.invoice_no, 'ReturnCredit', 'Return credit ' + ref + ' (' + f.name + ')', user);
        clearSold(it.id, st);
        Q.ins.run(row(f, { ref, at, kind: 'refund', reason, came_back: mode === 'refund_only' ? 0 : 1, item_state: st, refund_amount: amount, credit_applied: credit, cash_refund: cash, method: cash > 0 ? method : '', note, user }));
        return { ref, name: f.name, amount, credit, cash, method: cash > 0 ? method : '', mode, status: st };
      })();
      log(req, 'RETURN_REFUND', out.ref + ' | ' + out.name + ' | refund ' + out.amount + ' (credit ' + out.credit + ', cash ' + out.cash + ') | ' + out.status + ' | reason: ' + reason);
      res.json(Object.assign({ ok: true }, out));
    } catch (e) { fail(res, e); }
  });

  /* OPT-TRAY: tray (lot) returns. Uses the same refund steps as the single refund. */
  let catSql = null;
  let catStmt = null;
  try {
    const PC = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
    const own = ['category', 'cat', 'product_category'].filter(c => PC.indexOf(c) >= 0)[0];
    if (own) catSql = 'SELECT "' + own + '" AS c FROM products WHERE id=?';
    else if (PC.indexOf('category_id') >= 0) {
      const ct = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='categories'").get();
      if (ct) {
        const cc = db.prepare('PRAGMA table_info(categories)').all().map(c => c.name);
        const nc = ['name', 'title', 'label'].filter(c => cc.indexOf(c) >= 0)[0];
        if (nc) catSql = 'SELECT c."' + nc + '" AS c FROM categories c JOIN products p ON p.category_id=c.id WHERE p.id=?';
      }
    }
    if (catSql) catStmt = db.prepare(catSql);
  } catch (e) { catSql = null; catStmt = null; }
  console.log('ReturnDesk tray: category source = ' + (catSql || 'none (all units will show as No category)'));
  const catOf = pid => { try { const r = catStmt && catStmt.get(pid); return clip(r && r.c, 60) || 'No category'; } catch (e) { return 'No category'; } };

  app.post('/api/returns/tray-add', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const raw = (req.body || {}).code, k = norm(raw);
      if (!k) return res.json({ ok: false, msg: 'Scan or type the serial / MAC of the product.' });
      const it = Q.byCode.get(k);
      if (!it) return res.json({ ok: false, msg: 'Not found in the system: ' + clip(raw, 60) });
      if (it.status !== 'sold') return res.json({ ok: false, msg: 'Not marked as sold, so it cannot be returned: ' + clip(raw, 60) + ' (status: ' + it.status + ')' });
      const f = info(it);
      res.json({ ok: true, item: { id: it.id, name: f.name, codes: f.codes, category: catOf(it.product_id), customer: f.customer, invoice_no: f.invoice_no, sold_price: f.sold_price, pay: f.pay } });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/returns/tray-refund', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const b = req.body || {};
      const ids = Array.from(new Set((Array.isArray(b.ids) ? b.ids : []).map(x => parseInt(x, 10)).filter(x => x > 0))).slice(0, 300);
      if (!ids.length) return res.json({ ok: false, msg: 'The tray is empty.' });
      const reason = clip(b.reason, 200), note = clip(b.note, 300);
      const method = METHODS.indexOf(b.method) >= 0 ? b.method : 'Cash';
      const mode = ['back_good', 'back_damaged', 'refund_only'].indexOf(b.mode) >= 0 ? b.mode : 'back_good';
      const st = mode === 'back_good' ? 'in_stock' : mode === 'back_damaged' ? 'defective' : 'refunded';
      if (badReason(reason)) return res.json({ ok: false, msg: 'Please give the reason (required).' });
      const user = who(req), done = [], failed = [];
      ids.forEach(id => {
        try {
          const out = db.transaction(() => {
            const it = Q.byId.get(id);
            if (!it) throw new Error('Item not found.');
            if (it.status !== 'sold') throw new Error('This item is not marked as sold, so it cannot be refunded.');
            const f = info(it);
            const amount = f.sold_price;
            let credit = 0;
            if (f.pay === 'due' && f.customer_id) credit = money(Math.min(amount, Math.max(f.balance, 0)));
            const cash = money(amount - credit), ref = nextRef(), at = nowStr();
            if (credit > 0) Q.dueIns.run(at, f.customer_id, 'payment', credit, f.invoice_no, 'ReturnCredit', 'Return credit ' + ref + ' (' + f.name + ')', user);
            clearSold(it.id, st);
            Q.ins.run(row(f, { ref, at, kind: 'refund', reason, came_back: mode === 'refund_only' ? 0 : 1, item_state: st, refund_amount: amount, credit_applied: credit, cash_refund: cash, method: cash > 0 ? method : '', note, user }));
            return { id, ref, name: f.name, amount, credit, cash, method: cash > 0 ? method : '', mode, status: st };
          })();
          log(req, 'RETURN_REFUND', out.ref + ' | ' + out.name + ' | refund ' + out.amount + ' (credit ' + out.credit + ', cash ' + out.cash + ') | ' + out.status + ' | reason: ' + reason);
          done.push(out);
        } catch (e) { failed.push({ id, msg: String((e && e.message) || e) }); }
      });
      res.json({ ok: true, done, failed });
    } catch (e) { fail(res, e); }
  });
  /* END-OPT-TRAY */
  app.post('/api/returns/replace', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const b = req.body || {}, id = parseInt(b.item_id, 10);
      const reason = clip(b.reason, 200), note = clip(b.note, 300);
      if (badReason(reason)) return res.json({ ok: false, msg: 'Please give the reason (required).' });
      const nk = norm(b.new_code);
      if (!nk) return res.json({ ok: false, msg: 'Scan the replacement unit first.' });
      const user = who(req);
      const out = db.transaction(() => {
        const it = Q.byId.get(id);
        if (!it) throw new Error('Item not found.');
        if (it.status !== 'sold') throw new Error('This item is not marked as sold, so it cannot be replaced.');
        const nw = Q.byCode.get(nk);
        if (!nw) throw new Error('Replacement not found in the system.');
        if (nw.id === it.id) throw new Error('The replacement cannot be the same unit.');
        if (nw.status !== 'in_stock') throw new Error('The replacement is not in stock (status: ' + nw.status + ').');
        const f = info(it), inw = f.warranty.state === 'active';
        const ref = nextRef(), at = nowStr(), day = today();
        const nName = (nw.pname + ' ' + nw.pmodel).trim(), nCodes = labelsOf(nw.id);
        let extra = 0;
        if (inw) {
          clearSold(it.id, 'defective');
          const x = sellNew(nw.id, { sold_at: it.sold_at, sold_time: it.sold_time, sold_price: f.sold_price, customer: it.customer, customer_id: f.customer_id, warranty_months: it.warranty_months, warranty_expiry: it.warranty_expiry, invoice_no: it.invoice_no });
          if (x.changes !== 1) throw new Error('The replacement was changed by someone else. Nothing was saved.');
        } else {
          extra = money(b.extra);
          if (!(extra >= 0)) throw new Error('Enter what the customer pays for the new unit (0 if free).');
          const wm = Number(nw.pwm) || 0;
          const x = sellNew(nw.id, { sold_at: day, sold_time: at, sold_price: extra, customer: it.customer, customer_id: f.customer_id, warranty_months: wm, warranty_expiry: wm ? addMonths(day, wm) : null, invoice_no: null });
          if (x.changes !== 1) throw new Error('The replacement was changed by someone else. Nothing was saved.');
        }
        Q.ins.run(row(f, { ref, at, kind: 'replace', reason, came_back: inw ? 1 : 0, item_state: inw ? 'defective' : 'kept', new_item_id: nw.id, new_codes: nCodes, new_product_name: nName, extra_paid: extra, note, user }));
        return { ref, old_name: f.name, new_name: nName, in_warranty: inw, extra };
      })();
      log(req, 'RETURN_REPLACE', out.ref + ' | ' + out.old_name + ' -> ' + out.new_name + ' | ' + (out.in_warranty ? 'in warranty' : 'paid Tk ' + out.extra) + ' | reason: ' + reason);
      res.json(Object.assign({ ok: true }, out));
    } catch (e) { fail(res, e); }
  });

  app.post('/api/returns/reject', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const b = req.body || {}, id = parseInt(b.item_id, 10);
      const kind = ['refund', 'replace', 'return'].indexOf(b.kind) >= 0 ? b.kind : 'refund';
      const reason = clip(b.reason, 300);
      if (badReason(reason)) return res.json({ ok: false, msg: 'Write why the request was rejected (required).' });
      const user = who(req);
      const out = db.transaction(() => {
        const it = Q.byId.get(id);
        if (!it) throw new Error('Item not found.');
        const f = info(it), ref = nextRef();
        Q.ins.run(row(f, { ref, kind, decision: 'rejected', reason, note: clip(b.note, 300), user }));
        return { ref, name: f.name, kind };
      })();
      log(req, 'RETURN_REJECT', out.ref + ' | ' + out.name + ' | ' + out.kind + ' rejected | reason: ' + reason);
      res.json(Object.assign({ ok: true }, out));
    } catch (e) { fail(res, e); }
  });

  app.get('/api/returns/list', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const q = req.query || {}, f = dt(q.from), t = dt(q.to), kind = String(q.kind || ''), s = clip(q.q, 60);
      let w = '1=1'; const p = [];
      if (f) { w += ' AND substr(at,1,10)>=?'; p.push(f); }
      if (t) { w += ' AND substr(at,1,10)<=?'; p.push(t); }
      if (kind === 'refund' || kind === 'replace') { w += " AND kind=? AND decision='approved'"; p.push(kind); }
      if (kind === 'rejected') w += " AND decision='rejected'";
      if (s) { w += ' AND (product_name LIKE ? OR codes LIKE ? OR customer_name LIKE ? OR invoice_no LIKE ? OR ref LIKE ? OR reason LIKE ?)'; const l = '%' + s + '%'; p.push(l, l, l, l, l, l); }
      const rows = db.prepare('SELECT ref,at,kind,decision,product_name,codes,customer_name,invoice_no,in_warranty,reason,came_back,item_state,refund_amount,credit_applied,cash_refund,method,new_codes,new_product_name,extra_paid,note,user FROM returndesk WHERE ' + w + ' ORDER BY id DESC LIMIT 500').all(...p);
      res.json({ ok: true, rows });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/returns/dashcard', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const m = today().slice(0, 7);
      const c = db.prepare("SELECT COALESCE(SUM(CASE WHEN decision='approved' AND kind='refund' THEN 1 ELSE 0 END),0) AS refunds, COALESCE(SUM(CASE WHEN decision='approved' AND kind='refund' AND came_back=1 THEN 1 ELSE 0 END),0) AS back, COALESCE(SUM(CASE WHEN decision='approved' AND kind='replace' THEN 1 ELSE 0 END),0) AS replaces, COALESCE(SUM(CASE WHEN decision='rejected' THEN 1 ELSE 0 END),0) AS rejected, COALESCE(SUM(CASE WHEN decision='approved' THEN refund_amount ELSE 0 END),0) AS refunded, COALESCE(SUM(CASE WHEN decision='approved' THEN cash_refund ELSE 0 END),0) AS cash_out, COALESCE(SUM(CASE WHEN decision='approved' THEN credit_applied ELSE 0 END),0) AS credit, COALESCE(SUM(CASE WHEN decision='approved' THEN extra_paid ELSE 0 END),0) AS extra_in FROM returndesk WHERE substr(at,1,7)=?").get(m);
      const out = { ok: true, admin: !!(req.user && req.user.admin), counts: { refunds: c.refunds, back: c.back, replaces: c.replaces, rejected: c.rejected },
        reasons: db.prepare('SELECT reason, COUNT(*) AS n FROM returndesk WHERE substr(at,1,7)=? GROUP BY reason ORDER BY n DESC LIMIT 5').all(m),
        recent: db.prepare('SELECT ref,at,kind,decision,product_name,customer_name,reason,came_back FROM returndesk ORDER BY id DESC LIMIT 6').all() };
      if (out.admin) out.money = { refunded: money(c.refunded), cash_out: money(c.cash_out), credit: money(c.credit), extra_in: money(c.extra_in) };
      res.json(out);
    } catch (e) { fail(res, e); }
  });
};
module.exports.tagRows = tagRows;
/* END-RETURNDESK */