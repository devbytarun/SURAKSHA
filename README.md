# Suraksha

Suraksha is a disaster response coordination platform for reporting cases, coordinating volunteers and NGOs, and reviewing relief activity. Demo records are simulated and are not live emergency reports.

## Repository layout

- `frontend/` - React, TypeScript, and Vite application, frontend tests, and Supabase SQL assets.
- `backend/` - Express and MongoDB API, seed data, and API integration tests.

## Run locally

Install frontend dependencies and start the frontend:

```powershell
cd frontend
npm install
npm run dev
```

To run the frontend and backend together, use `npm run dev` in `frontend/`. The backend listens on port 5000 and the frontend on port 5173.

For the backend by itself, copy `backend/.env.example` to `backend/.env`, set a unique `JWT_SECRET` with at least 32 characters, then run:

```powershell
cd backend
npm install
npm run dev
```

The backend uses local MongoDB when available and its in-memory fallback for local development and tests.

## Validation

```powershell
cd frontend
npm run build
npm test
npm run lint
cd ../backend
node --test test/api-integration.test.mjs
```

All sample people, organizations, incidents, and activity are for demonstration. The app is not an emergency dispatch service.
