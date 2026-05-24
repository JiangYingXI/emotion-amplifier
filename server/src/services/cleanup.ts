/* ═══════════════════════════════════════════════════════════
   定时清理服务 — 自动清理过期文件
   ═══════════════════════════════════════════════════════════ */

import fs from 'fs';
import path from 'path';
import cron from 'node-cron';

export function startCleanupScheduler(uploadDir: string, retentionHours: number): void {
  const maxAgeMs = retentionHours * 60 * 60 * 1000;

  // 每小时执行一次清理
  cron.schedule('0 * * * *', () => {
    console.log(`[Cleanup] 开始清理过期文件 (保留 ${retentionHours} 小时)...`);

    if (!fs.existsSync(uploadDir)) return;

    const now = Date.now();
    let cleanedCount = 0;
    let cleanedSize = 0;

    try {
      const files = fs.readdirSync(uploadDir);

      for (const file of files) {
        const filePath = path.join(uploadDir, file);

        try {
          const stat = fs.statSync(filePath);

          if (stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
            cleanedSize += stat.size;
            fs.unlinkSync(filePath);
            cleanedCount++;
          }
        } catch (fileErr) {
          console.warn(`[Cleanup] 无法处理文件 ${file}:`, fileErr);
        }
      }

      if (cleanedCount > 0) {
        const sizeMB = (cleanedSize / (1024 * 1024)).toFixed(2);
        console.log(`[Cleanup] 已清理 ${cleanedCount} 个过期文件，释放 ${sizeMB} MB`);
      }
    } catch (err) {
      console.error('[Cleanup] 清理过程出错:', err);
    }
  });

  console.log(`[Cleanup] 定时清理已启动 - 保留策略: ${retentionHours} 小时`);
}
