import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';

const samples = [
  ['Burrata & Heirloom Tomato', 'Local tomatoes, basil oil, grilled sourdough', 'Starters', 16, true],
  ['Crispy Calamari', 'Calabrian chili, lemon, parsley', 'Starters', 14.5, true],
  ['Wild Mushroom Risotto', 'Arborio rice, porcini, aged parmesan', 'Main Course', 24, true],
  ['Roasted Salmon', 'Farro, fennel, citrus beurre blanc', 'Main Course', 29, false],
  ['Lemon Olive Oil Cake', 'Whipped mascarpone, candied lemon', 'Desserts', 11, true],
  ['Blood Orange Spritz', 'Blood orange, prosecco, rosemary', 'Beverages', 13, false],
];
const orderSamples = [
  { number: 'DF-1082', customer: 'Emma Chen', email: 'emma.chen@email.com', status: 'Pending', total: 48.5, minutes: 0, items: [['Burrata & Heirloom Tomato', 'Starter', 1, 16, 'No modifications'], ['Wild Mushroom Risotto', 'Main Course', 1, 24, 'Extra parmesan'], ['Blood Orange Spritz', 'Beverages', 1, 8.5, 'No modifications']] },
  { number: 'DF-1081', customer: 'Marcus Reed', email: 'marcus.reed@email.com', status: 'Preparing', total: 72, minutes: 16, items: [['Roasted Salmon', 'Main Course', 2, 29, 'No modifications'], ['Lemon Olive Oil Cake', 'Desserts', 1, 11, 'No modifications'], ['Crispy Calamari', 'Starter', 1, 3, 'No modifications']] },
  { number: 'DF-1080', customer: 'Sophie Williams', email: 'sophie.williams@email.com', status: 'Ready', total: 36.75, minutes: 34, items: [['Wild Mushroom Risotto', 'Main Course', 1, 24, 'No modifications'], ['Crispy Calamari', 'Starter', 1, 12.75, 'No modifications']] },
  { number: 'DF-1079', customer: 'James Lee', email: 'james.lee@email.com', status: 'Delivered', total: 54.25, minutes: 48, items: [['Roasted Salmon', 'Main Course', 1, 29, 'No modifications'], ['Burrata & Heirloom Tomato', 'Starter', 1, 16, 'No modifications'], ['Lemon Olive Oil Cake', 'Desserts', 1, 9.25, 'No modifications']] },
  { number: 'DF-1078', customer: 'Ava Patel', email: 'ava.patel@email.com', status: 'Confirmed', total: 29, minutes: 71, items: [['Wild Mushroom Risotto', 'Main Course', 1, 24, 'No modifications'], ['Blood Orange Spritz', 'Beverages', 1, 5, 'No modifications']] },
  { number: 'DF-1077', customer: 'Noah Thomas', email: 'noah.thomas@email.com', status: 'Cancelled', total: 18, minutes: 93, items: [['Crispy Calamari', 'Starter', 1, 18, 'No modifications']] },
];

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) {
  throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters before seeding.');
}
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await client.query('INSERT INTO admins (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash', [process.env.ADMIN_EMAIL.toLowerCase(), process.env.ADMIN_NAME || 'Jordan Miller', hash]);
  if ((await client.query('SELECT COUNT(*)::int AS count FROM menu_items')).rows[0].count === 0) {
    for (const [name, description, category, price, available] of samples) {
      await client.query('INSERT INTO menu_items (name, description, category, price, available) VALUES ($1, $2, $3, $4, $5)', [name, description, category, price, available]);
    }
  }
  for (const order of orderSamples) {
    const date = new Date(Date.now() - order.minutes * 60_000);
    const saved = await client.query('INSERT INTO orders (id, order_number, customer_name, customer_email, source, status, created_at, total_amount, placed_at) VALUES ($1, $1, $2, $3, $4, $5, $6, $7, $6) ON CONFLICT (order_number) DO UPDATE SET customer_name = EXCLUDED.customer_name RETURNING id', [order.number, order.customer, order.email, 'In restaurant', order.status, date, order.total]);
    const orderId = saved.rows[0].id;
    await client.query('DELETE FROM order_items WHERE order_id = $1', [orderId]);
    for (const [name, category, quantity, unitPrice, modifications] of order.items) {
      await client.query('INSERT INTO order_items (order_id, name, item_name, category, quantity, unit_price, modifications) VALUES ($1, $2, $2, $3, $4, $5, $6)', [orderId, name, category, quantity, unitPrice, modifications]);
    }
  }
  await client.query('COMMIT');
  console.log('Admin account and sample menu and orders are ready.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
