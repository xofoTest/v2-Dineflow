import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import { MENU_CATEGORIES, ORDER_STATUSES, isValidStatus, validateMenuItem } from './domain.js';

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const validId = (id) => /^\d+$/.test(id) && Number(id) > 0;

export function createApp({ repository, sessionStore, sessionSecret = process.env.SESSION_SECRET, production = process.env.NODE_ENV === 'production' }) {
  if (!repository) throw new Error('A repository is required.');
  if (!sessionSecret || sessionSecret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  app.use(session({
    name: 'dineflow.sid', secret: sessionSecret, store: sessionStore, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 8 * 60 * 60 * 1000 },
  }));
  const loginAttempts = new Map();
  const recordFailedLogin = (ip) => {
    const now = Date.now();
    const attempt = loginAttempts.get(ip);
    loginAttempts.set(ip, attempt && attempt.resetAt > now
      ? { ...attempt, count: attempt.count + 1 }
      : { count: 1, resetAt: now + 15 * 60 * 1000 });
  };
  app.use('/api/auth/login', (req, res, next) => {
    const now = Date.now();
    for (const [ip, attempt] of loginAttempts) if (attempt.resetAt <= now) loginAttempts.delete(ip);
    const ip = req.ip;
    const attempt = loginAttempts.get(ip);
    if (attempt?.count >= 5) {
      res.set('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many sign-in attempts. Please try again later.' });
    }
    next();
  });
  const requireAdmin = (req, res, next) => req.session.admin ? next() : res.status(401).json({ error: 'Please sign in to continue.' });

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/auth/me', (req, res) => res.json({ admin: req.session.admin || null }));
  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      recordFailedLogin(req.ip);
      return res.status(400).json({ error: 'Enter your email and password.' });
    }
    const admin = await repository.findAdmin(email);
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      recordFailedLogin(req.ip);
      return res.status(401).json({ error: 'We couldn’t find an account with those details. Please try again.' });
    }
    loginAttempts.delete(req.ip);
    await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
    req.session.admin = { id: admin.id, email: admin.email, name: admin.name };
    res.json({ admin: req.session.admin });
  }));
  app.post('/api/auth/logout', (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie('dineflow.sid', { httpOnly: true, sameSite: 'lax', secure: production });
      res.status(204).end();
    });
  });

  app.use('/api', requireAdmin);
  app.get('/api/dashboard', asyncRoute(async (_req, res) => {
    const [menu, orders, recentOrders] = await Promise.all([repository.menuStats(), repository.orderStats(), repository.listOrders()]);
    res.json({ menu, totalOrders: orders.total, recentOrders: recentOrders.slice(0, 5) });
  }));
  app.get('/api/menu', asyncRoute(async (req, res) => {
    const category = typeof req.query.category === 'string' && MENU_CATEGORIES.includes(req.query.category) ? req.query.category : '';
    const availability = ['Available', 'Unavailable'].includes(req.query.availability) ? req.query.availability : '';
    res.json({ items: await repository.listMenu({ search: String(req.query.search || '').slice(0, 120), category, availability }) });
  }));
  app.post('/api/menu', asyncRoute(async (req, res) => {
    const result = validateMenuItem(req.body);
    if (!result.valid) return res.status(422).json({ error: 'Check the menu item details.', fields: result.errors });
    res.status(201).json({ item: await repository.createMenu(result.value) });
  }));
  app.put('/api/menu/:id', asyncRoute(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid menu item.' });
    const result = validateMenuItem(req.body);
    if (!result.valid) return res.status(422).json({ error: 'Check the menu item details.', fields: result.errors });
    const item = await repository.updateMenu(req.params.id, result.value);
    return item ? res.json({ item }) : res.status(404).json({ error: 'Menu item not found.' });
  }));
  app.patch('/api/menu/:id/availability', asyncRoute(async (req, res) => {
    if (!validId(req.params.id) || typeof req.body?.available !== 'boolean') return res.status(400).json({ error: 'Choose a valid availability.' });
    const item = await repository.setAvailability(req.params.id, req.body.available);
    return item ? res.json({ item }) : res.status(404).json({ error: 'Menu item not found.' });
  }));
  app.delete('/api/menu/:id', asyncRoute(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid menu item.' });
    const deleted = await repository.deleteMenu(req.params.id);
    return deleted ? res.status(204).end() : res.status(404).json({ error: 'Menu item not found.' });
  }));
  app.get('/api/orders', asyncRoute(async (req, res) => {
    const status = isValidStatus(req.query.status) ? req.query.status : '';
    res.json({ orders: await repository.listOrders({ search: String(req.query.search || '').slice(0, 120), status }) });
  }));
  app.get('/api/orders/:orderNumber', asyncRoute(async (req, res) => {
    const order = await repository.findOrder(req.params.orderNumber);
    return order ? res.json({ order }) : res.status(404).json({ error: 'Order not found.' });
  }));
  app.patch('/api/orders/:orderNumber/status', asyncRoute(async (req, res) => {
    if (!isValidStatus(req.body?.status)) return res.status(422).json({ error: 'Choose a valid order status.', statuses: ORDER_STATUSES });
    const order = await repository.updateOrderStatus(req.params.orderNumber, req.body.status);
    return order ? res.json({ order }) : res.status(404).json({ error: 'Order not found.' });
  }));
  app.use((error, _req, res, next) => {
    console.error('DineFlow request failed:', error.message);
    if (res.headersSent) return next(error);
    res.status(error.type === 'entity.too.large' ? 413 : 500).json({ error: error.type === 'entity.too.large' ? 'Request is too large.' : 'Something went wrong. Please try again.' });
  });
  return app;
}
