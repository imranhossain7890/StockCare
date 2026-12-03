const fs = require('fs'), path = require('path');
const KF = path.join(__dirname, 'data', 'exit.key');
module.exports = function (app) {
  app.post('/__lifecycle/exit', (req, res) => {
    const ra = String(req.socket.remoteAddress || '');
    if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ra)) return res.status(403).json({ ok: false });
    let key = '';
    try { key = fs.readFileSync(KF, 'utf8').trim(); } catch (e) {}
    const given = String((req.body && req.body.key) || '');
    if (!key || given !== key) return res.status(403).json({ ok: false });
    res.json({ ok: true });
    setTimeout(() => { console.log('Exit requested by launcher (Close completely)'); process.exit(0); }, 300);
  });
};