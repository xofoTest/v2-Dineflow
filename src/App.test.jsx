import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const admin = { id: 1, email: 'admin@example.test', name: 'Jordan Miller' };

describe('DineFlow admin experience', () => {
  it('shows invalid login feedback and allows the password to be revealed', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn(async (url) => url === '/api/auth/me' ? response({ admin: null }) : response({ error: 'We couldn’t find an account with those details. Please try again.' }, 401));
    vi.stubGlobal('fetch', fetch);
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Welcome back' });
    await user.type(screen.getByLabelText('Email address'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), randomBytes(32).toString('base64url'));
    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t find an account/i);
  });

  it('excludes cancelled orders from sales and paginates filtered order results', async () => {
    const user = userEvent.setup();
    const orders = Array.from({ length: 8 }, (_, index) => ({
      orderNumber: `DF-${1000 + index}`, customerName: `Customer ${index}`, customerEmail: '', status: index === 7 ? 'Cancelled' : 'Delivered',
      createdAt: new Date().toISOString(), totalAmount: index === 7 ? 100 : 10, itemCount: 1,
    }));
    const fetch = vi.fn(async (url) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url.startsWith('/api/orders')) return response({ orders });
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    render(<MemoryRouter initialEntries={['/orders']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Orders' });
    expect(await screen.findByText('$70.00')).toBeInTheDocument();
    expect(screen.getByText('#DF-1000')).toBeInTheDocument();
    expect(screen.queryByText('#DF-1006')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('#DF-1006')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  });

  it('counts Ready orders as in progress', async () => {
    const orders = ['Confirmed', 'Preparing', 'Ready', 'Delivered'].map((status, index) => ({
      orderNumber: `DF-${1100 + index}`, customerName: `Customer ${index}`, status,
      createdAt: new Date().toISOString(), totalAmount: 10, itemCount: 1,
    }));
    const fetch = vi.fn(async (url) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url.startsWith('/api/orders')) return response({ orders });
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    render(<MemoryRouter initialEntries={['/orders']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Orders' });
    expect(screen.getByText('in progress').parentElement).toHaveTextContent('3');
  });

  it('updates order status from the order details page', async () => {
    const user = userEvent.setup();
    const order = {
      orderNumber: 'DF-2042', customerName: 'Avery Stone', customerEmail: 'avery@example.test',
      status: 'Pending', createdAt: new Date().toISOString(), totalAmount: 18.5, source: 'In restaurant',
      items: [{ name: 'Tomato soup', category: 'Starters', quantity: 1, unitPrice: 18.5, modifications: 'No modifications' }],
    };
    const fetch = vi.fn(async (url, options = {}) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url === '/api/orders') return response({ orders: [order] });
      if (url === '/api/orders/DF-2042' && !options.method) return response({ order });
      if (url === '/api/orders/DF-2042/status' && options.method === 'PATCH') {
        order.status = JSON.parse(options.body).status;
        return response({ order });
      }
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    render(<MemoryRouter initialEntries={['/orders/DF-2042']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Order #DF-2042' });
    await user.selectOptions(screen.getByLabelText('Update status'), 'Ready');
    await user.click(screen.getByRole('button', { name: 'Update status' }));
    expect(await screen.findByText('Order status updated')).toBeInTheDocument();
    expect(screen.getByText('● Ready')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/orders/DF-2042/status', expect.objectContaining({ method: 'PATCH' }));
  });

  it('edits, toggles availability, and deletes a menu item through its controls', async () => {
    const user = userEvent.setup();
    let item = { id: 42, name: 'Herb Soup', description: 'A warm seasonal soup', category: 'Starters', price: 9.5, available: true, createdAt: new Date().toISOString() };
    const fetch = vi.fn(async (url, options = {}) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url === '/api/orders') return response({ orders: [] });
      if (url.startsWith('/api/menu?')) return response({ items: item ? [item] : [] });
      if (url === '/api/dashboard') return response({ menu: { total: item ? 1 : 0, available: item?.available ? 1 : 0, unavailable: item && !item.available ? 1 : 0 } });
      if (url === '/api/menu/42/availability' && options.method === 'PATCH') {
        item.available = JSON.parse(options.body).available;
        return response({ item });
      }
      if (url === '/api/menu/42' && options.method === 'PUT') {
        item = { ...item, ...JSON.parse(options.body) };
        return response({ item });
      }
      if (url === '/api/menu/42' && options.method === 'DELETE') {
        item = null;
        return { ok: true, status: 204, json: async () => null };
      }
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter initialEntries={['/menu']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByText('Herb Soup');

    await user.click(screen.getByRole('button', { name: 'Mark Herb Soup unavailable' }));
    expect(await screen.findByRole('button', { name: 'Mark Herb Soup available' })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/menu/42/availability', expect.objectContaining({ method: 'PATCH' }));

    await user.click(screen.getByRole('button', { name: 'Edit Herb Soup' }));
    await user.clear(screen.getByLabelText('Item name'));
    await user.type(screen.getByLabelText('Item name'), 'Creamy Herb Soup');
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(await screen.findByText('Menu item updated successfully')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Mark Creamy Herb Soup available' })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/menu/42', expect.objectContaining({ method: 'PUT' }));

    await user.click(screen.getByRole('button', { name: 'Edit Creamy Herb Soup' }));
    await user.click(screen.getByRole('button', { name: 'Delete item' }));
    expect(window.confirm).toHaveBeenCalledWith('Delete Creamy Herb Soup? This action cannot be undone.');
    expect(await screen.findByText('No menu items found')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/menu/42', expect.objectContaining({ method: 'DELETE' }));
  });

  it('requires complete menu item details and saves the item through the API', async () => {
    const user = userEvent.setup();
    const items = [];
    const fetch = vi.fn(async (url, options = {}) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url === '/api/orders') return response({ orders: [] });
      if (url.startsWith('/api/menu?')) return response({ items });
      if (url === '/api/dashboard') return response({ menu: { total: items.length, available: items.length, unavailable: 0 }, totalOrders: 0, recentOrders: [] });
      if (url === '/api/menu' && options.method === 'POST') {
        const body = JSON.parse(options.body); items.push({ ...body, id: 1, available: true, createdAt: new Date().toISOString() });
        return response({ item: items[0] }, 201);
      }
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    render(<MemoryRouter initialEntries={['/menu']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Menu Management' });
    await user.click(screen.getByRole('button', { name: /add menu item/i }));
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(await screen.findByText('Item name is required.')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('e.g. Truffle fries'), 'Garden Salad');
    await user.type(screen.getByPlaceholderText('Describe the dish'), 'Fresh greens and herbs');
    await user.selectOptions(screen.getByRole('combobox', { name: /^Category/ }), 'Starters');
    await user.type(screen.getByPlaceholderText('$ 0.00'), '12.50');
    await user.click(screen.getByRole('button', { name: 'Save item' }));
    expect(await screen.findByText('Menu item saved successfully')).toBeInTheDocument();
    expect(await screen.findByText('Garden Salad')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/menu', expect.objectContaining({ method: 'POST' }));
  });

  it('uses dark surfaces with light foreground accents', async () => {
    const fetch = vi.fn(async (url) => {
      if (url === '/api/auth/me') return response({ admin });
      if (url === '/api/orders') return response({ orders: [] });
      if (url === '/api/dashboard') return response({ menu: { total: 0, available: 0, unavailable: 0 }, totalOrders: 0, recentOrders: [] });
      return response({ error: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetch);
    const { container } = render(<MemoryRouter initialEntries={['/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);
    await screen.findByRole('heading', { name: /Dashboard|Jordan/ });
    expect(getComputedStyle(container.querySelector('.app-page')).backgroundColor).toBe('rgb(17, 24, 39)');
    expect(getComputedStyle(container.querySelector('.stat-card')).backgroundColor).toBe('rgb(28, 41, 59)');
    expect(getComputedStyle(container.querySelector('.stat-value')).color).toBe('rgb(225, 232, 242)');
  });
});
