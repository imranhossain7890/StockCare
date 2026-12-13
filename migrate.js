/* OPT-MIGRATE: admin-only "move the whole app to another drive" */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFile } = require('child_process');
const db = require('./db');
const ROOT = path.resolve(__dirname);
const WORK = path.join(process.env.ProgramData || 'C:\\ProgramData', 'StockCare-Migrator');
const RESULT = path.join(ROOT, 'data', 'migrate-result.json');
const MB = 1048576;
let launching = false;
let badPw = [];
function psFile(file, args) {
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file].concat(args || []),
      { windowsHide: true, timeout: 30000 },
      (e, so, se) => resolve({ ok: !e, out: String(so || '').trim(), err: String(se || '').trim() }));
  });
}
function psCmd(cmd) {
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', cmd],
      { windowsHide: true, timeout: 25000, maxBuffer: 4 * 1024 * 1024 },
      (e, so, se) => resolve({ ok: !e, out: String(so || '').trim(), err: String(se || '').trim() }));
  });
}
function dirSize(d) {
  let bytes = 0, files = 0; const st = [d];
  while (st.length) {
    const x = st.pop(); let es;
    try { es = fs.readdirSync(x, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of es) {
      const p = path.join(x, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) st.push(p);
      else if (e.isFile()) { try { bytes += fs.statSync(p).size; files++; } catch (e2) {} }
    }
  }
  return { bytes, files };
}
function nonEmpty(p) { try { return fs.existsSync(p) && fs.readdirSync(p).length > 0; } catch (e) { return true; } }
function backupRoot() {
  try {
    const t = fs.readFileSync(path.join(ROOT, 'tunnel', 'guard.js'), 'utf8');
    const m = t.match(/([A-Za-z]:(?:[\\/]{1,2}[^\\/'"\r\n]+)*?[\\/]{1,2}Optima SN backup)/i);
    if (m) return m[1].replace(/[\\/]+/g, '\\');
  } catch (e) {}
  return 'C:\\Optima SN backup';
}
async function drives() {
  const r = await psCmd('$d=@(Get-CimInstance Win32_LogicalDisk | Where-Object {$_.DriveType -eq 2 -or $_.DriveType -eq 3} | ForEach-Object { [pscustomobject]@{l=[string]$_.DeviceID;n=[string]$_.VolumeName;fs=[string]$_.FileSystem;size=[int64]$_.Size;free=[int64]$_.FreeSpace} }); ConvertTo-Json -InputObject $d -Compress');
  try { const j = JSON.parse(r.out); return Array.isArray(j) ? j : [j]; } catch (e) { return []; }
}
function pwOk(uid, pw) {
  const u = db.prepare('SELECT salt,hash FROM users WHERE id=?').get(uid);
  if (!u) return false;
  try {
    const a = crypto.scryptSync(String(pw || ''), u.salt, 64), b = Buffer.from(u.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) { return false; }
}
function lastResult() { try { return JSON.parse(fs.readFileSync(RESULT, 'utf8')); } catch (e) { return { phase: 'idle' }; } }
const LPS = [
  'param([string]$Node,[string]$Script,[string]$Job,[string]$Dir)',
  '$q=[char]34',
  '$cmd=$q+$Node+$q+" "+$q+$Script+$q+" "+$q+$Job+$q',
  '$r=Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cmd;CurrentDirectory=$Dir}',
  'if($r.ReturnValue -ne 0){ Write-Error ("Create failed "+$r.ReturnValue); exit 1 }',
  'exit 0'
].join('\r\n');
const CARD = '<div class="card" style="margin:16px 0"><h3 style="margin-bottom:6px">Move app to another drive</h3><p class="hint">Move the whole app and its data to another disk (D:, E: ...). Admins only.</p><a href="/migrate"><button type="button">Open Migrate</button></a></div>';
function inject(html) {
  if (typeof html !== 'string') return html;
  if (/<\/main>/i.test(html)) return html.replace(/<\/main>(?![\s\S]*<\/main>)/i, () => CARD + '</main>');
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => CARD + '</body>');
}
const PAGE = String.raw`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Migrate - StockCare</title><link rel="icon" href="/icon.png"><link rel="stylesheet" href="/style.css">
<style>.ovb{width:min(520px,92vw);background:#16264a;border-radius:16px;padding:28px}.ovb p{color:#b8c4e0;margin:6px 0}.bar{height:16px;background:#243660;border-radius:9px;overflow:hidden;margin:16px 0 8px}.fl{height:100%;width:0;background:linear-gradient(90deg,#3b82f6,#22d3ee);transition:width .6s}</style></head>
<body><div style="max-width:780px;margin:22px auto;padding:0 14px 60px">
<p><a href="/system">&larr; Back to System</a></p>
<h2 style="margin:6px 0 4px">Move StockCare to another drive</h2>
<p class="hint">Copies the whole app (program, database, settings, logos, scheduled tasks) to a new drive and starts it from there. The old folder is kept untouched.</p>
<div class="card" id="info">Loading...</div>
<div class="card" id="frm" style="display:none">
<h3>1. Choose the new drive</h3><div id="dl"></div>
<div id="bk" style="display:none;margin-top:10px"><label><input type="checkbox" id="mb"> Also move the backup folder (<span id="bkp"></span>)</label><p class="hint">Recommended OFF: backups on a different disk than the app protect you if one disk fails.</p></div>
<h3 style="margin-top:16px">2. Folder (optional)</h3><input type="text" id="fd" placeholder="Empty = StockCare directly on the drive. Example: Apps"><p class="hint">Type a folder path on the new drive, without the drive letter. The app goes into a folder named StockCare inside it. The folder is created if it does not exist.</p><h3 style="margin-top:16px">3. Confirm</h3><label>Your admin password</label><input type="password" id="pw" autocomplete="current-password">
<button id="go" disabled style="width:100%;margin-top:10px">Start migration</button><div id="er" class="box bad" style="display:none;margin-top:10px"></div></div>
</div>
<div id="ov" style="display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:#0f1b33;color:#fff;z-index:99;align-items:center;justify-content:center"><div class="ovb">
<h2 id="t" style="margin:0 0 6px">Moving StockCare to the new drive</h2><p>Keep this page open. Do not turn off the computer.</p>
<div id="pc" style="font-size:38px;font-weight:700">0%</div><div class="bar"><div class="fl" id="f"></div></div><p id="m">Preparing...</p><p id="d"></p></div></div>
<script>
var $=function(i){return document.getElementById(i)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var gb=function(n){return (n/1073741824).toFixed(1)+' GB'};
var chosen='',seen=false,finished=false;
function load(){
 fetch('/api/migrate/info',{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){
  if(!j.ok){$('info').textContent=j.msg||'Not allowed';return}
  var h='<b>App folder:</b> '+esc(j.root)+'<br><b>Size:</b> '+gb(j.sizeBytes)+' in '+j.files+' files<br><b>Current drive:</b> '+esc(j.curDrive)+':';
  if(j.last&&j.last.phase==='done')h+='<br><span class="hint">Last migration finished: '+esc(j.last.at||'')+'</span>';
  if(j.last&&j.last.phase==='rolledback')h+='<br><span style="color:#b91c1c">Last attempt failed and was undone: '+esc(j.last.error||'')+'</span>';
  $('info').innerHTML=h;
  var ok=0,dl='';
  j.drives.forEach(function(d){
   if(!d.reason)ok++;
   dl+='<label style="display:block;padding:8px 10px;border:1px solid #d5dbe8;border-radius:8px;margin:6px 0;'+(d.reason?'opacity:.55':'')+'"><input type="radio" name="dr" value="'+esc(d.l.charAt(0))+'"'+(d.reason?' disabled':'')+'> <b>'+esc(d.l)+'</b> '+esc(d.n||'')+' &nbsp; '+gb(d.free)+' free of '+gb(d.size)+(d.reason?' &mdash; <i>'+esc(d.reason)+'</i>':'')+'</label>';
  });
  if(!ok)dl+='<p class="hint">No other usable drive yet. Connect the new disk, make sure it appears in File Explorer as NTFS, then reload this page.</p>';
  $('dl').innerHTML=dl;$('frm').style.display='block';
  if(j.backup&&j.backup.exists){$('bk').style.display='block';$('bkp').textContent=j.backup.path}
  var rs=document.querySelectorAll('input[name=dr]');
  for(var i=0;i<rs.length;i++){(function(x){x.onchange=function(){chosen=x.value;$('go').disabled=false}})(rs[i])}
 }).catch(function(e){$('info').textContent='Could not load: '+e});
}
function show(p,msg,det){$('pc').textContent=p+'%';$('f').style.width=p+'%';$('m').textContent=msg;$('d').textContent=det||''}
function tick(){
 if(finished)return;
 fetch('/api/migrate/progress?'+Date.now(),{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.text()}).then(function(x){
  var j=null;try{j=JSON.parse(x)}catch(e){}
  if(!j||!j.phase||j.phase==='idle'){ if(seen&&!j){finished=true;location.href='/';return} show(0,'Preparing... the app is closing for the transfer'); return }
  if(j.phase==='done'){finished=true;$('t').textContent='Migration complete';show(100,'Done. Opening the app...');setTimeout(function(){location.href='/'},2500);return}
  if(j.phase==='rolledback'){finished=true;$('t').textContent='Migration failed - old setup restored';$('m').style.color='#fca5a5';show(0,j.error||j.message||'Failed','Nothing was lost. You can close this page.');setTimeout(function(){location.href='/migrate'},8000);return}
  seen=true;
  show(j.percent||0,j.message||j.phase,j.phase==='copying'?(j.filesDone+' / '+j.filesTotal+' files - '+(j.mb||0).toFixed(1)+' of '+(j.mbTotal||0).toFixed(1)+' MB - '+(j.speed||0).toFixed(1)+' MB/s'):'');
 }).catch(function(){ if(!finished)$('m').textContent='Switching over, please wait...' }).then(function(){ if(!finished)setTimeout(tick,1000) });
}
$('go').onclick=function(){
 var er=$('er');er.style.display='none';
 if(!chosen)return;
 if(!$('pw').value){er.textContent='Enter your admin password.';er.style.display='block';return}
 if(!confirm('Move StockCare to drive '+chosen+': ?\n\nThe app pauses while files are copied. Nobody can use it until it finishes. Keep this page open.'))return;
 $('go').disabled=true;
 fetch('/api/migrate/start',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({drive:chosen,password:$('pw').value,moveBackups:$('mb').checked,folder:$('fd').value})}).then(function(r){return r.json()}).then(function(j){
  if(!j.ok){er.textContent=j.msg||'Failed';er.style.display='block';$('go').disabled=false;return}
  $('ov').style.display='flex';tick();
 }).catch(function(e){er.textContent='Request failed: '+e;er.style.display='block';$('go').disabled=false});
};
load();
</script></body></html>`;
module.exports = function (app) {
  const isAdm = req => !!(req.user && req.user.admin);
  const deny = res => res.status(403).json({ ok: false, msg: 'Only an admin can do this.' });
  app.get('/system', (req, res, next) => {
    if (!isAdm(req)) return next();
    const orig = res.render.bind(res);
    res.render = function (view, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = undefined; }
      orig(view, opts || {}, function (err, html) {
        if (cb) return cb(err, html);
        if (err) return next(err);
        res.send(inject(html));
      });
    };
    next();
  });
  app.get('/migrate', (req, res) => {
    if (!isAdm(req)) return res.status(403).send('Only an admin can open this page.');
    res.send(PAGE);
  });
  app.get('/api/migrate/progress', (req, res) => {
    if (!isAdm(req)) return deny(res);
    res.set('Cache-Control', 'no-store');
    res.json(lastResult());
  });
  app.get('/api/migrate/info', async (req, res) => {
    if (!isAdm(req)) return deny(res);
    const size = dirSize(ROOT), bk = backupRoot(), bkx = fs.existsSync(bk), bks = bkx ? dirSize(bk) : { bytes: 0 };
    const cur = ROOT.slice(0, 1).toUpperCase();
    const need = Math.ceil(size.bytes * 1.15) + 300 * MB;
    const list = await drives();
    const out = list.map(d => {
      let reason = '';
      if (d.l.slice(0, 1).toUpperCase() === cur) reason = 'current drive';
      else if (!/^(NTFS|ReFS)$/i.test(d.fs || '')) reason = 'not NTFS (' + (d.fs || 'unknown') + ')';
      else if (d.free < need) reason = 'not enough free space';
      else if (nonEmpty(d.l + '\\StockCare')) reason = d.l + '\\StockCare already exists';
      return { l: d.l, n: d.n, fs: d.fs, size: d.size, free: d.free, reason };
    });
    res.json({ ok: true, root: ROOT, sizeBytes: size.bytes, files: size.files, curDrive: cur, drives: out, backup: { path: bk, exists: bkx, bytes: bks.bytes }, last: lastResult() });
  });
  app.post('/api/migrate/start', async (req, res) => {
    if (!isAdm(req)) return deny(res);
    if (!req.is('json')) return res.status(400).json({ ok: false, msg: 'Bad request.' });
    if (launching) return res.json({ ok: false, msg: 'A migration is already starting.' });
    const fail = m => res.json({ ok: false, msg: m });
    const b = req.body || {};
    const now = Date.now(); badPw = badPw.filter(t => now - t < 600000);
    if (badPw.length >= 5) return fail('Too many wrong passwords. Wait 10 minutes.');
    if (!pwOk(req.user.id, b.password)) { badPw.push(now); return fail('Your password is wrong.'); }
    const L = String(b.drive || '').toUpperCase();
    if (!/^[A-Z]$/.test(L)) return fail('Choose a drive.');
    launching = true; let ok = false;
    try {
      if (L === ROOT.slice(0, 1).toUpperCase()) return fail('The app is already on this drive.');
      if (!fs.existsSync(path.join(ROOT, 'tunnel', 'migrator.js'))) return fail('tunnel\\migrator.js is missing.');
      const list = await drives(); const d = list.find(x => x.l.toUpperCase() === L + ':');
      if (!d) return fail('Drive ' + L + ': was not found.');
      if (!/^(NTFS|ReFS)$/i.test(d.fs || '')) return fail('Drive ' + L + ': must be NTFS.');
      const size = dirSize(ROOT), bk = backupRoot();
      const moveBk = !!b.moveBackups && fs.existsSync(bk) && bk.slice(0, 1).toUpperCase() !== L;
      const bks = moveBk ? dirSize(bk).bytes : 0;
      if (d.free < Math.ceil((size.bytes + bks) * 1.15) + 300 * MB) return fail('Not enough free space on ' + L + ':.');
      /* OPT-FOLDER */ let sub = String(b.folder || '').trim().replace(/\//g, '\\').replace(/^\\+|\\+$/g, '');
      if (sub) {
        const segs = sub.split('\\');
        if (segs.some(s => !s || s === '.' || s === '..' || /[<>:"|?*\x00-\x1f]/.test(s) || /[. ]$/.test(s))) return fail('The folder name is not valid.');
        if (/^(windows|program files|program files \(x86\)|programdata|users|\$recycle\.bin|system volume information)$/i.test(segs[0])) return fail('Please choose another folder. That one is a system folder.');
      }
      const base = L + ':\\' + (sub ? sub + '\\' : '');
      const to = base + 'StockCare', bto = base + 'Optima SN backup';
      if (nonEmpty(to)) return fail(to + ' already exists. Delete or rename it first.');
      if (moveBk && nonEmpty(bto)) return fail(bto + ' already exists. Delete or rename it first.');
      const job = { from: ROOT, to, moveBackups: moveBk, backupFrom: bk, backupTo: bto, by: req.user.username, at: new Date().toISOString() };
      fs.mkdirSync(WORK, { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'tunnel', 'migrator.js'), path.join(WORK, 'migrator.js'));
      fs.writeFileSync(path.join(WORK, 'job.json'), JSON.stringify(job));
      fs.writeFileSync(path.join(WORK, 'launch-migrator.ps1'), LPS);
      try { fs.unlinkSync(RESULT); } catch (e) {}
      const stopFlag = path.join(ROOT, 'data', 'stop.flag');
      fs.writeFileSync(stopFlag, 'migrating');
      const r = await psFile(path.join(WORK, 'launch-migrator.ps1'), ['-Node', process.execPath, '-Script', path.join(WORK, 'migrator.js'), '-Job', path.join(WORK, 'job.json'), '-Dir', WORK]);
      if (!r.ok) { try { fs.unlinkSync(stopFlag); } catch (e) {} return fail('Could not start the transfer helper. ' + r.err.slice(0, 200)); }
      ok = true;
      console.log('Migration to ' + to + ' started by ' + req.user.username);
      res.json({ ok: true });
      setTimeout(() => { try { db.close(); } catch (e) {} process.exit(0); }, 1500);
    } catch (e) {
      return fail('Could not start: ' + e.message);
    } finally { if (!ok) launching = false; }
  });
};