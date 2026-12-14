CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS menu_items (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Starters', 'Main Course', 'Desserts', 'Beverages')),
  price NUMERIC(10,2) NOT NULL CHECK (price > 0),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Keep text IDs so databases created by earlier DineFlow builds and their order-item
-- foreign keys remain intact while exposing order_number as the public order ID.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'In restaurant',
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Confirmed', 'Preparing', 'Ready', 'Delivered', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0)
);
CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Main Course',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  modifications TEXT NOT NULL DEFAULT 'No modifications'
);

-- Bring forward databases created before orders had public numbers and canonical dates.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'In restaurant';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS placed_at TIMESTAMPTZ;
UPDATE orders SET order_number = id::text WHERE order_number IS NULL;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'orders' AND column_name = 'placed_at') THEN
    EXECUTE 'UPDATE orders SET created_at = COALESCE(created_at, placed_at, NOW()) WHERE created_at IS NULL';
  ELSE
    UPDATE orders SET created_at = NOW() WHERE created_at IS NULL;
  END IF;
END $$;
ALTER TABLE orders ALTER COLUMN order_number SET NOT NULL;
ALTER TABLE orders ALTER COLUMN created_at SET DEFAULT NOW();
ALTER TABLE orders ALTER COLUMN created_at SET NOT NULL;

-- Older order-item rows called their snapshot column item_name and had no category/modifiers.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS item_name TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS modifications TEXT DEFAULT 'No modifications';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'order_items' AND column_name = 'item_name') THEN
    EXECUTE 'UPDATE order_items SET name = COALESCE(name, item_name) WHERE name IS NULL';
  END IF;
END $$;
UPDATE order_items SET name = 'Order item' WHERE name IS NULL;
UPDATE order_items SET category = 'Main Course' WHERE category IS NULL;
UPDATE order_items SET modifications = 'No modifications' WHERE modifications IS NULL;
ALTER TABLE order_items ALTER COLUMN name SET NOT NULL;
ALTER TABLE order_items ALTER COLUMN category SET DEFAULT 'Main Course';
ALTER TABLE order_items ALTER COLUMN category SET NOT NULL;
ALTER TABLE order_items ALTER COLUMN modifications SET DEFAULT 'No modifications';
ALTER TABLE order_items ALTER COLUMN modifications SET NOT NULL;

CREATE INDEX IF NOT EXISTS menu_items_name_idx ON menu_items (LOWER(name));
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_number_idx ON orders (order_number);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
