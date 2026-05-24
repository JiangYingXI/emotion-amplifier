/* ═══════════════════════════════════════════════════════════
   算法4：情绪色彩映射算法 (v3 — 肤色锚定)

   核心原则：
   - 锚定真实人种肤色色域，仅做微偏移(<5%)
   - 开心偏暖橙、落寞偏冷调低饱和
   - 倔强中性低饱和、温柔暖粉通透
   - 非肤色区域不做色彩偏移
   ═══════════════════════════════════════════════════════════ */

import type { EmotionLabel, AlgorithmParams } from '../types';
import type { FaceMeshResult } from './faceDetection';

// ── 真实人种肤色域 (RGB比值空间) ──
function isSkinPixel(r: number, g: number, b: number): boolean {
  // 标准化
  const sum = r + g + b;
  if (sum < 60 || sum > 700) return false; // 太暗或太亮不是皮肤

  const nr = r / sum;
  const ng = g / sum;
  const nb = b / sum;

  // RGB比值约束 (多肤色覆盖: 浅/中/深)
  if (nr < 0.28 || nr > 0.52) return false;
  if (ng < 0.26 || ng > 0.40) return false;
  if (nb < 0.16 || nb > 0.36) return false;

  // 红>绿>蓝 (人种肤色共性)
  if (r < g || g < b) {
    // 允许某些肤色类型
    if (r < b) return false;
  }

  // 排除极端饱和
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
  if (sat > 0.45) return false;

  return true;
}

// ── 情绪色彩微偏移 ──
interface ColorMicroShift {
  tempKelvin: number;   // 色温偏移 (开尔文, 负=冷, 正=暖)
  satShift: number;      // 饱和度偏移 (-1~+1)
  tintMagenta: number;   // 品红微调 (-1~+1)
}

const EMOTION_COLOR: Record<EmotionLabel, ColorMicroShift> = {
  happy:    { tempKelvin: 400,  satShift: 0.04,  tintMagenta: 0.02 },
  sad:      { tempKelvin: -300, satShift: -0.08, tintMagenta: 0.00 },
  stubborn: { tempKelvin: 0,    satShift: -0.10, tintMagenta: 0.00 },
  gentle:   { tempKelvin: 250,  satShift: 0.05,  tintMagenta: 0.03 },
};

export function applyColorMapping(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['colorMapping'],
  emotion: EmotionLabel,
  isPortrait: boolean
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const shift = EMOTION_COLOR[emotion];
  const pixels = output.data;

  // 用户参数作为强度调制器
  const intensityMod = params.temperature / 100;  // -1 ~ +1
  const satMod = params.saturation / 100;          // -1 ~ +1

  // 色温→RGB偏移 (简化Kelvin→RGB)
  const tempShift = shift.tempKelvin * intensityMod;
  const rShift = tempShift > 0 ? tempShift * 0.0018 : tempShift * 0.0012;
  const bShift = tempShift > 0 ? -tempShift * 0.0020 : -tempShift * 0.0025;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    // 判断是否为肤色像素
    const isSkin = isPortrait && params.skinProtect && isSkinPixel(r, g, b);

    if (isSkin) {
      // ── 肤色处理：微偏移，锚定色域 ──
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // 色温偏移 (极小幅度)
      const dr = rShift * lum * 0.15;
      const db = bShift * lum * 0.15;

      // 饱和度调整
      const satAmount = shift.satShift * satMod * 0.6;
      const gray = lum;
      const nr = gray + (r + dr - gray) * (1 + satAmount);
      const ng = gray + (g - gray) * (1 + satAmount);
      const nb = gray + (b + db - gray) * (1 + satAmount);

      // 品红微调 (仅极微)
      const magentaShift = shift.tintMagenta * intensityMod * 0.04;
      const fr = nr + magentaShift * 4;
      const fb = nb + magentaShift * 2;

      // 最终锚定: RGB空间钳制
      pixels[i]     = Math.max(0, Math.min(255, Math.round(fr)));
      pixels[i + 1] = Math.max(0, Math.min(255, Math.round(ng)));
      pixels[i + 2] = Math.max(0, Math.min(255, Math.round(fb)));
    } else {
      // ── 非肤色：极微全局偏移 ──
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const globalShiftAmount = 0.03 * Math.abs(intensityMod); // 3%最大

      const dr = rShift * lum * 0.06 * globalShiftAmount;
      const db = bShift * lum * 0.06 * globalShiftAmount;

      // 饱和度微调
      const satAmount = shift.satShift * 0.3 * satMod;
      const gray = lum;
      const nr = gray + (r + dr - gray) * (1 + satAmount);
      const ng = gray + (g - gray) * (1 + satAmount);
      const nb = gray + (b + db - gray) * (1 + satAmount);

      pixels[i]     = Math.max(0, Math.min(255, Math.round(nr)));
      pixels[i + 1] = Math.max(0, Math.min(255, Math.round(ng)));
      pixels[i + 2] = Math.max(0, Math.min(255, Math.round(nb)));
    }
  }

  return output;
}
