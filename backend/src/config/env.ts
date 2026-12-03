import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? 'ayal-fms-corporate-secret-key-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  rememberMeExpiresIn: process.env.REMEMBER_ME_EXPIRES_IN ?? '30d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
};
