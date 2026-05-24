/* ═══════════════════════════════════════════════════════════
   算法2：眼部情绪强化算法 (v3)

   原则：
   - 虹膜对比度+25%，保护高光星点
   - 眼白微冷降饱和
   - 眼窝阴影加深需贴合解剖结构
   - 永久保留眼下细纹泪沟纹理
   ═══════════════════════════════════════════════════════════ */

import type { AlgorithmParams } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

const IRIS_BOOST = 0.25;
const HIGHLIGHT_KEEP = 235;

export function applyEyeEnhancement(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['eyeEnhancement']
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;

  for (const face of faceMeshes) {
    const lm = face.landmarks;
    if (!lm || lm.length < 10) continue;

    // 左右眼虹膜中心 (MediaPipe iris landmarks)
    const irisPoints = {
      left: { center: [468, 469, 470, 471, 472] as number[], outerIndices: FACE_REGIONS.leftEye },
      right: { center: [473, 474, 475, 476, 477] as number[], outerIndices: FACE_REGIONS.rightEye },
    };

    for (const [side, { center, outerIndices }] of Object.entries(irisPoints)) {
      // 虹膜中心
      let icx = 0, icy = 0, icount = 0;
      for (const idx of center) {
        const pt = lm[idx];
        if (!pt || pt.x === undefined) continue;
        icx += pt.x;
        icy += pt.y;
        icount++;
      }
      if (icount === 0) continue;
      icx /= icount;
      icy /= icount;

      // 眼部外边界
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const idx of outerIndices) {
        const pt = lm[idx];
        if (!pt || pt.x === undefined) continue;
        minX = Math.min(minX, pt.x);
        minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x);
        maxY = Math.max(maxY, pt.y);
      }
      if (!isFinite(minX)) continue;

      // 虹膜半径估计 (眼眶宽度的~11%)
      const eyeWidth = maxX - minX;
      const irisR = Math.max(2, eyeWidth * 0.11);

      const padX = eyeWidth * 0.4;
      const padY = (maxY - minY) * 0.4;
      const processMinX = Math.max(0, Math.floor(minX - padX));
      const processMaxX = Math.min(width, Math.ceil(maxX + padX));
      const processMinY = Math.max(0, Math.floor(minY - padY));
      const processMaxY = Math.min(height, Math.ceil(maxY + padY));

      for (let y = processMinY; y < processMaxY; y++) {
        for (let x = processMinX; x < processMaxX; x++) {
          const pi = (y * width + x) * 4;
          const r = output.data[pi];
          const g = output.data[pi + 1];
          const b = output.data[pi + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const distToIris = Math.sqrt((x - icx) ** 2 + (y - icy) ** 2);

          // ── 虹膜增强 ──
          if (distToIris < irisR * 1.6) {
            if (lum < HIGHLIGHT_KEEP) {
              const t = Math.max(0, 1.0 - distToIris / (irisR * 1.6));
              const boost = IRIS_BOOST * params.irisContrastBoost / 25 * t;
              const enhanced = (lum - 128) * (1 + boost) + 128;
              const ratio = enhanced / Math.max(lum, 1);
              output.data[pi]     = Math.round(Math.max(0, Math.min(255, r * ratio)));
              output.data[pi + 1] = Math.round(Math.max(0, Math.min(255, g * ratio)));
              output.data[pi + 2] = Math.round(Math.max(0, Math.min(255, b * ratio)));
            }
          }

          // ── 眼白冷降饱和 ──
          if (distToIris > irisR * 0.8 && distToIris < irisR * 3.0 && lum > 90) {
            const t = 1.0 - Math.abs(distToIris - irisR * 1.9) / (irisR * 1.1);
            if (t > 0) {
              const desat = 0.25 * params.scleraDesaturate * t;
              const gray = lum;
              output.data[pi]     = Math.round(r + (gray - r) * desat);
              output.data[pi + 1] = Math.round(g + (gray - g) * desat);
              output.data[pi + 2] = Math.round(Math.min(255, b + (gray - b) * desat + 0.5));
            }
          }
        }
      }
    }

    // ── 眼窝阴影 (基于眉骨→眼球解剖关系) ──
    const eyebrowIndices = FACE_REGIONS.eyebrows;
    if (eyebrowIndices.length > 0) {
      let browMinY = Infinity, browMaxY = -Infinity, browMinX = Infinity, browMaxX = -Infinity;
      for (const idx of eyebrowIndices) {
        const pt = lm[idx];
        if (!pt || pt.x === undefined) continue;
        browMinX = Math.min(browMinX, pt.x);
        browMaxX = Math.max(browMaxX, pt.x);
        browMinY = Math.min(browMinY, pt.y);
        browMaxY = Math.max(browMaxY, pt.y);
      }

      if (isFinite(browMinX)) {
        const socketDepth = 0.12 * params.socketShadowDepth;
        // 眼窝从眉下延伸到眉下~25%眉-眼距离
        const socketH = (browMaxY - browMinY) * 1.0;
        const yStart = Math.floor(browMaxY);
        const yEnd = Math.min(height, Math.floor(browMaxY + socketH));

        for (let y = yStart; y < yEnd; y++) {
          const falloff = 1.0 - (y - yStart) / (yEnd - yStart);
          if (falloff <= 0) continue;
          const amount = socketDepth * falloff * falloff; // 二次衰减

          for (let x = Math.floor(browMinX); x <= Math.ceil(browMaxX); x++) {
            if (x < 0 || x >= width) continue;
            const pi = (y * width + x) * 4;
            const attenuation = 1.0 - Math.abs(x - (browMinX + browMaxX) / 2) / ((browMaxX - browMinX) / 2 + 1);
            if (attenuation <= 0) continue;

            const a = amount * attenuation;
            output.data[pi]     = Math.max(0, Math.round(output.data[pi] - 255 * a));
            output.data[pi + 1] = Math.max(0, Math.round(output.data[pi + 1] - 255 * a));
            output.data[pi + 2] = Math.max(0, Math.round(output.data[pi + 2] - 255 * a));
          }
        }
      }
    }
  }

  return output;
}
