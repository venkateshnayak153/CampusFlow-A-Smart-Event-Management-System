import dotenv from 'dotenv';

// Load .env file
dotenv.config();

const requiredEnvVars = [
  'MONGODB_URI',
  'JWT_SECRET',
  'QR_HMAC_SECRET',
  'APPROVAL_TOKEN_PEPPER'
];

const missing = [];
for (const varName of requiredEnvVars) {
  if (!process.env[varName] || process.env[varName].trim() === '') {
    missing.push(varName);
  }
}

if (missing.length > 0) {
  console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const allowedDomainsRaw = process.env.ALLOWED_EMAIL_DOMAINS || 'students.git.edu,git.edu';
const corsOriginsRaw = process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000';

const isProduction = (process.env.NODE_ENV || 'development') === 'production';
// Secret keys that let a person self-register as faculty or admin. In development they fall back
// to the sample keys below so the flow can be tried at once; in production they MUST be set, and
// when one is empty that role cannot be self-registered at all.
const registrationKey = (name, devDefault) => {
  const value = (process.env[name] || '').trim();
  return value || (isProduction ? '' : devDefault);
};

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT, 10) || 5000,
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '8h',
  QR_HMAC_SECRET: process.env.QR_HMAC_SECRET,
  APPROVAL_TOKEN_PEPPER: process.env.APPROVAL_TOKEN_PEPPER,

  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: parseInt(process.env.SMTP_PORT, 10) || 587,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  MAIL_FROM: process.env.MAIL_FROM || 'CampusFlow <no-reply@college.edu>',

  PUBLIC_API_URL: (process.env.PUBLIC_API_URL || `http://localhost:${parseInt(process.env.PORT, 10) || 5000}`).replace(/\/$/, ''),
  APP_BASE_URL: process.env.APP_BASE_URL || 'http://localhost:5173',
  ALLOWED_EMAIL_DOMAINS: allowedDomainsRaw.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean),
  CORS_ORIGINS: corsOriginsRaw.split(',').map((o) => o.trim()).filter(Boolean),
  CRON_SECRET: process.env.CRON_SECRET || '',
  ENABLE_CRON: process.env.ENABLE_CRON !== 'false',
  FACULTY_REGISTRATION_KEY: registrationKey('FACULTY_REGISTRATION_KEY', 'FACULTY-KEY-2026'),
  ADMIN_REGISTRATION_KEY: registrationKey('ADMIN_REGISTRATION_KEY', 'ADMIN-KEY-2026')
};
