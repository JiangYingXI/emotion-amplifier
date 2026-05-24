/* ═══════════════════════════════════════════════════════════
   算法1：微表情增强算法 (v3 — ROI精确锁定)

   核心原则：
   - 锁死面部Mesh结构，禁止五官形变偏移
   - 仅作用于目标情绪区域，添加ROI边界保护
   - 按情绪标签精准强化对应区域
   - 增强上限阈值，适配年龄性别
   ═══════════════════════════════════════════════════════════ */

import type { EmotionLabel, AlgorithmParams } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

// 增强上限 — 防止过度处理
const ENHANCE_LIMITS: Record<EmotionLabel, number> = {
  happy: 0.25,
  sad: 0.18,
  stubborn: 0.15,
  gentle: 0.12,
};

const AGE_COEFF: Record<string, number> = { young: 1.0, middle: 0.82, senior: 0.60 };
const GENDER_COEFF: Record<string, number> = { male: 0.88, female: 1.0 };

// 情绪→目标区域精确映射
const EMOTION_ZONES: Record<EmotionLabel, { zones: (keyof typeof FACE_REGIONS)[]; action: 'brighten' | 'sharpen' | 'warm' }[]> = {
  happy: [
    { zones: ['mouth'], action: 'brighten' },
    { zones: ['leftEye', 'rightEye'], action: 'sharpen' },
  ],
  sad: [
    { zones: ['eyebrows'], action: 'sharpen' },
    { zones: ['leftEye', 'rightEye'], action: 'brighten' },
  ],
  stubborn: [
    { zones: ['eyebrows'], action: 'sharpen' },
    { zones: ['jawline'], action: 'sharpen' },
  ],
  gentle: [
    { zones: ['leftEye', 'rightEye'], action: 'warm' },
    { zones: ['mouth'], action: 'warm' },
  ],
};

/**
 * 构建ROI软遮罩 — 高斯衰减边界
 * 在目标区域内部分权重为1，边界处平滑衰减到0
 */
function buildROISoftMask(
  face: FaceMeshResult,
  zoneNames: (keyof typeof FACE_REGIONS)[],
  width: number,
  height: number
): Float32Array {
  const mask = new Float32Array(width * height);
  const lm = face.landmarks;
  if (!lm || lm.length < 200) return mask;

  for (const zoneName of zoneNames) {
    const indices = FACE_REGIONS[zoneName];
    if (!indices) continue;

    // 计算区域包络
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

    const roiW = maxX - minX;
    const roiH = maxY - minY;

    // 核心ROI: 紧凑区域
    const padInner = 0.05;  // 内核微扩
    const padOuter = 0.30;  // 外核衰减带

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = roiW * (0.5 + padInner);
    const ry = roiH * (0.5 + padInner);
    const rxOuter = roiW * (0.5 + padOuter);
    const ryOuter = roiH * (0.5 + padOuter);

    const yStart = Math.max(0, Math.floor(cy - ryOuter - 2));
    const yEnd = Math.min(height, Math.ceil(cy + ryOuter + 2));
    const xStart = Math.max(0, Math.floor(cx - rxOuter - 2));
    const xEnd = Math.min(width, Math.ceil(cx + rxOuter + 2));

    for (let y = yStart; y < yEnd; y++) {
      for (let x = xStart; x < xEnd; x++) {
        const dx = (x - cx) / rxOuter;
        const dy = (y - cy) / ryOuter;
        const dist = Math.sqrt(dx * dx + dy * dy);

        let weight: number;
        if (dist < rx / rxOuter) {
          weight = 1.0; // 核心区
        } else {
          // 高斯衰减
          const t = (dist - rx / rxOuter) / (1.0 - rx / rxOuter);
          weight = Math.exp(-t * t * 3.0);
        }

        // 取最大值(重叠区域取最高权重)
        const mIdx = y * width + x;
        mask[mIdx] = Math.max(mask[mIdx], weight);
      }
    }
  }

  return mask;
}

export function applyMicroExpression(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['microExpression']
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;
  const limit = ENHANCE_LIMITS[params.emotion];
  const ageCoeff = AGE_COEFF[params.ageGroup];
  const genderCoeff = GENDER_COEFF[params.gender];
  const actualIntensity = Math.min(params.intensity / 100, limit) * ageCoeff * genderCoeff;

  const zoneActions = EMOTION_ZONES[params.emotion];

  for (const face of faceMeshes) {
    if (!face.landmarks || face.landmarks.length < 10) continue;

    for (const { zones, action } of zoneActions) {
      // 构建该动作对应的ROI软遮罩
      const roiMask = buildROISoftMask(face, zones, width, height);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const weight = roiMask[y * width + x];
          if (weight < 0.01) continue; // 完全不在ROI内：跳过

          const idx = (y * width + x) * 4;
          const r = output.data[idx];
          const g = output.data[idx + 1];
          const b = output.data[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          switch (action) {
            case 'brighten': {
              // 微提亮：仅在暗部到中间调提亮
              const brightenAmount = actualIntensity * 0.35 * weight;
              if (lum < 220) {
                const boost = 1.0 + brightenAmount * (1.0 - lum / 255);
                output.data[idx]     = Math.min(255, Math.round(r * boost));
                output.data[idx + 1] = Math.min(255, Math.round(g * boost));
                output.data[idx + 2] = Math.min(255, Math.round(b * boost));
              }
              break;
            }
            case 'sharpen': {
              // 微锐化：增强局部对比度
              const sharpenAmount = actualIntensity * 0.3 * weight;
              const mid = 128;
              const enhanced = lum + (lum - mid) * sharpenAmount;
              const ratio = enhanced / Math.max(lum, 1);
              output.data[idx]     = Math.round(Math.max(0, Math.min(255, r * ratio)));
              output.data[idx + 1] = Math.round(Math.max(0, Math.min(255, g * ratio)));
              output.data[idx + 2] = Math.round(Math.max(0, Math.min(255, b * ratio)));
              break;
            }
            case 'warm': {
              // 微暖化：极轻微色温偏移
              const warmAmount = actualIntensity * 0.12 * weight;
              output.data[idx]     = Math.min(255, Math.round(r + warmAmount * 8));
              output.data[idx + 1] = Math.min(255, Math.round(g + warmAmount * 3));
              // b不变/微降以暖化
              break;
            }
          }
        }
      }
    }
  }

  return output;
}
