import rateLimit, { Options } from 'express-rate-limit';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { config } from './env';

interface JwtKeyPayload {
  userId?: string;
}

/**
 * Risolve il valore di Express `trust proxy` da variabile ambiente
 * evitando `trust proxy = true` permissivo (che espone a spoofing X-Forwarded-For).
 */
export const resolveTrustProxy = (rawValue: string): number | string | false => {
  const trimmed = (rawValue || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'false' || trimmed === '0') {
    return false;
  }
  if (/^\d+$/.test(trimmed)) {
    return parseInt(trimmed, 10);
  }
  if (trimmed.toLowerCase() === 'true') {
    return 1;
  }
  return trimmed;
};

const getClientIp = (req: Request): string => {
  const raw = req.ip || req.socket.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '');
};

/**
 * Estrae una chiave per utente autenticato (evita che più dipendenti dello
 * stesso ufficio/IP condividano un unico contatore), con fallback su IP.
 */
export const getUserOrIpKey = (req: Request): string => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as JwtKeyPayload;
      if (decoded?.userId) {
        return `user:${decoded.userId}`;
      }
    } catch {
      // Token scaduto o non valido: fallback su IP
    }
  }
  return `ip:${getClientIp(req)}`;
};

const AUTH_DIRECT_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/activate',
  '/auth/refresh',
  '/auth/verify-email',
  '/auth/resend-verification',
]);

const isAuthDirectPath = (req: Request): boolean => {
  return AUTH_DIRECT_PATHS.has(req.path);
};

export const createRateLimiter = (
  maxRequests: number,
  windowMinutes: number,
  extraOptions: Partial<Options> = {}
) => {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Troppe richieste in poco tempo. Attendi qualche istante e riprova.',
    },
    skip: (req) => {
      return process.env.NODE_ENV === 'test' || req.method === 'OPTIONS';
    },
    ...extraOptions,
  });
};

// Limiter dedicato a login/register/forgot-password: conta solo tentativi falliti
export const authLoginLimiter = createRateLimiter(
  config.RATE_LIMIT_AUTH_MAX,
  config.RATE_LIMIT_WINDOW_MINUTES,
  {
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `auth:${getClientIp(req)}:${email}`;
    },
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Troppi tentativi falliti. Attendi qualche minuto prima di riprovare.',
    },
  }
);

// Limiter dedicato al reinvio email di verifica (conta tutte le richieste, incluso 200 anti-enumerazione)
export const resendVerificationLimiter = createRateLimiter(
  5,
  config.RATE_LIMIT_WINDOW_MINUTES,
  {
    skipSuccessfulRequests: false,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `resend:${getClientIp(req)}:${email}`;
    },
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Troppe richieste di reinvio email. Attendi qualche minuto prima di riprovare.',
    },
  }
);

/**
 * Estrae una chiave per utente dal refreshToken nel body (per evitare che
 * più dipendenti dello stesso ufficio condividano il bucket di /auth/refresh),
 * con fallback su token Bearer o IP.
 */
export const getRefreshKey = (req: Request): string => {
  const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
  if (refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET) as JwtKeyPayload;
      if (decoded?.userId) {
        return `refresh:${decoded.userId}`;
      }
    } catch {
      // Refresh token scaduto o non valido: fallback su Bearer/IP
    }
  }
  return getUserOrIpKey(req);
};

// Limiter dedicato al refresh token
export const refreshLimiter = createRateLimiter(
  config.RATE_LIMIT_REFRESH_MAX,
  config.RATE_LIMIT_WINDOW_MINUTES,
  {
    keyGenerator: getRefreshKey,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Troppe richieste di rinnovo sessione. Attendi qualche secondo.',
    },
  }
);

// Limiter per operazioni di lettura (/api GET/HEAD) per singolo utente/IP
export const apiReadLimiter = createRateLimiter(
  config.RATE_LIMIT_READ_MAX,
  config.RATE_LIMIT_WINDOW_MINUTES,
  {
    keyGenerator: getUserOrIpKey,
    skip: (req) =>
      process.env.NODE_ENV === 'test' ||
      req.method === 'OPTIONS' ||
      (req.method !== 'GET' && req.method !== 'HEAD') ||
      isAuthDirectPath(req),
  }
);

// Limiter per operazioni di scrittura (/api POST/PUT/PATCH/DELETE) per singolo utente/IP
export const apiWriteLimiter = createRateLimiter(
  config.RATE_LIMIT_WRITE_MAX,
  config.RATE_LIMIT_WINDOW_MINUTES,
  {
    keyGenerator: getUserOrIpKey,
    skip: (req) =>
      process.env.NODE_ENV === 'test' ||
      req.method === 'OPTIONS' ||
      req.method === 'GET' ||
      req.method === 'HEAD' ||
      isAuthDirectPath(req),
  }
);
