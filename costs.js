/* OPT-COSTS: operational costs, admin only */
const db = require('./db');
db.prepare(`CREATE TABLE IF NOT EXISTS op_costs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  amount REAL NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  user TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
)`).run();
db.prepare('CREATE INDEX IF NOT EXISTS idx_opcost_at ON op_costs(at)').run();
const CATS = ['Staff salary', 'Office supplies', 'Rent & bills', 'Maintenance', 'Transport', 'Marketing', 'Other'];
const p2 = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const nowStr = () => { const d = new Date(); return fmt(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); };
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const dt = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '';
module.exports = function (app) {
  const adm = req => !!(req.user && req.user.admin);
  const who = req => (req.user && (req.user.username || req.user.name)) || '';
  const gate = (req, res) => {
    if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; }
    if (!adm(req)) { res.status(403).json({ ok: false, msg: 'Admins only.' }); return false; }
    return true;
  };
  const log = (req, action, detail) => { try { db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)').run(nowStr(), who(req), action, detail); } catch (e) {} };
  function clean(b) {
    b = b || {};
    const cat = CATS.indexOf(String(b.category || '')) >= 0 ? String(b.category) : 'Other';
    const note = String(b.note || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, 300);
    return { at: dt(b.at) || fmt(new Date()), cat, amount: money(b.amount), note };
  }
  app.get('/costs', (req, res) => {
    if (!req.user) return res.redirect('/login');
    if (!adm(req)) return res.redirect('/');
    res.render('costs', { cats: CATS });
  });
  app.get('/api/costs/list', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const f = dt(req.query.from), t = dt(req.query.to), c = String(req.query.cat || '');
      let w = '1=1'; const p = [];
      if (f) { w += ' AND at>=?'; p.push(f); }
      if (t) { w += ' AND at<=?'; p.push(t); }
      if (c) { w += ' AND category=?'; p.push(c); }
      const rows = db.prepare('SELECT id,at,category,amount,note,user FROM op_costs WHERE ' + w + ' ORDER BY at DESC,id DESC LIMIT 1000').all(...p);
      const tot = db.prepare('SELECT COALESCE(SUM(amount),0) AS s, COUNT(*) AS n FROM op_costs WHERE ' + w).get(...p);
      res.json({ ok: true, rows, total: money(tot.s), count: tot.n });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/costs/add', (req, res) => {
    if (!gate(req, res)) return;
    const o = clean(req.body);
    if (!(o.amount > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    const r = db.prepare('INSERT INTO op_costs(at,category,amount,note,user) VALUES(?,?,?,?,?)').run(o.at, o.cat, o.amount, o.note, who(req));
    log(req, 'cost_add', o.cat + ' Tk ' + o.amount.toFixed(2) + ' on ' + o.at);
    res.json({ ok: true, id: Number(r.lastInsertRowid), msg: 'Cost saved.' });
  });
  app.post('/api/costs/:id/edit', (req, res) => {
    if (!gate(req, res)) return;
    const id = parseInt(req.params.id, 10), o = clean(req.body);
    if (!id || !db.prepare('SELECT 1 FROM op_costs WHERE id=?').get(id)) return res.json({ ok: false, msg: 'Entry not found.' });
    if (!(o.amount > 0)) return res.json({ ok: false, msg: 'Enter a valid amount.' });
    db.prepare('UPDATE op_costs SET at=?,category=?,amount=?,note=? WHERE id=?').run(o.at, o.cat, o.amount, o.note, id);
    log(req, 'cost_edit', '#' + id + ' ' + o.cat + ' Tk ' + o.amount.toFixed(2));
    res.json({ ok: true, msg: 'Cost updated.' });
  });
  app.post('/api/costs/:id/delete', (req, res) => {
    if (!gate(req, res)) return;
    const id = parseInt(req.params.id, 10);
    const r = db.prepare('SELECT at,category,amount FROM op_costs WHERE id=?').get(id);
    if (!r) return res.json({ ok: false, msg: 'Entry not found.' });
    db.prepare('DELETE FROM op_costs WHERE id=?').run(id);
    log(req, 'cost_delete', '#' + id + ' ' + r.category + ' Tk ' + money(r.amount).toFixed(2) + ' on ' + r.at);
    res.json({ ok: true, msg: 'Cost deleted.' });
  });
  app.get('/api/costs/summary', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const now = new Date(), today = fmt(now), ym = today.slice(0, 7), y = today.slice(0, 4);
      const sum = (w, p) => money(db.prepare('SELECT COALESCE(SUM(amount),0) AS s FROM op_costs WHERE ' + w).get(...(p || [])).s);
      const cats = db.prepare('SELECT category, SUM(amount) AS v FROM op_costs WHERE at LIKE ? GROUP BY category ORDER BY v DESC').all(ym + '%').map(r => ({ category: r.category, v: money(r.v) }));
      const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(fmt(d)); }
      const dm = {}; db.prepare('SELECT at AS k, SUM(amount) AS v FROM op_costs WHERE at>=? GROUP BY at').all(days[0]).forEach(r => { dm[r.k] = r.v; });
      const mons = []; for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); mons.push(d.getFullYear() + '-' + p2(d.getMonth() + 1)); }
      const mm = {}; db.prepare('SELECT substr(at,1,7) AS k, SUM(amount) AS v FROM op_costs WHERE at>=? GROUP BY k').all(mons[0] + '-01').forEach(r => { mm[r.k] = r.v; });
      res.json({
        ok: true, today: sum('at=?', [today]), month: sum('at LIKE ?', [ym + '%']), year: sum('at LIKE ?', [y + '%']), all: sum('1=1'), disc: sum("category='Discount' AND note NOT LIKE 'Due collection discount%'"),
        cats, daily: days.map(k => ({ k, v: money(dm[k]) })), monthly: mons.map(k => ({ k, v: money(mm[k]) }))
      });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};