# AYAL Crop Limited — Facility Management System (FMS) Portal

A corporate Facility Management System (FMS) for a 19-floor corporate building, built with **Next.js (React + TypeScript + Tailwind CSS)** and **Node.js / Express + TypeScript**.

## Architecture

- `frontend/` — Next.js App Router + Tailwind CSS corporate portal
  - `src/config/theme.ts` — Centralized brand theme configuration (`#17542D` extracted from the AYAL Crop Limited logo, plus runtime dynamic logo color extraction via `syncThemeFromLogo()`).
- `backend/` — Express + TypeScript REST API
  - `src/db/database.ts` — Built-in zero-config SQLite runtime (`node:sqlite`) with auto-migration and seed data so the portal runs immediately.
  - `db/migrations/001_init_postgres.sql` & `db/migrations/001_init_mysql.sql` — Production PostgreSQL and MySQL 8+ schema migrations.
  - `db/seeds/001_seed.sql` — SQL seed script for all 19 floors and sample tenant offices.

## Default Seeded Credentials

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@ayalcorp.com` | `Admin@123` |
| **Front Desk Officer** | `frontdesk` | `frontdesk@ayalcorp.com` | `FrontDesk@123` |

> Public self-registration is disabled. Only an **Admin** can create new user accounts from **User Management**.

## Running Locally

### 1. Start the Backend API (port 4000)
```bash
cd backend
npm install
npm run dev
```

### 2. Start the Frontend Portal (port 3000)
```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
