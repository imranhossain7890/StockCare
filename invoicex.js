const fs = require('fs'), path = require('path');
const db = require('./db');
const IC = require('./invoicecfg');
const FILE = path.join(__dirname, 'data', 'invoice-layout.json');
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tk = n => 'Tk ' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const p2 = n => String(n).padStart(2, '0');
function nowStr() { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
const cid6 = n => 'C-' + String(n).padStart(6, '0');

const BLOCKS = ['logo', 'company', 'title', 'billto', 'payinfo', 'table', 'totals', 'notes', 'signature', 'footer', 'x1', 'x2', 'x3'];
const NAME = { logo: 'Logo', company: 'Company', title: 'Title', billto: 'Customer', payinfo: 'Payment', table: 'Products', totals: 'Totals', notes: 'Notes', signature: 'Signature', footer: 'Footer', x1: 'Text 1', x2: 'Text 2', x3: 'Text 3' };
const ZONES = ['hl', 'hc', 'hr', 'bl', 'br', 'main', 'fl', 'fr', 'ft'];
const ZN = { hl: 'Top left', hc: 'Top center', hr: 'Top right', bl: 'Middle left', br: 'Middle right', main: 'Full width', fl: 'Bottom left', fr: 'Bottom right', ft: 'Footer' };
const DEFZ = { hl: ['logo', 'company'], hc: ['x1'], hr: ['title'], bl: ['billto'], br: ['payinfo'], main: ['table', 'totals'], fl: ['notes', 'x2'], fr: ['signature'], ft: ['footer', 'x3'] };
const OPTK = ['phone', 'email', 'address', 'custid', 'warranty', 'serial', 'unit', 'discount', 'paid', 'due', 'balance'];
const PAPERS = ['A4', 'A5', 'Letter', 'receipt'];
const FONTS = ['Segoe UI', 'Nirmala UI', 'Arial', 'Tahoma', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New'];
const PAPER = { A4: { pg: 'A4', w: '800px' }, A5: { pg: 'A5', w: '560px' }, Letter: { pg: 'Letter', w: '816px' }, receipt: { pg: '80mm auto', w: '302px' } };
const T = { title: 'INVOICE', invno: 'Invoice No', date: 'Date', billto: 'Bill to', status: 'Status', pay: 'Payment', th_no: '#', th_item: 'Product', th_warranty: 'Warranty', th_qty: 'Qty', th_unit: 'Unit price', th_amt: 'Amount', serial: 'Serial / MAC', subtotal: 'Subtotal', discount: 'Discount', total: 'Total', paid: 'Paid', due: 'Due', balance: 'Total due of this customer', sig1: 'Customer signature', sig2: 'For', notes_title: 'Notes', notes: '', x1: '', x2: '', x3: '' };
const DEFHID = { x1: true, x2: true, x3: true };

function clean(b) {
  b = b || {};
  const o = { paper: 'A4', font: 'Segoe UI', size: 13, zones: {}, hidden: {}, labels: {}, opt: {} };
  o.paper = PAPERS.indexOf(b.paper) >= 0 ? b.paper : 'A4';
  o.font = FONTS.indexOf(b.font) >= 0 ? b.font : 'Segoe UI';
  const sz = parseInt(b.size, 10); o.size = sz >= 10 && sz <= 18 ? sz : 13;
  const seen = {};
  ZONES.forEach(k => {
    o.zones[k] = [];
    const arr = b.zones && Array.isArray(b.zones[k]) ? b.zones[k] : [];
    arr.forEach(id => { if (BLOCKS.indexOf(id) >= 0 && !seen[id]) { seen[id] = 1; o.zones[k].push(id); } });
  });
  BLOCKS.forEach(id => {
    if (seen[id]) return;
    const dz = ZONES.filter(k => DEFZ[k].indexOf(id) >= 0)[0] || 'main';
    o.zones[dz].push(id);
  });
  const hid = b.hidden && typeof b.hidden === 'object' ? b.hidden : DEFHID;
  BLOCKS.forEach(id => { o.hidden[id] = hid[id] === true || hid[id] === 'true'; });
  if (b.labels && typeof b.labels === 'object') {
    Object.keys(b.labels).slice(0, 60).forEach(k => {
      if (!/^[a-z0-9_]{1,24}$/.test(k)) return;
      const v = String(b.labels[k] == null ? '' : b.labels[k]).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, 400);
      if (v.trim()) o.labels[k] = v;
    });
  }
  OPTK.forEach(k => { const v = b.opt && b.opt[k]; o.opt[k] = (v === undefined || v === null) ? true : !(v === false || v === 'false'); });
  return o;
}
function loadLayout() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\ufeff/, '')); } catch (e) {}
  return clean(s);
}
function brand(S) {
  const s = Object.assign({}, S);
  let c = {};
  try { c = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'company.json'), 'utf8').replace(/^\ufeff/, '')); } catch (e) {}
  if (!s.name) s.name = c.name || 'Company';
  if (!s.address && c.address) s.address = c.address;
  if (!s.phone && c.phone) s.phone = c.phone;
  if (!s.email && c.email) s.email = c.email;
  return s;
}

function saleData(no) {
  const rows = db.prepare("SELECT i.id, i.product_id, p.name AS pname, COALESCE(p.model,'') AS model, COALESCE(i.sold_price,0) AS price, i.list_price AS lp, COALESCE(i.sold_time,i.sold_at,'') AS at, COALESCE(i.customer,'') AS customer, i.customer_id, COALESCE(i.warranty_months,0) AS wm FROM items i JOIN products p ON p.id=i.product_id WHERE i.status='sold' AND i.invoice_no=? ORDER BY i.id").all(no);
  if (!rows.length) return null;
  const inv = db.prepare('SELECT customer, phone, created_at FROM invoices WHERE invoice_no=?').get(no) || {};
  let cid = 0;
  rows.forEach(r => { if (!cid && r.customer_id) cid = r.customer_id; });
  if (!cid) { const x = db.prepare("SELECT customer_id FROM customer_dues WHERE invoice_no=? AND invoice_no<>'' LIMIT 1").get(no); if (x) cid = x.customer_id; }
  const CS = 'SELECT id,name,phone,email,company,address FROM customers ';
  let cu = cid ? db.prepare(CS + 'WHERE id=?').get(cid) : null;
  if (!cu) { const nm = inv.customer || rows[0].customer; if (nm) cu = db.prepare(CS + 'WHERE name=? COLLATE NOCASE ORDER BY id LIMIT 1').get(nm) || null; }
  const cust = cu ? { id: cu.id, name: cu.name, phone: cu.phone || inv.phone || '', email: cu.email || '', address: cu.address || '', company: cu.company || '' }
    : { id: 0, name: inv.customer || rows[0].customer || 'Walk-in customer', phone: inv.phone || '', email: '', address: '', company: '' };
  const ids = rows.map(r => r.id), cm = {};
  try { db.prepare('SELECT item_id, label FROM codes WHERE item_id IN (' + ids.map(() => '?').join(',') + ')').all(...ids).forEach(c => { (cm[c.item_id] = cm[c.item_id] || []).push(c.label); }); } catch (e) {}
  const g = {}, groups = []; let subtotal = 0, total = 0;
  rows.forEach(r => {
    const lp = (r.lp != null && Number(r.lp) >= r.price) ? Number(r.lp) : r.price;
    subtotal += lp; total += r.price;
    const k = r.product_id + '|' + lp + '|' + r.wm;
    if (!g[k]) { g[k] = { name: (r.pname + ' ' + r.model).trim(), qty: 0, unit: lp, wm: r.wm, codes: [] }; groups.push(g[k]); }
    g[k].qty++;
    const cs = cm[r.id]; if (cs && cs.length) g[k].codes.push(cs.join(' / '));
  });
  subtotal = money(subtotal); total = money(total);
  let sale = 0, pay = 0;
  db.prepare('SELECT kind, COALESCE(SUM(amount),0) AS s FROM customer_dues WHERE invoice_no=? GROUP BY kind').all(no).forEach(x => { if (x.kind === 'payment') pay += x.s; else sale += x.s; });
  const due = sale > 0 ? money(Math.max(0, sale - pay)) : 0, paid = money(total - due);
  const status = due > 0.004 ? (paid > 0.004 ? 'PARTIAL' : 'DUE') : 'PAID';
  const bal = cust.id ? money(db.prepare("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE amount END),0) AS b FROM customer_dues WHERE customer_id=?").get(cust.id).b) : 0;
  return { no, at: String(rows[0].at || inv.created_at || '').slice(0, 16), cust, groups, subtotal, disc: money(subtotal - total), total, paid, due, status, credit: sale > 0, bal };
}
function sample() {
  return { no: 'RO-SAMPLE-0001', at: nowStr(), cust: { id: 12, name: 'Sample Customer', phone: '01700000000', email: 'sample@mail.com', address: 'House 1, Road 2, Dhaka', company: '' },
    groups: [{ name: 'DBC X PON 1G', qty: 3, unit: 700, wm: 12, codes: ['8A2D8E6BBE4A', '8A2D8E6BC048', '8A2D8E6BB730'] }, { name: 'Router AC1200', qty: 1, unit: 2500, wm: 6, codes: ['SN-100234 / 4C:5E:0C:11:22:33'] }],
    subtotal: 4600, disc: 460, total: 4140, paid: 2000, due: 2140, status: 'PARTIAL', credit: true, bal: 2140 };
}

function css(S, L, ed) {
  const C = S.color || '#0a5cff', P = PAPER[L.paper] || PAPER.A4;
  let s = 'body{margin:0;background:#eef1f6;font-family:"' + L.font + '","Nirmala UI",Arial,sans-serif;font-size:' + L.size + 'px;color:#111}' +
    '.paper{max-width:' + P.w + ';margin:20px auto;background:#fff;padding:32px 38px;border-radius:6px;box-shadow:0 6px 30px rgba(0,0,0,.12);box-sizing:border-box}' +
    '.row{display:flex;gap:20px;justify-content:space-between;align-items:flex-start;margin-bottom:16px}.row>.zone{flex:1;min-width:0}' +
    '.z-c{text-align:center}.z-r{text-align:right}' +
    '.hdr{border-bottom:3px solid ' + C + ';padding-bottom:12px}' +
    '.blk{margin-bottom:8px}.blk:last-child{margin-bottom:0}' +
    '.cn{font-size:1.9em;font-weight:800;color:' + C + ';line-height:1.1}.tg{color:#667;font-size:.9em}.ln{color:#445;font-size:.92em;margin-top:1px;white-space:pre-line}' +
    '.tt{font-size:1.7em;font-weight:800;color:#111}' +
    '.lb{font-size:.78em;text-transform:uppercase;letter-spacing:1px;color:#778;margin-bottom:3px}.vl{font-size:1.15em;font-weight:700}' +
    '.st{display:inline-block;padding:3px 12px;border-radius:99px;font-weight:800;font-size:.85em}.st.p{background:#d1fae5;color:#047857}.st.d{background:#fee2e2;color:#b91c1c}' +
    'table{width:100%;border-collapse:collapse}.it th{background:' + C + ';color:#fff;text-align:left;padding:8px 9px;font-size:.82em;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.it td{padding:8px 9px;border-bottom:1px solid #e3e7ee;vertical-align:top;text-align:left}.it th.r,.it td.r,.tot td.r{text-align:right}' +
    '.sn{font-family:Consolas,monospace;font-size:.82em;color:#445;margin-top:3px;word-break:break-all}' +
    '.tot{margin-left:auto;width:min(340px,100%);margin-top:10px}.tot td{padding:4px 9px}.tot .g td{border-top:2px solid ' + C + ';font-weight:800;font-size:1.1em}.tot .dd td{color:#b91c1c;font-weight:700}' +
    '.sg{display:flex;justify-content:space-between;gap:30px;margin-top:46px}.sg div{flex:1;border-top:1px solid #333;padding-top:5px;text-align:center;color:#445}' +
    '.nt{white-space:pre-line;color:#334}.ft{text-align:center;color:#556;white-space:pre-line}.gen{text-align:center;color:#99a;font-size:.8em;margin-top:6px}' +
    '.ph{border:1px dashed #bbb;color:#999;padding:8px;font-size:.85em;text-align:center}' +
    '.bar{text-align:center;margin:14px}.bar button,.bar a.b{display:inline-block;padding:10px 18px;margin:4px;border:0;border-radius:8px;background:' + C + ';color:#fff;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none}.bar a.w{background:#16a34a}.bar a.g{background:#64748b}' +
    '.rc .paper{padding:12px}.rc .row{flex-direction:column;gap:6px}.rc .z-r,.rc .z-c{text-align:left}.rc .tot{width:100%}' +
    '@page{size:' + P.pg + ';margin:10mm}@media print{body{background:#fff}.paper{box-shadow:none;margin:0;max-width:none;border-radius:0}.bar{display:none}}';
  if (ed) s += '.ed .zone{min-height:34px;outline:1px dashed #9db7e8;padding:4px;border-radius:6px}.ed .zone:empty::before{content:attr(data-zn);color:#9db7e8;font-size:.8em}.ed .zone.ov{background:#eaf2ff;outline-color:' + C + '}' +
    '.ed .blk{position:relative;cursor:grab;border-radius:6px;padding:2px}.ed .blk:hover{background:#f3f7ff}.ed .blk.dg{opacity:.4}' +
    '.ed .hd{position:absolute;top:-9px;right:4px;font-size:10px;font-style:normal;background:' + C + ';color:#fff;padding:0 6px;border-radius:6px;display:none;text-transform:none;letter-spacing:0}.ed .blk:hover>.hd{display:block}' +
    '.ed [data-t]:hover,.ed [data-s]:hover{background:#fff7c2;cursor:text}.ed [contenteditable=true]{outline:2px solid ' + C + ';background:#fff;cursor:text}.ed [data-t]:empty::before{content:"Double-click to type";color:#aaa}';
  return s;
}

function editScript() {
  var P = window.parent, drag = null;
  function post(m) { m.invx = 1; try { P.postMessage(m, '*'); } catch (e) {} }
  function zonesNow() {
    var zones = {};
    [].forEach.call(document.querySelectorAll('.zone[data-z]'), function (z) {
      zones[z.getAttribute('data-z')] = [].filter.call(z.children, function (k) { return k.classList.contains('blk'); }).map(function (b) { return b.getAttribute('data-b'); });
    });
    post({ type: 'zones', zones: zones });
  }
  [].forEach.call(document.querySelectorAll('.blk[data-b]'), function (b) {
    b.addEventListener('dragstart', function (e) { drag = b; b.classList.add('dg'); try { e.dataTransfer.setData('text/plain', b.getAttribute('data-b')); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
    b.addEventListener('dragend', function () { b.classList.remove('dg'); drag = null; [].forEach.call(document.querySelectorAll('.zone'), function (z) { z.classList.remove('ov'); }); });
  });
  [].forEach.call(document.querySelectorAll('.zone[data-z]'), function (z) {
    z.addEventListener('dragover', function (e) { if (!drag) return; e.preventDefault(); z.classList.add('ov'); });
    z.addEventListener('dragleave', function (e) { if (e.target === z) z.classList.remove('ov'); });
    z.addEventListener('drop', function (e) {
      if (!drag) return; e.preventDefault(); z.classList.remove('ov');
      var kids = [].filter.call(z.children, function (k) { return k.classList.contains('blk') && k !== drag; }), after = null;
      for (var i = 0; i < kids.length; i++) { var r = kids[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { after = kids[i]; break; } }
      if (after) z.insertBefore(drag, after); else z.appendChild(drag);
      zonesNow();
    });
  });
  document.addEventListener('dblclick', function (e) {
    var el = e.target.closest ? e.target.closest('[data-t],[data-s]') : null; if (!el || el.getAttribute('contenteditable') === 'true') return;
    var isS = el.hasAttribute('data-s'), key = el.getAttribute(isS ? 'data-s' : 'data-t'), ml = el.hasAttribute('data-ml'), blk = el.closest('.blk');
    el.setAttribute('contenteditable', 'true'); if (blk) blk.setAttribute('draggable', 'false'); el.focus();
    function done() {
      el.removeEventListener('blur', done); el.removeAttribute('contenteditable'); if (blk) blk.setAttribute('draggable', 'true');
      post({ type: isS ? 'setting' : 'label', key: key, value: (ml ? el.innerText : el.textContent).replace(/\s+$/, '') });
    }
    el.addEventListener('blur', done);
    el.addEventListener('keydown', function (k) { if (k.key === 'Escape' || (k.key === 'Enter' && !k.shiftKey && !ml)) { k.preventDefault(); el.blur(); } });
    try { var rg = document.createRange(); rg.selectNodeContents(el); var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(rg); } catch (x) {}
  });
}

function waLink(d, S) {
  const ln = ['Invoice ' + d.no + ' - ' + S.name, 'Date: ' + d.at, 'Customer: ' + d.cust.name];
  d.groups.forEach((g, i) => ln.push((i + 1) + '. ' + g.name + ' x' + g.qty + ' = ' + money(g.unit * g.qty)));
  if (d.disc > 0.004) ln.push('Discount: ' + money(d.disc));
  ln.push('Total: ' + money(d.total), 'Paid: ' + money(d.paid), 'Due: ' + money(d.due));
  if (S.footer) ln.push(S.footer);
  let n = String(d.cust.phone || '').replace(/\D/g, ''); if (n.length === 11 && n[0] === '0') n = '88' + n;
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(ln.join('\n'));
}

function render(d, S, L, o) {
  o = o || {};
  const ed = !!o.edit;
  const lab = k => (L.labels[k] != null && L.labels[k] !== '') ? L.labels[k] : T[k];
  const t = (k, ml) => '<span' + (ed ? ' data-t="' + k + '"' + (ml ? ' data-ml="1"' : '') : '') + '>' + esc(lab(k)) + '</span>';
  const st = (k, v, ml) => '<span' + (ed ? ' data-s="' + k + '"' + (ml ? ' data-ml="1"' : '') : '') + '>' + esc(v) + '</span>';
  const B = {};
  B.logo = () => S.logo ? '<div style="text-align:' + S.logoPos + '"><img src="' + S.logo + '" alt="" style="max-height:' + S.logoSize + 'px;max-width:100%"></div>' : (ed ? '<div class="ph">Logo: add it in Company details</div>' : '');
  B.company = () => {
    let h = '';
    if (!(S.hideName && S.logo)) h += '<div class="cn">' + st('name', S.name) + '</div>';
    if (S.tagline) h += '<div class="tg">' + st('tagline', S.tagline) + '</div>';
    if (S.address) h += '<div class="ln">' + st('address', S.address) + '</div>';
    if (S.phone) h += '<div class="ln">Phone: ' + st('phone', S.phone) + '</div>';
    if (S.email) h += '<div class="ln">' + st('email', S.email) + '</div>';
    if (S.reg) h += '<div class="ln">Reg / VAT: ' + st('reg', S.reg) + '</div>';
    return h;
  };
  B.title = () => '<div class="tt">' + t('title') + '</div><div class="ln">' + t('invno') + ': <b>' + esc(d.no) + '</b></div><div class="ln">' + t('date') + ': <b>' + esc(d.at) + '</b></div>';
  B.billto = () => {
    const c = d.cust, op = L.opt;
    let h = '<div class="lb">' + t('billto') + '</div><div class="vl">' + esc(c.name) + '</div>';
    if (c.company) h += '<div class="ln">' + esc(c.company) + '</div>';
    if (op.phone && c.phone) h += '<div class="ln">' + esc(c.phone) + '</div>';
    if (op.email && c.email) h += '<div class="ln">' + esc(c.email) + '</div>';
    if (op.address && c.address) h += '<div class="ln">' + esc(c.address) + '</div>';
    if (op.custid && c.id) h += '<div class="ln">Customer ID: ' + cid6(c.id) + '</div>';
    return h;
  };
  B.payinfo = () => '<div class="lb">' + t('status') + '</div><span class="st ' + (d.status === 'PAID' ? 'p' : 'd') + '">' + d.status + '</span><div class="ln" style="margin-top:6px">' + t('pay') + ': <b>' + (d.credit ? 'Credit' : 'Cash') + '</b></div>';
  B.table = () => {
    const op = L.opt;
    let h = '<table class="it"><thead><tr><th>' + t('th_no') + '</th><th>' + t('th_item') + '</th>' + (op.warranty ? '<th>' + t('th_warranty') + '</th>' : '') + '<th class="r">' + t('th_qty') + '</th>' + (op.unit ? '<th class="r">' + t('th_unit') + '</th>' : '') + '<th class="r">' + t('th_amt') + '</th></tr></thead><tbody>';
    d.groups.forEach((g, i) => {
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(g.name);
      if (op.serial && g.codes.length) h += '<div class="sn">' + (i === 0 ? t('serial') : esc(lab('serial'))) + ': ' + esc(g.codes.join(', ')) + '</div>';
      h += '</td>' + (op.warranty ? '<td>' + (g.wm ? g.wm + ' month(s)' : '-') + '</td>' : '') + '<td class="r">' + g.qty + '</td>' + (op.unit ? '<td class="r">' + tk(g.unit) + '</td>' : '') + '<td class="r">' + tk(g.unit * g.qty) + '</td></tr>';
    });
    return h + '</tbody></table>';
  };
  B.totals = () => {
    const op = L.opt, row = (k, v, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + t(k) + '</td><td class="r">' + tk(v) + '</td></tr>';
    let h = '<table class="tot">';
    if (op.discount && d.disc > 0.004) {
      h += row('subtotal', d.subtotal);
      h += '<tr><td>' + t('discount') + (d.subtotal > 0 ? ' (' + (d.disc / d.subtotal * 100).toFixed(1).replace(/\.0$/, '') + '%)' : '') + '</td><td class="r">- ' + tk(d.disc) + '</td></tr>';
    }
    h += row('total', d.total, 'g');
    if (op.paid) h += row('paid', d.paid);
    if (op.due) h += row('due', d.due, d.due > 0.004 ? 'dd' : '');
    if (op.balance && d.cust.id && d.bal > 0.004) h += row('balance', d.bal);
    return h + '</table>';
  };
  B.signature = () => '<div class="sg"><div>' + t('sig1') + '</div><div>' + t('sig2') + ' ' + esc(S.name) + '</div></div>';
  B.footer = () => {
    let h = '';
    if (S.footer) h += '<div class="ft">' + st('footer', S.footer, true) + '</div>'; else if (ed) h += '<div class="ph">Footer text: add it in Company details</div>';
    if (S.showGen) h += '<div class="gen">Generated by ' + esc(S.name) + '. This document can be re-printed at any time.</div>';
    return h;
  };
  const free = k => () => { const n = lab(k); if (!n && !ed) return ''; return '<div class="nt">' + t(k, true) + '</div>'; };
  B.notes = () => { const n = lab('notes'); if (!n && !ed) return ''; return '<div class="lb">' + t('notes_title') + '</div><div class="nt">' + t('notes', true) + '</div>'; };
  B.x1 = free('x1'); B.x2 = free('x2'); B.x3 = free('x3');

  const zone = zk => {
    let h = '';
    L.zones[zk].forEach(id => {
      if (L.hidden[id]) return;
      const inner = B[id](); if (!inner && !ed) return;
      h += '<div class="blk" data-b="' + id + '"' + (ed ? ' draggable="true"' : '') + '>' + (ed ? '<i class="hd">' + NAME[id] + '</i>' : '') + inner + '</div>';
    });
    return h;
  };
  const zs = {}; ZONES.forEach(k => { zs[k] = zone(k); });
  const zd = (k, c) => (ed || zs[k]) ? '<div class="zone ' + c + '" data-z="' + k + '" data-zn="' + ZN[k] + '">' + zs[k] + '</div>' : '';
  let body = '';
  const h1 = zd('hl', 'z-l') + zd('hc', 'z-c') + zd('hr', 'z-r'); if (h1) body += '<div class="row hdr">' + h1 + '</div>';
  const h2 = zd('bl', 'z-l') + zd('br', 'z-r'); if (h2) body += '<div class="row">' + h2 + '</div>';
  body += zd('main', 'z-m');
  const h3 = zd('fl', 'z-l') + zd('fr', 'z-r'); if (h3) body += '<div class="row">' + h3 + '</div>';
  body += zd('ft', 'z-f');
  let bar = '';
  if (!ed && !o.download) {
    bar = '<div class="bar"><button type="button" onclick="window.print()">Print / Save as PDF</button><a class="b" href="/sell/invoice/' + encodeURIComponent(d.no) + '/download">Download invoice file</a><a class="b w" target="_blank" rel="noopener" href="' + esc(waLink(d, S)) + '">Send by WhatsApp</a>' + (o.from === 'inv' ? '<a class="b g" href="/invoices">Back to Invoices</a>' : '<a class="b g" href="/sell">Back to Sell</a>') + '</div>';
  }
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(ed ? 'Preview' : 'Invoice ' + d.no) + '</title><style>' + css(S, L, ed) + '</style></head><body class="' + (ed ? 'ed ' : '') + (L.paper === 'receipt' ? 'rc' : '') + '">' + bar + '<div class="paper">' + body + '</div>' + (ed ? '<script>(' + editScript.toString() + ')()</' + 'script>' : '') + '</body></html>';
}

module.exports = function (app) {
  app.__saleInv = function (no, o) {
    const d = saleData(no); if (!d) return null;
    return render(d, brand(IC.load()), loadLayout(), o || {});
  };
  const gate = (req, res) => {
    if (!req.user) { res.status(401).json({ ok: false, msg: 'Please sign in.' }); return false; }
    if (!req.user.admin) { res.status(403).json({ ok: false, msg: 'Admins only.' }); return false; }
    return true;
  };
  app.get('/api/invoice-x', (req, res) => { if (!gate(req, res)) return; res.json({ ok: true, layout: loadLayout() }); });
  app.post('/api/invoice-x', (req, res) => {
    if (!gate(req, res)) return;
    try {
      if (req.body && req.body.reset) { try { fs.unlinkSync(FILE); } catch (e) {} return res.json({ ok: true, layout: loadLayout() }); }
      const L = clean(req.body && req.body.layout);
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(L), 'utf8');
      res.json({ ok: true, layout: L });
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
  app.post('/api/invoice-x/preview', (req, res) => {
    if (!gate(req, res)) return;
    try {
      const b = req.body || {};
      res.type('html').send(render(sample(), brand(IC.clean(b.settings || {})), clean(b.layout), { edit: true }));
    } catch (e) { res.json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};
Object.assign(module.exports, { render, sample, saleData, clean, brand });