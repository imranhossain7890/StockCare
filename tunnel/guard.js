const fs = require('fs');
const Database = require(require('path').join(__dirname,'..','node_modules','better-sqlite3'));
const DATA = require('path').join(__dirname,'..','data').split('\\').join('/') + '', DB = DATA + '/optimasn.db';
const DIRS = [process.env.OPTIMASN_BACKUP, DATA + '/backups'].filter(Boolean);
const log = m => { try { fs.appendFileSync(DATA + '/guard.log', new Date().toISOString() + ' ' + m + '\n'); } catch (e) {} console.log(m); };
function good(file) {
  try { const d = new Database(file, { fileMustExist: true }); const r = d.pragma('quick_check', { simple: true }); d.close(); return r === 'ok'; } catch (e) { return false; }
}
function backups() {
  const all = [];
  for (const dir of DIRS) {
    try { fs.readdirSync(dir).filter(f => /^(optimasn_|before-import-).*\.db$/.test(f)).forEach(f => all.push({ f: dir + '/' + f, t: fs.statSync(dir + '/' + f).mtimeMs })); } catch (e) {}
  }
  return all.sort((a, b) => b.t - a.t);
}
const a = process.argv[2];
if (a === '--check') process.exit(good(process.argv[3]) ? 0 : 1);
if (a === '--list') { backups().forEach(b => console.log(b.f)); process.exit(0); }

const here = fs.existsSync(DB);
if (here && fs.statSync(DB).size > 0 && good(DB)) { log('database OK'); process.exit(0); }
log(here ? 'DATABASE DAMAGED - looking for a good backup' : 'DATABASE MISSING - looking for a good backup');
const pick = backups().find(b => good(b.f));
if (!pick) { log('No good backup found. Nothing changed.'); process.exit(0); }
if (here) {
  const q = DATA + '/corrupt-' + new Date().toISOString().replace(/[:.]/g, '-');
  fs.mkdirSync(q, { recursive: true });
  ['optimasn.db', 'optimasn.db-wal', 'optimasn.db-shm'].forEach(n => { try { fs.renameSync(DATA + '/' + n, q + '/' + n); } catch (e) {} });
  log('Damaged files moved to ' + q);
}
fs.copyFileSync(pick.f, DB);
log('RESTORED from ' + pick.f);
process.exit(0);