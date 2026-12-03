(function () {
  try {
  if (window.__optInvCfg) return; window.__optInvCfg = true;
  if (location.pathname.replace(/\/+$/, '') !== '/invoices') return;
  function mk(tag, txt, css) { var e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (css) e.style.cssText = css; return e; }
  var st = document.createElement('style');
  st.textContent = '.icf input[type=text],.icf textarea,.icf select{width:100% !important;box-sizing:border-box;padding:8px 10px !important;margin:0 !important;border-radius:9px !important;border:1px solid rgba(124,196,255,.3) !important;background:rgba(255,255,255,.07) !important;color:#fff !important;font-size:14px !important}' +
    '.icf select option{background:#0d1a36;color:#fff}.icf input[type=color]{width:64px !important;height:34px;padding:0 !important;border:0 !important;background:none !important}' +
    '.icf label.ck{display:flex;gap:8px;align-items:center;color:#e6edf7;font-size:13.5px;margin:6px 0}.icf label.ck input{width:auto !important;margin:0 !important}' +
    '.icb{width:auto !important;margin:0 8px 6px 0 !important;padding:8px 14px !important;border-radius:10px !important;border:1px solid rgba(124,196,255,.3) !important;background:rgba(255,255,255,.07) !important;color:#d6e2f5 !important;font-weight:700 !important;font-size:13.5px !important;cursor:pointer}' +
    '.icb.on{background:linear-gradient(135deg,#16a34a,#4ade80) !important;color:#fff !important;border-color:transparent !important}' +
    '#icfBtn{width:auto !important;margin:4px 0 10px !important;padding:8px 16px !important;border-radius:99px !important;border:1px solid rgba(124,196,255,.45) !important;background:rgba(22,163,74,.2) !important;color:#cfe6ff !important;font-weight:700 !important;font-size:13px !important;cursor:pointer}';
  document.head.appendChild(st);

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

  function openCfg(S) {
    var ov = mk('div', '', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:20800;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(2,6,16,.82)');
    var bx = mk('div', '', 'width:100%;max-width:1040px;max-height:95vh;overflow:auto;border-radius:20px;padding:18px;background:linear-gradient(160deg,#0d1a36,#081226);border:1px solid rgba(124,196,255,.25);color:#e6edf7;box-sizing:border-box');
    bx.className = 'icf'; ov.appendChild(bx);
    function close() { document.removeEventListener('keydown', esc); if (ov.parentNode) ov.parentNode.removeChild(ov); document.body.style.overflow = ''; }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    bx.appendChild(mk('div', 'Customize invoice', 'font-size:21px;font-weight:800;color:#fff'));
    bx.appendChild(mk('div', 'Your logo and company details appear on every invoice, bill and statement. Check the preview, then press Save design.', 'color:#8fa3c4;font-size:13px;margin:4px 0 12px'));
    var wrap = mk('div', '', 'display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start'); bx.appendChild(wrap);
    var form = mk('div', '', 'flex:1 1 330px;min-width:290px'), pv = mk('div', '', 'flex:1.2 1 380px;min-width:300px');
    wrap.appendChild(form); wrap.appendChild(pv);
    var f = {}, logo = S.logo || '';
    function fld(label, el) { var d = mk('div', '', 'margin-bottom:9px'); d.appendChild(mk('label', label, 'display:block;font-size:12px;color:#8fa3c4;margin-bottom:3px')); d.appendChild(el); form.appendChild(d); }
    function txt(k, ph) { var i = document.createElement('input'); i.type = 'text'; i.value = S[k] || ''; if (ph) i.placeholder = ph; i.maxLength = 200; f[k] = i; i.oninput = sched; return i; }
    fld('Company name', txt('name', 'Leave empty to keep the current name'));
    fld('Tagline (optional)', txt('tagline'));
    fld('Address', txt('address'));
    fld('Phone', txt('phone'));
    fld('Email', txt('email'));
    fld('Registration / VAT number (optional)', txt('reg'));
    var ft = document.createElement('textarea'); ft.rows = 2; ft.maxLength = 300; ft.value = S.footer || ''; ft.placeholder = 'e.g. Thank you for your business.'; ft.oninput = sched; f.footer = ft; fld('Footer text', ft);
    var lrow = mk('div'), lf = document.createElement('input'); lf.type = 'file'; lf.accept = 'image/png,image/jpeg,image/webp'; lf.style.cssText = 'color:#cfe6ff;font-size:13px;max-width:100%';
    var lmsg = mk('div', logo ? 'Logo is set.' : 'No logo yet.', 'font-size:12.5px;color:#7cc4ff;margin-top:4px');
    var rm = mk('button', 'Remove logo'); rm.type = 'button'; rm.className = 'icb'; rm.style.marginTop = '6px';
    lf.onchange = function () { if (!lf.files || !lf.files[0]) return; lmsg.textContent = 'Preparing logo...'; shrink(lf.files[0], function (d) { logo = d; lmsg.textContent = 'Logo ready.'; sched(); }, function (m) { lmsg.textContent = m; }); };
    rm.onclick = function () { logo = ''; lf.value = ''; lmsg.textContent = 'Logo removed.'; sched(); };
    lrow.appendChild(lf); lrow.appendChild(lmsg); lrow.appendChild(rm); fld('Company logo (PNG, JPG or WebP)', lrow);
    var ps = document.createElement('select'); [['left', 'Left'], ['center', 'Center'], ['right', 'Right']].forEach(function (x) { var o = mk('option', x[1]); o.value = x[0]; ps.appendChild(o); }); ps.value = S.logoPos || 'left'; ps.onchange = sched; f.pos = ps; fld('Logo position', ps);
    var rg = document.createElement('input'); rg.type = 'range'; rg.min = 30; rg.max = 200; rg.step = 5; rg.value = S.logoSize || 80; rg.style.width = '100%'; rg.oninput = sched; f.size = rg; fld('Logo height', rg);
    var cl = document.createElement('input'); cl.type = 'color'; cl.value = S.color || '#16a34a'; cl.oninput = sched; f.color = cl; fld('Accent color', cl);
    function ck(k, label, val) { var l = mk('label', '', ''); l.className = 'ck'; var i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!val; i.onchange = sched; l.appendChild(i); l.appendChild(mk('span', label)); f[k] = i; form.appendChild(l); }
    ck('hide', 'Hide the company name text (when the logo already shows it)', S.hideName);
    ck('sig', 'Show signature boxes', S.showSig);
    ck('gen', 'Show the "Generated by" line at the bottom', S.showGen);

    pv.appendChild(mk('div', 'Preview', 'font-size:13px;font-weight:700;color:#9fd2ff;margin-bottom:6px'));
    var ifr = document.createElement('iframe'); ifr.setAttribute('sandbox', ''); ifr.style.cssText = 'width:100%;height:520px;border:1px solid rgba(124,196,255,.25);border-radius:12px;background:#fff';
    pv.appendChild(ifr);
    var msg = mk('div', '', 'min-height:20px;font-size:13px;color:#7cc4ff;margin-top:10px'); bx.appendChild(msg);
    var bar = mk('div', '', 'margin-top:6px');
    var sv = mk('button', 'Save design'), rs = mk('button', 'Reset to default'), cb = mk('button', 'Close');
    [sv, rs, cb].forEach(function (b) { b.type = 'button'; b.className = 'icb'; bar.appendChild(b); }); sv.className = 'icb on'; bx.appendChild(bar);

    function collect() { return { name: f.name.value, tagline: f.tagline.value, address: f.address.value, phone: f.phone.value, email: f.email.value, reg: f.reg.value, footer: f.footer.value, color: f.color.value, logo: logo, logoPos: f.pos.value, logoSize: +f.size.value, hideName: f.hide.checked, showSig: f.sig.checked, showGen: f.gen.checked }; }
    var tm = null;
    function sched() { clearTimeout(tm); tm = setTimeout(preview, 400); }
    function preview() {
      fetch('/api/invoice-settings/preview', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collect()) })
        .then(function (r) { return r.text(); }).then(function (t) {
          if (t.charAt(0) === '{') { try { msg.textContent = JSON.parse(t).msg || 'Preview failed.'; } catch (e) { msg.textContent = 'Preview failed.'; } return; }
          ifr.srcdoc = t;
        }).catch(function () { msg.textContent = 'Preview failed.'; });
    }
    sv.onclick = function () {
      msg.textContent = 'Saving...';
      fetch('/api/invoice-settings', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collect()) })
        .then(function (r) { return r.json(); }).then(function (j) { msg.textContent = j.ok ? 'Saved. All invoices now use this design.' : (j.msg || 'Could not save.'); })
        .catch(function () { msg.textContent = 'Could not save.'; });
    };
    rs.onclick = function () {
      if (!window.confirm('Go back to the default design? Your logo and details will be removed.')) return;
      fetch('/api/invoice-settings', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reset: true }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j.ok) { close(); openCfg(j.settings); } else msg.textContent = j.msg || 'Could not reset.'; })
        .catch(function () { msg.textContent = 'Could not reset.'; });
    };
    cb.onclick = close;
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    preview();
  }

  fetch('/api/invoice-settings', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) return;
    var host = document.querySelector('main.content h2, main.content h1'); if (!host || document.getElementById('icfBtn')) return;
    var b = mk('button', 'Customize invoice'); b.type = 'button'; b.id = 'icfBtn';
    b.onclick = function () { fetch('/api/invoice-settings', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (k) { if (k && k.ok) openCfg(k.settings); }); };
    host.insertAdjacentElement('afterend', b);
  }).catch(function () {});
  } catch (err) { if (window.console) console.error('invcfg.js', err); }
})();