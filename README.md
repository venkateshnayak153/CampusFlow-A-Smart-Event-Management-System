# CampusFlow

MERN event management for colleges: clash detection, approvals, atomic registration, signed QR tickets and a volunteer scanner.

## Run it (frontend connected to the real backend)

Needs Node 20+ and a MongoDB instance.

```bash
# 1. Backend
cd Backend
cp .env.example .env      # set MONGODB_URI, JWT_SECRET, QR_HMAC_SECRET, APPROVAL_TOKEN_PEPPER
npm install
npm run seed              # sample admin / faculty / student accounts, venues, one club
npm run dev               # http://localhost:5000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev:backend       # uses .env.backend, talks to the API above
```

`npm run dev` in `frontend` still starts the offline demo mode (no backend needed).

Seeded accounts all use the password `Demo@12345`: `admin@git.edu`, `faculty@git.edu`, `organiser@students.git.edu`, `student@students.git.edu`.

Faculty coordinators and administrators approve events inside the app while signed in; emails are notices only. Without SMTP settings, in development the email body (including password-reset links) is printed in the backend log.


## Signing in

Each role has its own page: `/login/student`, `/login/faculty` and `/login/admin` (the tabs on the page switch between them). Opening `/faculty` or `/admin` while signed out sends you to the matching page. Only students can self-register (`/register`); faculty and admin accounts are created by an administrator.
