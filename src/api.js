export class ApiError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.fields = fields;
  }
}

export async function api(path, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers };
  let response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers });
  } catch {
    throw new ApiError('Unable to connect. Check that the DineFlow server is running.');
  }
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.error || 'Something went wrong. Please try again.', payload.fields || {});
  return payload;
}
