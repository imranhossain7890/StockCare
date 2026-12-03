(function () {
  const S = { scanners: [], entries: {}, last: '', lastT: 0, onScan: null };
  const ROLE = { stockin: 'Stock In', sell: 'Sell', check: 'Check' };
  let cam = null;

  S.toast = function (m, k) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (k || ''); t.textContent = m;
    box.appendChild(t); setTimeout(() => t.remove(), 3500);
  };

  function beep() {
    if (localStorage.getItem('optima.beep') === 'off') return;
    try {
      const c = new (window.AudioContext || window.webkitAudioContext)();
      const o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 900; o.start();
      setTimeout(() => { o.stop(); c.close(); }, 120);
    } catch (e) {}
  }

  S.logScan = function (code, source, sc) {
    try {
      fetch('/api/scanlog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code, source: source === 'camera' ? 'camera' : 'scanner', scanner: sc ? sc.name : '', page: window.OPTIMA_PAGE || '' }) }).catch(function () {});
    } catch (e) {}
  }; /* OPT-SCANLOG */
  S.emit = function (raw, source, pid) {
    raw = String(raw || '').trim();
    if (!raw) return;
    let sc = pid ? S.scanners.find(x => x.id === pid) : null;
    if (!sc && source === 'scanner') { const ps = document.getElementById('scSel'); if (ps && ps.value) sc = S.scanners.find(x => x.id === Number(ps.value)) || null; }
    if (!sc) {
      let best = null;
      S.scanners.forEach(x => {
        if (x.enabled && x.prefix && raw.toUpperCase().indexOf(x.prefix.toUpperCase()) === 0 && (!best || x.prefix.length > best.prefix.length)) best = x;
      });
      sc = best;
    }
    let code = raw;
    if (sc) {
      if (sc.prefix && code.toUpperCase().indexOf(sc.prefix.toUpperCase()) === 0) code = code.slice(sc.prefix.length);
      if (sc.suffix && code.toUpperCase().slice(-sc.suffix.length) === sc.suffix.toUpperCase()) code = code.slice(0, code.length - sc.suffix.length);
    }
    code = code.trim();
    if (!code) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9:._-]{3,39}$/.test(code) || /^(https?|ftp|www|mailto|tel|sms|smsto|geo|wifi|begin|market|intent)[:.]/i.test(code) || /\.(com|net|org|io|co|bd|info|me|app|xyz|gov|edu|ly|tv|link|site|online|shop|store)$/i.test(code)) { /* OPT-NO-URL */ if (code !== S.lastBad || Date.now() - (S.lastBadT || 0) > 3000) { S.toast('Ignored: not a MAC / serial / ID', 'bad'); } S.lastBad = code; S.lastBadT = Date.now(); return; } /* OPT-CODE-RULE */
    if (sc && !sc.enabled) { S.toast(sc.name + ' is disabled', 'bad'); return; }
    const page = window.OPTIMA_PAGE;
    if (sc && sc.role !== 'any' && ROLE[page] && sc.role !== page) { S.toast(sc.name + ' is set for "' + ROLE[sc.role] + '" only', 'bad'); return; }
    const now = Date.now();
    if (source === 'camera' && code === S.last && now - S.lastT < 5000) return;
    S.last = code; S.lastT = now;
    if (source === 'camera') { S.stopCamera(); } /* AUTO-CAMERA-OFF */
    beep();
    if (sc) fetch('/api/scanners/' + sc.id + '/ping', { method: 'POST' }).catch(() => {});
    try { S.note(code, source, sc); } catch (e) {} /* OPT-SCAN-NOTE */
    try { S.logScan(code, source, sc); } catch (e) {} /* OPT-SCANLOG-CALL */
    if (S.onScan) S.onScan(code, source, sc);
  };

  // ---- Camera ----
  S.startCamera = async function () {
    const st = document.getElementById('camSt');
    if (!window.isSecureContext) { st.textContent = 'Camera needs the secure address. Open the https:// address (port 4016) from the Scanner page.'; return; }
    if (typeof Html5Qrcode === 'undefined') { st.textContent = 'Camera library not loaded.'; return; }
    try {
      await S.stopCamera(true);
      const F = Html5QrcodeSupportedFormats;
      cam = new Html5Qrcode('reader', {
        formatsToSupport: [F.QR_CODE, F.CODE_128, F.CODE_39, F.CODE_93, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.ITF, F.CODABAR],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true }
      });
      const id = document.getElementById('camSel').value;
      await cam.start(id || { facingMode: 'environment' },
        { fps: 15, qrbox: (w, h) => { const ww = Math.floor(w * 0.95); return { width: ww, height: Math.floor(Math.min(h * 0.85, ww * 0.75)) }; } },
        txt => S.emit(txt, 'camera'), () => {});
      st.textContent = 'Camera on. Hold 15-25 cm away, keep steady, tap the picture to focus.'; try { S.tune(); } catch (e) {} /* OPT-CAM-TUNE */
      fillCams();
    } catch (e) {
      st.textContent = 'Camera error: ' + (e && e.message ? e.message : e) + ' (allow camera permission in the browser)';
      cam = null;
    }
  };
  async function fillCams() {
    const sel = document.getElementById('camSel');
    if (!sel || sel.options.length > 1) return;
    try {
      const list = await Html5Qrcode.getCameras();
      list.forEach((c, i) => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.label || ('Camera ' + (i + 1)); sel.appendChild(o); });
      const saved = localStorage.getItem('optima.cam');
      if (saved && list.some(c => c.id === saved)) sel.value = saved;
    } catch (e) {}
  }
  S.tune = async function () {
    const v = document.querySelector('#reader video');
    const tr = v && v.srcObject && v.srcObject.getVideoTracks && v.srcObject.getVideoTracks()[0];
    if (!tr) return;
    const caps = (tr.getCapabilities && tr.getCapabilities()) || {};
    try { await tr.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 } }); } catch (e) {}
    const fm = caps.focusMode || [];
    const setFocus = async m => { try { await tr.applyConstraints({ advanced: [{ focusMode: m }] }); } catch (e) {} };
    if (fm.indexOf('continuous') >= 0) await setFocus('continuous');
    let tools = document.getElementById('camTools');
    if (!tools) { tools = document.createElement('div'); tools.id = 'camTools'; tools.className = 'camrow'; const st = document.getElementById('camSt'); if (st && st.parentNode) st.parentNode.insertBefore(tools, st); }
    tools.innerHTML = '';
    if (caps.torch) {
      let on = false;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gray'; b.textContent = 'Light';
      b.onclick = async () => { on = !on; try { await tr.applyConstraints({ advanced: [{ torch: on }] }); b.textContent = on ? 'Light off' : 'Light'; } catch (e) { on = !on; } };
      tools.appendChild(b);
    }
    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
      const lb = document.createElement('span'); lb.textContent = 'Zoom'; lb.className = 'hint';
      const z = document.createElement('input'); z.type = 'range'; z.min = caps.zoom.min; z.max = caps.zoom.max; z.step = caps.zoom.step || 0.1; z.value = caps.zoom.min; z.style.flex = '1';
      z.oninput = async () => { try { await tr.applyConstraints({ advanced: [{ zoom: Number(z.value) }] }); } catch (e) {} };
      tools.appendChild(lb); tools.appendChild(z);
    }
    if (v && fm.indexOf('single-shot') >= 0) {
      v.onclick = async () => { await setFocus('single-shot'); if (fm.indexOf('continuous') >= 0) setTimeout(() => setFocus('continuous'), 1500); };
    }
  };
  S.stopCamera = async function (quiet) {
    if (cam) { try { await cam.stop(); cam.clear(); } catch (e) {} cam = null; }
    const st = document.getElementById('camSt');
    if (st && !quiet) st.textContent = 'Camera off.'; var ct = document.getElementById('camTools'); if (ct) ct.innerHTML = '';
  };
  S.mount = function (el) {
    el.innerHTML = '<div class="camrow"><select id="camSel"><option value="">Auto (back camera)</option></select>' +
      '<button type="button" id="camOn">Start camera</button><button type="button" class="gray" id="camOff">Stop</button></div>' +
      '<div id="reader"></div><div id="camSt" class="hint"></div>';
    document.getElementById('camOn').onclick = S.startCamera;
    document.getElementById('camOff').onclick = () => S.stopCamera();
    document.getElementById('camSel').onchange = e => { localStorage.setItem('optima.cam', e.target.value); if (cam) S.startCamera(); };
    window.addEventListener('pagehide', () => S.stopCamera(true));
  };

  // ---- COM / serial scanners (any number) ----
  const keyOf = i => (i.usbVendorId || 0) + ':' + (i.usbProductId || 0);
  const getMap = () => { try { return JSON.parse(localStorage.getItem('optima.serial') || '{}'); } catch (e) { return {}; } };
  const notify = () => window.dispatchEvent(new Event('optima-serial'));
  S.serialState = id => (S.entries[id] ? S.entries[id].state : 'off');

  async function readLoop(e, id) {
    const dec = new TextDecoder(); let b = '', t = null;
    const flush = () => { if (b.trim()) S.emit(b, 'serial', id); b = ''; };
    try {
      e.reader = e.port.readable.getReader();
      for (;;) {
        const r = await e.reader.read();
        if (r.done) break;
        b += dec.decode(r.value, { stream: true }); clearTimeout(t);
        let i;
        while ((i = b.search(/[\r\n]/)) >= 0) { const line = b.slice(0, i); b = b.slice(i + 1); if (line.trim()) S.emit(line, 'serial', id); }
        if (b) t = setTimeout(flush, 150);
      }
    } catch (err) {}
    clearTimeout(t);
    try { e.reader.releaseLock(); } catch (x) {}
    try { await e.port.close(); } catch (x) {}
    e.state = 'off'; notify();
  }
  async function openPort(port, sc) {
    const old = S.entries[sc.id];
    if (old && old.state === 'on') return;
    const e = { port, state: 'off', reader: null }; S.entries[sc.id] = e;
    try { await port.open({ baudRate: Number(sc.baud) || 9600 }); }
    catch (err) { e.state = 'busy'; notify(); return; }
    e.state = 'on'; notify(); readLoop(e, sc.id);
  }
  S.connectSerial = async function (id) {
    if (!('serial' in navigator)) { S.toast('COM scanners need Chrome or Edge on a PC.', 'bad'); return; }
    const sc = S.scanners.find(x => x.id === id); if (!sc) return;
    try {
      const port = await navigator.serial.requestPort();
      const k = keyOf(port.getInfo());
      const same = (await navigator.serial.getPorts()).filter(p => keyOf(p.getInfo()) === k);
      const m = getMap(); m[id] = { k, n: Math.max(0, same.indexOf(port)) };
      localStorage.setItem('optima.serial', JSON.stringify(m));
      await openPort(port, sc);
    } catch (e) { if (e && e.name !== 'NotFoundError') S.toast('Serial: ' + e.message, 'bad'); }
  };
  S.disconnectSerial = function (id) {
    const m = getMap(); delete m[id]; localStorage.setItem('optima.serial', JSON.stringify(m));
    const e = S.entries[id]; if (e && e.reader) e.reader.cancel();
  };
  S.autoSerial = async function () {
    if (!('serial' in navigator)) return;
    const m = getMap(); const ports = await navigator.serial.getPorts();
    for (const sc of S.scanners) {
      if (sc.connection !== 'serial' || !sc.enabled || !m[sc.id]) continue;
      const list = ports.filter(p => keyOf(p.getInfo()) === m[sc.id].k);
      const port = list[m[sc.id].n] || list[0];
      if (port) await openPort(port, sc);
    }
  };

  // ---- USB / Bluetooth keyboard scanners (any number, work at the same time) ----
  let buf = '', lastKey = 0;
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const now = Date.now();
    if (now - lastKey > 100) buf = '';
    lastKey = now;
    if (e.key === 'Enter') { if (buf.length >= 3) S.emit(buf, 'scanner'); buf = ''; return; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) buf += e.key;
  });

  fetch('/api/scanners').then(r => r.json()).then(l => { S.scanners = l; S.autoSerial(); window.dispatchEvent(new Event('optima-ready')); }).catch(() => {});
    S.currentName = () => '';
  S.picker = function (el, page, onChange) {
    const key = 'optima.sc.' + page;
    el.innerHTML = '<label>Which scanner machine are you using?</label><div class="camrow"><select id="scSel"></select><a href="/scanner" class="hint">Add / rename scanners</a></div><div id="scHint" class="hint"></div>';
    const sel = el.querySelector('#scSel'), hint = el.querySelector('#scHint');
    const cur = () => { const sc = S.scanners.find(x => x.id === Number(sel.value)); return sc ? sc.name : ''; };
    S.currentName = cur;
    function note() { hint.textContent = sel.value ? 'Scans from your scanner machine will be recorded as: ' + cur() : (S.scanners.length ? 'Pick a scanner above, or use Auto.' : 'No scanner added yet. Click "Add / rename scanners".'); }
    function render() {
      const saved = localStorage.getItem(key) || sel.value;
      sel.innerHTML = '';
      const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Auto (any scanner / camera)'; sel.appendChild(o0);
      S.scanners.filter(x => x.enabled && (x.role === 'any' || x.role === page)).forEach(x => {
        const o = document.createElement('option'); o.value = x.id; o.textContent = x.name + ' - ' + x.type; sel.appendChild(o);
      });
      if (saved && Array.prototype.some.call(sel.options, o => o.value === saved)) sel.value = saved;
      else if (sel.options.length === 2) sel.value = sel.options[1].value;
      note();
      if (onChange) onChange(cur());
    }
    sel.onchange = () => { localStorage.setItem(key, sel.value); note(); if (onChange) onChange(cur()); };
    window.addEventListener('optima-ready', render);
    render();
  };
    // SAVE-REFRESH-BTN
  (function () {
    var p = window.OPTIMA_PAGE;
    if (p !== 'sell' && p !== 'stockin' && p !== 'scanner') return;
    function add() {
      if (document.getElementById('saveRefresh')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'saveRefresh'; b.textContent = 'Save & Refresh';
      b.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:9999;padding:14px 22px;font-size:16px;font-weight:700;color:#fff;border:0;border-radius:12px;cursor:pointer;background:linear-gradient(135deg,#16a34a,#4ade80);box-shadow:0 6px 18px rgba(0,100,255,.4)';
      b.onclick = async function () {
        /* STOCKIN-SUBMIT */
        /* SCANNER-SAVE */
        if (p === 'scanner') {
          var af = Array.prototype.slice.call(document.querySelectorAll('form[action="/scanners/save"]')).filter(function (x) { var i = x.querySelector('[name=id]'); return i && !i.value; })[0];
          var nm = af ? af.querySelector('[name=name]') : null;
          if (af && nm && nm.value.trim()) {
            b.disabled = true; b.textContent = 'Saving...';
            if (af.requestSubmit) af.requestSubmit(); else af.submit();
            return;
          }
        }
        if (p === 'stockin') {
          var sf = document.querySelector('form[action="/stock-in"]');
          if (sf) {
            b.disabled = true; b.textContent = 'Saving...';
            try { await S.stopCamera(true); } catch (e) {}
            if (sf.requestSubmit) sf.requestSubmit(); else sf.submit();
            return;
          }
        }
        b.disabled = true; b.textContent = 'Saving...';
        try { await S.stopCamera(true); } catch (e) {}
        S.toast('Saved. Refreshing...', 'ok');
        setTimeout(function () { var ta = document.getElementById('codes'); if (p === 'stockin' && ta && ta.value.trim() && ta.form) { ta.form.submit(); } else { location.reload(); } }, 700);
      };
      document.body.appendChild(b);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  })();
  /* OPT-SCAN-NOTE-FN */
  S.codeType = function (s) {
    var v = String(s || '').trim(), c = v.replace(/[\s:\-.]/g, '');
    if (/^[0-9A-F]{2}([:\-][0-9A-F]{2}){5}$/i.test(v) || /^[0-9A-F]{4}(\.[0-9A-F]{4}){2}$/i.test(v) || (/^[0-9A-F]{12}$/i.test(c) && /[A-F]/i.test(c))) return 'MAC';
    if (/^\d{15}$/.test(c)) return 'IMEI';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) || /^(DID|DEV|DEVID|DEVICE|UID|UDID)[:_-]?[A-Z0-9]/i.test(v)) return 'Device ID';
    if (/^(PID|PN|SKU|PRD|PROD|PRODUCT|ITEM)[:_-]?[A-Z0-9]/i.test(v)) return 'Product ID';
    if (/^(SN|SER|SERIAL)[:_-]?[A-Z0-9]/i.test(v)) return 'S/N';
    if (/^\d+$/.test(c)) return 'ID';
    return 'S/N';
  };
  S.note = function (code, source, sc) {
    var page = window.OPTIMA_PAGE || '';
    var title = page === 'stockin' ? 'Scanned for Stock In' : page === 'sell' ? 'Scanned for Sell' : page === 'check' ? 'Scanned for Check' : 'Scanned';
    var box = document.getElementById('scanNotes');
    if (!box) {
      box = document.createElement('div'); box.id = 'scanNotes';
      box.style.cssText = 'position:fixed;top:56px;right:14px;z-index:8900;width:290px;max-width:calc(100vw - 28px);max-height:62vh;overflow-y:auto;font:13px/1.4 "Segoe UI",Arial,sans-serif';
      document.body.appendChild(box);
    }
    var card = document.createElement('div');
    card.style.cssText = 'background:#fff;color:#0b1530;border-left:5px solid #16a34a;border-radius:10px;padding:9px 11px;margin-bottom:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
    card.title = 'Click to close';
    card.onclick = function () { card.remove(); };
    function add(label, val, strong) {
      if (!val) return;
      var d = document.createElement('div');
      var l = document.createElement('span'); l.style.color = '#5b6b8a'; l.textContent = label + ': ';
      var v = document.createElement(strong ? 'b' : 'span'); v.textContent = val;
      d.appendChild(l); d.appendChild(v); card.appendChild(d);
    }
    var h = document.createElement('div'); h.style.cssText = 'font-weight:700;color:#16a34a;margin-bottom:3px'; h.textContent = title; card.appendChild(h);
    add(S.codeType(code), code, true);
    var via = sc ? sc.name : (source === 'camera' ? 'Phone camera' : source === 'serial' ? 'COM scanner' : 'Scanner / typed');
    add('Via', via);
    var wait = document.createElement('div'); wait.style.color = '#5b6b8a'; wait.textContent = 'Loading details...'; card.appendChild(wait);
    box.insertBefore(card, box.firstChild);
    while (box.children.length > 6) box.removeChild(box.lastChild);
    setTimeout(function () { try { card.remove(); } catch (e) {} }, 25000);
    setTimeout(function () {
      fetch('/api/scaninfo?code=' + encodeURIComponent(code), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        wait.remove();
        if (!j.ok) { card.style.borderLeftColor = '#ef4444'; add('Note', j.msg); return; }
        add('Scan time', j.now, true);
        if (!j.found) {
          card.style.borderLeftColor = '#f59e0b';
          add('Status', page === 'stockin' ? 'NEW - not in system yet (stocked when you press Save)' : 'NOT FOUND in system', true);
          return;
        }
        add('Product', j.name, true);
        add('All codes', j.codesTyped || j.codes);
        add('Status', j.status === 'sold' ? 'SOLD' : 'IN STOCK', true);
        card.style.borderLeftColor = j.status === 'sold' ? '#16a34a' : '#16a34a';
        add('Stocked', j.stocked + (j.stocked_scanner ? ' via ' + j.stocked_scanner : ''));
        add('Vendor', j.vendor);
        if (j.status === 'sold') {
          add('Sold', j.sold + (j.sold_scanner ? ' via ' + j.sold_scanner : ''));
          add('Price', 'Tk ' + j.price);
          add('Customer', j.customer);
          add('Invoice', j.invoice);
          add('Warranty', j.warranty, true);
        }
      }).catch(function () { wait.textContent = 'Could not load details.'; });
    }, page === 'sell' ? 900 : 0);
  };
  window.OptimaScan = S;
})();