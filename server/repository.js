export function createRepository(db) {
  return {
    async findAdmin(email) {
      const { rows } = await db.query('SELECT id, email, name, password_hash FROM admins WHERE email = $1', [email]);
      return rows[0] || null;
    },
    async listMenu({ search = '', category = '', availability = '' } = {}) {
      const { rows } = await db.query(`SELECT id, name, description, category, price, available, created_at AS "createdAt" FROM menu_items WHERE ($1 = '' OR name ILIKE '%' || $1 || '%') AND ($2 = '' OR category = $2) AND ($3 = '' OR available = ($3 = 'Available')) ORDER BY created_at DESC, id DESC`, [search, category, availability]);
      return rows;
    },
    async createMenu(item) {
      const { rows } = await db.query('INSERT INTO menu_items (name, description, category, price) VALUES ($1, $2, $3, $4) RETURNING id, name, description, category, price, available, created_at AS "createdAt"', [item.name, item.description, item.category, item.price]);
      return rows[0];
    },
    async updateMenu(id, item) {
      const { rows } = await db.query('UPDATE menu_items SET name = $1, description = $2, category = $3, price = $4, updated_at = NOW() WHERE id = $5 RETURNING id, name, description, category, price, available, created_at AS "createdAt"', [item.name, item.description, item.category, item.price, id]);
      return rows[0] || null;
    },
    async setAvailability(id, available) {
      const { rows } = await db.query('UPDATE menu_items SET available = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, description, category, price, available, created_at AS "createdAt"', [available, id]);
      return rows[0] || null;
    },
    async deleteMenu(id) {
      const result = await db.query('DELETE FROM menu_items WHERE id = $1', [id]);
      return result.rowCount > 0;
    },
    async menuStats() {
      const { rows } = await db.query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE available)::int AS available, COUNT(*) FILTER (WHERE NOT available)::int AS unavailable FROM menu_items');
      return rows[0];
    },
    async listOrders({ search = '', status = '' } = {}) {
      const { rows } = await db.query(`SELECT o.order_number AS "orderNumber", o.customer_name AS "customerName", o.customer_email AS "customerEmail", o.source, o.status, o.created_at AS "createdAt", o.total_amount AS "totalAmount", COUNT(i.id)::int AS "itemCount" FROM orders o LEFT JOIN order_items i ON i.order_id = o.id WHERE ($1 = '' OR o.order_number ILIKE '%' || $1 || '%' OR o.customer_name ILIKE '%' || $1 || '%') AND ($2 = '' OR o.status = $2) GROUP BY o.id ORDER BY o.created_at DESC`, [search, status]);
      return rows;
    },
    async findOrder(orderNumber) {
      const { rows } = await db.query('SELECT order_number AS "orderNumber", customer_name AS "customerName", customer_email AS "customerEmail", source, status, created_at AS "createdAt", total_amount AS "totalAmount" FROM orders WHERE order_number = $1', [orderNumber]);
      if (!rows[0]) return null;
      const order = rows[0];
      const items = await db.query('SELECT name, category, quantity, unit_price AS "unitPrice", modifications FROM order_items WHERE order_id = (SELECT id FROM orders WHERE order_number = $1) ORDER BY id', [orderNumber]);
      return { ...order, items: items.rows };
    },
    async updateOrderStatus(orderNumber, status) {
      const { rows } = await db.query('UPDATE orders SET status = $1 WHERE order_number = $2 RETURNING order_number AS "orderNumber", customer_name AS "customerName", customer_email AS "customerEmail", source, status, created_at AS "createdAt", total_amount AS "totalAmount"', [status, orderNumber]);
      return rows[0] || null;
    },
    async orderStats() {
      const { rows } = await db.query('SELECT COUNT(*)::int AS total FROM orders');
      return rows[0];
    },
  };
}
