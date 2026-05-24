/* ═══════════════════════════════════════════════════════════
   算法3：光影情绪重塑算法 (v3 — 面部结构感知)

   核心原则：
   - 基于人脸Mesh 3D结构生成光影，禁止无逻辑硬阴影
   - 极亮/极暗环境降级情绪光影优先保人脸可视
   - 温柔浅对比 / 倔强硬边界 / 压抑暗部占比
   - 非对称侧光必须贴合面部轮廓自然过渡
   ═══════════════════════════════════════════════════════════ */

import type { EmotionLabel, AlgorithmParams } from '../types';
import { FACE_REGIONS, type FaceMeshResult } from './faceDetection';

// ── 情绪光影策略 ──
interface LightingStrategy {
  directionality: number;  // 方向性强弱 (0=漫射, 1=强定向)
  shadowDepth: number;     // 阴影深度
  highlightWarmth: number; // 高光暖度
  contrast: number;        // 整体对比度
}

const EMOTION_STRATEGY: Record<EmotionLabel, LightingStrategy> = {
  happy:    { directionality: 0.25, shadowDepth: 0.08, highlightWarmth: 0.15, contrast: 0.05 },
  sad:      { directionality: 0.40, shadowDepth: 0.20, highlightWarmth: 0.00, contrast: -0.05 },
  stubborn: { directionality: 0.55, shadowDepth: 0.22, highlightWarmth: 0.03, contrast: 0.08 },
  gentle:   { directionality: 0.15, shadowDepth: 0.05, highlightWarmth: 0.10, contrast: 0.02 },
};

/**
 * 估算面部表面朝向（简化3D法线）
 * 使用鼻子、眼睛、下巴的关系推算面部朝向
 */
function estimateFacePlane(face: FaceMeshResult): {
  centerX: number; centerY: number;
  nx: number; ny: number; nz: number;
  scale: number;
} | null {
  const lm = face.landmarks;
  if (!lm || lm.length < 200) return null;

  // 鼻梁 (点1) 和 鼻尖 (点4) 定义面部朝向
  const noseBridge = lm[6];   // 鼻梁
  const noseTip = lm[4];      // 鼻尖
  const forehead = lm[10];    // 额头上方
  const chin = lm[152];       // 下巴

  const centerX = (noseBridge.x + noseTip.x + forehead.x + chin.x) / 4;
  const centerY = (noseBridge.y + noseTip.y + forehead.y + chin.y) / 4;

  // 面部法线：从鼻梁指向鼻尖 (Z分量)
  const dx = noseTip.x - noseBridge.x;
  const dy = noseTip.y - noseBridge.y;
  // 简化：假设面部朝前，Z分量固定
  const nx = dx * 0.15;
  const ny = dy * 0.15;
  const nz = 1.0;

  const faceHeight = Math.abs(chin.y - forehead.y);
  const faceWidth = face.boundingBox.width;

  return { centerX, centerY, nx, ny, nz, scale: Math.max(faceHeight, faceWidth) };
}

/**
 * 构建面部软遮罩 — 基于面部Mesh的椭圆近似
 */
function buildFaceSoftMask(
  face: FaceMeshResult,
  width: number,
  height: number
): Float32Array {
  const mask = new Float32Array(width * height);
  const box = face.boundingBox;

  // 椭圆参数
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rx = box.width / 2;
  const ry = box.height / 2;

  // 扩展范围 (含脖子、头发过渡)
  const extRx = rx * 1.6;
  const extRy = ry * 1.8;

  const yStart = Math.max(0, Math.floor(cy - extRy * 1.5));
  const yEnd = Math.min(height, Math.ceil(cy + extRy * 1.8));
  const xStart = Math.max(0, Math.floor(cx - extRx * 1.5));
  const xEnd = Math.min(width, Math.ceil(cx + extRx * 1.5));

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      // 椭圆距离
      const dx = (x - cx) / extRx;
      const dy = (y - cy) / extRy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= 1.0) {
        // 核心面部区域：完整强度
        mask[y * width + x] = 1.0;
      } else if (dist <= 1.3) {
        // 过渡区：柔和衰减
        const t = (dist - 1.0) / 0.3;
        mask[y * width + x] = 1.0 - t * t; // 二次衰减
      }
    }
  }

  return mask;
}

export function applyLightingReshape(
  imageData: ImageData,
  faceMeshes: FaceMeshResult[],
  params: AlgorithmParams['lightingReshape'],
  emotion: EmotionLabel,
  isPortrait: boolean
): ImageData {
  const output = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height
  );

  const { width, height } = imageData;
  const strategy = EMOTION_STRATEGY[emotion];

  // ── 全局亮度分析 ──
  const pixels = imageData.data;
  let totalLum = 0;
  const sampleStep = Math.max(1, Math.floor((pixels.length / 4) / 8000));
  let count = 0;
  for (let i = 0; i < pixels.length; i += sampleStep * 4) {
    totalLum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    count++;
  }
  const avgLuminance = totalLum / (count * 255);
  const isExtreme = avgLuminance > 0.85 || avgLuminance < 0.12;

  // 极点环境：大幅降低情绪光影，优先保可视
  const envModifier = isExtreme ? 0.2 : 1.0;

  // ── 构建面部遮罩 ──
  let faceMask: Float32Array | null = null;
  let facePlane: ReturnType<typeof estimateFacePlane> = null;

  if (isPortrait && faceMeshes.length > 0) {
    const face = faceMeshes[0];
    faceMask = buildFaceSoftMask(face, width, height);
    facePlane = estimateFacePlane(face);
  }

  // ── 光源方向 ──
  const lightFromLeft = params.asymmetricSide === 'left';
  const lightDirX = lightFromLeft ? -1 : 1;
  const directionality = strategy.directionality * params.intensity * envModifier;

  // ── 逐像素处理 ──
  const data = output.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      let lightFactor = 1.0; // 1.0 = 不变

      if (isPortrait && faceMask && facePlane) {
        const maskVal = faceMask[y * width + x];

        if (maskVal > 0) {
          // ── 面部区域：3D感知定向光 ──
          // 基于像素相对面部中心的位置计算光照
          const dx = (x - facePlane.centerX) / facePlane.scale;
          const dy = (y - facePlane.centerY) / facePlane.scale;

          // 面部法线投影光照 (Lambertian + 环境光)
          const normalDotLight = dx * lightDirX * 0.5 + facePlane.nx * lightDirX * 0.3;
          const lambert = 0.5 + normalDotLight; // 0.5 环境光基底

          // 阴影深度
          const shadowAmount = strategy.shadowDepth * params.shadowRatio * directionality;

          // 面部区域光照 = 环境光 + 方向光
          lightFactor = 1.0 + (lambert - 0.5) * shadowAmount * 2.0;

          // 边缘过渡混合
          if (maskVal < 1.0) {
            const globalLight = 1.0; // 面部外无方向光
            lightFactor = globalLight + (lightFactor - globalLight) * maskVal;
          }
        } else {
          // 背景区域：极微弱的边缘暗角
          const dx = (x - width / 2) / (width * 0.7);
          const dy = (y - height / 2) / (height * 0.7);
          const vignette = Math.sqrt(dx * dx + dy * dy);
          const vignetteFactor = 1.0 - Math.max(0, (vignette - 0.5) * 0.08 * directionality);
          lightFactor = vignetteFactor;
        }
      } else {
        // ── 非人像：柔和暗角 ──
        const dx = (x - width / 2) / (width * 0.7);
        const dy = (y - height / 2) / (height * 0.7);
        const vignette = Math.sqrt(dx * dx + dy * dy);
        const vignetteFactor = 1.0 - Math.max(0, (vignette - 0.4) * 0.06 * directionality);
        lightFactor = vignetteFactor;
      }

      // 应用光照因子
      // 暗部保留层次 - 使用soft-light混合
      if (lightFactor < 1.0) {
        const shadowStrength = (1.0 - lightFactor) * (1.0 - strategy.shadowDepth * 0.3);
        const blend = lum < 50
          ? lum * (1.0 - shadowStrength * 0.3) // 深暗区减轻影响
          : lum * (1.0 - shadowStrength);
        const ratio = blend / Math.max(lum, 1);
        data[idx]     = Math.round(Math.max(0, Math.min(255, r * ratio)));
        data[idx + 1] = Math.round(Math.max(0, Math.min(255, g * ratio)));
        data[idx + 2] = Math.round(Math.max(0, Math.min(255, b * ratio)));
      } else if (lightFactor > 1.0) {
        // 轻微提亮 (高光侧)
        const boost = 1.0 + (lightFactor - 1.0) * 0.5;
        data[idx]     = Math.round(Math.min(255, r * boost));
        data[idx + 1] = Math.round(Math.min(255, g * boost));
        data[idx + 2] = Math.round(Math.min(255, b * boost));
      }
    }
  }

  return output;
}
