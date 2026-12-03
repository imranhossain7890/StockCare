const express = require('express');
module.exports = function (app) {
  app.post('/api/sell2/xlsx-codes', express.raw({ type: '*/*', limit: '10mb' }), async (req, res) => {
    if (!req.user) return res.status(401).json({ ok: false, msg: 'Please sign in.' });
    try {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) return res.json({ ok: false, msg: 'The file is empty.' });
      const ExcelJS = require('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      const ws = wb.worksheets[0];
      if (!ws) return res.json({ ok: false, msg: 'No sheet found in the file.' });
      const HEAD = /^(code|codes|serial|serial no|serial number|sn|s\/n|mac|mac address|mac id|imei|id|unit|barcode)$/i;
      const out = [], seen = new Set();
      ws.eachRow({ includeEmpty: false }, row => {
        let v = row.getCell(1).value;
        if (v && typeof v === 'object') {
          if (v.richText) v = v.richText.map(t => t.text).join('');
          else if (v.result !== undefined) v = v.result;
          else if (v.text !== undefined) v = v.text;
          else v = '';
        }
        v = String(v == null ? '' : v).trim();
        if (!v || HEAD.test(v)) return;
        const k = v.toUpperCase();
        if (seen.has(k) || out.length >= 500) return;
        seen.add(k); out.push(v);
      });
      if (!out.length) return res.json({ ok: false, msg: 'No codes found in the first column.' });
      res.json({ ok: true, codes: out, sheet: ws.name });
    } catch (e) { res.json({ ok: false, msg: 'Could not read this Excel file. Please save it as .xlsx and try again.' }); }
  });
};