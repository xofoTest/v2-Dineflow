export const MENU_CATEGORIES = ['Starters', 'Main Course', 'Desserts', 'Beverages'];
export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Delivered', 'Cancelled'];

export function validateMenuItem(input = {}) {
  const errors = {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const category = typeof input.category === 'string' ? input.category.trim() : '';
  const price = Number(input.price);
  if (!name) errors.name = 'Item name is required.';
  if (!description) errors.description = 'Description is required.';
  if (!MENU_CATEGORIES.includes(category)) errors.category = 'Choose a valid category.';
  if (!Number.isFinite(price) || price <= 0) errors.price = 'Price must be greater than zero.';
  return { valid: Object.keys(errors).length === 0, errors, value: { name, description, category, price } };
}

export function isValidStatus(status) {
  return ORDER_STATUSES.includes(status);
}
