const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, 'data', 'invoice-design.json');
const DEF = { name: '', tagline: '', address: '', phone: '', email: '', reg: '', footer: '', color: '#0a5cff', logo: '', logoPos: 'left', logoSize: 80, hideName: false, showSig: true, showGen: true };
let TMP = null;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function clean(b) {
  b = b || {};
  const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n);
  const yes = v => v === true || v === 'true';
  const no = v => v === false || v === 'false';
  const o = Object.assign({}, DEF);
  o.name = t(b.name, 80); o.tagline = t(b.tagline, 100); o.address = t(b.address, 200); o.phone = t(b.phone, 60);
  o.email = t(b.email, 100); o.reg = t(b.reg, 80); o.footer = t(b.footer, 300);
  o.color = /^#[0-9a-fA-F]{6}$/.test(String(b.color || '')) ? String(b.color) : DEF.color;
  o.logoPos = ['left', 'center', 'right'].indexOf(b.logoPos) >= 0 ? b.logoPos : 'left';
  const n = parseInt(b.logoSize, 10); o.logoSize = n >= 30 && n <= 200 ? n : 80;
  const lg = String(b.logo || '');
  o.logo = (lg.length <= 70000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(lg)) ? lg : '';
  o.hideName = yes(b.hideName); o.showSig = !no(b.showSig); o.showGen = !no(b.showGen);
  return o;
}
function load() {
  if (TMP) return clean(TMP);
  let s = {}; try { s = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\ufeff/, '')); } catch (e) {}
  return clean(s);
}
function companyOverrides() {
  const s = load(), o = { cfg: s };
  ['name', 'address', 'phone', 'email'].forEach(k => { if (s[k]) o[k] = s[k]; });
  return o;
}
function head(c, kind, no, at, escf, head0) {
  const s = c.cfg || load();
  let h = head0(c, kind, no, at);
  if (s.hideName && s.logo) h = h.replace('<div class="co">' + escf(c.name), () => '<div class="co">');
  let pre = '';
  if (s.logo) pre = '<div style="text-align:' + s.logoPos + ';margin-bottom:12px"><img src="' + s.logo + '" alt="" style="max-height:' + s.logoSize + 'px;max-width:300px"></div>';
  const line = [s.tagline, s.reg ? 'Reg / VAT: ' + s.reg : ''].filter(Boolean).map(escf).join('  |  ');
  const post = line ? '<div style="font-size:12px;color:#556;margin:-10px 0 16px">' + line + '</div>' : '';
  return pre + h + post;
}
function foot(c, escf, foot0) {
  const s = c.cfg || load();
  let h = '';
  if (s.footer) h += '<div class="ft" style="font-size:13px;color:#445">' + escf(s.footer).replace(/\r?\n/g, '<br>') + '</div>';
  if (s.showGen) h += s.footer ? foot0(c).replace('class="ft"', () => 'class="ft" style="margin-top:8px"') : foot0(c);
  return h;
}
function shell(title, body, shell0) {
  const s = load(), C = s.color;
  const css = '.hd{border-bottom-color:' + C + '}.co{color:' + C + '}.amt b,h4{color:' + C + '}.amt{border-color:' + C + '}.np button{background:' + C + '}.tot .g td{border-top-color:' + C + '}' + (s.showSig ? '' : '.sg{display:none}');
  return shell0(title, body).replace('</style>', () => css + '</style>');
}
module.exports = function (app) {
  const adm = req => !!(req.user && req.user.admin);
  const gate = (req, res) => { if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; } if (!adm(req)) { res.status(403).json({ ok: false, msg: 'Admins only.' }); return false; } return true; };
  app.get('/api/invoice-settings', (req, res) => { if (!gate(req, res)) return; res.json({ ok: true, settings: load() }); });
  app.post('/api/invoice-settings', (req, res) => {
    if (!gate(req, res)) return;
    try {
      if (req.body && req.body.reset) { try { fs.unlinkSync(FILE); } catch (e) {} return res.json({ ok: true, settings: load() }); }
      const s = clean(req.body);
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(s), 'utf8');
      res.json({ ok: true, settings: s });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/invoice-settings/preview', (req, res) => {
    if (!gate(req, res)) return;
    try {
      TMP = clean(req.body || {});
      let html;
      try { html = app.__invRender ? app.__invRender() : null; } finally { TMP = null; }
      if (!html) return res.json({ ok: false, msg: 'Preview is not available.' });
      res.type('html').send(html);
    } catch (e) { TMP = null; res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};
function receipt(h, escf) { /* OPT-INVCFG8 */
  if (!TMP && !fs.existsSync(FILE)) return h;
  const s = load();
  const m = /<div class="co">([^<]*)<small>/.exec(h);
  const old = m ? m[1] : '';
  const nm = s.name ? escf(s.name) : old;
  if (old && s.name && old !== nm) h = h.split(old).join(nm);
  if (s.hideName && s.logo && old) h = h.replace('<div class="co">' + nm + '<small>', () => '<div class="co"><small>');
  if (s.logo) h = h.replace('<div class="hd">', () => '<div style="text-align:' + s.logoPos + ';margin-bottom:12px"><img src="' + s.logo + '" alt="" style="max-height:' + s.logoSize + 'px;max-width:300px"></div><div class="hd">');
  const line = [s.address, s.phone ? 'Phone: ' + s.phone : '', s.email, s.tagline, s.reg ? 'Reg / VAT: ' + s.reg : ''].filter(Boolean).map(escf).join('  |  ');
  if (line) h = h.replace('<div class="bx">', () => '<div style="font-size:12px;color:#556;margin:-6px 0 14px">' + line + '</div><div class="bx">');
  const fh = s.footer ? escf(s.footer).replace(/\r?\n/g, '<br>') : '';
  if (fh || !s.showGen) h = h.replace(/<div class="ft">[\s\S]*?<\/div>/, mt => { const f = fh ? '<div class="ft" style="font-size:13px;color:#445">' + fh + '</div>' : ''; return s.showGen ? f + mt : f; });
  const C = s.color;
  const css = '.hd{border-bottom-color:' + C + '}.co{color:' + C + '}.amt b,h4{color:' + C + '}.amt{border-color:' + C + '}.np button{background:' + C + '}' + (s.showSig ? '' : '.sg{display:none}');
  return h.replace('</style>', () => css + '</style>');
}
Object.assign(module.exports, { head, foot, shell, companyOverrides, load, clean, FILE, setTmp: v => { TMP = v; }, receipt });