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

## Projects shared with mobile

The web project form already persists projects through authenticated
`POST /api/organizations/:id/projects`. Only approved members with project creation
permissions can write. Web and mobile must use the same server and MongoDB database.

Mobile discovery uses `GET /api/projects?page=1&limit=20`. Optional `organization_id`
and `disaster_id` filters accept a single string. The response is
`{ projects: [...], pagination: { page, limit, total, has_more } }`.
Projects contain IDs, title, description, status, location, disaster, organization,
humanitarian flag, and timestamps. Creator identities are excluded.
Only ACTIVE projects from VERIFIED organizations appear. Drafts remain in the
existing authenticated organization workspace. Refresh the list on screen focus
and pull-to-refresh to retrieve newly created projects.

For a physical phone, use the server's reachable HTTPS address in production or
the development computer's LAN IP and port 5000 on the same Wi-Fi. Phone localhost
points to the phone itself. Configure firewall access explicitly if necessary.
Deploy with `NODE_ENV=production`, a persistent `MONGODB_URI`, `JWT_SECRET`, and
`AUTO_SEED=false`. A Git push does not itself deploy the API unless hosting CI is configured.
