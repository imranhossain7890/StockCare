const path = require('path'), fs = require('fs');
const Database = require(require('path').join(__dirname,'..','node_modules','better-sqlite3'));
const dests = process.argv.slice(2);
if (!dests.length) { console.error('no destination given'); process.exit(1); }
const d = new Date(), p = n => String(n).padStart(2, '0');
const stamp = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
const db = new Database(require('path').join(__dirname,'..','data').split('\\').join('/') + '/optimasn.db');
(async () => {
  if (db.pragma('quick_check', { simple: true }) !== 'ok') { console.error('Database failed its health check. No backup made, old backups kept.'); process.exit(2); }
  let ok = 0;
  for (const dest of dests) {
    try {
      fs.mkdirSync(dest, { recursive: true });
      await db.backup(path.join(dest, 'optimasn_' + stamp + '.db'));
      const files = fs.readdirSync(dest).filter(f => /^optimasn_.*\.db$/.test(f)).sort();
      files.slice(0, Math.max(0, files.length - 60)).forEach(f => fs.unlinkSync(path.join(dest, f)));
      ok++;
    } catch (e) { console.error(dest + ': ' + e.message); }
  }
  db.close();
  console.log('backup ok to ' + ok + ' of ' + dests.length + ' place(s)');
  process.exit(ok ? 0 : 1);
})();