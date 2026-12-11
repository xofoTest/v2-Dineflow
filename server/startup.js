export function listenErrorMessage(error, port) {
  if (error?.code === 'EADDRINUSE') {
    return `DineFlow API could not start: port ${port} is already in use. It may already be running; stop the process using that port or set PORT to a free port and restart.`;
  }
  return `DineFlow API could not start: ${error?.message || 'unknown listen error'}`;
}
