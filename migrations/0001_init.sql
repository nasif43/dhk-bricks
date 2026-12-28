-- Dhaka Brick D1 Schema & Seed Catalog

CREATE TABLE IF NOT EXISTS products (
	id TEXT PRIMARY KEY,
	slug TEXT UNIQUE NOT NULL,
	category TEXT NOT NULL CHECK (category IN ('brick', 'merch')),
	finish TEXT NOT NULL CHECK (finish IN ('metallic', 'gradient', 'custom', 'merch')),
	title TEXT NOT NULL,
	subtitle TEXT NOT NULL,
	description TEXT NOT NULL,
	weight_kg REAL NOT NULL DEFAULT 0,
	price_bdt INTEGER,
	image_url TEXT,
	accent_hex TEXT NOT NULL,
	sort_order INTEGER NOT NULL DEFAULT 0,
	active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS game_sessions (
	id TEXT PRIMARY KEY,
	words_json TEXT NOT NULL,
	board_created_at INTEGER NOT NULL,
	client_ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_ip_time
	ON game_sessions (client_ip_hash, board_created_at);

CREATE TABLE IF NOT EXISTS discount_codes (
	id TEXT PRIMARY KEY,
	code TEXT UNIQUE NOT NULL,
	session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
	matched_phrase TEXT NOT NULL,
	discount_percent INTEGER NOT NULL CHECK (discount_percent IN (10, 15, 20)),
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'expired', 'superseded')),
	created_at INTEGER NOT NULL,
	expires_at INTEGER NOT NULL,
	redeemed_at INTEGER,
	redeemed_order_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_discount_codes_session
	ON discount_codes (session_id, status);

CREATE TABLE IF NOT EXISTS orders (
	id TEXT PRIMARY KEY,
	customer_name TEXT NOT NULL,
	customer_email TEXT NOT NULL,
	customer_phone TEXT NOT NULL,
	shipping_country TEXT NOT NULL,
	shipping_city TEXT NOT NULL,
	shipping_address TEXT NOT NULL,
	custom_notes TEXT,
	payment_method TEXT NOT NULL DEFAULT 'payment_on_delivery',
	pricing_status TEXT NOT NULL DEFAULT 'confirm_on_delivery',
	currency TEXT NOT NULL DEFAULT 'BDT',
	items_json TEXT NOT NULL,
	total_weight_kg REAL NOT NULL,
	subtotal_bdt INTEGER,
	discount_code TEXT,
	discount_percent INTEGER NOT NULL DEFAULT 0,
	discount_bdt INTEGER,
	total_bdt INTEGER,
	status TEXT NOT NULL DEFAULT 'pending_confirmation',
	created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
	ON orders (created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
	product_id TEXT NOT NULL,
	product_title TEXT NOT NULL,
	finish TEXT NOT NULL,
	quantity INTEGER NOT NULL CHECK (quantity > 0),
	unit_price_bdt INTEGER,
	custom_paint_note TEXT
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
	ON order_items (order_id);

-- Initial Dhaka Brick catalog.
-- Prices are NULL intentionally until final retail BDT pricing is approved;
-- setting price_bdt on any row automatically enables exact subtotal/discount math server-side.
INSERT OR IGNORE INTO products
	(id, slug, category, finish, title, subtitle, description, weight_kg, price_bdt, image_url, accent_hex, sort_order, active)
VALUES
	(
		'brick-metallic-gold',
		'metallic-gold-dhaka-brick',
		'brick',
		'metallic',
		'Metallic Dhaka Brick',
		'Gold finish · 3 kg',
		'Kiln-fired Number 1 Dhaka clay brick finished in metallic gold leaf paint. Ships worldwide; final freight quoted at confirmation.',
		3.0,
		NULL,
		'/assets/dhaka-gold-800.webp',
		'#b8892a',
		1,
		1
	),
	(
		'brick-gradient',
		'gradient-dhaka-brick',
		'brick',
		'gradient',
		'Gradient Dhaka Brick',
		'Two-tone studio finish · 3 kg',
		'Original 3 kg Dhaka clay brick hand-sprayed in smooth horizon gradients. Add your preferred color transition in order notes.',
		3.0,
		NULL,
		NULL,
		'#217a73',
		2,
		1
	),
	(
		'brick-custom-painted',
		'custom-painted-brick',
		'brick',
		'custom',
		'Custom Painted Brick',
		'Dhaka or Hero stamp · 3 kg',
		'Made-to-order paint job for Dhaka and Hero bricks. Share colors, lettering finish, or exhibition brief before dispatch.',
		3.0,
		NULL,
		'/assets/brb-brick.jpg',
		'#b85332',
		3,
		1
	),
	(
		'merch-edition',
		'dhaka-brick-merchandise',
		'merch',
		'merch',
		'Dhaka Brick Merchandise',
		'Studio editions & printed goods',
		'Reserve prints, apparel, and studio objects from the Dhaka Brick archive. Specify your item or size preference in the order note.',
		0.5,
		NULL,
		NULL,
		'#2c2520',
		4,
		1
	);
