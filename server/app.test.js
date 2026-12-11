import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { createApp } from './app.js';

let password;
let app;
let admin;
let menu;
let orders;
let nextId;

beforeAll(async () => { password = randomBytes(32).toString('base64url'); admin = { id: 1, email: 'admin@example.test', name: 'Test Admin', password_hash: await bcrypt.hash(password, 4) }; });
beforeEach(() => {
  menu = [];
  orders = [{ orderNumber: 'DF-2001', customerName: 'Customer One', customerEmail: 'one@example.test', status: 'Pending', createdAt: new Date().toISOString(), totalAmount: 18.5, itemCount: 1, items: [{ name: 'Soup', category: 'Starters', quantity: 1, unitPrice: 18.5, modifications: 'No modifications' }] }];
  nextId = 1;
  const repository = {
    findAdmin: async (email) => email === admin.email ? admin : null,
    listMenu: async ({ search = '', category = '', availability = '' } = {}) => menu.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()) && (!category || item.category === category) && (!availability || item.available === (availability === 'Available'))),
    createMenu: async (item) => { const saved = { ...item, id: nextId++, available: true, createdAt: new Date().toISOString() }; menu.push(saved); return saved; },
    updateMenu: async (id, item) => { const index = menu.findIndex((entry) => entry.id === Number(id)); if (index < 0) return null; menu[index] = { ...menu[index], ...item }; return menu[index]; },
    setAvailability: async (id, available) => { const item = menu.find((entry) => entry.id === Number(id)); if (!item) return null; item.available = available; return item; },
    deleteMenu: async (id) => { const prior = menu.length; menu = menu.filter((item) => item.id !== Number(id)); return menu.length !== prior; },
    menuStats: async () => ({ total: menu.length, available: menu.filter((item) => item.available).length, unavailable: menu.filter((item) => !item.available).length }),
    listOrders: async ({ search = '', status = '' } = {}) => orders.filter((order) => `${order.orderNumber} ${order.customerName}`.toLowerCase().includes(search.toLowerCase()) && (!status || order.status === status)),
    findOrder: async (number) => orders.find((order) => order.orderNumber === number) || null,
    updateOrderStatus: async (number, status) => { const order = orders.find((entry) => entry.orderNumber === number); if (!order) return null; order.status = status; return order; },
    orderStats: async () => ({ total: orders.length }),
  };
  app = createApp({ repository, sessionSecret: randomBytes(48).toString('base64url'), production: false });
});

async function signedIn() {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: admin.email, password }).expect(200);
  return agent;
}

describe('DineFlow admin API', () => {
  it('protects management APIs and rejects invalid credentials', async () => {
    await request(app).get('/api/menu').expect(401);
    const response = await request(app).post('/api/auth/login').send({ email: admin.email, password: randomBytes(32).toString('base64url') }).expect(401);
    expect(response.body.error).toMatch(/couldn’t find an account/i);
  });

  it('limits repeated login attempts and reports when another attempt is allowed', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) await request(app).post('/api/auth/login').send({ email: admin.email, password: 'wrong-password' }).expect(401);
    const blocked = await request(app).post('/api/auth/login').send({ email: admin.email, password: 'wrong-password' }).expect(429);
    expect(blocked.headers['retry-after']).toBeTruthy();
    expect(blocked.body.error).toMatch(/too many sign-in attempts/i);
  });

  it('does not count successful logins and resets prior failed attempts after success', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await request(app).post('/api/auth/login').send({ email: admin.email, password: 'wrong-password' }).expect(401);
    }
    await request(app).post('/api/auth/login').send({ email: admin.email, password }).expect(200);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post('/api/auth/login').send({ email: admin.email, password }).expect(200);
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post('/api/auth/login').send({ email: admin.email, password: 'wrong-password' }).expect(401);
    }
    await request(app).post('/api/auth/login').send({ email: admin.email, password: 'wrong-password' }).expect(429);
  });

  it('creates validated menu items and supports search, filters, availability, and deletion', async () => {
    const agent = await signedIn();
    await agent.post('/api/menu').send({ name: ' ', description: '', category: 'Other', price: 0 }).expect(422);
    const created = await agent.post('/api/menu').send({ name: 'Garden Salad', description: 'Greens and herbs', category: 'Starters', price: 12.5 }).expect(201);
    const id = created.body.item.id;
    await agent.get('/api/menu?search=garden&category=Starters&availability=Available').expect(200).expect(({ body }) => expect(body.items).toHaveLength(1));
    await agent.patch(`/api/menu/${id}/availability`).send({ available: false }).expect(200);
    await agent.get('/api/menu?availability=Unavailable').expect(200).expect(({ body }) => expect(body.items[0].available).toBe(false));
    await agent.put(`/api/menu/${id}`).send({ name: 'Herb Salad', description: 'Fresh greens', category: 'Starters', price: 13 }).expect(200);
    await agent.delete(`/api/menu/${id}`).expect(204);
    await agent.get('/api/menu').expect(200).expect(({ body }) => expect(body.items).toHaveLength(0));
  });

  it('provides persistent order details and validates status updates', async () => {
    const agent = await signedIn();
    await agent.get('/api/orders?search=customer&status=Pending').expect(200).expect(({ body }) => expect(body.orders).toHaveLength(1));
    await agent.get('/api/orders/DF-2001').expect(200).expect(({ body }) => {
      expect(body.order.items[0].name).toBe('Soup');
      expect(Number(body.order.totalAmount)).toBe(18.5);
    });
    await agent.patch('/api/orders/DF-2001/status').send({ status: 'Cooking' }).expect(422);
    await agent.patch('/api/orders/DF-2001/status').send({ status: 'Preparing' }).expect(200);
    await agent.get('/api/orders/DF-2001').expect(200).expect(({ body }) => expect(body.order.status).toBe('Preparing'));
    await agent.get('/api/dashboard').expect(200).expect(({ body }) => { expect(body.totalOrders).toBe(1); expect(body.recentOrders).toHaveLength(1); });
  });

  it('ends the session on logout', async () => {
    const agent = await signedIn();
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/menu').expect(401);
  });
});
