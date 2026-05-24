/* ═══════════════════════════════════════════════════════════
   云端 API 服务 — 备用算力接口
   ═══════════════════════════════════════════════════════════ */

import type { CloudProcessResponse } from '../types';

const CLOUD_ENDPOINT = import.meta.env.VITE_CLOUD_ENDPOINT || '/api/cloud/process';
const CLOUD_TIMEOUT = 60000; // 60秒超时

export async function uploadToCloud(
  file: File,
  onProgress?: (percent: number) => void
): Promise<CloudProcessResponse> {
  const formData = new FormData();
  formData.append('image', file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 50)); // 上传占50%
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const response: CloudProcessResponse = JSON.parse(xhr.responseText);
          resolve(response);
        } catch {
          reject(new Error('云端响应解析失败'));
        }
      } else {
        let errMsg = '云端处理失败';
        try {
          const err = JSON.parse(xhr.responseText);
          errMsg = err.error || errMsg;
        } catch {}
        reject(new Error(errMsg));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('网络连接失败，请检查网络设置'));
    });

    xhr.addEventListener('timeout', () => {
      reject(new Error('云端请求超时，建议切换本地运算模式'));
    });

    xhr.open('POST', CLOUD_ENDPOINT);
    xhr.timeout = CLOUD_TIMEOUT;
    xhr.send(formData);
  });
}

export async function checkCloudHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch('/api/health', {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    return response.ok;
  } catch {
    return false;
  }
}
