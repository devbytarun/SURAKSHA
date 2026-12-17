# Suraksha Node.js + MongoDB Backend

REST API backend for the Suraksha web application.

## Setup

1. Copy `.env.example` to `.env`, then set local values. Use a unique `JWT_SECRET` of at least 32 characters:
   - `PORT=5000`
   - `MONGODB_URI=mongodb://127.0.0.1:27017/suraksha` (or your MongoDB Atlas URI)
   - `JWT_SECRET=...`
2. Install dependencies (if needed):
   ```powershell
   npm install
   ```
3. Seed baseline demo accounts, disasters, NGOs, shifts, and cases:
   ```powershell
   npm run seed
   ```
4. Start the server:
   ```powershell
   npm run dev
   ```
5. Import `postman/Suraksha.postman_collection.json` into Postman.
   - Start with **Auth → Login (Volunteer / NGO / Admin)** so Postman automatically populates `volunteerToken`, `ngoToken`, and `adminToken`.
   - Default password for all seeded demo accounts (`*.demo`): `Suraksha2026!`.

Run backend integration tests with `npm test`.
