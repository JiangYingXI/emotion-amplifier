/* ═══════════════════════════════════════════════════════════
   情绪放大影像 — 云端备用处理服务器
   Express + TypeScript
   ═══════════════════════════════════════════════════════════ */

import express from 'express';
import cors from 'cors';
import path from 'path';
import { uploadRouter } from './routes/upload';
import { cloudRouter } from './routes/cloud';
import { startCleanupScheduler } from './services/cleanup';

const PORT = process.env.PORT || 4000;
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const UPLOAD_RETENTION_HOURS = parseInt(process.env.UPLOAD_RETENTION_HOURS || '24', 10);

const app = express();

// 中间件
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST'],
  maxAge: 86400,
}));

app.use(express.json({ limit: '32mb' }));

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    version: '2.0.0',
    uploadRetentionHours: UPLOAD_RETENTION_HOURS,
  });
});

// 路由
app.use('/api/upload', uploadRouter);
app.use('/api/cloud', cloudRouter);

// 启动定时清理
startCleanupScheduler(UPLOAD_DIR, UPLOAD_RETENTION_HOURS);

// 确保上传目录存在
import fs from 'fs';
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.listen(PORT, () => {
  console.log(`[Emotion Amplify Server] 运行在端口 ${PORT}`);
  console.log(`[Emotion Amplify Server] 上传目录: ${UPLOAD_DIR}`);
  console.log(`[Emotion Amplify Server] 文件保留: ${UPLOAD_RETENTION_HOURS} 小时`);
});

export default app;
