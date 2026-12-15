CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model TEXT NOT NULL,
  kleur TEXT NOT NULL,
  maat TEXT NOT NULL,
  klant TEXT NOT NULL DEFAULT 'Algemeen',
  inkoop REAL NOT NULL DEFAULT 0,
  verkoop REAL NOT NULL DEFAULT 0,
  voorraad INTEGER NOT NULL DEFAULT 0,
  minimum INTEGER NOT NULL DEFAULT 5,
  actief INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  betaalwijze TEXT NOT NULL,
  totaal REAL NOT NULL,
  winst REAL NOT NULL,
  klant_naam TEXT,
  telefoon TEXT,
  verkoper TEXT,
  geannuleerd INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sale_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  aantal INTEGER NOT NULL,
  prijs REAL NOT NULL,
  inkoop REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  delta INTEGER NOT NULL,
  reden TEXT NOT NULL,
  door TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_lines_sale ON sale_lines(sale_id);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  klant_naam TEXT NOT NULL,
  telefoon TEXT,
  opmerking TEXT,
  status TEXT NOT NULL DEFAULT 'besteld',   -- besteld | klaar | opgehaald | geannuleerd
  verkoper TEXT,
  klaar_at TEXT,
  afgerond_at TEXT,
  sale_id INTEGER REFERENCES sales(id)
);
CREATE TABLE IF NOT EXISTS order_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  aantal INTEGER NOT NULL,
  prijs REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_lines_order ON order_lines(order_id);

CREATE TABLE IF NOT EXISTS aanvragen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  naam TEXT NOT NULL,
  email TEXT NOT NULL,
  appnummer TEXT NOT NULL,
  vraag TEXT NOT NULL,
  afgehandeld INTEGER NOT NULL DEFAULT 0
);
