# CampusFlow: A Smart Event Management System

A MERN application that runs the life cycle of a college event: proposal, clash detection, approval, registration, QR ticketing and check-in.

## Features

- **Clash detection** across venue, organising club, target audience and venue capacity, with up to 3 alternative slots (08:00–20:00 IST, requested day and the next two).
- **In-app approvals** by faculty coordinators, plus an administrator stage for events with a budget above ₹10,000 or with external guests.
- **Approval escalation:** overdue requests get up to 2 reminders (48-hour interval), then pass to administrators.
- **Registration with waitlist:** seats are claimed atomically, and the longest-waiting student is promoted when a seat is freed.
- **Signed QR tickets** (HMAC-SHA256), released 24 hours before the event.
- **Check-in scanner** for organisers, volunteers and admins. It opens 30 minutes before the start and rejects reused, forged or wrong-event tickets.
- **Clubs, venues, users, notifications, analytics and an audit log.**
- **Offline demo mode:** the frontend runs on sample data in the browser, with no server or database.

## Roles

| Role | What they do |
|---|---|
| Student | Browse events, register, view tickets |
| Club organiser (a student assigned to a club) | Create and manage events, assign volunteers, scan tickets |
| Faculty coordinator | Submit clubs, approve, return or reject events |
| Administrator | Verify clubs, manage users and venues, give final approval, view the audit log |
| Volunteer | Scan tickets for assigned events |

## Event workflow

```mermaid
flowchart LR
  D[Draft] -->|submit, no clash| F[Faculty review]
  F -->|approve| P[Published]
  F -->|approve, high budget or external guests| A[Admin review]
  A -->|approve| P
  F -->|request changes| D
  F -->|reject| R[Rejected]
  P --> C[Completed]
  P --> X[Cancelled]
```

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite, Material UI, React Router, Axios, Recharts, jsQR |
| Backend | Node.js, Express 4, Mongoose 8, JWT, bcrypt, Nodemailer, node-cron, Multer, Pino |
| Database | MongoDB |
| Deployment | Vercel configuration included for both apps |

## Project structure

```
Backend/
  api/            Vercel serverless entry point
  scripts/        database seeding
  src/            config, routes, controllers, services, models,
                  middlewares, validations, jobs
  brain.md        design specification
frontend/
  src/            pages, components, layouts, context, hooks,
                  services, demo (in-browser mock API)
```

## Getting started

You need Node.js `^20.19`, `^22.13` or `>=24`. The full stack also needs MongoDB.

```bash
git clone https://github.com/venkateshnayak153/CampusFlow-A-Smart-Event-Management-System.git
cd CampusFlow-A-Smart-Event-Management-System
```

### Option 1: demo mode (frontend only)

```bash
cd frontend
npm install
npm run dev
```

Demo accounts use the password `Demo@123`: `student@campusflow.demo`, `organiser@campusflow.demo`, `faculty@campusflow.demo`, `admin@campusflow.demo`.

### Option 2: full stack

**1. Backend.** Create `Backend/.env`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/campusflow
JWT_SECRET=replace-with-a-long-random-string
QR_HMAC_SECRET=replace-with-another-long-random-string
APPROVAL_TOKEN_PEPPER=replace-with-a-third-long-random-string
NODE_ENV=development
```

```bash
cd Backend
npm install
npm run seed      # sample data for an empty database
npm run dev       # http://localhost:5000
```

**2. Frontend**, in a second terminal.

> **Important:** the committed `frontend/.env.backend` points to the hosted API. To use your local backend, create `frontend/.env.backend.local` first.

```bash
cd frontend
echo "VITE_API_BASE_URL=http://localhost:5000/api/v1" > .env.backend.local
npm install
npm run dev:backend
```

Seeded accounts use the password `Demo@12345`: `admin@git.edu`, `faculty@git.edu`, `organiser@students.git.edu`, `student@students.git.edu`.

To wipe and reseed: `npm run seed -- --reset`. Optional flags are `--seed=<n>` and `--students=<50-5000>`. `--reset` deletes existing data.

## Signing up and signing in

- Sign-in pages: `/login/student`, `/login/faculty`, `/login/admin`.
- Sign-up requires a college email and a 6-digit code sent to it.
- Faculty and admin sign-up also require a secret key. In development the defaults are `FACULTY-KEY-2026` and `ADMIN-KEY-2026`. In production there are no defaults, so an unset key disables that sign-up.
- Without SMTP settings in development, emails (including codes and reset links) are printed in the backend log.

## Configuration

### Backend (`Backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `MONGODB_URI` | required | Database connection |
| `JWT_SECRET` | required | Signs login tokens |
| `QR_HMAC_SECRET` | required | Signs QR tickets |
| `APPROVAL_TOKEN_PEPPER` | required | Hashes verification codes and tokens |
| `NODE_ENV` | `development` | Set `production` when deployed |
| `PORT` | `5000` | API port |
| `JWT_EXPIRES_IN` | `8h` | Session length |
| `ALLOWED_EMAIL_DOMAINS` | `students.git.edu,git.edu` | Domains allowed to sign up |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Allowed frontend origins |
| `APP_BASE_URL` | `http://localhost:5173` | Frontend URL used in emails |
| `PUBLIC_API_URL` | `http://localhost:<PORT>` | API URL used for poster links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | port `587` | Email delivery |
| `MAIL_FROM` | `CampusFlow <no-reply@college.edu>` | Sender |
| `FACULTY_REGISTRATION_KEY`, `ADMIN_REGISTRATION_KEY` | see above | Privileged sign-up |
| `ENABLE_CRON` | `true` | In-process scheduled jobs |
| `CRON_SECRET` | empty | Protects `/api/v1/cron/run` |
| `LOG_LEVEL` | optional | Log verbosity |

### Frontend

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_MODE` | `demo` | `demo` or `backend` |
| `VITE_API_BASE_URL` | `http://localhost:5000/api/v1` | API address |
| `VITE_CONTACT_EMAIL`, `VITE_CONTACT_PHONE`, `VITE_CONTACT_ADDRESS` | empty | Footer contact details |
| `VITE_SOCIAL_WEBSITE`, `VITE_SOCIAL_COMMUNITY` | empty | Footer links |

## API overview

Base path: `/api/v1`. Protected routes expect `Authorization: Bearer <token>`.

| Path | Purpose |
|---|---|
| `/health` | Health check |
| `/auth`, `/auth/otp` | Sign-up, login, profile, password reset |
| `/events` | Drafts, clash check (`/check`), submit, cancel, poster, volunteers |
| `/events/:id/registrations`, `/me/registrations`, `/registrations/:id` | Registration |
| `/registrations/:id/ticket`, `/checkin/scan`, `/events/:id/attendance` | Tickets and attendance |
| `/clubs`, `/venues`, `/users` | Clubs, venues, user administration |
| `/faculty`, `/admin` | Approval queues, club verification, audit, statistics |
| `/notifications` | In-app notifications |

Posters must be PNG, JPEG or WebP, up to 2 MB, and are stored in MongoDB. Sign-up, login and password-reset routes, and ticket scanning, are rate limited.

## Scheduled jobs

| Job | Local server schedule |
|---|---|
| Approval escalation | Hourly |
| Ticket release notices | Every 15 minutes |
| Event completion | Every 15 minutes |

## Deployment (Vercel)

Deploy `Backend/` and `frontend/` as two separate projects.

- **Backend:** set the variables above, including `NODE_ENV=production`, SMTP settings, `CORS_ORIGINS`, `APP_BASE_URL`, `PUBLIC_API_URL` and `CRON_SECRET`. The included cron runs all jobs **once a day** (00:30 UTC), so reminders, notices and completion can lag.
- **Frontend:** set the build command to `npm run build:backend` and `VITE_API_BASE_URL` to your API address.

## Frontend scripts

`npm run dev`, `dev:backend`, `build`, `build:backend`, `preview`, `lint`.

## Known limitations

- There is no automated test suite.
- Waitlist handling assumes a single server process, which serverless hosting does not guarantee.
- Working hours and ticket times assume Indian Standard Time.
