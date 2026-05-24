/* ═══════════════════════════════════════════════════════════
   算法5：纹理选择性保留算法 (v3 — 精确分区)

   原则：
   - 眼周/嘴角/法令纹：保留纹理，微加深
   - 痘痘/痘印瑕疵区：智能弱化
   - 禁止全脸磨皮或压暗
   ═══════════════════════════════════════════════════════════ */

import type { AlgorithmParams } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

const EMOTION_TEXTURE_ZONES: (keyof typeof FACE_REGIONS)[] = [
  'leftEye', 'rightEye', 'mouth', 'nasolabial',
];

// 局部纹理强度检测 (高通滤波)
function localTexture(
  data: Uint8ClampedArray,
  width: number,
  px: number,
  py: number
): number {
  if (px < 1 || py < 1 || px >= width - 1) return 0;
  const idx = (py * width + px) * 4;

  const cLum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  const nLum = 0.299 * data[idx - 4] + 0.587 * data[idx - 3] + 0.114 * data[idx - 2];
  const sLum = 0.299 * data[idx + 4] + 0.587 * data[idx + 5] + 0.114 * data[idx + 6];

  return Math.min(1.0, (Math.abs(cLum - nLum) + Math.abs(cLum - sLum)) / 100);
}

export function applyTextureRetention(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['textureRetention']
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;

  // 构建情绪纹理区mask
  const emotionMask = new Float32Array(width * height);
  const blemishMask = new Float32Array(width * height);

  for (const face of faceMeshes) {
    const lm = face.landmarks;
    if (!lm || lm.length < 10) continue;

    // ── 情绪纹理区 ──
    for (const zoneName of EMOTION_TEXTURE_ZONES) {
      const indices = FACE_REGIONS[zoneName];
      if (!indices) continue;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const idx of indices) {
        const pt = lm[idx];
        if (!pt || pt.x === undefined) continue;
        minX = Math.min(minX, pt.x);
        minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x);
        maxY = Math.max(maxY, pt.y);
      }
      if (!isFinite(minX)) continue;

      const padX = (maxX - minX) * 0.35;
      const padY = (maxY - minY) * 0.35;

      const yS = Math.max(0, Math.floor(minY - padY));
      const yE = Math.min(height, Math.ceil(maxY + padY));
      const xS = Math.max(0, Math.floor(minX - padX));
      const xE = Math.min(width, Math.ceil(maxX + padX));

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const rx = (maxX - minX) / 2 + padX;
      const ry = (maxY - minY) / 2 + padY;

      for (let y = yS; y < yE; y++) {
        for (let x = xS; x < xE; x++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const weight = dist < 1.0 ? 1.0 : Math.exp(-(dist - 1.0) * 3.0);
          const mIdx = y * width + x;
          emotionMask[mIdx] = Math.max(emotionMask[mIdx], weight);
        }
      }
    }

    // ── 瑕疵区 (面颊平滑区域，排除情绪纹理区) ──
    const box = face.boundingBox;
    const cheekYS = box.y + box.height * 0.2;
    const cheekYE = box.y + box.height * 0.65;
    const cheekXS = box.x + box.width * 0.08;
    const cheekXE = box.x + box.width * 0.92;

    for (let y = Math.floor(cheekYS); y < Math.ceil(cheekYE); y++) {
      for (let x = Math.floor(cheekXS); x < Math.ceil(cheekXE); x++) {
        if (y < 0 || y >= height || x < 0 || x >= width) continue;
        const mIdx = y * width + x;
        if (emotionMask[mIdx] < 0.01) {
          blemishMask[mIdx] = 1.0;
        }
      }
    }
  }

  // ── 逐像素应用 ──
  const data = output.data;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const mIdx = y * width + x;
      const pi = mIdx * 4;
      const texStrength = localTexture(data, width, x, y);

      if (emotionMask[mIdx] > 0.3 && texStrength > 0.03) {
        // 情绪纹理区：微加深保留
        const enhance = 1.0 + texStrength * params.emotionZoneStrength * 0.2 * emotionMask[mIdx];
        data[pi]     = Math.min(255, Math.round(data[pi] * enhance));
        data[pi + 1] = Math.min(255, Math.round(data[pi + 1] * enhance));
        data[pi + 2] = Math.min(255, Math.round(data[pi + 2] * enhance));
      } else if (blemishMask[mIdx] > 0.5 && texStrength > 0.06) {
        // 瑕疵区：智能弱化
        const soften = params.blemishReduction * Math.min(1.0, texStrength * 2.0);
        if (soften > 0.01) {
          const l = 0.299 * data[pi] + 0.587 * data[pi + 1] + 0.114 * data[pi + 2];
          data[pi]     = Math.round(data[pi] * (1 - soften * 0.4) + l * soften * 0.4);
          data[pi + 1] = Math.round(data[pi + 1] * (1 - soften * 0.4) + l * soften * 0.4);
          data[pi + 2] = Math.round(data[pi + 2] * (1 - soften * 0.4) + l * soften * 0.4);
        }
      }
    }
  }

  return output;
}
