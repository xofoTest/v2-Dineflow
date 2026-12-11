import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { pool } from './db/pool.js';
import { createApp } from './app.js';
import { createRepository } from './repository.js';
import { listenErrorMessage } from './startup.js';

const app = createApp({ repository: createRepository(pool), sessionStore: new (connectPgSimple(session))({ pool, createTableIfMissing: true }) });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
app.use(express.static(root));
app.get('*', (req, res, next) => req.path.startsWith('/api/') ? next() : res.sendFile(path.join(root, 'index.html')));
const port = Number(process.env.PORT || 3001);
const server = app.listen(port, () => console.log(`DineFlow API listening on port ${port}`));
server.on('error', async (error) => {
  console.error(listenErrorMessage(error, port));
  await pool.end();
  process.exitCode = 1;
});
const shutdown = () => server.close(() => pool.end());
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
