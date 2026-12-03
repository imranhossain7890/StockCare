const crypto = require('crypto');
const db = require('./db');

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS roles(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  perms TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
`);

try { db.exec('ALTER TABLE users ADD COLUMN custom_perms TEXT'); } catch (e) {}
const PERMS = [
  ['dashboard', 'Dashboard (totals, profit, stock value)'],
  ['stockin', 'Stock In'],
  ['sell', 'Sell'],
  ['check', 'Check / Warranty'],
  ['inventory', 'Inventory list'],
  ['sales', 'Sales report'],
  ['undo', 'Undo a sale'],
  ['scanner', 'Scanner page (view)'],
  ['scanner_manage', 'Add / edit / delete scanner machines'],
  ['srm', 'SRM: view customers, complaints, feedback, notes'],
  ['srm_edit', 'SRM: add and edit'],
  ['srm_delete', 'SRM: delete'],
  ['export', 'Export data to CSV / Excel'],
  ['import', 'Import data from CSV / Excel']
];
const ALLK = PERMS.map(p => p[0]);
const isAdm = r => /^(admin|superadmin)$/i.test(r || '');
const isSuper = r => /^superadmin$/i.test(r || '');
const permsOf = role => {
  if (isAdm(role)) return ALLK;
  const r = db.prepare('SELECT perms FROM roles WHERE name=?').get(role);
  return r ? r.perms.split(',').filter(x => ALLK.includes(x)) : [];
};

const userPerms = r => {
  if (isAdm(r.role)) return ALLK;
  if (r.custom_perms === 'ALL') return ALLK;
  if (r.custom_perms) return r.custom_perms.split(',').filter(x => ALLK.includes(x));
  return permsOf(r.role);
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const makeUser = (u, pw, role) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return db.prepare('INSERT INTO users(username,salt,hash,role) VALUES(?,?,?,?)').run(u, salt, hashPw(pw, salt), role).lastInsertRowid;
};
const check = (user, pw) => {
  const a = Buffer.from(hashPw(pw, user.salt), 'hex'), b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// ---- first-time seed: starter roles + super admin (sd) + admin ----
(function seed() {
  if (db.prepare("SELECT 1 FROM meta WHERE k='seed1'").get()) return;
  const R = [
    ['Staff', 'dashboard,stockin,sell,check,inventory,sales,scanner,srm,srm_edit'],
    ['Sales', 'dashboard,sell,check,inventory,sales,srm,srm_edit'],
    ['Marketing', 'check,srm,srm_edit'],
    ['Accounts', 'dashboard,inventory,sales,srm'],
    ['Senior Accounts', 'dashboard,inventory,sales,undo,srm,srm_edit'],
    ['Junior Accounts', 'inventory,sales,srm']
  ];
  R.forEach(r => db.prepare('INSERT OR IGNORE INTO roles(name,perms) VALUES(?,?)').run(r[0], r[1]));
  if (!db.prepare('SELECT 1 FROM users WHERE username=?').get('sd')) { if (!process.env.OPTIMASN_CLEAN) makeUser('sd', 'sd', 'superadmin'); }
  if (!db.prepare('SELECT 1 FROM users WHERE username=?').get('admin')) { if (!process.env.OPTIMASN_CLEAN) makeUser('admin', 'admin', 'admin'); }
  db.prepare("INSERT INTO meta(k,v) VALUES('seed1','1')").run();
})();

const cookies = req => {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return o;
};
const hasUsers = () => !!db.prepare('SELECT 1 FROM users LIMIT 1').get();
const fails = new Map();
const MAXFAIL = 6, WINDOW = 10 * 60 * 1000;

function startSession(res, uid) {
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  const t = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)').run(t, uid, Date.now() + 7 * 86400000);
  res.setHeader('Set-Cookie', 'optima_sid=' + t + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800');
}
function authPage(title, inner) {
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) +
    ' - StockCare</title><link rel="icon" href="/icon.png?v=sc2"><link rel="stylesheet" href="/style.css"></head><body class="authbody"><div class="auth">' +
    '<div class="authlogo"><img src="/logo.png" alt="StockCare" onerror="this.style.display=\'none\'"></div><div class="card authcard">' + inner +
    '</div><p class="hint" style="text-align:center;color:#7c8aa5">StockCare Inventory Management</p></div></body></html>';
}
const loginForm = err => '<h3 style="font-size:20px;margin-bottom:4px">Sign in</h3><p class="hint">Enter your StockCare username and password.</p>' +
  (err ? '<div class="box bad" style="font-size:14px">' + esc(err) + '</div>' : '') +
  '<form method="post" action="/login"><label>Username</label><input name="username" autofocus autocomplete="username" required>' +
  '<label>Password</label><input name="password" type="password" autocomplete="current-password" required><button style="width:100%">Sign in</button></form>';
const setupForm = err => '<h3 style="font-size:20px;margin-bottom:4px">Create admin account</h3><p class="hint">First time setup. This account can manage users and settings.</p>' +
  (err ? '<div class="box bad" style="font-size:14px">' + esc(err) + '</div>' : '') +
  '<form method="post" action="/setup"><label>Admin username (3+ characters)</label><input name="username" autofocus required>' +
  '<label>Password (6+ characters)</label><input name="password" type="password" required>' +
  '<label>Repeat password</label><input name="password2" type="password" required><button style="width:100%">Create and sign in</button></form>';

// which permission does a request need?  'ADMIN' = admin or super admin only
function need(req) {
  const p = req.path, post = req.method !== 'GET';
  if (p === '/') return 'dashboard';
  if (p.startsWith('/tools/data')) return ['export', 'import'];
  if (p.startsWith('/export')) return 'export';
  if (p.startsWith('/import')) return 'import';
  if (p.startsWith('/stock-in')) return 'stockin';
  if (p.startsWith('/api/sell') || p.startsWith('/sell')) return 'sell';
  if (p.startsWith('/check')) return 'check';
  if (p.startsWith('/inventory')) return 'inventory';
  if (p.startsWith('/sales')) return 'sales';
  if (p.startsWith('/undo/')) return 'undo';
  if (p.startsWith('/scanners/')) return 'scanner_manage';
  if (p === '/scanner') return 'scanner';
  if (p.startsWith('/api/srm')) return ['srm', 'sell', 'srm_edit'];
  if (p.startsWith('/srm')) return p.indexOf('/delete') >= 0 ? 'srm_delete' : (post ? 'srm_edit' : 'srm');
  if (p === '/log' || p === '/log.csv') return 'ADMIN';
  if (p.startsWith('/users') || p.startsWith('/roles')) return 'ADMIN';
  return null;
}
function clientIp(req) {
  const a = req.socket.remoteAddress || '';
  if (/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(a)) { const x = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim(); if (x) return x; }
  return a;
}
const HOME = [['sell', '/sell'], ['stockin', '/stock-in'], ['check', '/check'], ['inventory', '/inventory'], ['sales', '/sales'], ['srm', '/srm'], ['scanner', '/scanner']];
const home = u => { const h = HOME.find(x => u.perms.includes(x[0])); return h ? h[1] : null; };

module.exports = function (app) {
  app.get('/login', (req, res) => { if (!hasUsers()) return res.redirect('/setup'); res.send(authPage('Sign in', loginForm(''))); });
  app.post('/login', (req, res) => {
    const b = req.body || {};
    const k = clientIp(req), f = fails.get(k);
    if (f && f.n >= MAXFAIL && Date.now() - f.t < WINDOW) return res.status(429).send(authPage('Locked', loginForm('Too many wrong attempts. Wait 10 minutes and try again.')));
    const u = db.prepare('SELECT * FROM users WHERE username=?').get(String(b.username || '').trim());
    if (u && u.active && check(u, String(b.password || ''))) { fails.delete(k); startSession(res, u.id); return res.redirect('/'); }
    const n = (f && Date.now() - f.t < WINDOW ? f.n : 0) + 1; fails.set(k, { n, t: Date.now() });
    res.status(401).send(authPage('Sign in', loginForm('Wrong username or password.')));
  });
  app.get('/setup', (req, res) => { if (hasUsers()) return res.redirect('/login'); res.send(authPage('Setup', setupForm(''))); });
  app.post('/setup', (req, res) => {
    if (hasUsers()) return res.redirect('/login');
    const b = req.body || {};
    const u = String(b.username || '').trim(), pw = String(b.password || '');
    if (u.length < 3) return res.send(authPage('Setup', setupForm('Username needs 3 or more characters.')));
    if (pw.length < 6) return res.send(authPage('Setup', setupForm('Password needs 6 or more characters.')));
    if (pw !== String(b.password2 || '')) return res.send(authPage('Setup', setupForm('The two passwords are not the same.')));
    startSession(res, makeUser(u, pw, 'admin'));
    res.redirect('/');
  });
  app.post('/logout', (req, res) => {
    const c = cookies(req).optima_sid;
    if (c) db.prepare('DELETE FROM sessions WHERE token=?').run(c);
    res.setHeader('Set-Cookie', 'optima_sid=; HttpOnly; Path=/; Max-Age=0');
    res.redirect('/login');
  });

  // ---- everything below needs a login + permission ----
  app.use((req, res, next) => {
    let u = null; const c = cookies(req).optima_sid;
    if (c) {
      const r = db.prepare('SELECT s.expires,u.id,u.username,u.role,u.active,u.custom_perms FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?').get(c);
      if (r && r.expires > Date.now() && r.active) u = { id: r.id, username: r.username, role: r.role, perms: userPerms(r), admin: isAdm(r.role), superadmin: isSuper(r.role) };
    }
    if (!u) {
      if (req.path.startsWith('/api/')) return res.status(401).json({ ok: false, msg: 'Session ended. Please log in again.' });
      return res.redirect('/login');
    }
    req.user = u; res.locals.user = u;
    const nd = need(req);
    if (nd) {
      const ok = (Array.isArray(nd) ? nd : [nd]).some(k => k === 'ADMIN' ? u.admin : u.perms.includes(k));
      if (!ok) {
        if (req.path === '/') { const h = home(u); if (h) return res.redirect(h); }
        if (req.path.startsWith('/api/')) return res.status(403).json({ ok: false, msg: 'Your role has no permission for this.' });
        return res.status(403).send(authPage('No access', '<h3>No access</h3><p>Your role does not allow this page. Ask the admin.</p><a href="/">Back</a><form method="post" action="/logout" style="margin-top:12px"><button>Log out</button></form>'));
      }
    }
    next();
  });

  // ---------------- Users ----------------
  const go = m => '/users?msg=' + encodeURIComponent(m);
  const goR = m => '/roles?msg=' + encodeURIComponent(m);
  const roleOptions = u => (u.superadmin ? ['superadmin'] : []).concat(['admin'], db.prepare('SELECT name FROM roles ORDER BY name').all().map(r => r.name));
  const lastAdmin = id => { const t = db.prepare('SELECT role FROM users WHERE id=?').get(id); return t && isAdm(t.role) && !db.prepare("SELECT 1 FROM users WHERE active=1 AND lower(role) IN ('admin','superadmin') AND id<>?").get(id); };
  const target = (req, res) => {
    const t = db.prepare('SELECT id,role FROM users WHERE id=?').get(req.params.id);
    if (!t) { res.redirect(go('User not found.')); return null; }
    if (isSuper(t.role) && !req.user.superadmin) { res.redirect(go('Only the Super Admin can change a Super Admin account.')); return null; }
    if (isAdm(t.role) && !req.user.superadmin && Number(req.params.id) !== req.user.id) { res.redirect(go('Admins cannot change another admin account.')); return null; } /* OPT-ADMINISO */
    return t;
  };

  app.get('/users', (req, res) => res.render('users', {
    users: db.prepare('SELECT id,username,role,active,created_at,custom_perms FROM users ORDER BY id').all(),
    roleOpts: roleOptions(req.user), perms: PERMS,
    rolePerms: Object.fromEntries(db.prepare('SELECT name,perms FROM roles').all().map(r => [r.name.toLowerCase(), r.perms.split(',')])),
    msg: String(req.query.msg || '')
  }));
  app.post('/users/add', (req, res) => {
    const b = req.body || {};
    const u = String(b.username || '').trim(), pw = String(b.password || '');
    const pick = roleOptions(req.user).find(x => x.toLowerCase() === String(b.role || '').toLowerCase());
    if (u.length < 3 || pw.length < 6) return res.redirect(go('Username needs 3+ characters and password 6+ characters.'));
    if (!pick) return res.redirect(go('That role is not available.'));
    if (db.prepare('SELECT 1 FROM users WHERE username=?').get(u)) return res.redirect(go('That username already exists.'));
    makeUser(u, pw, pick); res.redirect(go('User added.'));
  });
  app.post('/users/:id/role', (req, res) => {
    const tg = target(req, res); if (!tg) return;
    if (Number(req.params.id) === req.user.id) return res.redirect(go('You cannot change your own role.'));
    const pick = roleOptions(req.user).find(x => x.toLowerCase() === String((req.body || {}).role || '').toLowerCase());
    if (!pick) return res.redirect(go('That role is not available.'));
    if (lastAdmin(req.params.id) && !isAdm(pick)) return res.redirect(go('Keep at least one active admin.'));
    db.prepare('UPDATE users SET role=? WHERE id=?').run(pick, req.params.id);
    res.redirect(go('Role updated.'));
  });
  app.post('/users/:id/access', (req, res) => {
    const tg = target(req, res); if (!tg) return;
    if (isAdm(tg.role)) return res.redirect(go('Admin accounts always have full access.'));
    const mode = String((req.body || {}).mode || 'role');
    let v = null;
    if (mode === 'full') v = 'ALL';
    else if (mode === 'custom') {
      v = [].concat((req.body || {}).perm || []).filter(x => ALLK.includes(x)).join(',');
      if (!v) return res.redirect(go('Tick at least one option for Custom access.'));
    }
    db.prepare('UPDATE users SET custom_perms=? WHERE id=?').run(v, req.params.id);
    res.redirect(go('Access saved.'));
  });
  app.post('/users/:id/password', (req, res) => {
    const tg = target(req, res); if (!tg) return;
    const pw = String((req.body || {}).password || '');
    if (pw.length < 6) return res.redirect(go('Password needs 6+ characters.'));
    const salt = crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE users SET salt=?, hash=? WHERE id=?').run(salt, hashPw(pw, salt), req.params.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
    res.redirect(go('Password changed.'));
  });
  app.post('/users/:id/toggle', (req, res) => {
    const tg = target(req, res); if (!tg) return;
    if (Number(req.params.id) === req.user.id) return res.redirect(go('You cannot disable yourself.'));
    if (lastAdmin(req.params.id)) return res.redirect(go('Keep at least one active admin.'));
    db.prepare('UPDATE users SET active=1-active WHERE id=?').run(req.params.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
    res.redirect(go('User updated.'));
  });
  app.post('/users/:id/delete', (req, res) => {
    const tg = target(req, res); if (!tg) return;
    if (Number(req.params.id) === req.user.id) return res.redirect(go('You cannot delete yourself.'));
    if (lastAdmin(req.params.id)) return res.redirect(go('Keep at least one active admin.'));
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
    db.prepare('DELETE FROM users WHERE id=?').run(req.params.id);
    res.redirect(go('User deleted.'));
  });

  // ---------------- Roles ----------------
  const permList = b => [].concat((b || {}).perm || []).filter(x => ALLK.includes(x)).join(',');
  app.get('/roles', (req, res) => {
    const roles = db.prepare('SELECT * FROM roles ORDER BY name').all().map(r => ({
      id: r.id, name: r.name, list: r.perms.split(','),
      n: db.prepare('SELECT COUNT(*) AS c FROM users WHERE lower(role)=lower(?)').get(r.name).c
    }));
    res.render('roles', { roles, perms: PERMS, msg: String(req.query.msg || '') });
  });
  app.post('/roles/add', (req, res) => {
    const name = String((req.body || {}).name || '').trim().slice(0, 30);
    if (name.length < 2) return res.redirect(goR('Role name needs 2+ characters.'));
    if (/^(admin|administrator|superadmin|super admin)$/i.test(name)) return res.redirect(goR('That name is reserved.'));
    if (db.prepare('SELECT 1 FROM roles WHERE name=?').get(name)) return res.redirect(goR('That role already exists.'));
    db.prepare('INSERT INTO roles(name,perms) VALUES(?,?)').run(name, permList(req.body));
    res.redirect(goR('Role created.'));
  });
  app.post('/roles/:id/save', (req, res) => {
    if (!db.prepare('SELECT 1 FROM roles WHERE id=?').get(req.params.id)) return res.redirect(goR('Role not found.'));
    db.prepare('UPDATE roles SET perms=? WHERE id=?').run(permList(req.body), req.params.id);
    res.redirect(goR('Access saved.'));
  });
  app.post('/roles/:id/delete', (req, res) => {
    const r = db.prepare('SELECT name FROM roles WHERE id=?').get(req.params.id);
    if (!r) return res.redirect(goR('Role not found.'));
    if (db.prepare('SELECT 1 FROM users WHERE lower(role)=lower(?)').get(r.name)) return res.redirect(goR('Users still have this role. Change their role first.'));
    db.prepare('DELETE FROM roles WHERE id=?').run(req.params.id);
    res.redirect(goR('Role deleted.'));
  });
};