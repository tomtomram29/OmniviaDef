import dotenv from 'dotenv';
dotenv.config();

interface Config {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;
  FRONTEND_URL: string;
  UPLOAD_DIR: string;
  MAX_FILE_SIZE: number;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  EMAIL_FROM: string;
  APP_NAME: string;
  SUPPORT_EMAIL: string;
  ACTIVATION_TOKEN_TTL_HOURS: number;
  SUPER_ADMIN_EMAIL: string;
  SUPER_ADMIN_PASSWORD: string;
  SUPER_ADMIN_NAME: string;
  TRIAL_DURATION_DAYS: number;
  TRUST_PROXY: string;
  RATE_LIMIT_WINDOW_MINUTES: number;
  RATE_LIMIT_READ_MAX: number;
  RATE_LIMIT_WRITE_MAX: number;
  RATE_LIMIT_AUTH_MAX: number;
  RATE_LIMIT_REFRESH_MAX: number;
}

const requiredEnvVars = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export const config: Config = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  DATABASE_URL: process.env.DATABASE_URL!,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET!,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET!,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  UPLOAD_DIR: process.env.UPLOAD_DIR || './uploads',
  MAX_FILE_SIZE: parseInt(process.env.MAX_FILE_SIZE || '10485760', 10),
  SMTP_HOST: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  SMTP_PORT: parseInt((process.env.SMTP_PORT || '587').trim(), 10),
  SMTP_SECURE: (process.env.SMTP_SECURE || '').trim().toLowerCase() === 'true',
  SMTP_USER: (process.env.SMTP_USER || '').trim(),
  SMTP_PASS: (process.env.SMTP_PASS || '').trim(),
  EMAIL_FROM: (process.env.EMAIL_FROM || 'noreply@omnivia.io').trim(),
  APP_NAME: process.env.APP_NAME || 'OMNIVIA',
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@omnivia.io',
  ACTIVATION_TOKEN_TTL_HOURS: parseInt(process.env.ACTIVATION_TOKEN_TTL_HOURS || '48', 10),
  SUPER_ADMIN_EMAIL: process.env.SUPER_ADMIN_EMAIL || 'superadmin@omnivia.io',
  SUPER_ADMIN_PASSWORD: process.env.SUPER_ADMIN_PASSWORD || 'OmniviaAdmin2024!',
  SUPER_ADMIN_NAME: process.env.SUPER_ADMIN_NAME || 'Super Admin',
  TRIAL_DURATION_DAYS: parseInt(process.env.TRIAL_DURATION_DAYS || '14', 10),
  TRUST_PROXY: process.env.TRUST_PROXY || '',
  RATE_LIMIT_WINDOW_MINUTES: parseInt(process.env.RATE_LIMIT_WINDOW_MINUTES || '15', 10),
  RATE_LIMIT_READ_MAX: parseInt(process.env.RATE_LIMIT_READ_MAX || '600', 10),
  RATE_LIMIT_WRITE_MAX: parseInt(process.env.RATE_LIMIT_WRITE_MAX || '250', 10),
  RATE_LIMIT_AUTH_MAX: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '15', 10),
  RATE_LIMIT_REFRESH_MAX: parseInt(process.env.RATE_LIMIT_REFRESH_MAX || '60', 10),
};
