import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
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
});
