/* ═══════════════════════════════════════════════════════════
   频率限制中间件 — 跨用户隔离保护
   ═══════════════════════════════════════════════════════════ */

import rateLimit from 'express-rate-limit';

export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟窗口
  max: 30,                     // 每IP最多30次请求
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // 基于 IP 隔离
    const forwarded = req.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
    return ip;
  },
  message: {
    success: false,
    error: '请求过于频繁，请稍后再试',
    code: 'RATE_LIMITED',
  },
});
