import dotenv from 'dotenv';

dotenv.config();

const parseNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseOrigins = (value: string | undefined, fallback: string): string[] => {
  const origins = (value || fallback)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins.length > 0 ? origins : [fallback];
};

const frontendOrigins = parseOrigins(process.env.FRONTEND_URL, 'http://localhost:5173');

export const env = {
  port: parseNumber(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/farmacia_bendicion',
  jwtSecret: process.env.JWT_SECRET || 'dev_secret_cambiar_en_produccion',
  frontendUrl: frontendOrigins[0],
  frontendOrigins,
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseNumber(process.env.SMTP_PORT, 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Farmacia La Bendición <no-reply@farmacialabendicion.local>',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
} as const;

export const BUSINESS_CONSTANTS = {
  PASSWORD_MIN_LENGTH: 8,
  BCRYPT_SALT_ROUNDS: 10,
  CONFIRMATION_TOKEN_HOURS: 24,
  MAX_LOGIN_ATTEMPTS: 5,
  LOCK_DURATION_MINUTES: 30,
  JWT_DEFAULT_EXPIRES_IN: '2h',
  JWT_REMEMBER_EXPIRES_IN: '30d',
  RECOVERY_CODE_LENGTH: 6,
  RECOVERY_CODE_MINUTES: 30,
  ORDER_PICKUP_DEADLINE_HOURS: 48,
} as const;
