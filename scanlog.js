const db = require('./db');
db.exec(`CREATE TABLE IF NOT EXISTS scan_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT, user TEXT, device TEXT, kind TEXT, page TEXT, code TEXT, ip TEXT, agent TEXT)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_scanlog_at ON scan_log(at)');

const pad = n => String(n).padStart(2, '0');
const nowStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const cell = v => {
  let s = v == null ? '' : String(v);
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

function agentLabel(ua) {
  ua = String(ua || '');
  let os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const m = ua.match(/Android [\d.]+; ([^;)]+)/);
  if (m && m[1].trim() !== 'K') os = 'Android ' + m[1].trim();
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return os + (br ? ' / ' + br : '');
}
function ipOf(req) {
  let a = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (/^(::1|127\.0\.0\.1)$/.test(a)) {
    const x = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    a = x ? x.replace(/^::ffff:/, '') : 'this PC';
  }
  return a;
}
const canView = req => {
  const u = req.user;
  if (!u || u.admin) return true;
  return u.perms && u.perms.includes ? u.perms.includes('scanner') : true;
};
function query(req, lim) {
  const q = req.query, w = [], a = [];
  const from = String(q.from || '').slice(0, 10), to = String(q.to || '').slice(0, 10);
  if (from) { w.push('substr(at,1,10)>=?'); a.push(from); }
  if (to) { w.push('substr(at,1,10)<=?'); a.push(to); }
  if (q.device) { w.push('device=?'); a.push(String(q.device).slice(0, 100)); }
  if (q.user) { w.push('user=?'); a.push(String(q.user).slice(0, 60)); }
  if (q.page) { w.push('page=?'); a.push(String(q.page).slice(0, 20)); }
  const s = String(q.q || '').trim().slice(0, 60);
  if (s) { const l = '%' + s + '%'; w.push('(code LIKE ? OR device LIKE ? OR user LIKE ? OR ip LIKE ? OR agent LIKE ?)'); a.push(l, l, l, l, l); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const total = db.prepare('SELECT COUNT(*) c FROM scan_log ' + where).get(...a).c;
  const rows = db.prepare('SELECT at,user,device,kind,page,code,ip,agent FROM scan_log ' + where + ' ORDER BY at DESC, id DESC LIMIT ?').all(...a, lim);
  return { rows, total };
}

module.exports = function (app) {
  app.post('/api/scanlog', (req, res) => {
    try {
      const b = req.body || {};
      const code = clip(b.code, 60);
      if (!code) return res.json({ ok: false });
      const ag = agentLabel(req.headers['user-agent']);
      const src = b.source === 'camera' ? 'camera' : 'scanner';
      const sname = clip(b.scanner, 60);
      const device = sname || (src === 'camera' ? 'Camera - ' + ag : 'Unregistered scanner');
      const page = ['stockin', 'sell', 'check', 'scanner'].includes(b.page) ? b.page : clip(b.page, 20);
      db.prepare('INSERT INTO scan_log(at,user,device,kind,page,code,ip,agent) VALUES(?,?,?,?,?,?,?,?)')
        .run(nowStr(), req.user ? clip(req.user.username, 60) : '', device, src, page, code, ipOf(req), ag);
      res.json({ ok: true });
    } catch (e) { res.json({ ok: false }); }
  });

  app.get('/api/scanlog', (req, res) => {
    if (!canView(req)) return res.status(403).json({ error: 'No permission' });
    try {
      const lim = Math.min(1000, parseInt(req.query.limit) || 300);
      const r = query(req, lim);
      const today = nowStr().slice(0, 10);
      res.json({
        rows: r.rows, total: r.total,
        all: db.prepare('SELECT COUNT(*) c FROM scan_log').get().c,
        today: db.prepare('SELECT COUNT(*) c FROM scan_log WHERE substr(at,1,10)=?').get(today).c,
        last: (db.prepare('SELECT MAX(at) m FROM scan_log').get() || {}).m || '',
        devices: db.prepare('SELECT device, COUNT(*) n, MAX(at) last FROM scan_log GROUP BY device ORDER BY last DESC LIMIT 30').all(),
        users: db.prepare("SELECT DISTINCT user FROM scan_log WHERE user<>'' ORDER BY user").all().map(x => x.user)
      });
    } catch (e) { res.status(500).json({ error: String(e.message) }); }
  });

  app.get('/api/scanlog.csv', (req, res) => {
    if (!canView(req)) return res.status(403).send('No permission');
    const r = query(req, 50000);
    const head = ['Date and time', 'Device', 'Type', 'Task', 'User', 'Barcode', 'From (phone / PC)', 'IP'];
    const PL = { stockin: 'Stock In', sell: 'Sell', check: 'Check', scanner: 'Test (Scanner page)' };
    const csv = '\ufeff' + [head].concat(r.rows.map(x => [x.at, x.device, x.kind === 'camera' ? 'Camera' : 'Scanner machine', PL[x.page] || x.page, x.user, x.code, x.agent, x.ip])).map(a => a.map(cell).join(',')).join('\r\n') + '\r\n';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="scan-log-' + new Date().toISOString().slice(0, 10) + '.csv"');
    res.send(csv);
  });
};