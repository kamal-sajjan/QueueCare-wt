# CueueCare Database (`db/`)

This directory holds the MySQL schema and seed files for **CueueCare**.

## Files
- `schema.sql` — Creates the `cueuecare` database and the `admins`, `doctors`, `patients`, and `appointments` tables.
- `seed.sql` — Seeds demo admins, doctors, patients, and sample today + historical appointments across all dashboards.

## Demo Accounts Included in `seed.sql`
- **Admin:** `admin@cueuecare.com` / `Admin@12345`
- **Doctor:** `asha.rao@cueuecare.com` / `Doctor@12345`
- **Patient:** `patient@cueuecare.com` / `Patient@12345`

## Setup with MySQL CLI

Using MAMP default port `8889` (as configured in `backend/.env`):

```bash
mysql -h 127.0.0.1 -P 8889 -u root -proot < db/schema.sql
mysql -h 127.0.0.1 -P 8889 -u root -proot < db/seed.sql
```

Or using standard MySQL port `3306`:

```bash
mysql -h 127.0.0.1 -P 3306 -u root -p < db/schema.sql
mysql -h 127.0.0.1 -P 3306 -u root -p < db/seed.sql
```

## Setup via Backend Node Script

From the `backend/` folder:

```bash
npm run db:init
```
