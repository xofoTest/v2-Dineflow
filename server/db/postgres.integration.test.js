import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { createRepository } from '../repository.js';

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)('isolated PostgreSQL migration and repository integration', () => {
  it('migrates legacy order data and exercises repository queries against PostgreSQL', async () => {
    const schemaName = `dineflow_test_${randomUUID().replaceAll('-', '')}`;
    const adminPool = new pg.Pool({ connectionString: databaseUrl });
    let scopedPool;
    try {
      await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
      scopedPool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schemaName}` });
      await scopedPool.query(`CREATE TABLE orders (id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, status TEXT NOT NULL, total_amount NUMERIC NOT NULL, placed_at TIMESTAMPTZ NOT NULL)`);
      await scopedPool.query(`CREATE TABLE order_items (id BIGSERIAL PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), item_name TEXT NOT NULL, quantity INTEGER NOT NULL, unit_price NUMERIC NOT NULL)`);
      await scopedPool.query(`INSERT INTO orders (id, customer_name, status, total_amount, placed_at) VALUES ('legacy-1', 'Legacy Customer', 'Pending', 12.50, '2024-01-02T03:04:05Z')`);
      await scopedPool.query(`INSERT INTO order_items (order_id, item_name, quantity, unit_price) VALUES ('legacy-1', 'Legacy Soup', 1, 12.50)`);
      const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
      await scopedPool.query(schema);
      await scopedPool.query(schema);

      const repo = createRepository(scopedPool);
      const legacy = await repo.findOrder('legacy-1');
      expect(legacy.orderNumber).toBe('legacy-1');
      expect(new Date(legacy.createdAt).toISOString()).toBe('2024-01-02T03:04:05.000Z');
      expect(legacy.items[0].name).toBe('Legacy Soup');
      const item = await repo.createMenu({ name: 'Test Salad', description: 'Greens', category: 'Starters', price: 8.5 });
      expect((await repo.listMenu({ search: 'salad', category: 'Starters' })).map(({ id }) => id)).toContain(item.id);
      await repo.setAvailability(item.id, false);
      expect((await repo.menuStats()).unavailable).toBe(1);
      await repo.updateOrderStatus('legacy-1', 'Preparing');
      expect((await repo.listOrders({ status: 'Preparing' }))[0].orderNumber).toBe('legacy-1');
      expect((await repo.orderStats()).total).toBe(1);
    } finally {
      await scopedPool?.end();
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await adminPool.end();
    }
  });
});
