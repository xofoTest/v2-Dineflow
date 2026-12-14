import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { api } from './api.js';

const CATEGORIES = ['Starters', 'Main Course', 'Desserts', 'Beverages'];
const STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Delivered', 'Cancelled'];
const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
const dateText = (value, withTime = false) => new Intl.DateTimeFormat('en-US', withTime ? { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date(value));
const initials = (name = '') => name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'AD';
const statusClass = (status) => `badge-${String(status || '').toLowerCase()}`;

function Toast({ message, onClose }) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(onClose, 2800);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);
  return message ? <div className="toast" role="status">✓ <span>{message}</span></div> : null;
}

function App() {
  const [admin, setAdmin] = useState(undefined);
  useEffect(() => {
    let current = true;
    api('/auth/me').then(({ admin: sessionAdmin }) => { if (current) setAdmin(sessionAdmin); })
      .catch(() => { if (current) setAdmin(null); });
    return () => { current = false; };
  }, []);
  const signOut = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* Clear local access even when the network is unavailable. */ }
    setAdmin(null);
  };
  return <Routes>
    <Route path="/" element={admin === undefined ? <Loading /> : admin ? <Navigate to="/dashboard" replace /> : <Login onLogin={setAdmin} />} />
    <Route element={<Protected admin={admin} />}>
      <Route element={<AppShell admin={admin} onSignOut={signOut} />}>
        <Route path="/dashboard" element={<Dashboard admin={admin} />} />
        <Route path="/menu" element={<MenuManagement />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:orderNumber" element={<OrderDetails />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes>;
}

function Protected({ admin }) {
  if (admin === undefined) return <Loading />;
  return admin ? <Outlet /> : <Navigate to="/" replace />;
}

function Loading() {
  return <main className="page-content" aria-live="polite"><p className="page-subtitle">Loading DineFlow…</p></main>;
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const { admin } = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      onLogin(admin);
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };
  return <main className="login-page"><div className="login-layout">
    <section className="login-story" aria-label="DineFlow introduction">
      <a className="brand brand-light" href="/"><span className="brand-mark">df</span><span>DineFlow</span></a>
      <div className="story-copy"><p className="eyebrow eyebrow-light">RESTAURANT OPERATIONS, MADE SIMPLE</p><h1>Make every service<br />run smoothly.</h1><p className="story-description">A calmer way to keep your menu fresh and your orders moving.</p></div>
      <div className="story-footer"><span className="story-dot" />Your restaurant, all in one place</div>
      <div className="story-art" aria-hidden="true"><div className="art-ring ring-one" /><div className="art-ring ring-two" /><div className="art-leaf leaf-one" /><div className="art-leaf leaf-two" /><div className="art-plate"><span /></div></div>
    </section>
    <section className="login-panel"><div className="mobile-brand brand"><span className="brand-mark">df</span><span>DineFlow</span></div><div className="login-card">
      <div className="login-heading"><span className="welcome-icon">✦</span><p className="eyebrow">ADMIN PORTAL</p><h2>Welcome back</h2><p>Sign in to manage your restaurant.</p></div>
      <form className="login-form" onSubmit={submit}>
        <label htmlFor="email">Email address</label><input id="email" name="email" type="email" placeholder="you@restaurant.com" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <div className="label-row"><label htmlFor="password">Password</label><button className="quiet-link" type="button" onClick={() => { setError('Please contact your account owner to reset your password.'); }}>Forgot password?</button></div>
        <div className="password-wrap"><input id="password" name="password" type={visible ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" className="password-toggle" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((shown) => !shown)}>◉</button></div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary button-wide" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <span aria-hidden="true">→</span></>}</button>
      </form>
      <p className="login-hint text-center"><span className="hint-lock">▣</span> Admin access only. Contact your account owner for help.</p>
    </div><footer className="login-legal"><span>© {new Date().getFullYear()} DineFlow</span><a href="#privacy">Privacy</a><a href="#help">Help center</a></footer></section>
  </div></main>;
}

function AppShell({ admin, onSignOut }) {
  const location = useLocation();
  const routeDetail = location.pathname.startsWith('/orders/') && location.pathname !== '/orders';
  const pageName = location.pathname === '/menu' ? 'Menu Management' : location.pathname === '/orders' ? 'Orders' : routeDetail ? 'Order details' : 'Dashboard';
  const name = admin?.name || 'Restaurant Admin';
  const [orderCount, setOrderCount] = useState(0);
  useEffect(() => { api('/orders').then(({ orders }) => setOrderCount(orders.length)).catch(() => {}); }, [location.pathname]);
  return <div className="app-page min-h-screen"><div className="app-shell">
    <aside className="sidebar flex flex-col"><Link className="brand" to="/dashboard"><span className="brand-mark">df</span><span>DineFlow</span></Link><p className="nav-caption">WORKSPACE</p>
      <nav className="side-nav grid" aria-label="Main navigation"><Link className={`nav-link flex items-center ${location.pathname === '/dashboard' ? 'active' : ''}`} to="/dashboard"><span className="nav-icon">◫</span>Dashboard</Link><Link className={`nav-link flex items-center ${location.pathname === '/menu' ? 'active' : ''}`} to="/menu"><span className="nav-icon">▤</span>Menu Management</Link><Link className={`nav-link flex items-center ${location.pathname.startsWith('/orders') ? 'active' : ''}`} to="/orders"><span className="nav-icon">▧</span>Orders <span className="nav-count">{orderCount}</span></Link></nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-spark">✦</span><strong>Need a hand?</strong><p>Our team is here to help you serve up success.</p><a href="#help">Visit help center <span>→</span></a></div><button className="profile-link" type="button" onClick={onSignOut} title="Sign out"><span className="avatar">{initials(name)}</span><span className="profile-text"><strong>{name}</strong><small>Restaurant Admin</small></span><span className="profile-more">···</span></button></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb">Workspace <span>/</span> {routeDetail && <><Link to="/orders">Orders</Link><span>/</span></>}<strong>{routeDetail ? location.pathname.split('/').pop() : pageName}</strong></div><div className="top-actions"><button className="icon-button" aria-label="Notifications" type="button">♧<i /></button><span className="top-divider" /><span className="avatar avatar-small">{initials(name)}</span><span className="top-name">{name}</span><button className="signout-link" type="button" onClick={onSignOut}>Sign out</button></div></header>
      <Outlet />
    </main>
  </div></div>;
}

function PageFooter() {
  return <footer className="app-footer"><span>© {new Date().getFullYear()} DineFlow</span><span>Made for better service <b>♥</b></span></footer>;
}

function Dashboard({ admin }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/dashboard').then(setData).catch((issue) => setError(issue.message)); }, []);
  const today = new Date();
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const adminName = admin?.name?.split(/\s+/)[0] || 'Admin';
  if (!data && !error) return <Loading />;
  return <div className="page-content"><div className="page-heading-row"><div><p className="eyebrow">{today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</p><h1>{greeting}, {adminName} <span className="wave">✦</span></h1><p className="page-subtitle">Here’s what’s happening at your restaurant today.</p></div><Link className="button button-primary" to="/menu"><span>＋</span> Add menu item</Link></div>
    {error ? <ErrorPanel message={error} /> : <>
      <section className="stats-grid grid" aria-label="Restaurant overview"><StatCard label="Total menu items" value={data.menu.total} icon="▤" color="icon-lilac" note="Items in your restaurant menu" /><StatCard label="Available items" value={data.menu.available} icon="✓" color="icon-mint" note={`${data.menu.total ? Math.round(data.menu.available / data.menu.total * 100) : 0}% of your menu`} /><StatCard label="Unavailable" value={data.menu.unavailable} icon="◷" color="icon-amber" note="Currently unavailable" /><StatCard label="Total orders" value={data.totalOrders} icon="▧" color="icon-blue" note="Orders recorded" /></section>
      <section className="content-card recent-card"><div className="card-heading"><div><h2>Recent orders</h2><p>A quick look at your latest activity.</p></div><Link className="text-link" to="/orders">View all orders <span>→</span></Link></div><div className="table-scroll"><OrdersTable orders={data.recentOrders} showItems={false} /></div><div className="table-footer"><span>Showing {data.recentOrders.length} of {data.totalOrders} orders</span><Link to="/orders">See all activity →</Link></div></section>
    </>}
    <PageFooter />
  </div>;
}

function StatCard({ label, value, icon, color, note }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${color}`}>{icon}</span></div><div className="stat-value">{value}</div><div className="stat-note">{note}</div><div className="stat-spark spark-purple" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <i key={n} />)}</div></article>;
}

function ErrorPanel({ message }) {
  return <div className="empty-state"><strong>Unable to load data</strong><p>{message}</p></div>;
}

function OrdersTable({ orders, showItems = true }) {
  if (!orders?.length) return <div className="empty-state"><span>⌕</span><strong>No orders found</strong><p>New orders will appear here.</p></div>;
  return <table><thead><tr><th>ORDER ID</th><th>CUSTOMER</th><th>ORDER DATE</th>{showItems && <th>ITEMS</th>}<th>TOTAL</th><th>STATUS</th><th /></tr></thead><tbody>
    {orders.map((order, index) => <tr key={order.orderNumber}><td><Link className="order-number" to={`/orders/${encodeURIComponent(order.orderNumber)}`}>#{order.orderNumber}</Link></td><td><span className="customer-cell"><span className={`mini-avatar ${['av-peach', 'av-blue', 'av-green', 'av-lilac', 'av-yellow', 'av-gray'][index % 6]}`}>{initials(order.customerName)}</span>{order.customerName}</span></td><td>{dateText(order.createdAt, true)}</td>{showItems && <td>{order.itemCount || 0} items</td>}<td className="money">{money(order.totalAmount)}</td><td><span className={`badge ${statusClass(order.status)}`}>{order.status}</span></td><td><Link className="row-arrow" aria-label={`View order ${order.orderNumber}`} to={`/orders/${encodeURIComponent(order.orderNumber)}`}>↗</Link></td></tr>)}
  </tbody></table>;
}

function Pagination({ total, page, onPageChange }) {
  const pages = Math.ceil(total / 6);
  if (pages <= 1) return null;
  return <div className="pagination" aria-label="Table pagination"><button aria-label="Previous page" disabled={page === 1} onClick={() => onPageChange(page - 1)}>←</button>{Array.from({ length: pages }, (_, index) => index + 1).map((number) => <button key={number} aria-label={`Page ${number}`} aria-current={page === number ? 'page' : undefined} className={page === number ? 'page-current' : ''} onClick={() => onPageChange(number)}>{number}</button>)}<button aria-label="Next page" disabled={page === pages} onClick={() => onPageChange(page + 1)}>→</button></div>;
}

function MenuManagement() {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState({ total: 0, available: 0, unavailable: 0 });
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [availability, setAvailability] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalItem, setModalItem] = useState(undefined);
  const [toast, setToast] = useState('');
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);
  useEffect(() => {
    let current = true;
    setLoading(true); setError('');
    const params = new URLSearchParams({ search: query, category, availability });
    Promise.all([api(`/menu?${params}`), api('/dashboard')]).then(([menu, dashboard]) => {
      if (current) { setItems(menu.items); setSummary(dashboard.menu); }
    }).catch((issue) => { if (current) setError(issue.message); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query, category, availability, refresh]);
  const toggle = async (item) => {
    try { await api(`/menu/${item.id}/availability`, { method: 'PATCH', body: JSON.stringify({ available: !item.available }) }); setToast('Availability updated'); reload(); }
    catch (issue) { setError(issue.message); }
  };
  const remove = async (item) => {
    if (!window.confirm(`Delete ${item.name}? This action cannot be undone.`)) return;
    try { await api(`/menu/${item.id}`, { method: 'DELETE' }); setModalItem(undefined); setToast('Menu item deleted'); reload(); }
    catch (issue) { setError(issue.message); }
  };
  return <div className="page-content"><div className="page-heading-row"><div><p className="eyebrow">YOUR RESTAURANT</p><h1>Menu Management</h1><p className="page-subtitle">Keep your dishes up to date and ready to delight.</p></div><button className="button button-primary" onClick={() => setModalItem(null)}><span>＋</span> Add menu item</button></div>
    <section className="menu-summary flex items-center"><div><span className="summary-mark">▤</span><span><strong>{summary.total}</strong><small>menu items</small></span></div><span className="summary-divider" /><div><span className="status-dot dot-green" /><span><strong>{summary.available}</strong><small>available</small></span></div><span className="summary-divider" /><div><span className="status-dot dot-gray" /><span><strong>{summary.unavailable}</strong><small>unavailable</small></span></div><span className="summary-note">Live menu totals</span></section>
    <section className="content-card table-card"><div className="toolbar"><div className="search-wrap"><span>⌕</span><input aria-label="Search menu items" type="search" placeholder="Search menu items..." value={query} onChange={(event) => { setPage(1); setQuery(event.target.value); }} /></div><label className="select-wrap"><span className="sr-only">Filter by category</span><select aria-label="Filter by category" value={category} onChange={(event) => { setPage(1); setCategory(event.target.value); }}><option value="">All categories</option>{CATEGORIES.map((entry) => <option key={entry}>{entry}</option>)}</select></label><label className="select-wrap"><span className="sr-only">Filter by availability</span><select aria-label="Filter by availability" value={availability} onChange={(event) => { setPage(1); setAvailability(event.target.value); }}><option value="">Any availability</option><option>Available</option><option>Unavailable</option></select></label><button className="filter-reset" onClick={() => { setPage(1); setQuery(''); setCategory(''); setAvailability(''); }}>Clear</button></div>
      {error && <p className="login-error" role="alert">{error}</p>}{loading ? <Loading /> : <><div className="table-scroll"><table><thead><tr><th>ITEM</th><th>CATEGORY</th><th>PRICE</th><th>AVAILABILITY</th><th>CREATED</th><th /></tr></thead><tbody>{items.slice((page - 1) * 6, page * 6).map((item, index) => <tr key={item.id}><td><span className="food-cell"><span className={`food-thumb ${['food-tomato', 'food-calamari', 'food-risotto', 'food-salmon', 'food-cake', 'food-spritz'][index % 6]}`}>✿</span><span><strong>{item.name}</strong><small>{item.description}</small></span></span></td><td>{item.category}</td><td className="money">{money(item.price)}</td><td><button className={`availability-toggle flex items-center ${item.available ? 'available' : 'unavailable'}`} aria-label={`Mark ${item.name} ${item.available ? 'unavailable' : 'available'}`} onClick={() => toggle(item)}><span />{item.available ? 'Available' : 'Unavailable'}</button></td><td>{dateText(item.createdAt)}</td><td><button className="more-button" aria-label={`Edit ${item.name}`} onClick={() => setModalItem(item)}>···</button></td></tr>)}</tbody></table></div>{items.length === 0 && <div className="empty-state"><span>⌕</span><strong>No menu items found</strong><p>Try adjusting your search or filters.</p></div>}<div className="table-footer"><span>Showing {Math.min((page - 1) * 6 + 1, items.length)}-{Math.min(page * 6, items.length)} of {items.length} items</span><Pagination total={items.length} page={page} onPageChange={setPage} /></div></>}
    </section><PageFooter />
    {modalItem !== undefined && <MenuModal item={modalItem} onClose={() => setModalItem(undefined)} onSave={(message) => { setModalItem(undefined); setToast(message); reload(); }} onDelete={remove} />}
    <Toast message={toast} onClose={() => setToast('')} />
  </div>;
}

function MenuModal({ item, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({ name: item?.name || '', description: item?.description || '', category: item?.category || '', price: item?.price ?? '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const setField = (field, value) => { setForm((current) => ({ ...current, [field]: value })); setFieldErrors((current) => ({ ...current, [field]: '' })); };
  const submit = async (event) => {
    event.preventDefault(); setError(''); setFieldErrors({});
    const fields = {};
    if (!form.name.trim()) fields.name = 'Item name is required.';
    if (!form.description.trim()) fields.description = 'Description is required.';
    if (!form.category) fields.category = 'Category is required.';
    if (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0) fields.price = 'Price must be greater than zero.';
    if (Object.keys(fields).length) { setFieldErrors(fields); return; }
    setBusy(true);
    try { await api(item ? `/menu/${item.id}` : '/menu', { method: item ? 'PUT' : 'POST', body: JSON.stringify({ ...form, price: Number(form.price) }) }); onSave(item ? 'Menu item updated successfully' : 'Menu item saved successfully'); }
    catch (issue) { setError(issue.message); setFieldErrors(issue.fields || {}); }
    finally { setBusy(false); }
  };
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><button className="modal-close" aria-label="Close" onClick={onClose}>×</button><p className="eyebrow">MENU ITEM</p><h2 id="modalTitle">{item ? 'Edit menu item' : 'Add menu item'}</h2><p className="modal-subtitle">Add the details for a new dish.</p><form onSubmit={submit} noValidate>
    <label>Item name<input autoFocus value={form.name} onChange={(event) => setField('name', event.target.value)} placeholder="e.g. Truffle fries" aria-invalid={Boolean(fieldErrors.name)} />{fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}</label>
    <label>Description<textarea value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="Describe the dish" aria-invalid={Boolean(fieldErrors.description)} />{fieldErrors.description && <span className="field-error">{fieldErrors.description}</span>}</label>
    <div className="form-row"><label>Category<select value={form.category} onChange={(event) => setField('category', event.target.value)}><option value="">Choose category</option>{CATEGORIES.map((entry) => <option key={entry}>{entry}</option>)}</select>{fieldErrors.category && <span className="field-error">{fieldErrors.category}</span>}</label><label>Price<input type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => setField('price', event.target.value)} placeholder="$ 0.00" aria-invalid={Boolean(fieldErrors.price)} />{fieldErrors.price && <span className="field-error">{fieldErrors.price}</span>}</label></div>
    {error && <p className="form-hint" role="alert">{error}</p>}<div className="modal-actions">{item && <button type="button" className="button button-quiet delete-item-button" onClick={() => onDelete(item)}>Delete item</button>}<button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save item'}</button></div>
  </form></section></div>;
}

function Orders() {
  const [orders, setOrders] = useState([]);
  const [allOrders, setAllOrders] = useState([]);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  useEffect(() => { api('/orders').then(({ orders: all }) => setAllOrders(all)).catch(() => {}); }, []);
  useEffect(() => {
    let current = true; setLoading(true); setError('');
    const params = new URLSearchParams({ search: query, status });
    api(`/orders?${params}`).then(({ orders: result }) => { if (current) setOrders(result); }).catch((issue) => { if (current) setError(issue.message); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query, status]);
  const exportCsv = () => {
    if (!orders.length) { setToast('No orders to export'); return; }
    const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const lines = [['Order ID', 'Customer', 'Order date', 'Items', 'Total', 'Status'], ...orders.map((o) => [o.orderNumber, o.customerName, dateText(o.createdAt, true), o.itemCount, money(o.totalAmount), o.status])].map((line) => line.map(escape).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([lines], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'dineflow-orders.csv'; anchor.click(); URL.revokeObjectURL(url); setToast('Orders exported');
  };
  const count = (value) => allOrders.filter((order) => value(order.status)).length;
  return <div className="page-content"><div className="page-heading-row"><div><p className="eyebrow">SERVICE OVERVIEW</p><h1>Orders</h1><p className="page-subtitle">Track every order from the kitchen to the table.</p></div><div className="date-chip"><span>◷</span> Today, {new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}</div></div>
    <section className="order-overview flex items-center"><div><span className="overview-icon icon-blue">▧</span><span><strong>{allOrders.length}</strong><small>all orders</small></span></div><div><span className="status-dot dot-amber" /><span><strong>{count((s) => s === 'Pending')}</strong><small>pending</small></span></div><div><span className="status-dot dot-blue" /><span><strong>{count((s) => ['Confirmed', 'Preparing', 'Ready'].includes(s))}</strong><small>in progress</small></span></div><div><span className="status-dot dot-green" /><span><strong>{count((s) => s === 'Delivered')}</strong><small>completed</small></span></div><div className="today-sales"><small>Today&apos;s sales</small><strong>{money(allOrders.filter((o) => o.status !== 'Cancelled' && new Date(o.createdAt).toDateString() === new Date().toDateString()).reduce((sum, o) => sum + Number(o.totalAmount), 0))}</strong></div></section>
    <section className="content-card table-card"><div className="toolbar"><div className="search-wrap"><span>⌕</span><input type="search" aria-label="Search by order or customer" placeholder="Search by order or customer..." value={query} onChange={(event) => { setPage(1); setQuery(event.target.value); }} /></div><label className="select-wrap"><span className="sr-only">Filter by status</span><select aria-label="Filter by status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="">All statuses</option>{STATUSES.map((entry) => <option key={entry}>{entry}</option>)}</select></label><button className="filter-reset" onClick={() => { setPage(1); setQuery(''); setStatus(''); }}>Clear</button><span className="toolbar-spacer" /><button className="button button-outline" onClick={exportCsv}>↓ Export</button></div>
      {error && <p className="login-error" role="alert">{error}</p>}{loading ? <Loading /> : <><div className="table-scroll"><OrdersTable orders={orders.slice((page - 1) * 6, page * 6)} /></div>{orders.length === 0 && <div className="empty-state"><span>⌕</span><strong>No orders found</strong><p>Try another order number, customer, or status.</p></div>}<div className="table-footer"><span>Showing {Math.min((page - 1) * 6 + 1, orders.length)}-{Math.min(page * 6, orders.length)} of {orders.length} orders</span><Pagination total={orders.length} page={page} onPageChange={setPage} /></div></>}
    </section><PageFooter /><Toast message={toast} onClose={() => setToast('')} />
  </div>;
}

function OrderDetails() {
  const { orderNumber } = useParams();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  useEffect(() => { let current = true; setLoading(true); api(`/orders/${encodeURIComponent(orderNumber)}`).then(({ order: result }) => { if (current) { setOrder(result); setStatus(result.status); } }).catch((issue) => { if (current) setError(issue.message); }).finally(() => { if (current) setLoading(false); }); return () => { current = false; }; }, [orderNumber]);
  const update = async () => {
    try { const result = await api(`/orders/${encodeURIComponent(orderNumber)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setOrder((current) => ({ ...current, ...result.order })); setToast('Order status updated'); }
    catch (issue) { setError(issue.message); }
  };
  if (loading) return <Loading />;
  if (error && !order) return <div className="page-content"><Link className="back-link" to="/orders">← Back to orders</Link><ErrorPanel message={error} /></div>;
  if (!order) return null;
  return <div className="page-content detail-content"><Link className="back-link" to="/orders">← Back to orders</Link><div className="page-heading-row detail-heading"><div><p className="eyebrow">ORDER PLACED {dateText(order.createdAt, true).toUpperCase()}</p><h1>Order <span className="muted-title">#{order.orderNumber}</span></h1></div><span className={`badge ${statusClass(order.status)} detail-status`}>● {order.status}</span></div>
    {error && <p role="alert" className="login-error">{error}</p>}
    <div className="detail-grid grid items-start"><section className="content-card order-items-card"><div className="card-heading"><div><h2>Order items <span className="small-count">{order.items.length}</span></h2><p>Items included in this order.</p></div><span className="order-type"><span>◷</span> Dine-in</span></div>
      {order.items.map((item, index) => <div className="order-line" key={`${item.name}-${index}`}><span className={`line-thumb ${['food-tomato', 'food-risotto', 'food-spritz', 'food-cake'][index % 4]}`}>✿</span><span className="line-item"><strong>{item.name}</strong><small>{item.category} · {item.modifications}</small></span><span className="line-qty">× {item.quantity}</span><strong className="line-price">{money(Number(item.unitPrice) * item.quantity)}</strong></div>)}
      <div className="total-row"><span>Subtotal</span><strong>{money(order.totalAmount)}</strong></div><div className="total-row muted-row"><span>Tax included</span><span>{money(0)}</span></div><div className="grand-total"><span>Total amount</span><strong>{money(order.totalAmount)}</strong></div>
    </section><aside className="detail-side"><section className="content-card customer-card"><div className="side-card-title"><h2>Customer</h2><span className="round-icon">♙</span></div><div className="customer-profile"><span className="mini-avatar av-peach">{initials(order.customerName)}</span><span><strong>{order.customerName}</strong><small>Customer</small></span></div><div className="customer-info"><span>Contact</span><strong>{order.customerEmail || '—'}</strong></div><div className="customer-info"><span>Order source</span><strong>{order.source}</strong></div></section>
      <section className="content-card status-card"><div className="side-card-title"><h2>Order status</h2><span className="round-icon">◷</span></div><label htmlFor="statusUpdate">Update status</label><select id="statusUpdate" value={status} onChange={(event) => setStatus(event.target.value)}>{STATUSES.map((entry) => <option key={entry}>{entry}</option>)}</select><button className="button button-primary button-wide" onClick={update} disabled={status === order.status}>Update status</button><p className="status-help">Status changes are shown to your team.</p></section>
      <section className="content-card timeline-card"><h2>Order activity</h2><div className="timeline-entry"><span className="timeline-node active-node" /><span><strong>Order received</strong><small>{dateText(order.createdAt, true)}</small></span></div><div className="timeline-entry"><span className="timeline-node" /><span><strong>{order.status}</strong><small>Current status</small></span></div></section></aside></div><PageFooter /><Toast message={toast} onClose={() => setToast('')} />
  </div>;
}

export default App;
