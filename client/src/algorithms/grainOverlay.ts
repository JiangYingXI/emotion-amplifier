/* ═══════════════════════════════════════════════════════════
   算法7：颗粒质感叠加算法 (v3 — 精确高光保护)

   核心约束：
   - 仅暗部/阴影区叠加颗粒
   - 高光、眼白、牙齿 零颗粒
   - 开心5% / 倔强10% / 悲伤15%
   ═══════════════════════════════════════════════════════════ */

import type { EmotionLabel, AlgorithmParams, MaterialType } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

const EMOTION_GRAIN: Record<EmotionLabel, number> = {
  happy: 0.05,
  stubborn: 0.10,
  sad: 0.15,
  gentle: 0.08,
};

const SHADOW_THRESHOLD = 85;   // <此值为纯阴影(颗粒最强)
const MID_THRESHOLD = 160;     // 此~之间颗粒渐弱
const NO_GRAIN_LUM = 200;      // >此值零颗粒

// ── 高光/眼白/牙齿检测 ──
function isProtectedHighlight(r: number, g: number, b: number): boolean {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum > 220) return true; // 纯高光
  // 眼白/牙齿: 高亮 + 低饱和
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
  if (lum > 180 && sat < 0.08) return true;
  return false;
}

// ── 构建高光保护区Mask ──
function buildHighlightMask(
  faceMeshes: FaceMeshResult[],
  width: number,
  height: number
): Float32Array {
  const mask = new Float32Array(width * height);

  for (const face of faceMeshes) {
    const lm = face.landmarks;
    if (!lm || lm.length < 200) continue;

    // 眼白索引 (左眼+右眼巩膜区域)
    const eyeWhiteIndices = [
      33, 133, 155, 154, 153, 145, 144, 163,  // 左眼白
      362, 263, 387, 386, 385, 373, 374, 380, // 右眼白
    ];

    // 标记眼白周围为保护区
    for (const idx of eyeWhiteIndices) {
      const pt = lm[idx];
      if (!pt || pt.x === undefined) continue;
      const cx = Math.round(pt.x);
      const cy = Math.round(pt.y);
      const r = 4; // 小范围保护

      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const px = cx + dx;
          const py = cy + dy;
          if (px >= 0 && px < width && py >= 0 && py < height) {
            mask[py * width + px] = 1.0;
          }
        }
      }
    }

    // 牙齿区域 (口腔内部点)
    const teethIndices = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
    for (const idx of teethIndices) {
      const pt = lm[idx];
      if (!pt || pt.x === undefined) continue;
      const cx = Math.round(pt.x);
      const cy = Math.round(pt.y);
      const r = 3;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const px = cx + dx;
          const py = cy + dy;
          if (px >= 0 && px < width && py >= 0 && py < height) {
            mask[py * width + px] = 1.0;
          }
        }
      }
    }
  }

  return mask;
}

// ── 颗粒生成器 ──
class GrainCache {
  private cache = new Map<string, Float32Array>();

  get(w: number, h: number): Float32Array {
    const key = `${w}x${h}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const grain = new Float32Array(w * h);
    let state = 42;
    for (let i = 0; i < grain.length; i++) {
      state = (state * 1103515245 + 12345) & 0x7fffffff;
      grain[i] = (state % 10000) / 10000;
    }
    this.cache.set(key, grain);
    return grain;
  }
}

const grainCache = new GrainCache();

export function applyGrainOverlay(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['grainOverlay'],
  emotion: EmotionLabel,
  materialType: MaterialType
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;
  const baseIntensity = EMOTION_GRAIN[emotion] * params.intensity;
  const grain = grainCache.get(width, height);
  const highlightMask = faceMeshes.length > 0
    ? buildHighlightMask(faceMeshes, width, height)
    : null;

  const pixels = output.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const pi = idx * 4;

      // 眼部/牙齿保护
      if (highlightMask && highlightMask[idx] > 0.5) continue;

      const r = pixels[pi];
      const g = pixels[pi + 1];
      const b = pixels[pi + 2];

      // 高光保护检测
      if (isProtectedHighlight(r, g, b)) continue;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // 高亮度零颗粒
      if (lum >= NO_GRAIN_LUM) continue;

      // 按亮度计算颗粒强度
      let intensity: number;
      if (lum <= SHADOW_THRESHOLD) {
        // 暗部：满强度
        intensity = baseIntensity;
      } else if (lum <= MID_THRESHOLD) {
        // 阴影→中间调：线性衰减
        intensity = baseIntensity * (1.0 - (lum - SHADOW_THRESHOLD) / (MID_THRESHOLD - SHADOW_THRESHOLD));
      } else {
        // 中间调→高光：快速衰减
        const t = (lum - MID_THRESHOLD) / (NO_GRAIN_LUM - MID_THRESHOLD);
        intensity = baseIntensity * (1.0 - t) * 0.3;
      }

      if (intensity <= 0.001) continue;

      // 颗粒叠加 (模拟胶片颗粒)
      const gv = (grain[idx] - 0.5) * 2.0 * intensity * 35;
      pixels[pi]     = Math.round(Math.max(0, Math.min(255, r + gv)));
      pixels[pi + 1] = Math.round(Math.max(0, Math.min(255, g + gv)));
      pixels[pi + 2] = Math.round(Math.max(0, Math.min(255, b + gv)));
    }
  }

  return output;
}
