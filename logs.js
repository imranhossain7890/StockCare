const db = require('./db');
db.exec('CREATE TABLE IF NOT EXISTS activity_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, user TEXT, action TEXT, detail TEXT)');
db.exec('CREATE INDEX IF NOT EXISTS idx_activity_at ON activity_log(at)');

const pad = n => String(n).padStart(2, '0');
const nowStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 300);
function log(user, action, detail) {
  try { db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)').run(nowStr(), clip(user, 60), action, clip(detail, 500)); } catch (e) {}
}

// one-time copy of the older history into the log
try {
  if (!db.prepare("SELECT 1 FROM meta WHERE k='log_backfill'").get()) {
    const rows = db.prepare(`SELECT i.id, i.status, i.stocked_time, i.sold_time, i.sold_at, i.sold_price, i.customer, i.stocked_scanner, i.vendor, p.name, p.model,
        (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
      FROM items i JOIN products p ON p.id=i.product_id ORDER BY i.id`).all();
    const ins = db.prepare('INSERT INTO activity_log(at,user,action,detail) VALUES(?,?,?,?)');
    db.transaction(() => {
      for (const r of rows) {
        const nm = r.name + (r.model ? ' ' + r.model : '');
        if (r.stocked_time) ins.run(r.stocked_time, '', 'STOCK IN', clip(nm + ' | ' + (r.codes || '') + (r.vendor ? ' | vendor ' + r.vendor : '') + (r.stocked_scanner ? ' | via ' + r.stocked_scanner : '') + ' (earlier history)', 500));
        if (r.status === 'sold' && (r.sold_time || r.sold_at)) ins.run(r.sold_time || (r.sold_at + ' 00:00:00'), '', 'SOLD', clip(nm + ' | ' + (r.codes || '') + ' | Tk ' + (r.sold_price || 0) + (r.customer ? ' | customer ' + r.customer : '') + (r.sold_time ? '' : ' (time not recorded)') + ' (earlier history)', 500));
      }
    })();
    db.prepare("INSERT INTO meta(k,v) VALUES('log_backfill','1')").run();
  }
} catch (e) { console.error('log backfill: ' + e.message); }

const SRM = [
  [/^\/srm\/customers\/add$/, 'SRM: customer added'],
  [/^\/srm\/customers\/\d+\/edit$/, 'SRM: customer edited'],
  [/^\/srm\/customers\/\d+\/delete$/, 'SRM: customer deleted'],
  [/^\/srm\/customers\/\d+\/link-product$/, 'SRM: product linked'],
  [/^\/srm\/customers\/\d+\/complaints\/add$/, 'SRM: complaint added'],
  [/^\/srm\/complaints\/add$/, 'SRM: complaint added'],
  [/^\/srm\/complaints\/\d+\/status$/, 'SRM: complaint status changed'],
  [/^\/srm\/complaints\/\d+\/delete$/, 'SRM: complaint deleted'],
  [/^\/srm\/customers\/\d+\/feedback\/add$/, 'SRM: feedback added'],
  [/^\/srm\/feedback\/\d+\/delete$/, 'SRM: feedback deleted'],
  [/^\/srm\/customers\/\d+\/notes\/add$/, 'SRM: note added'],
  [/^\/srm\/notes\/\d+\/delete$/, 'SRM: note deleted']
];

const cell = v => {
  let s = v == null ? '' : String(v);
  if (/^[=+@]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
function query(req) {
  const f = String(req.query.from || '').slice(0, 10), t = String(req.query.to || '').slice(0, 10);
  const q = String(req.query.q || '').trim().slice(0, 60), like = '%' + q + '%';
  const rows = db.prepare(`SELECT at,user,action,detail FROM activity_log
    WHERE substr(at,1,10) BETWEEN ? AND ? AND (?='' OR action LIKE ? OR detail LIKE ? OR user LIKE ?)
    ORDER BY at DESC, id DESC LIMIT 5000`).all(f || '0000-01-01', t || '9999-12-31', q, like, like, like);
  return { rows, from: f, to: t, q };
}

module.exports = function (app) {
  app.get('/api/time', (req, res) => res.json({ ms: Date.now(), tz: -new Date().getTimezoneOffset() }));

  app.get('/log', (req, res) => { const r = query(req); res.render('log', { rows: r.rows.slice(0, 1000), from: r.from, to: r.to, q: r.q, total: r.rows.length }); });
  app.get('/log.csv', (req, res) => {
    const r = query(req);
    const csv = '\ufeff' + [['Date and time', 'User', 'Action', 'Details']].concat(r.rows.map(x => [x.at, x.user, x.action, x.detail])).map(a => a.map(cell).join(',')).join('\r\n') + '\r\n';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="log-' + new Date().toISOString().slice(0, 10) + '.csv"');
    res.send(csv);
  });

  app.use((req, res, next) => {
    try {
      const who = req.user ? req.user.username : '';
      const p = req.path, b = req.body || {};
      const idm = p.match(/\/(\d+)(?:\/|$)/);
      if (req.method === 'POST' && p === '/api/sell') {
        const oj = res.json.bind(res);
        res.json = function (d) {
          try {
            const code = clip(b.code, 60);
            if (d && d.ok) log(who, 'SOLD', (d.name || '') + ' | ' + (d.codes || code) + ' | Tk ' + d.price + (b.customer ? ' | customer ' + b.customer : '') + (b.scanner ? ' | via ' + b.scanner : ''));
            else log(who, 'SELL REJECTED', code + ' | ' + ((d && d.msg) || ''));
          } catch (e) {}
          return oj(d);
        };
      } else if (req.method === 'POST' && p === '/api/sell/invoice') {
        const oj = res.json.bind(res);
        res.json = function (d) {
          try { if (d && d.ok) log(who, 'INVOICE', d.invoice_no + (b.customer ? ' | customer ' + b.customer : '')); } catch (e) {}
          return oj(d);
        };
      } else if (req.method === 'POST' && p === '/stock-in') {
        const orr = res.render.bind(res);
        res.render = function (view, opts, cb) {
          try {
            const r = opts && opts.result;
            if (r && (r.added > 0 || (r.errors && r.errors.length))) {
              log(who, 'STOCK IN', (b.name || '') + (b.model ? ' ' + b.model : '') + ' | ' + r.added + ' device(s) added' + (b.vendor ? ' | vendor ' + b.vendor : '') + (b.scanner ? ' | via ' + b.scanner : '') +
                ((r.errors && r.errors.length) ? ' | ' + r.errors.length + ' skipped: ' + r.errors.slice(0, 3).join('; ') : ''));
            }
          } catch (e) {}
          return orr(view, opts, cb);
        };
      } else if (req.method === 'POST' && /^\/undo\/\d+$/.test(p)) {
        const it = db.prepare(`SELECT p.name, p.model, i.sold_price, i.customer, i.sold_time, i.sold_at,
            (SELECT group_concat(label,' / ') FROM codes WHERE item_id=i.id) AS codes
          FROM items i JOIN products p ON p.id=i.product_id WHERE i.id=?`).get(idm[1]);
        res.on('finish', () => { if (res.statusCode < 400) log(who, 'SALE UNDONE', it ? (it.name + (it.model ? ' ' + it.model : '') + ' | ' + (it.codes || '') + ' | was sold ' + (it.sold_time || it.sold_at) + ' | Tk ' + (it.sold_price || 0) + (it.customer ? ' | customer ' + it.customer : '')) : 'item id ' + idm[1]); });
      } else if (req.method === 'GET' && p === '/check' && req.query.code) {
        const orr = res.render.bind(res);
        res.render = function (view, opts, cb) {
          try {
            const it = opts && opts.it;
            log(who, 'CHECK', clip(req.query.code, 60) + ' | ' + (it ? (it.name + ' | ' + (it.status === 'sold' ? 'sold' : 'in stock')) : 'not found'));
          } catch (e) {}
          return orr(view, opts, cb);
        };
      } else if (req.method === 'POST' && p === '/api/srm/quicknote') {
        res.on('finish', () => { if (res.statusCode < 400) log(who, 'SRM: quick note', b.customer || ''); });
      } else if (req.method === 'POST' && p.startsWith('/srm/')) {
        const hit = SRM.find(x => x[0].test(p));
        if (hit) {
          let extra = '';
          if (/^\/srm\/customers\/\d+\/delete$/.test(p)) { const c = db.prepare('SELECT name FROM customers WHERE id=?').get(idm[1]); extra = c ? c.name + ' ' : ''; }
          const what = b.name || b.subject || b.comment || b.note || b.code || b.status || '';
          res.on('finish', () => { if (res.statusCode < 400) log(who, hit[1], extra + (what ? what + ' ' : '') + '(id ' + (idm ? idm[1] : '-') + ')'); });
        }
      } else if (req.method === 'POST' && p.startsWith('/scanners/')) {
        res.on('finish', () => { if (res.statusCode < 400) log(who, 'SCANNER', p + (b.name ? ' | ' + b.name : '')); });
      } else if (req.method === 'POST' && (p.startsWith('/users') || p.startsWith('/roles'))) {
        const det = p === '/users/add' ? 'added user ' + (b.username || '') + ' with role ' + (b.role || '') : 'POST ' + p;
        res.on('finish', () => { if (res.statusCode < 400) log(who, 'ADMIN', det); });
      }
    } catch (e) {}
    next();
  });
};