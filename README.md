# DineFlow

DineFlow is a responsive restaurant-admin app built with React, Vite, Tailwind CSS, Express, and PostgreSQL. It provides session-protected admin access, persisted menu management, order lookup/status updates, and dashboard summaries.

## Local setup

1. Install Node.js 20+ and PostgreSQL 14+.
2. Create a PostgreSQL database and user (for a local database, for example, `createdb dineflow`).
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, a unique `SESSION_SECRET` of at least 32 characters, and `ADMIN_PASSWORD` (at least 12 characters). The seed process uses `ADMIN_EMAIL` and `ADMIN_NAME` from that file; credentials are deliberately not committed.
4. Install dependencies and initialize the database:

   ```sh
   npm install
   npm run db:migrate
   npm run db:seed
   ```

5. Start the API and frontend in separate terminals:

   ```sh
   npm run server
   npm run dev
   ```

   Open the Vite URL (normally `http://localhost:5173`) and sign in using the admin email and password configured in `.env`.

The seed command creates the initial admin and six sample menu items and orders. Running it again refreshes the seeded admin password and sample order items; menu examples are inserted only into an empty menu table. The application stores password hashes (bcrypt), and server-side sessions are stored in PostgreSQL.

If the API port is occupied, the server now reports an actionable message instead of an unhandled stack trace. Stop the existing process, or set `PORT` to a free port in `.env` (for example `3002`); Vite reads the same setting for its `/api` proxy.

## Production

Set the same environment variables in the deployment environment, run `npm run db:migrate`, build with `npm run build`, then run `npm run db:seed` once for initial provisioning and `npm run server`. Express serves the built frontend and API on `PORT` (default 3001). Use HTTPS in production; secure session cookies are enabled when `NODE_ENV=production`.

## Automated checks

```sh
npm test
npm run lint
npm run build
```

The tests cover protected authentication and API operations as well as admin login and menu form validation/persistence flow. Automated tests use an isolated in-memory repository; production data is persisted in PostgreSQL.

## CI and delivery

GitHub Actions runs on every push, pull request, and manual workflow dispatch. It installs the lockfile-defined dependencies, runs the test suite, lint, and production build, then publishes a 14-day deployment artifact containing the built frontend, Express server, and npm manifests. Deployments are not automated because this repository does not specify a hosting provider or deployment environment; configure a target and its environment variables before adding an environment-specific deployment job.
