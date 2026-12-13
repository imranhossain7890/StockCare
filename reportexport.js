const X = require('./xlsxlite');
const p2 = n => String(n).padStart(2, '0');
function call(S, user, q) { let out, code = 200; const res = { status(c) { code = c; return this; }, json(o) { out = o; } }; S({ query: q, user }, res); return { out, code }; }
function sheetsFor(S, user, year, month) {
  const from = month ? year + '-' + p2(month) + '-01' : year + '-01-01';
  const to = month ? year + '-' + p2(month) + '-' + p2(new Date(year, month, 0).getDate()) : year + '-12-31';
  const group = month ? 'day' : 'month';
  const get = metric => {
    const r = call(S, user, { metric, from, to, group });
    if (r.code !== 200 || !r.out || !r.out.ok) throw new Error((r.out && r.out.msg) || 'Report not available.');
    return r.out;
  };
  const D = {}; ['sales', 'stockin', 'due', 'dcust', 'payables', 'vdue', 'dvend', 'net'].forEach(m => { D[m] = get(m); });
  const tab = (name, heads, keys, d, lastLabel) => {
    const rows = [[month ? 'Day' : 'Month'].concat(heads)];
    d.rows.forEach(r => rows.push([r.k].concat(keys.map(k => r[k]))));
    rows.push([lastLabel || 'Total'].concat(keys.map(k => d.totals[k])));
    return { name, rows };
  };
  const t = k => D[k].totals;
  const summary = { name: 'Summary', rows: [
    ['Item', 'Value'],
    ['Report', 'StockCare'], ['Period', from + ' to ' + to], ['Currency', 'Tk'],
    ['Sales amount', t('sales').a], ['Profit', t('sales').b], ['Devices sold', t('sales').c],
    ['Stock added (at cost)', t('stockin').a], ['Devices added', t('stockin').b],
    ['Customer due added', t('due').a], ['Collected from customers', t('due').b], ['Customers owe at end', t('due').c], ['Customers with due at end', t('dcust').a],
    ['Vendor purchases', t('payables').a], ['Paid at purchase', t('payables').b],
    ['Vendor due added', t('vdue').a], ['Paid to vendors', t('vdue').b], ['Owed to vendors at end', t('vdue').c], ['Vendors you owe at end', t('dvend').a],
    ['Net position at end', t('net').c]
  ] };
  return [summary,
    tab('Sales', ['Sales amount', 'Profit', 'Devices sold'], ['a', 'b', 'c'], D.sales),
    tab('Stock added', ['Stock added (at cost)', 'Devices added'], ['a', 'b'], D.stockin),
    tab('Customer dues', ['Due added', 'Collected', 'Outstanding at end'], ['a', 'b', 'c'], D.due, 'Total (end = last)'),
    tab('Customers with due', ['Customers with due (at end)'], ['a'], D.dcust, 'Total (end = last)'),
    tab('Vendor purchases', ['Purchased', 'Paid at purchase', 'Left due'], ['a', 'b', 'c'], D.payables),
    tab('Vendor dues', ['Due added', 'Paid to vendors', 'Owed at end'], ['a', 'b', 'c'], D.vdue, 'Total (end = last)'),
    tab('Net position', ['To receive', 'To pay', 'Net position'], ['a', 'b', 'c'], D.net, 'Total (end = last)')
  ];
}
module.exports = function (app) {
  app.get('/api/report/export', (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    const S = app.__repSeries;
    if (!S) return res.status(500).json({ ok: false, msg: 'Report engine not loaded.' });
    const y = parseInt(req.query.year, 10), m = parseInt(req.query.month || '0', 10) || 0;
    if (!(y >= 2000 && y <= 2100) || m < 0 || m > 12) return res.status(400).json({ ok: false, msg: 'Wrong year or month.' });
    try {
      const buf = X.build(sheetsFor(S, req.user, y, m));
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="StockCare-report-' + y + (m ? '-' + p2(m) : '') + '.xlsx"');
      res.end(buf);
    } catch (e) { res.status(403).json({ ok: false, msg: String((e && e.message) || e) }); }
  });
};
module.exports.sheetsFor = sheetsFor;