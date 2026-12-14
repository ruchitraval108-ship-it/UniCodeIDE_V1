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
  STORAGE: {
    REGION: process.env.STORAGE_REGION || 'auto',
    ENDPOINT: process.env.STORAGE_ENDPOINT || '',
    ACCESS_KEY_ID: process.env.STORAGE_ACCESS_KEY_ID || '',
    SECRET_ACCESS_KEY: process.env.STORAGE_SECRET_ACCESS_KEY || '',
    BUCKET_NAME: process.env.STORAGE_BUCKET_NAME || '',
    SIGNED_URL_TTL_SECONDS: parseInt(process.env.STORAGE_SIGNED_URL_TTL_SECONDS, 10) || 300,
    MAX_DOCUMENT_UPLOAD_MB: parseInt(process.env.MAX_DOCUMENT_UPLOAD_MB, 10) || 15,
    MAX_CODE_UPLOAD_MB: parseInt(process.env.MAX_CODE_UPLOAD_MB, 10) || 2,
    MAX_VIDEO_UPLOAD_MB: parseInt(process.env.MAX_VIDEO_UPLOAD_MB, 10) || 250,
  },
};
