# Suraksha - Climate Disaster Resource Allocation & Family Reunification OS

Suraksha is a full-stack disaster response, skill-verified volunteer coordination, and survivor reunification platform built with a **React + TypeScript + Vite + Tailwind CSS** frontend and a **Node.js + Express + MongoDB** backend.

> **Simulation Notice:** Baseline disasters, organizations, volunteers, cases, and relief numbers are simulated demonstration records. Suraksha is not an emergency dispatch or official government system.

---

## Repository Layout

- `frontend/` - React 18, TypeScript, Vite application, Vitest/TSX test suites, and UI components.
- `backend/` - Node.js + Express + MongoDB REST API (`Mongoose`), database seeders, and API integration tests.
- The application uses the Node.js backend and MongoDB for local development; no SQL migration directory is required.

---

## Quick Start (Frontend + Backend Together)

Both servers start from a single command inside `frontend/` (Vite automatically proxies `/api` and `/health` to `http://localhost:5000`, avoiding CORS issues):

```powershell
cd C:\Users\LOQ\suraksha\frontend
npm run dev
```

- **Frontend Web App:** [http://127.0.0.1:5173/](http://127.0.0.1:5173/)
- **Backend REST API:** `http://localhost:5000` (health check at `http://localhost:5000/health` or `http://127.0.0.1:5173/health`)
- **Database Behavior:** Connects to `MONGODB_URI` from `backend/.env` (default `mongodb://127.0.0.1:27017/suraksha`). If a local `mongod` service is not running in development, the backend automatically starts an embedded `mongodb-memory-server` instance and runs idempotent baseline seeding on startup.

### Running Services Separately

1. **Backend only:**
   ```powershell
   cd C:\Users\LOQ\suraksha\backend
   # Copy .env.example to .env and set a unique JWT_SECRET if not yet configured
   npm install
   npm run seed   # Optional manual reset + baseline seed
   npm run dev
   ```
2. **Frontend only:**
   ```powershell
   cd C:\Users\LOQ\suraksha\frontend
   npm install
   npm run dev:frontend
   ```

---

## Active Roles & Seeded Demo Accounts

Suraksha enforces role-based access control (`ADMIN`-verified privileged roles; public callers default to sanitized `'PUBLIC'` read access):

| Role | Demo Account Email | Primary Workspace & Responsibilities |
| :--- | :--- | :--- |
| **ADMIN** | `admin@suraksha.demo` | `/command`, `/disasters`, `/review`, `/dossier` - Disaster corridors, org/volunteer/credential approval, audit logs, CSR allocations. |
| **NGO** | `ngo@suraksha.demo` | `/ngo`, `/report/found`, `/report/missing`, `/report/voice` - Verified relief projects, skill-gated shifts, candidate shortlists, site QR codes, attendance & delivery approvals. |
| **VOLUNTEER** | `volunteer@suraksha.demo` | `/volunteer`, `/disasters`, `/cases`, `/volunteer/report/*` - Field & city-remote onboarding, skill credentials, shift applications, site check-in/out & offline drafts. |
| **CSR** | `csr@suraksha.demo` | `/csr`, `/disasters`, `/dashboard` - Sponsor-scoped funded project hours, confirmed relief units, and redacted receipts (blocked from case PII). |
| **REVIEWER** | `reviewer@suraksha.demo` | `/review`, `/dossier`, `/command`, `/cases` - Forensic match audit, minor custody checks, and match verification decisions. |
| **HOSPITAL** | `hospital@suraksha.demo` | `/report/hospital`, `/report/voice`, `/cases` - Unidentified/trauma inpatient registration and medical intake tags. |

> Default local seed password for `*.demo` accounts (configured in `backend/src/seed/seed.js` for local testing): `Suraksha2026!`

---

## Frontend Routes (`frontend/src/App.tsx`)

- **Public & Coordination Hubs:** `/`, `/disasters`, `/volunteer`, `/ngo`, `/csr`, `/command`, `/login`, `/signup`, `/access-denied`
- **Case Directory & Tracking:** `/cases`, `/cases/:id`, `/cases/:id/status`
- **Intake & Voice AI:** `/report/missing`, `/report/found`, `/report/hospital`, `/report/voice`, `/volunteer/report/found`, `/volunteer/report/missing`
- **Verification & Dashboard:** `/review`, `/dossier`, `/dossier/:sourceId/:candidateId`, `/dashboard`

---

## Backend API Endpoints (`backend/src/server.js`)

| Route Group | Purpose |
| :--- | :--- |
| `GET /health` | Backend readiness status and timestamp |
| `/api/auth` | Signup, email/password login, demo-login, `/me`, Admin user verification |
| `/api/disasters` | Active disasters and field/remote relief locations |
| `/api/organizations` | Organization registration, Admin verification, isolated projects, relief requirements & deliveries |
| `/api/volunteers` | Onboarding profile, skills, credentials, Admin/NGO verification & opportunity discovery |
| `/api/shifts` | Skill-gated shift creation, eligibility shortlists, applications & atomic capacity assignment acceptance |
| `/api/attendance` | Short-lived `SRK-XXXX` site challenges, geo-fence evaluation, offline draft flush, supervisor hour approval & payouts |
| `/api/cases` | Public/role-masked case directory, missing/found intake, deterministic match scoring & minor safeguard verification |
| `/api/governance` | Scoped CSR impact summaries, Command Center rollups, Admin audit logs & integration events |

---

## Built-In Domain Safeguards

- **Eligibility-First Volunteer Dispatch:** Checks verified identity, non-expired verified credentials, participation mode, and availability before ranking eligible candidates by distance.
- **Geo-Fence & Site Code Attendance Integrity:** Validates shift assignment status, short-lived `SRK-XXXX` site challenges, chronological check-in/out order, duplicate-event prevention, and requires explicit override notes before approving `OUTSIDE_FENCE` check-ins.
- **Separated Accounting:** Independent supervisors must approve attendance hours (`ServiceLedger`) and confirm relief deliveries (`ReliefDelivery`) separately; self-approval and cross-org access are blocked.
- **Minor Protection & Case Privacy:** Cases under age 18 require confirmed guardian verification (`SURAKSHA-SAFE-*` handover token), hospital notes are masked from public viewers, and CSR sponsors cannot query survivor case records.
- **Offline Queue & Bilingual Interface:** Blackout case queues and account-scoped attendance drafts sync safely on reconnect; live English/Hindi switching and Hinglish voice transcript extraction run client-side.

---

## Verification Commands

Run inside **`frontend/`**:

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Run inside **`backend/`**:

```powershell
node --test test/api-integration.test.mjs
```
