const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
const db = new Database(path.join(__dirname, 'data', 'optimasn.db'));
db.pragma('journal_mode = WAL');
db.pragma('synchronous = FULL'); /* OPT-DURABLE */
db.exec(`
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  model TEXT,
  buy_price REAL NOT NULL DEFAULT 0,
  sell_price REAL NOT NULL DEFAULT 0,
  warranty_months INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  status TEXT NOT NULL DEFAULT 'in_stock',
  stocked_at TEXT DEFAULT CURRENT_TIMESTAMP,
  sold_at TEXT,
  sold_price REAL,
  customer TEXT,
  warranty_months INTEGER DEFAULT 0,
  warranty_expiry TEXT
);
CREATE TABLE IF NOT EXISTS codes(
  code TEXT PRIMARY KEY,
  label TEXT,
  item_id INTEGER NOT NULL REFERENCES items(id)
);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS scanners(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Handheld laser',
  connection TEXT NOT NULL DEFAULT 'usb',
  role TEXT NOT NULL DEFAULT 'any',
  prefix TEXT NOT NULL DEFAULT '',
  suffix TEXT NOT NULL DEFAULT '',
  baud INTEGER NOT NULL DEFAULT 9600,
  enabled INTEGER NOT NULL DEFAULT 1,
  scans INTEGER NOT NULL DEFAULT 0,
  last_used TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
try { db.exec('ALTER TABLE items ADD COLUMN stocked_scanner TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN sold_scanner TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN stocked_time TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN sold_time TEXT'); } catch (e) {}
try { db.exec("UPDATE items SET stocked_time=datetime(stocked_at,'localtime') WHERE stocked_time IS NULL AND stocked_at IS NOT NULL"); } catch (e) {}
/* OPT-FINANCE-1 */
db.exec(`
CREATE TABLE IF NOT EXISTS vendors(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT DEFAULT '', company TEXT DEFAULT '', address TEXT DEFAULT '', note TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ledger(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  party_type TEXT NOT NULL DEFAULT '',
  party_id INTEGER,
  party_name TEXT DEFAULT '',
  ref TEXT DEFAULT '',
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  due REAL NOT NULL DEFAULT 0,
  method TEXT DEFAULT '',
  note TEXT DEFAULT '',
  user TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_ledger_party ON ledger(party_type, party_id);
CREATE INDEX IF NOT EXISTS ix_ledger_at ON ledger(at);
`);
try { db.exec('ALTER TABLE items ADD COLUMN vendor_id INTEGER'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN buy_cost REAL'); } catch (e) {}
try { db.exec('ALTER TABLE items ADD COLUMN purchase_ref TEXT'); } catch (e) {}
try { db.exec('UPDATE items SET buy_cost=(SELECT buy_price FROM products WHERE products.id=items.product_id) WHERE buy_cost IS NULL'); } catch (e) {}
try { db.exec("INSERT OR IGNORE INTO vendors(name) SELECT DISTINCT TRIM(vendor) FROM items WHERE TRIM(IFNULL(vendor,''))<>''"); } catch (e) {}
try { db.exec("UPDATE items SET vendor_id=(SELECT id FROM vendors WHERE name=TRIM(items.vendor)) WHERE vendor_id IS NULL AND TRIM(IFNULL(vendor,''))<>''"); } catch (e) {}
module.exports = db;