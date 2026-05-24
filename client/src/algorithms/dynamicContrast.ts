/* ═══════════════════════════════════════════════════════════
   算法6：动态分区对比度算法 (v3)

   原则：
   - 五官拉高对比做焦点
   - 面部皮肤柔和通透
   - 轮廓边缘微提对比
   - 非人像强化主体轮廓、弱化背景
   ═══════════════════════════════════════════════════════════ */

import type { AlgorithmParams, MaterialType } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

function markZone(
  face: FaceMeshResult,
  zoneName: keyof typeof FACE_REGIONS,
  width: number,
  height: number,
  mask: Float32Array,
  value: number,
  paddingRatio: number
): void {
  const indices = FACE_REGIONS[zoneName];
  if (!indices) return;
  const lm = face.landmarks;
  if (!lm || lm.length < 10) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const idx of indices) {
    const pt = lm[idx];
    if (!pt || pt.x === undefined) continue;
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
  }
  if (!isFinite(minX)) return;

  const padX = (maxX - minX) * paddingRatio;
  const padY = (maxY - minY) * paddingRatio;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = (maxX - minX) / 2 + padX;
  const ry = (maxY - minY) / 2 + padY;

  const yS = Math.max(0, Math.floor(cy - ry));
  const yE = Math.min(height, Math.ceil(cy + ry));
  const xS = Math.max(0, Math.floor(cx - rx));
  const xE = Math.min(width, Math.ceil(cx + rx));

  for (let y = yS; y < yE; y++) {
    for (let x = xS; x < xE; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const w = dist <= 1.0 ? 1.0 : Math.exp(-(dist - 1.0) * 2.5);
      mask[y * width + x] = Math.max(mask[y * width + x], value * w);
    }
  }
}

function detectEdges(imageData: ImageData): Float32Array {
  const { data, width, height } = imageData;
  const edges = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const pi = idx * 4;
      const l = (data: Uint8ClampedArray, i: number) =>
        0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const c = l(data, pi);
      const h = Math.abs(l(data, ((y) * width + (x - 1)) * 4) - l(data, ((y) * width + (x + 1)) * 4));
      const v = Math.abs(l(data, ((y - 1) * width + x) * 4) - l(data, ((y + 1) * width + x) * 4));
      edges[idx] = Math.min(1, (h + v) / 180);
    }
  }
  return edges;
}

export function applyDynamicContrast(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['dynamicContrast'],
  materialType: MaterialType
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;
  const isPortrait = materialType === 'portrait' && faceMeshes.length > 0;
  const zoneMask = new Float32Array(width * height);

  if (isPortrait) {
    for (const face of faceMeshes) {
      // 五官焦点
      for (const zone of ['leftEye', 'rightEye', 'eyebrows', 'mouth'] as (keyof typeof FACE_REGIONS)[]) {
        markZone(face, zone, width, height, zoneMask, 1, 0.25);
      }
      // 轮廓边缘
      markZone(face, 'jawline', width, height, zoneMask, 3, 0.12);

      // 皮肤区
      const box = face.boundingBox;
      for (let y = Math.floor(box.y); y < Math.min(height, Math.ceil(box.y + box.height)); y++) {
        for (let x = Math.floor(box.x); x < Math.min(width, Math.ceil(box.x + box.width)); x++) {
          const idx = y * width + x;
          if (y >= 0 && y < height && x >= 0 && x < width && zoneMask[idx] === 0) {
            zoneMask[idx] = 2;
          }
        }
      }
    }
  } else {
    const edges = detectEdges(imageData);
    for (let i = 0; i < edges.length; i++) {
      if (edges[i] > 0.25) zoneMask[i] = 3;
    }
  }

  const data = output.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const zone = zoneMask[idx];
      const pi = idx * 4;

      const r = data[pi];
      const g = data[pi + 1];
      const b = data[pi + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      let factor: number;
      switch (zone) {
        case 1: factor = params.featureContrast * 0.5; break;      // 五官: 保守对比
        case 2: factor = -params.skinSmoothness * 0.3; break;       // 皮肤: 微柔
        case 3: factor = params.edgeContrast * 0.35; break;         // 轮廓: 微提
        default: factor = isPortrait ? 0 : -0.05;                   // 背景: 微弱
      }

      if (Math.abs(factor) > 0.001) {
        const enhanced = (lum - 128) * (1 + factor) + 128;
        const ratio = enhanced / Math.max(lum, 1);
        data[pi]     = Math.round(Math.max(0, Math.min(255, r * ratio)));
        data[pi + 1] = Math.round(Math.max(0, Math.min(255, g * ratio)));
        data[pi + 2] = Math.round(Math.max(0, Math.min(255, b * ratio)));
      }
    }
  }

  return output;
}
