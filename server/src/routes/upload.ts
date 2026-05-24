/* ═══════════════════════════════════════════════════════════
   上传路由 — 处理文件上传与临时存储
   ═══════════════════════════════════════════════════════════ */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { rateLimiter } from '../middleware/rateLimiter';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const id = uuidv4();
    cb(null, `${id}${ext}`);
  },
});

const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('不支持的文件格式'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
});

export const uploadRouter = Router();

uploadRouter.post('/', rateLimiter, (req: Request, res: Response) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            success: false,
            error: '文件大小超过限制（最大30MB）',
            code: 'FILE_TOO_LARGE',
          });
        }
        return res.status(400).json({
          success: false,
          error: `上传错误: ${err.message}`,
          code: err.code,
        });
      }

      return res.status(400).json({
        success: false,
        error: err.message || '上传失败',
        code: 'UPLOAD_ERROR',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: '未收到文件',
        code: 'NO_FILE',
      });
    }

    const fileUrl = `/api/files/${req.file.filename}`;

    return res.json({
      success: true,
      fileId: req.file.filename,
      fileUrl,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      uploadedAt: Date.now(),
    });
  });
});

// 文件访问
uploadRouter.get('/files/:filename', (req, res) => {
  const filePath = path.join(UPLOAD_DIR, req.params.filename);

  // 安全检查：防止路径穿越
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(path.resolve(UPLOAD_DIR))) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).json({ error: '文件不存在或已过期' });
    }
  });
});
