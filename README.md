# CueueCare — Clinic Queue Management System

CueueCare is structured into three separate folders for the frontend, backend, and database layers:

- `frontend/` — ReactJS (Vite + React Router) single-page application
- `backend/` — Node.js + Express REST API with JWT authentication and `mysql2`
- `db/` — MySQL schema (`schema.sql`) and starter seed data (`seed.sql`)

---

## 1. Database Setup (`db/`)

Make sure MySQL is running (MAMP default port `8889` or standard `3306`), configure `backend/.env` if needed, and initialize the schema and seed data:

```bash
cd backend
npm run db:init
```

Or run the SQL files directly with the MySQL client:

```bash
mysql -h 127.0.0.1 -P 8889 -u root -proot < db/schema.sql
mysql -h 127.0.0.1 -P 8889 -u root -proot < db/seed.sql
```

### Default Seed Accounts
- **Admin:** `admin@cueuecare.com` / `Admin@12345` (plus `priya.reception@cueuecare.com` and `rohan.supervisor@cueuecare.com`)
- **Doctors:** `asha.rao@cueuecare.com`, `vikram.shah@cueuecare.com`, `neha.kulkarni@cueuecare.com`, `karthik.menon@cueuecare.com` / `Doctor@12345`
- **Patients:** `patient@cueuecare.com` (Ananya Sharma, active queue + visit history) and `rahul.verma@cueuecare.com`, `meera.iyer@cueuecare.com`, `arjun.patel@cueuecare.com`, `sneha.reddy@cueuecare.com`, `kabir.joshi@cueuecare.com` / `Patient@12345`

---

## 2. Backend Setup (`backend/`)

```bash
cd backend
npm install
npm run dev
```

The API server runs at `http://localhost:5000` (health check: `GET /api/health`).

---

## 3. Frontend Setup (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

The React app runs at `http://localhost:5173`.

---

## Features
- Split-screen login & registration with 1-click Demo Quick Login (Patient, Doctor, Admin)
- Public Waiting Room TV Display (`/display`) with masked patient names and 10s live auto-refresh
- Admin Dashboard with KPI cards, today's breakdown bars, doctor queue load, and live sync
- Live Queue per doctor with search, filters, quick availability toggle, and 1-click **Call Next**
- Walk-in & returning patient registration, patient directory, and token pass issuance
- Doctor Management (add, edit profile, quick availability toggle, delete)
- Full Appointment Records with search, filters, inline status updates, and CSV export
- MySQL-backed Admin Profiles directory with role updates
- Patient Dashboard with queue progress stepper, doctor wait preview, profile editing, and cancellation
- Doctor Dashboard with Now Serving banner, **Complete & Call Next**, and live queue
- English, Hindi (`हिन्दी`), and Kannada (`ಕನ್ನಡ`) UI translations with custom toasts & confirmation modals
