/* ═══════════════════════════════════════════════════════════
   图像工具函数
   ═══════════════════════════════════════════════════════════ */

import type { ExportFormat, ProcessingInfo, ProcessingResult } from '../types';

const MATERIAL_LABELS: Record<string, string> = {
  portrait: '人像',
  landscape: '风景',
  still_life: '静物',
  street: '人文街景',
};

const EMOTION_LABELS: Record<string, string> = {
  happy: '开心',
  sad: '悲伤/落寞',
  stubborn: '倔强',
  gentle: '温柔',
};

interface ImageDimensions {
  width: number;
  height: number;
}

export function getImageDimensions(file: File): Promise<ImageDimensions> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片加载失败'));
    };
    img.src = url;
  });
}

export function fileToImageData(file: File): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      resolve(imageData);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片解码失败'));
    };
    img.src = url;
  });
}

export function imageDataToDataUrl(imageData: ImageData, format: string = 'image/jpeg', quality: number = 0.92): string {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL(format, quality);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
  const bytes = atob(parts[1]);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    arr[i] = bytes.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}

export function downloadImage(
  imageData: ImageData,
  format: ExportFormat,
  quality: number,
  originalName: string
): void {
  const mimeMap: Record<ExportFormat, string> = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };

  const mime = mimeMap[format];
  const dataUrl = imageDataToDataUrl(imageData, mime, quality / 100);
  const blob = dataUrlToBlob(dataUrl);

  const baseName = originalName.replace(/\.[^.]+$/, '');
  const extMap: Record<ExportFormat, string> = { jpg: 'jpg', png: 'png', webp: 'webp' };

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}_情绪增强.${extMap[format]}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateFile(file: File): { valid: boolean; error?: string } {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];

  const ext = '.' + file.name.split('.').pop()?.toLowerCase();

  if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(ext)) {
    return { valid: false, error: '不支持的图片格式，请上传 JPG、PNG、WebP 或 HEIC 格式文件' };
  }

  const maxSize = 30 * 1024 * 1024; // 30MB
  if (file.size > maxSize) {
    return {
      valid: false,
      error: `文件大小超出限制（最大30MB），当前文件大小：${(file.size / (1024 * 1024)).toFixed(1)}MB`,
    };
  }

  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)} ms`;
  return `${(ms / 1000).toFixed(1)} 秒`;
}

export function buildProcessingInfo(result: ProcessingResult): ProcessingInfo {
  const { materialType, emotionLabel, algorithmParams, pqParams, processingTime, memoryEstimate, algorithmModules, nonPortraitCutNotes } = result;

  return {
    materialType,
    materialLabel: MATERIAL_LABELS[materialType] || materialType,
    emotionLabel: EMOTION_LABELS[emotionLabel] || emotionLabel,
    enabledModules: algorithmModules,
    keyParams: {
      '微表情强度': `${Math.round(algorithmParams.microExpression.intensity)}% (${EMOTION_LABELS[algorithmParams.microExpression.emotion]})`,
      '虹膜对比度': `+${algorithmParams.eyeEnhancement.irisContrastBoost}%`,
      '光影方向': algorithmParams.lightingReshape.asymmetricSide === 'left' ? '左侧光' : '右侧光',
      '光影柔和度': `${Math.round(algorithmParams.lightingReshape.softness * 100)}%`,
      '色彩温度': algorithmParams.colorMapping.temperature > 0 ? `+${algorithmParams.colorMapping.temperature}` : `${algorithmParams.colorMapping.temperature}`,
      '饱和度调节': `${algorithmParams.colorMapping.saturation > 0 ? '+' : ''}${algorithmParams.colorMapping.saturation}`,
      '纹理保留强度': `${Math.round(algorithmParams.textureRetention.emotionZoneStrength * 100)}%`,
      '瑕疵弱化强度': `${Math.round(algorithmParams.textureRetention.blemishReduction * 100)}%`,
      '五官对比增强': `${Math.round(algorithmParams.dynamicContrast.featureContrast * 100)}%`,
      '颗粒强度': `${Math.round(algorithmParams.grainOverlay.intensity * 100)}%`,
    },
    pqParams: {
      '暗部提升': `+${(pqParams.shadowLift * 100).toFixed(1)}%`,
      '高光压暗': `-${(pqParams.highlightSuppress * 100).toFixed(1)}%`,
      '全局欠曝': `-${pqParams.globalUnderexpose.toFixed(1)} EV`,
      '暗部细节保护': pqParams.preserveShadowDetail ? '已启用' : '未启用',
    },
    processingTime: formatTime(processingTime),
    memoryEstimate: `${memoryEstimate} MB`,
    nonPortraitNotes: nonPortraitCutNotes.join('；'),
  };
}
