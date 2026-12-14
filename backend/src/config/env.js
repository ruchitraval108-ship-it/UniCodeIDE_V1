import dotenv from 'dotenv';
dotenv.config();

export const ENV = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/unicodeide',
  JWT_SECRET: process.env.JWT_SECRET || 'unicodeide_enterprise_jwt_secret_dev_key_2026_secure',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  EXECUTION_MODE: (process.env.EXECUTION_MODE || 'auto').toLowerCase(),
  PISTON_API_URL: (process.env.PISTON_API_URL || 'https://emkc.org/api/v2/piston').replace(/\/+$/, ''),
};
