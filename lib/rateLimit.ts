// Rate limiting utilities for authentication endpoints
import { NextApiRequest, NextApiResponse } from 'next'
import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible'

// Rate limiter configurations
const RATE_LIMITS = {
  // Login: 5 attempts per 15 minutes per IP
  login: {
    points: 5,
    duration: 15 * 60, // 15 minutes
    blockDuration: 15 * 60, // Block for 15 minutes after exceeding
  },
  // Registration: 3 per hour per IP
  register: {
    points: 3,
    duration: 60 * 60, // 1 hour
    blockDuration: 60 * 60,
  },
  // Password reset: 3 per hour per email
  passwordReset: {
    points: 3,
    duration: 60 * 60, // 1 hour
    blockDuration: 60 * 60,
  },
  // Email verification resend: 3 per hour per email
  verifyEmail: {
    points: 3,
    duration: 60 * 60, // 1 hour
    blockDuration: 60 * 60,
  },
  // 2FA verification: 5 attempts per 15 minutes
  twoFactor: {
    points: 5,
    duration: 15 * 60, // 15 minutes
    blockDuration: 15 * 60,
  },
  // Per-email login: 5 attempts per 15 minutes per email
  loginEmail: {
    points: 5,
    duration: 15 * 60, // 15 minutes
    blockDuration: 15 * 60,
  },
  // General API: 100 requests per minute
  api: {
    points: 100,
    duration: 60, // 1 minute
    blockDuration: 60,
  },
  // Admin endpoints: 30 requests per minute
  admin: {
    points: 30,
    duration: 60, // 1 minute
    blockDuration: 60,
  },
}

// Create rate limiter instances
const rateLimiters = {
  login: new RateLimiterMemory({
    keyPrefix: 'login',
    ...RATE_LIMITS.login,
  }),
  register: new RateLimiterMemory({
    keyPrefix: 'register',
    ...RATE_LIMITS.register,
  }),
  passwordReset: new RateLimiterMemory({
    keyPrefix: 'password_reset',
    ...RATE_LIMITS.passwordReset,
  }),
  verifyEmail: new RateLimiterMemory({
    keyPrefix: 'verify_email',
    ...RATE_LIMITS.verifyEmail,
  }),
  loginEmail: new RateLimiterMemory({
    keyPrefix: 'login_email',
    ...RATE_LIMITS.loginEmail,
  }),
  twoFactor: new RateLimiterMemory({
    keyPrefix: '2fa',
    ...RATE_LIMITS.twoFactor,
  }),
  api: new RateLimiterMemory({
    keyPrefix: 'api',
    ...RATE_LIMITS.api,
  }),
  admin: new RateLimiterMemory({
    keyPrefix: 'admin',
    ...RATE_LIMITS.admin,
  }),
}

// Client IP, set by Cloudflare (it overwrites anything the client sends).
export function getClientIP(req: Pick<NextApiRequest, 'headers' | 'socket'>): string {
  const ip = req.headers['cf-connecting-ip']
  return (Array.isArray(ip) ? ip[0] : ip) || req.socket?.remoteAddress || 'unknown'
}

// Rate limit check result
export interface RateLimitResult {
  allowed: boolean
  retryAfter?: number
  remainingPoints?: number
}

// Check rate limit
export async function checkRateLimit(type: keyof typeof rateLimiters, key: string): Promise<RateLimitResult> {
  const limiter = rateLimiters[type]

  try {
    const res = await limiter.consume(key)
    return {
      allowed: true,
      remainingPoints: res.remainingPoints,
    }
  } catch (rejRes) {
    if (rejRes instanceof RateLimiterRes) {
      return {
        allowed: false,
        retryAfter: Math.ceil(rejRes.msBeforeNext / 1000),
      }
    }
    // Unexpected error, allow the request but log it
    console.error('Rate limiter error:', rejRes)
    return { allowed: true }
  }
}

// Middleware-style rate limiter for API routes
export async function rateLimitMiddleware(
  req: NextApiRequest,
  res: NextApiResponse,
  type: keyof typeof rateLimiters,
  key?: string
): Promise<boolean> {
  const identifier = key || getClientIP(req)
  const result = await checkRateLimit(type, identifier)

  if (!result.allowed) {
    res.setHeader('Retry-After', result.retryAfter?.toString() || '60')
    res.status(429).json({
      error: 'Too many requests',
      retryAfter: result.retryAfter,
      message: `Please try again in ${result.retryAfter} seconds`,
    })
    return false
  }

  // Set rate limit headers
  if (result.remainingPoints !== undefined) {
    res.setHeader('X-RateLimit-Remaining', result.remainingPoints.toString())
  }

  return true
}
