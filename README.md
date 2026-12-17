# Suraksha

Suraksha is a disaster response coordination platform for missing-person reporting, volunteer operations, NGO coordination, case review, and relief impact reporting. It is designed for simulated operational workflows and is not an emergency dispatch service.

## Project structure

```text
frontend/   React 18, TypeScript, Vite, Tailwind, browser stores, and UI tests
backend/    Express, MongoDB, JWT authentication, seed data, and API tests
```

The repository does not include a hosted database provider or SQL migration directory. Local development uses the backend's MongoDB connection or its in-memory test fallback.

## Requirements

- Node.js 20 or newer
- npm 10 or newer
- MongoDB for persistent local backend data, or the built-in in-memory fallback for tests

## Frontend

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server runs at `http://127.0.0.1:5173` and proxies `/api` requests to the backend at `http://localhost:5000`.

To build and preview the frontend:

```powershell
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

## Backend

Create `backend/.env` from `backend/.env.example` and set a unique `JWT_SECRET` with at least 32 characters.

```powershell
cd backend
npm install
npm run dev
```

The backend exposes `GET /health` and listens on port 5000 by default. Seeded demo accounts are created by the seed command; their data is for local demonstration only.

## Run both services

From `frontend/`, `npm run dev` starts the frontend and backend together through `scripts/dev.mjs`. Run the backend separately when you need independent process control.

## Validation

```powershell
cd frontend
npm run build
npm test
npm run lint

cd ../backend
npm test
```

Frontend tests cover matching, permissions, offline stores, volunteer workflows, relief accounting, and end-to-end acceptance flows. Backend tests cover authentication, role boundaries, API contracts, concurrency protections, and NoSQL injection guards.

## Security notes

- Never commit `.env` files, JWT secrets, database credentials, or service tokens.
- Production deployments must provide `JWT_SECRET` through the environment.
- Demo records contain synthetic people, organizations, incidents, and activity.
