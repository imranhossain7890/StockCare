var UIFAQ = {
'stock-in': {
 bn: [
  ['কোড "আগে থেকে সিস্টেমে আছে" বলছে, কেন?', 'এই কোডের ডিভাইস আগেই তোলা হয়েছে। Inventory পেজে Search-এ কোডটা লিখে দেখুন ওটা Stock-এ আছে না Sold। একই ডিভাইস দুইবার তোলা যায় না।'],
  ['ডিভাইসের টাইপ (ONU, Router...) তালিকায় নেই', 'Inventory পেজে গিয়ে Manage categories চাপুন, নতুন টাইপ বানান। তারপর Stock In-এ এসে বাছুন।'],
  ['একটা ডিভাইসে SN আর MAC দুটোই আছে, কীভাবে তুলব?', 'আগে "Next scan is the SAME device" টিক দিন, তারপর দুটো কোড স্ক্যান করুন। দুটো এক লাইনে বসবে, একটাই ডিভাইস হিসেবে গোনা হবে।'],
  ['Excel ফাইলে কিছু সারি বাদ গেল', 'Check file চাপলে প্রতিটা বাদ পড়া সারির নম্বর আর কারণ দেখায়। সবচেয়ে বেশি ভুল: Category-র নাম Inventory-র তালিকার সাথে হুবহু না মেলা, Vendor ফাঁকা, বা কোড আগে থেকে থাকা।'],
  ['ভেন্ডরকে কিছু টাকা দিয়েছি, বাকিটা কীভাবে লিখব?', 'Payment to vendor-এ Partial বাছুন, Paid now-এ কত দিলেন লিখুন। বাকিটা Vendor Payables-এ নিজে থেকে উঠে যাবে।']
 ],
 en: [
  ['It says the code "already exists". Why?', 'That device was stocked before. Type the code in Search on the Inventory page to see whether it is in stock or sold. The same device cannot be stocked twice.'],
  ['My device type (ONU, Router...) is not in the list', 'Go to the Inventory page, press Manage categories and create the new type. Then come back to Stock In and choose it.'],
  ['One device has both SN and MAC. How do I add it?', 'Tick "Next scan is the SAME device" first, then scan both codes. They go on one line and count as one device.'],
  ['Some rows of my Excel file were skipped', 'Press Check file. It lists every skipped row with its number and the reason. The most common mistakes: Category not exactly matching the Inventory list, Vendor empty, or the code already existing.'],
  ['I paid the vendor only part of the money. How do I record it?', 'Choose Partial under Payment to vendor and type the amount in Paid now. The remaining amount appears in Vendor Payables automatically.']
 ]
},
sell: {
 bn: [
  ['বাকিতে বিক্রি করতে গেলে আটকে যাচ্ছে', 'বাকি বিক্রিতে কাস্টমারের নাম বাধ্যতামূলক। সবার উপরে Customer name লিখুন, তারপর Credit sale (Due) বাছুন।'],
  ['ভুল ডিভাইস বিক্রি হয়ে গেছে, কী করব?', 'Sales পেজে ওই সারির পাশে Undo চাপুন। ডিভাইস আবার স্টকে ফিরে আসবে।'],
  ['Manual sell-এ আমার পণ্য দেখাচ্ছে না', 'শুধু স্টকে থাকা পণ্য দেখায়। সঠিক Type / category বেছেছেন কি না দেখুন, অথবা Inventory-তে দেখুন পণ্যটা স্টকে আছে কি না।'],
  ['কাস্টমার কিছু টাকা দিয়েছে, বাকিটা পরে দেবে', 'Credit sale (Due) বাছুন, Paid now-এ যা পেয়েছেন লিখুন। বাকিটা Due Collection পেজে দেখা যাবে।'],
  ['নির্দিষ্ট দামে বেচতে চাই', 'Price override ঘরে দাম লিখুন। ফাঁকা রাখলে পণ্যের স্বাভাবিক দাম ধরবে।']
 ],
 en: [
  ['I am blocked when selling on credit', 'A credit sale needs the customer name. Type the Customer name at the top, then choose Credit sale (Due).'],
  ['A wrong device was sold. What now?', 'On the Sales page press Undo next to that row. The device returns to stock.'],
  ['My product is not showing in Manual sell', 'Only products in stock are shown. Check that you chose the right Type / category, or look in Inventory to see whether the product is in stock.'],
  ['The customer paid part and will pay the rest later', 'Choose Credit sale (Due) and type what you received in Paid now. The rest shows up on the Due Collection page.'],
  ['I want to sell at a special price', 'Type the price in Price override. If blank, the normal product price is used.']
 ]
},
check: {
 bn: [
  ['"NOT FOUND in system" দেখাচ্ছে', 'কোডটা সিস্টেমে নেই। আবার ঠিকমতো স্ক্যান করুন। তারপরও না এলে ডিভাইসটা হয়তো কখনো Stock In হয়নি, বা অন্য দোকান থেকে কেনা।'],
  ['ওয়ারেন্টি কখন থেকে ধরা হয়?', 'বিক্রির তারিখ থেকে। "Warranty start (sold)" আর "Warranty expires" দেখে বলে দিন কত দিন বাকি।']
 ],
 en: [
  ['It shows "NOT FOUND in system"', 'The code is not in the system. Scan it again carefully. If it is still missing, the device may never have been stocked, or was bought elsewhere.'],
  ['When does the warranty start?', 'From the sale date. Read "Warranty start (sold)" and "Warranty expires" to tell the customer how many days are left.']
 ]
},
inventory: {
 bn: [
  ['একটা পণ্য ভুল টাইপে আছে, কীভাবে ঠিক করব?', 'Manage categories খুলে নিচের "Move a product" অংশে পণ্যটা আর সঠিক টাইপ বেছে Move চাপুন।'],
  ['ক্যাটাগরি মুছতে পারছি না', 'ক্যাটাগরিতে পণ্য থাকলে মোছা যায় না। আগে পণ্যগুলো অন্য টাইপে সরান। Rename আর Delete শুধু অ্যাডমিন পারে।']
 ],
 en: [
  ['A product is in the wrong type. How do I fix it?', 'Open Manage categories, and in the Move a product section choose the product and the correct type, then press Move.'],
  ['I cannot delete a category', 'A category that still has products cannot be deleted. Move the products to another type first. Only an admin can Rename or Delete.']
 ]
},
dues: {
 bn: [
  ['কাস্টমার তালিকায় আসছে না', 'শুধু যাদের বাকি আছে তারাই আসে। বাকি নেই এমন কাস্টমারও দেখতে "Also show customers with no due" টিক দিন।'],
  ['বাকির চেয়ে বেশি টাকা নিতে পারছি না', 'এটা ইচ্ছে করেই বন্ধ রাখা, ভুল টাইপ ঠেকাতে। সঠিক অঙ্ক লিখুন বা Fill full due চাপুন।'],
  ['Payment proof কেন চাইছে?', 'Method (bKash, Nagad, Bank ইত্যাদি) বাছলে প্রমাণ হিসেবে রিসিট নম্বর বা Transaction ID লিখতে হয়। Method না বাছলে proof লাগে না।'],
  ['ভুল পেমেন্ট সেভ হয়ে গেছে', 'অ্যাডমিন History থেকে ওই সারির Delete চাপতে পারে। মুছলে বাকির হিসাব আগের অবস্থায় ফিরবে।']
 ],
 en: [
  ['The customer is not in the list', 'Only customers who owe money are listed. Tick "Also show customers with no due" to see everyone.'],
  ['I cannot receive more than the due', 'This is intentional, to prevent typing mistakes. Enter the correct amount or press Fill full due.'],
  ['Why does it ask for Payment proof?', 'When you choose a Method (bKash, Nagad, Bank, etc.) you must enter a receipt number or Transaction ID as proof. With no Method, no proof is needed.'],
  ['A wrong payment was saved', 'An admin can press Delete on that row in History. The due goes back to what it was.']
 ]
},
payables: {
 bn: [
  ['বাকিতে মাল তুললাম, এখানে কি আলাদা করে লিখতে হবে?', 'না। Stock In বা Excel import-এ Payment to vendor-এ On credit বা Partial বাছলে দেনা এখানে নিজে নিজে উঠে যায়।'],
  ['সাপ্লায়ার তালিকায় নেই', 'শুধু যাদের দেনা আছে তারাই আসে। "Also show vendors with no due" টিক দিন, অথবা + Add vendor দিয়ে নতুন সাপ্লায়ার যোগ করুন।'],
  ['পুরনো দেনা কীভাবে তুলব?', '+ Add bill (we owe) চাপুন, সাপ্লায়ার আর পুরনো দেনার অঙ্ক দিয়ে Save bill চাপুন।']
 ],
 en: [
  ['I stocked goods on credit. Do I need to record it here too?', 'No. When you choose On credit or Partial under Payment to vendor in Stock In or Excel import, the due appears here automatically.'],
  ['The supplier is not in the list', 'Only suppliers you owe money to are listed. Tick "Also show vendors with no due", or add a new supplier with + Add vendor.'],
  ['How do I enter an old balance I owe?', 'Press + Add bill (we owe), choose the supplier, enter the old amount and press Save bill.']
 ]
},
dashboard: {
 bn: [
  ['সংখ্যা নতুন হচ্ছে না', 'পেজটা রিফ্রেশ করুন (F5 বা Ctrl+F5)। এটা শুধু দেখার পেজ, কিছু বদলাতে হলে সংশ্লিষ্ট কাজের পেজে যান।'],
  ['Low stock alerts দেখলে কী করব?', 'ওই পণ্যের স্টক কমে গেছে। Stock In পেজে গিয়ে নতুন মাল তুলুন।']
 ],
 en: [
  ['The numbers look old', 'Refresh the page (F5 or Ctrl+F5). This page is view-only; to change anything go to the page for that job.'],
  ['What should I do about Low stock alerts?', 'That product is running low. Go to the Stock In page and add new stock.']
 ]
}
};

/* OPT-REPFAQ */
UIFAQ.reports = {
 bn: [
  ['গ্রাফের লাভ আর Dashboard-এর লাভ মিলছে না কেন?', 'গ্রাফে প্রতিটা ডিভাইসের কেনা দাম ধরা হয় (Stock In-এর সময়ের দাম)। কেনা দাম না থাকলে পণ্যের কেনা দাম ধরা হয়। দুই জায়গার নিয়ম আলাদা হলে অল্প তফাত হতে পারে।'],
  ['"নতুন বাকি" আর "মোট বাকি (শেষে)" এর পার্থক্য কী?', 'নতুন বাকি মানে ওই সময়ে যত নতুন বাকি লেখা হয়েছে। মোট বাকি (শেষে) মানে ওই মাস বা দিনের শেষে সব কাস্টমারের কাছে সব মিলিয়ে কত বাকি ছিল।'],
  ['কোনো মাসে সব সংখ্যা শূন্য দেখাচ্ছে', 'ওই সময়ে হয়তো কোনো বিক্রি বা মাল তোলা হয়নি, অথবা সিস্টেম চালুর আগের সময় বাছা হয়েছে। বছর আর মাস ঠিক বাছা হয়েছে কি না দেখুন।'],
  ['Excel দিয়ে পুরনো তারিখের মাল তুললে কোন তারিখ ধরা হয়?', 'Excel import-এ যেদিন ফাইলটা import করা হয়, সেই দিনের তারিখই বসে। ফাইলের ভেতরের কোনো তারিখ ধরা হয় না।']
 ],
 en: [
  ['Why does the profit in the graph not match the Dashboard?', 'The graph uses the buy price of each device (the price at the time of Stock In). If that is missing, the product buy price is used. If the two places use different rules, a small difference can appear.'],
  ['What is the difference between Due added and Outstanding at end?', 'Due added is the new due written in that period. Outstanding at end is the total due from all customers together at the end of that month or day.'],
  ['All numbers show zero for a month', 'Nothing may have been sold or stocked then, or the period is before the system started. Check that the year and month are chosen correctly.'],
  ['Which date is used when I stock old goods through Excel?', 'In Excel import, the date of the day you run the import is used. Dates inside the file are not used.']
 ]
};
UIFAQ.dashboard.bn.push(['বক্সের "গ্রাফে দেখুন" বাটন আসছে না', 'পেজ রিফ্রেশ করুন (Ctrl+F5)। তারপরও না এলে মেনুর Reports পেজ খুলে একই রিপোর্ট দেখুন।']);
UIFAQ.dashboard.en.push(['The View in graph button is missing on the boxes', 'Refresh the page (Ctrl+F5). If it still does not appear, open the Reports page from the menu to see the same reports.']);
/* OPT-CARDFAQ */
UIFAQ.dashboard.bn.push(['টাকার অবস্থার কার্ডে গ্রাফের বাটন আসছে না', 'Ctrl+F5 দিন। কার্ড লোড হওয়ার কয়েক সেকেন্ড পরে বাটন আসে। তারপরও না এলে Reports পেজে একই রিপোর্ট দেখুন।']);
UIFAQ.dashboard.en.push(['The graph button is missing on the money cards', 'Press Ctrl+F5. The button appears a few seconds after the cards load. If it still does not appear, see the same reports on the Reports page.']);
/* OPT-EXPFAQ */
UIFAQ.dashboard.bn.push(['Excel ফাইল নামছে না বা ফাঁকা আসছে', 'Export to Excel পপআপে সঠিক বছর ও মাস বেছেছেন কিনা দেখুন। ওই সময়ে কোনো লেনদেন না থাকলে শিটে শূন্য আসবে। তারপরও না হলে পেজ রিফ্রেশ (Ctrl+F5) করে আবার চেষ্টা করুন।']);
UIFAQ.dashboard.en.push(['The Excel file does not download or is empty', 'Check that you chose the right year and month in the Export to Excel popup. If nothing happened in that period the sheets show zero. If it still fails, refresh (Ctrl+F5) and try again.']);
UIFAQ.dashboard.bn.push(['বক্সের পপআপে "View a month" আসছে না', 'Ctrl+F5 দিন, তারপর বক্সে আবার চাপুন। ঘরটা পপআপ খোলার এক সেকেন্ডের মধ্যে আসে।']);
UIFAQ.dashboard.en.push(['The "View a month" row is missing in the popup', 'Press Ctrl+F5, then press the box again. The row appears within a second of the popup opening.']);
UIFAQ.reports.bn.push(['Net position কীভাবে হিসাব হয়?', 'প্রতিটা সময়ের শেষে সব কাস্টমারের মোট বাকি (পাওনা) থেকে সব সাপ্লায়ারের মোট দেনা বাদ দিয়ে। ঋণাত্মক হলে আপনার দেনা বেশি।']);
UIFAQ.reports.en.push(['How is Net position calculated?', 'At the end of each period: the total owed by all customers minus the total you owe all suppliers. Negative means you owe more than you are owed.']);
/* OPT-INVFAQ */
UIFAQ.invoices = {
 bn: [
  ['Customize invoice বাটন দেখছি না', 'বাটনটা শুধু অ্যাডমিনের জন্য। অ্যাডমিন দিয়ে লগইন করে Ctrl+F5 চাপুন।'],
  ['লোগো সেভ করেছি কিন্তু ইনভয়েসে আসছে না', 'ইনভয়েসটা বন্ধ করে Invoices পেজ থেকে আবার খুলুন। নতুন ট্যাবে খুলে Ctrl+F5 দিন। Save design চেপেছেন কিনা দেখুন, বার্তায় "Saved" আসবে।'],
  ['কোম্পানির নাম দুইবার আসছে', 'লোগোতেই নাম থাকলে "Hide the company name text" টিক দিন।'],
  ['লোগো ঝাপসা বা ছবি নিচ্ছে না', 'PNG, JPG বা WebP দিন। খুব সূক্ষ্ম ডিজাইনের ছবি ছোট করতে গিয়ে ঝাপসা হয়, তখন সহজ ছবি দিন।']
 ],
 en: [
  ['I cannot see the Customize invoice button', 'The button is for admins only. Sign in as an admin and press Ctrl+F5.'],
  ['I saved the logo but it does not show on the invoice', 'Close the invoice and open it again from the Invoices page. In a new tab press Ctrl+F5. Check that you pressed Save design and saw "Saved".'],
  ['The company name appears twice', 'If the logo already shows the name, tick "Hide the company name text".'],
  ['The logo looks blurry or will not load', 'Use a PNG, JPG or WebP file. Very fine artwork gets blurry when it is shrunk, so use a simpler picture.']
 ]
};
/* OPT-INVFAQ2 */
UIFAQ.invoices.bn.push(['Sell পেজের ইনভয়েসে নতুন লোগো আসছে না', 'Customize invoice-এ Save design চেপেছেন কিনা দেখুন। ইনভয়েসটা বন্ধ করে আবার খুলুন, তারপর Ctrl+F5 দিন।']);
UIFAQ.invoices.en.push(['The new logo does not show on the Sell page invoice', 'Check that you pressed Save design in Customize invoice. Close the invoice, open it again and press Ctrl+F5.']);
var UIFLOW = {
 bn: { t: 'প্রতিদিনের কাজের ক্রম', i: ['১) সকালে Dashboard দেখুন: Low stock আর বাকির তালিকা।', '২) নতুন মাল এলে Stock In-এ স্ক্যান করে তুলুন।', '৩) বিক্রির সময় Sell পেজে কাস্টমারের নাম লিখে স্ক্যান করুন, তারপর ইনভয়েস বানান।', '৪) ওয়ারেন্টির দাবি এলে Check পেজে কোড স্ক্যান করুন।', '৫) বাকি আদায় হলে Due Collection-এ লিখুন, সাপ্লায়ারকে দিলে Vendor Payables-এ লিখুন।'] },
 en: { t: 'Daily workflow', i: ['1) In the morning check the Dashboard: low stock and dues.', '2) When new goods arrive, scan them in on Stock In.', '3) When selling, type the customer name on Sell, scan, then create the invoice.', '4) For a warranty claim, scan the code on the Check page.', '5) Record collected dues in Due Collection and supplier payments in Vendor Payables.'] }
};

if (typeof module !== 'undefined' && module.exports) { module.exports = { UIFAQ: UIFAQ, UIFLOW: UIFLOW }; }

(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var btn = document.getElementById('optHelpBtn');
  if (!btn || typeof HELP === 'undefined') return;
  function mk(tag, txt, st) { var e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (st) e.style.cssText = st; return e; }
  function pageKey() {
    var p = location.pathname.replace(/\/+$/, '') || '/';
    if (p === '/' || p === '/dashboard') return 'dashboard';
    if (p.indexOf('/srm') === 0) { if (p === '/srm') return 'srm'; return /complaint/i.test(p) ? 'srmc' : 'srmcust'; }
    var k = p.slice(1).split('/')[0];
    return HELP[k] ? k : '';
  }
  var key = pageKey();
  var lang = 'en';
  try { lang = localStorage.getItem('optima_helplang') || 'en'; } catch (e) {}
  if (lang !== 'bn' && lang !== 'en') lang = 'en';
  var seen = false;
  try { seen = !!localStorage.getItem('optima_helpseen'); } catch (e) {}

  var st = document.createElement('style');
  st.textContent = '@keyframes ohxpulse{0%{box-shadow:0 0 0 0 rgba(0,163,224,.7)}70%{box-shadow:0 0 0 12px rgba(0,163,224,0)}100%{box-shadow:0 0 0 0 rgba(0,163,224,0)}}' +
    '.ohx-pulse{animation:ohxpulse 1.6s infinite}' +
    '.ohx details{border:1px solid rgba(124,196,255,.16);border-radius:14px;background:rgba(255,255,255,.035);margin:10px 0;overflow:hidden}' +
    '.ohx summary{cursor:pointer;padding:12px 16px;font-weight:800;font-size:15.5px;color:#9fd2ff;list-style:none}' +
    '.ohx summary::-webkit-details-marker{display:none}' +
    '.ohx summary:before{content:"\\25B8";display:inline-block;margin-right:8px;transition:transform .15s}' +
    '.ohx details[open]>summary:before{transform:rotate(90deg)}' +
    '.ohx .it{display:flex;gap:10px;align-items:flex-start;padding:7px 16px;line-height:1.65;font-size:14.5px;color:#e6edf7}' +
    '.ohx .nb{flex:0 0 auto;min-width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#16a34a,#4ade80);color:#fff;font-weight:800;font-size:12.5px;display:flex;align-items:center;justify-content:center;margin-top:2px}' +
    '.ohx .dot{flex:0 0 auto;width:7px;height:7px;border-radius:50%;background:#4ade80;margin-top:10px}' +
    '.ohx .qa{padding:2px 16px 12px}.ohx .qa b{display:block;color:#fff;font-size:14.5px;margin-top:8px}.ohx .qa span{display:block;color:#c3d3ec;font-size:14px;line-height:1.65;margin-top:2px}' +
    '.ohx input{width:100%;box-sizing:border-box;padding:11px 14px;border-radius:12px;border:1px solid rgba(124,196,255,.25);background:rgba(255,255,255,.06);color:#fff;font-size:15px;outline:none}';
  document.head.appendChild(st);
  if (!seen) btn.className = (btn.className ? btn.className + ' ' : '') + 'ohx-pulse';

  var ov = null;
  function close() { if (ov) { ov.parentNode.removeChild(ov); ov = null; document.body.style.overflow = ''; } }
  function item(txt) {
    var m = /^([0-9\u09E6-\u09EF]+)\)\s*(.*)$/.exec(txt);
    var r = mk('div', '', ''); r.className = 'it';
    if (m) { r.appendChild(mk('span', m[1])); r.firstChild.className = 'nb'; r.appendChild(mk('span', m[2])); }
    else { var d = mk('span', ''); d.className = 'dot'; r.appendChild(d); r.appendChild(mk('span', txt)); }
    r.setAttribute('data-t', txt.toLowerCase());
    return r;
  }
  function sec(title, items, open) {
    var d = document.createElement('details'); if (open) d.open = true;
    d.appendChild(mk('summary', title));
    var els = items.map(function (t) { var e = item(t); d.appendChild(e); return e; });
    return { el: d, items: els };
  }
  function faq(list) {
    var d = document.createElement('details');
    d.appendChild(mk('summary', lang === 'bn' ? 'সাধারণ প্রশ্ন ও উত্তর' : 'Common questions'));
    var els = list.map(function (x) {
      var w = mk('div', ''); w.className = 'qa'; w.appendChild(mk('b', x[0])); w.appendChild(mk('span', x[1]));
      w.setAttribute('data-t', (x[0] + ' ' + x[1]).toLowerCase()); d.appendChild(w); return w;
    });
    return { el: d, items: els };
  }
  function open() {
    if (ov) return;
    try { localStorage.setItem('optima_helpseen', '1'); } catch (e) {}
    btn.className = btn.className.replace(/\s*ohx-pulse/g, '');
    ov = mk('div', '', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:20500;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,6,16,.8)');
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var box = mk('div', '', 'width:100%;max-width:820px;max-height:94vh;display:flex;flex-direction:column;border-radius:22px;background:linear-gradient(160deg,#0d1a36,#081226);border:1px solid rgba(124,196,255,.25);box-shadow:0 30px 90px -20px rgba(22,163,74,.55);color:#e6edf7;box-sizing:border-box;overflow:hidden');
    box.className = 'ohx';
    var hd = mk('div', '', 'padding:18px 20px 12px;background:linear-gradient(135deg,rgba(10,102,255,.25),rgba(0,163,224,.08));border-bottom:1px solid rgba(124,196,255,.15)');
    var top = mk('div', '', 'display:flex;align-items:center;gap:12px;flex-wrap:wrap');
    top.appendChild(mk('div', '?', 'width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#16a34a,#4ade80);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#fff'));
    var ttl = mk('div', '', 'font-size:21px;font-weight:800;color:#fff;flex:1 1 200px');
    top.appendChild(ttl);
    var bb = mk('button', 'বাংলা'), be = mk('button', 'English'), bx = mk('button', '\u2715');
    [bb, be, bx].forEach(function (b) { b.type = 'button'; b.style.cssText = 'margin:0;padding:8px 14px;border:0;border-radius:10px;cursor:pointer;font-weight:700;font-size:14px;width:auto;color:#fff'; });
    top.appendChild(bb); top.appendChild(be); top.appendChild(bx);
    hd.appendChild(top);
    var sr = document.createElement('input'); sr.type = 'text'; sr.autocomplete = 'off'; sr.style.marginTop = '12px';
    hd.appendChild(sr);
    var body = mk('div', '', 'padding:6px 20px 18px;overflow:auto;flex:1 1 auto');
    var ft = mk('div', '', 'padding:9px 20px;font-size:12.5px;color:#8fa3c4;border-top:1px solid rgba(124,196,255,.12)');
    box.appendChild(hd); box.appendChild(body); box.appendChild(ft);
    var secs = [];
    function filter() {
      var q = sr.value.trim().toLowerCase();
      secs.forEach(function (s) {
        var any = false;
        s.items.forEach(function (e) { var show = !q || (e.getAttribute('data-t') || '').indexOf(q) >= 0; e.style.display = show ? '' : 'none'; if (show) any = true; });
        s.el.style.display = any ? '' : 'none';
        if (q && any) s.el.open = true;
      });
    }
    function paint() {
      var H = HELP[key] ? HELP[key][lang] : null;
      var bn = lang === 'bn';
      ttl.textContent = H ? H.t : (bn ? 'নির্দেশনা' : 'Instruction');
      bb.style.background = bn ? 'linear-gradient(135deg,#16a34a,#4ade80)' : 'rgba(255,255,255,.1)';
      be.style.background = !bn ? 'linear-gradient(135deg,#16a34a,#4ade80)' : 'rgba(255,255,255,.1)';
      bx.style.background = 'rgba(255,255,255,.1)';
      sr.placeholder = bn ? 'এই পেজের নির্দেশনায় খুঁজুন (যেমন: স্ক্যান, বাকি, ইনভয়েস)' : 'Search this page help (e.g. scan, due, invoice)';
      ft.textContent = bn ? 'Esc চাপলে বা বাইরে ক্লিক করলে বন্ধ হবে। নতুন কিছু বুঝতে সমস্যা হলে অ্যাডমিনকে জানান।' : 'Press Esc or click outside to close. If anything is unclear, ask your admin.';
      body.innerHTML = ''; secs = [];
      if (H) body.appendChild(mk('p', H.d, 'margin:12px 0 4px;color:#cfdcf2;font-size:15px;line-height:1.7'));
      else body.appendChild(mk('p', bn ? 'এই পেজের জন্য এখনও আলাদা নির্দেশনা লেখা হয়নি। বাঁ পাশের মেনু থেকে অন্য পেজে যান।' : 'No separate instruction has been written for this page yet. Use the menu on the left to open other pages.', 'margin:12px 0 4px;color:#cfdcf2;font-size:15px'));
      if (H) H.s.forEach(function (x, i) { var s = sec(x[0], x[1], true); secs.push(s); body.appendChild(s.el); });
      if (UIFAQ[key] && UIFAQ[key][lang]) { var f = faq(UIFAQ[key][lang]); secs.push(f); body.appendChild(f.el); }
      var fl = sec(UIFLOW[lang].t, UIFLOW[lang].i, false); secs.push(fl); body.appendChild(fl.el);
      filter();
    }
    bb.onclick = function () { lang = 'bn'; try { localStorage.setItem('optima_helplang', 'bn'); } catch (e) {} sr.value = ''; paint(); };
    be.onclick = function () { lang = 'en'; try { localStorage.setItem('optima_helplang', 'en'); } catch (e) {} sr.value = ''; paint(); };
    bx.onclick = close; sr.oninput = filter;
    ov.appendChild(box); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    paint();
  }
  btn.onclick = open;
})();
/* OPT-LANGEN */
