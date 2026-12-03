(function () {
  try {
  if (window.__optInvX) return; window.__optInvX = true;
  if (location.pathname.replace(/\/+$/, '') !== '/invoices') return;
  function mk(tag, txt, css) { var e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (css) e.style.cssText = css; return e; }
  var stl = document.createElement('style');
  stl.textContent = '.ixf input[type=text],.ixf textarea,.ixf select{width:100%;box-sizing:border-box;padding:7px 9px;border-radius:9px;border:1px solid rgba(124,196,255,.3);background:rgba(255,255,255,.07);color:#fff;font-size:13.5px}' +
    '.ixf select option{background:#0d1a36;color:#fff}.ixf label.ck{display:flex;gap:8px;align-items:center;color:#e6edf7;font-size:13px;margin:4px 0}.ixf label.ck input{width:auto;margin:0}' +
    '.ixb{padding:9px 16px;border-radius:10px;border:1px solid rgba(124,196,255,.3);background:rgba(255,255,255,.07);color:#d6e2f5;font-weight:700;font-size:13.5px;cursor:pointer;margin:0 8px 6px 0}.ixb.on{background:linear-gradient(135deg,#16a34a,#4ade80);color:#fff;border-color:transparent}' +
    '.ixh{font-size:13px;font-weight:800;color:#9fd2ff;margin:14px 0 6px;border-bottom:1px solid rgba(124,196,255,.2);padding-bottom:3px}';
  document.head.appendChild(stl);
  var BN = [['logo', 'Logo'], ['company', 'Company details'], ['title', 'Invoice title, number, date'], ['billto', 'Customer (bill to)'], ['payinfo', 'Payment status'], ['table', 'Product table'], ['totals', 'Totals and discount'], ['notes', 'Notes / terms'], ['signature', 'Signature boxes'], ['footer', 'Footer'], ['x1', 'Extra text box 1'], ['x2', 'Extra text box 2'], ['x3', 'Extra text box 3']];
  var ON = [['phone', 'Customer phone'], ['email', 'Customer email'], ['address', 'Customer address / location'], ['custid', 'Customer ID'], ['warranty', 'Warranty column'], ['serial', 'Serial / MAC under each product'], ['unit', 'Unit price column'], ['discount', 'Discount lines'], ['paid', 'Paid line'], ['due', 'Due line'], ['balance', 'Customer total due']];
  function jget(u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { return r.json(); }); }
  function jpost(u, b) { return fetch(u, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function shrink(file, cb, fail) {
    var fr = new FileReader();
    fr.onerror = function () { fail('Could not read the file.'); };
    fr.onload = function () {
      var im = new Image();
      im.onerror = function () { fail('This file is not a usable image.'); };
      im.onload = function () {
        var w = Math.min(im.naturalWidth || 300, 360), h = Math.round(w * (im.naturalHeight || 100) / (im.naturalWidth || 300)), tries = 0;
        (function go() {
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          var cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, w, h);
          var d = cv.toDataURL('image/png');
          if (d.length > 65000) { cx.globalCompositeOperation = 'destination-over'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); d = cv.toDataURL('image/jpeg', 0.82); }
          if (d.length <= 65000) { cb(d); return; }
          if (++tries > 8) { fail('The logo is too detailed. Please use a simpler or smaller image.'); return; }
          w = Math.round(w * 0.8); h = Math.round(h * 0.8); go();
        })();
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function build(S, L) {
    if (S.showSig === false) L.hidden.signature = true;
    var ov = mk('div', '', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:20900;display:flex;align-items:center;justify-content:center;padding:10px;background:rgba(2,6,16,.84)');
    var bx = mk('div', '', 'width:100%;max-width:1180px;max-height:96vh;overflow:auto;border-radius:20px;padding:16px;background:linear-gradient(160deg,#0d1a36,#081226);border:1px solid rgba(124,196,255,.25);color:#e6edf7;box-sizing:border-box');
    bx.className = 'ixf'; ov.appendChild(bx);
    bx.appendChild(mk('div', 'Customize invoice', 'font-size:21px;font-weight:800;color:#fff'));
    bx.appendChild(mk('div', 'Drag the boxes in the preview to move them. Double-click any text to change it. Use the left side to show or hide things. Press Save design when it looks right.', 'color:#8fa3c4;font-size:13px;margin:4px 0 12px'));
    var wrap = mk('div', '', 'display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start'); bx.appendChild(wrap);
    var form = mk('div', '', 'flex:0 0 340px;max-width:100%;max-height:72vh;overflow:auto;padding-right:6px'), pv = mk('div', '', 'flex:1 1 520px;min-width:300px');
    wrap.appendChild(form); wrap.appendChild(pv);
    var inp = {}, tm = null, seq = 0;
    function fld(label, el) { var d = mk('div', '', 'margin-bottom:8px'); d.appendChild(mk('label', label, 'display:block;font-size:12px;color:#8fa3c4;margin-bottom:3px')); d.appendChild(el); form.appendChild(d); }
    function sec(t) { var h = mk('div', t); h.className = 'ixh'; form.appendChild(h); }
    function sched() { clearTimeout(tm); tm = setTimeout(preview, 350); }
    function txt(k, multi) { var i = document.createElement(multi ? 'textarea' : 'input'); if (multi) i.rows = 2; else i.type = 'text'; i.value = S[k] || ''; i.maxLength = 300; i.oninput = function () { S[k] = i.value; sched(); }; inp[k] = i; return i; }
    function ck(label, val, fn) { var l = mk('label'); l.className = 'ck'; var i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!val; i.onchange = function () { fn(i.checked); sched(); }; l.appendChild(i); l.appendChild(mk('span', label)); form.appendChild(l); }
    function sel(opts, val, fn) { var s = document.createElement('select'); opts.forEach(function (x) { var o = mk('option', x[1]); o.value = x[0]; s.appendChild(o); }); s.value = val; s.onchange = function () { fn(s.value); sched(); }; return s; }

    sec('Company details');
    fld('Company name', txt('name')); fld('Tagline (optional)', txt('tagline')); fld('Address', txt('address')); fld('Phone', txt('phone')); fld('Email', txt('email')); fld('Registration / VAT number (optional)', txt('reg')); fld('Footer text', txt('footer', true));
    sec('Logo');
    var lrow = mk('div'), lf = document.createElement('input'); lf.type = 'file'; lf.accept = 'image/png,image/jpeg,image/webp'; lf.style.cssText = 'color:#cfe6ff;font-size:13px;max-width:100%';
    var lmsg = mk('div', S.logo ? 'Logo is set.' : 'No logo yet.', 'font-size:12.5px;color:#7cc4ff;margin:4px 0'), rm = mk('button', 'Remove logo'); rm.type = 'button'; rm.className = 'ixb';
    lf.onchange = function () { if (!lf.files || !lf.files[0]) return; lmsg.textContent = 'Preparing logo...'; shrink(lf.files[0], function (d) { S.logo = d; lmsg.textContent = 'Logo ready.'; sched(); }, function (m) { lmsg.textContent = m; }); };
    rm.onclick = function () { S.logo = ''; lf.value = ''; lmsg.textContent = 'Logo removed.'; sched(); };
    lrow.appendChild(lf); lrow.appendChild(lmsg); lrow.appendChild(rm); fld('Company logo (PNG, JPG or WebP)', lrow);
    fld('Logo alignment', sel([['left', 'Left'], ['center', 'Center'], ['right', 'Right']], S.logoPos || 'left', function (v) { S.logoPos = v; }));
    var rg = document.createElement('input'); rg.type = 'range'; rg.min = 30; rg.max = 200; rg.step = 5; rg.value = S.logoSize || 80; rg.style.width = '100%'; rg.oninput = function () { S.logoSize = +rg.value; sched(); }; fld('Logo height', rg);
    ck('Hide the company name text (when the logo already shows it)', S.hideName, function (v) { S.hideName = v; });
    sec('Style');
    var cl = document.createElement('input'); cl.type = 'color'; cl.value = S.color || '#16a34a'; cl.oninput = function () { S.color = cl.value; sched(); }; fld('Accent color', cl);
    fld('Font', sel(['Segoe UI', 'Nirmala UI', 'Arial', 'Tahoma', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New'].map(function (x) { return [x, x]; }), L.font, function (v) { L.font = v; }));
    var fs = document.createElement('input'); fs.type = 'range'; fs.min = 10; fs.max = 18; fs.step = 1; fs.value = L.size; fs.style.width = '100%'; fs.oninput = function () { L.size = +fs.value; sched(); }; fld('Text size', fs);
    fld('Paper', sel([['A4', 'A4'], ['A5', 'A5'], ['Letter', 'Letter'], ['receipt', 'Small receipt (80 mm)']], L.paper, function (v) { L.paper = v; }));
    sec('Show or hide boxes');
    BN.forEach(function (b) {
      var on = !L.hidden[b[0]]; if (b[0] === 'signature') on = on && S.showSig !== false;
      ck(b[1], on, function (v) { L.hidden[b[0]] = !v; if (b[0] === 'signature') S.showSig = v; });
    });
    sec('Show or hide details');
    ON.forEach(function (o) { ck(o[1], L.opt[o[0]] !== false, function (v) { L.opt[o[0]] = v; }); });
    ck('"Generated by" line at the bottom', S.showGen !== false, function (v) { S.showGen = v; });

    pv.appendChild(mk('div', 'Preview (drag boxes, double-click text)', 'font-size:13px;font-weight:700;color:#9fd2ff;margin-bottom:6px'));
    var ifr = document.createElement('iframe'); ifr.setAttribute('sandbox', 'allow-scripts'); ifr.style.cssText = 'width:100%;height:72vh;border:1px solid rgba(124,196,255,.25);border-radius:12px;background:#fff';
    pv.appendChild(ifr);
    var msg = mk('div', '', 'min-height:20px;font-size:13px;color:#7cc4ff;margin:10px 0 4px'); bx.appendChild(msg);
    var bar = mk('div'), sv = mk('button', 'Save design'), rs = mk('button', 'Reset layout'), cb = mk('button', 'Close');
    [sv, rs, cb].forEach(function (b) { b.type = 'button'; b.className = 'ixb'; bar.appendChild(b); }); sv.className = 'ixb on'; bx.appendChild(bar);

    function onMsg(e) {
      if (e.source !== ifr.contentWindow) return;
      var m = e.data; if (!m || m.invx !== 1) return;
      if (m.type === 'zones') {
        var nz = m.zones, seen = {};
        Object.keys(nz).forEach(function (k) { nz[k].forEach(function (b) { seen[b] = 1; }); });
        Object.keys(L.zones).forEach(function (k) { L.zones[k].forEach(function (b) { if (!seen[b]) { (nz[k] = nz[k] || []).push(b); } }); });
        L.zones = nz; msg.textContent = 'Moved. Press Save design to keep it.';
      } else if (m.type === 'label') {
        if (m.value) L.labels[m.key] = m.value; else { delete L.labels[m.key]; sched(); }
        msg.textContent = 'Text changed. Press Save design to keep it.';
      } else if (m.type === 'setting') {
        S[m.key] = m.value; if (inp[m.key]) inp[m.key].value = m.value;
        msg.textContent = 'Text changed. Press Save design to keep it.';
      }
    }
    window.addEventListener('message', onMsg);
    function close() { window.removeEventListener('message', onMsg); if (ov.parentNode) ov.parentNode.removeChild(ov); document.body.style.overflow = ''; }
    function preview() {
      var my = ++seq;
      fetch('/api/invoice-x/preview', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: S, layout: L }) })
        .then(function (r) { return r.text(); }).then(function (t) {
          if (my !== seq) return;
          if (t.charAt(0) === '{') { try { msg.textContent = JSON.parse(t).msg || 'Preview failed.'; } catch (e) { msg.textContent = 'Preview failed.'; } return; }
          ifr.srcdoc = t;
        }).catch(function () { msg.textContent = 'Preview failed.'; });
    }
    sv.onclick = function () {
      msg.textContent = 'Saving...';
      jpost('/api/invoice-settings', S).then(function (j) { if (!j || !j.ok) throw new Error((j && j.msg) || 'Could not save company details.'); return jpost('/api/invoice-x', { layout: L }); })
        .then(function (j) { msg.textContent = (j && j.ok) ? 'Saved. Sell, Sales, SRM and Invoices now all use this design.' : ((j && j.msg) || 'Could not save.'); })
        .catch(function (e) { msg.textContent = (e && e.message) || 'Could not save.'; });
    };
    rs.onclick = function () {
      if (!window.confirm('Put every box back in its default place and remove your text changes? Company details and logo stay.')) return;
      jpost('/api/invoice-x', { reset: true }).then(function (j) { if (j && j.ok) { close(); openX(); } else msg.textContent = (j && j.msg) || 'Could not reset.'; });
    };
    cb.onclick = close;
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    preview();
  }
  function openX() {
    Promise.all([jget('/api/invoice-settings'), jget('/api/invoice-x')]).then(function (r) {
      if (!r[0] || !r[0].ok || !r[1] || !r[1].ok) return;
      build(r[0].settings, r[1].layout);
    });
  }
  var tries = 0, iv = setInterval(function () {
    var old = document.getElementById('icfBtn');
    if (old) {
      clearInterval(iv); old.style.display = 'none';
      if (document.getElementById('ixBtn')) return;
      var b = mk('button', 'Customize invoice', 'margin:4px 0 10px;padding:8px 16px;border-radius:99px;border:1px solid rgba(124,196,255,.45);background:rgba(22,163,74,.2);color:#cfe6ff;font-weight:700;font-size:13px;cursor:pointer');
      b.type = 'button'; b.id = 'ixBtn'; b.onclick = openX; old.insertAdjacentElement('afterend', b);
    } else if (++tries > 40) clearInterval(iv);
  }, 250);
  } catch (err) { if (window.console) console.error('invdesign.js', err); }
})();