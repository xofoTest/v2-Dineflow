import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const schemaPath = resolve(process.cwd(), 'server/db/schema.sql');

describe('PostgreSQL compatibility migration', () => {
  it('backfills legacy order dates and identifiers before creating dependent indexes', async () => {
    const schema = await readFile(schemaPath, 'utf8');
    const addCreatedAt = schema.indexOf('ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_at');
    const backfillPlacedAt = schema.indexOf('COALESCE(created_at, placed_at, NOW())');
    const createdAtIndex = schema.indexOf('CREATE INDEX IF NOT EXISTS orders_created_at_idx');
    expect(addCreatedAt).toBeGreaterThanOrEqual(0);
    expect(backfillPlacedAt).toBeGreaterThan(addCreatedAt);
    expect(createdAtIndex).toBeGreaterThan(backfillPlacedAt);
    expect(schema).toContain('UPDATE orders SET order_number = id::text WHERE order_number IS NULL');
  });

  it('preserves legacy order item names and supplies missing detail fields', async () => {
    const schema = await readFile(schemaPath, 'utf8');
    expect(schema).toContain("UPDATE order_items SET name = COALESCE(name, item_name) WHERE name IS NULL");
    expect(schema).toContain("UPDATE order_items SET category = 'Main Course' WHERE category IS NULL");
    expect(schema).toContain("UPDATE order_items SET modifications = 'No modifications' WHERE modifications IS NULL");
  });

  it('seeds the legacy required placed_at column from the canonical order date', async () => {
    const seed = await readFile(resolve(process.cwd(), 'server/db/seed.js'), 'utf8');
    expect(seed).toContain('created_at, total_amount, placed_at) VALUES ($1, $1, $2, $3, $4, $5, $6, $7, $6)');
    expect(seed).toContain('order_items (order_id, name, item_name, category, quantity, unit_price, modifications) VALUES ($1, $2, $2, $3, $4, $5, $6)');
  });
});
