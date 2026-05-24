/* ═══════════════════════════════════════════════════════════
   PQ调色策略 (v3)

   原则：
   - 不强行拉升暗部HDR
   - 高光轻微压暗防过曝
   - 全局微欠曝 -0.1~-0.3EV
   - 保留情绪暗部层次
   ═══════════════════════════════════════════════════════════ */

import type { PQParams } from '../types';

const DEFAULT_PQ: PQParams = {
  shadowLift: 0.03,            // 极保守暗部
  highlightSuppress: 0.08,     // 高光压暗
  globalUnderexpose: 0.2,      // -0.2EV
  preserveShadowDetail: true,
};

export function applyPQTuning(
  imageData: ImageData,
  params: Partial<PQParams> = {}
): { imageData: ImageData; params: PQParams } {
  const pq = { ...DEFAULT_PQ, ...params };
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const pixels = output.data;
  // EV → 线性：0.2EV 欠曝 = 2^(-0.2) ≈ 0.87
  const underexposeLinear = Math.pow(2, -pq.globalUnderexpose);

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    let nr = r, ng = g, nb = b;

    // 高光轻微压暗 (仅250+区域)
    if (lum > 250) {
      const t = (lum - 250) / 5;
      const suppress = pq.highlightSuppress * t;
      nr *= (1 - suppress);
      ng *= (1 - suppress);
      nb *= (1 - suppress);
    }

    // 暗部极保守提升 (仅<30区域，且保留层次)
    if (pq.preserveShadowDetail && lum < 30) {
      const t = 1.0 - lum / 30;
      const lift = pq.shadowLift * 0.3 * t * t;
      nr *= (1 + lift);
      ng *= (1 + lift);
      nb *= (1 + lift);
    }

    // 全局微欠曝
    nr *= underexposeLinear;
    ng *= underexposeLinear;
    nb *= underexposeLinear;

    // 不重新映射色调曲线 - 保留原始情绪层次

    pixels[i]     = Math.max(0, Math.min(255, Math.round(nr)));
    pixels[i + 1] = Math.max(0, Math.min(255, Math.round(ng)));
    pixels[i + 2] = Math.max(0, Math.min(255, Math.round(nb)));
  }

  return { imageData: output, params: pq };
}
