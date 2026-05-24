/* ═══════════════════════════════════════════════════════════
   面部检测与Mesh锁定模块
   使用 TensorFlow.js + face-landmarks-detection
   ═══════════════════════════════════════════════════════════ */

import * as tf from '@tensorflow/tfjs';
import type { MaterialType } from '../types';

let detector: any = null;
let modelLoading = false;

// 关键面部区域索引 (基于 MediaPipe 468 点模型)
export const FACE_REGIONS = {
  leftEye: [33, 133, 155, 154, 153, 145, 144, 163, 7, 173, 157, 158, 159, 160, 161, 246],
  rightEye: [362, 263, 387, 386, 385, 373, 374, 380, 381, 382, 398, 384, 385, 386, 387, 388],
  eyebrows: [46, 53, 52, 65, 55, 70, 276, 283, 282, 295, 285, 300],
  mouth: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317],
  nasolabial: [205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216],
  jawline: [234, 127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356],
};

export interface FaceLandmark {
  x: number;
  y: number;
  z: number;
}

export interface FaceMeshResult {
  landmarks: FaceLandmark[];  // 平铺一维数组，478个点 (MediaPipe FaceMesh)
  boundingBox: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export async function loadFaceDetectionModel(): Promise<boolean> {
  if (detector) return true;
  if (modelLoading) {
    // 等待已有加载完成
    let attempts = 0;
    while (modelLoading && attempts < 50) {
      await new Promise(r => setTimeout(r, 200));
      attempts++;
    }
    return detector != null;
  }

  modelLoading = true;
  try {
    await tf.ready();
    const faceLandmarksDetection = await import('@tensorflow-models/face-landmarks-detection');
    const model = faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
    detector = await faceLandmarksDetection.createDetector(model, {
      runtime: 'tfjs',
      refineLandmarks: true,
      maxFaces: 3,
    });
    return true;
  } catch (err) {
    console.warn('面部检测模型加载失败，将使用降级方案:', err);
    return false;
  } finally {
    modelLoading = false;
  }
}

export async function detectFaces(
  imageData: ImageData
): Promise<FaceMeshResult[]> {
  if (!detector) {
    const loaded = await loadFaceDetectionModel();
    if (!loaded) return [];
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext('2d')!;
    ctx.putImageData(imageData, 0, 0);

    const predictions = await detector.estimateFaces(canvas, {
      flipHorizontal: false,
    });

    return predictions.map((pred: any) => ({
      landmarks: pred.keypoints,
      boundingBox: {
        x: pred.box.xMin,
        y: pred.box.yMin,
        width: pred.box.xMax - pred.box.xMin,
        height: pred.box.yMax - pred.box.yMin,
      },
      confidence: pred.confidence || 0.9,
    }));
  } catch {
    return [];
  }
}

export async function classifyMaterialType(imageData: ImageData): Promise<MaterialType> {
  const faces = await detectFaces(imageData);

  if (faces.length > 0) {
    // 检查面部占比判断是否为人像
    const faceArea = faces.reduce((sum, f) => {
      return sum + f.boundingBox.width * f.boundingBox.height;
    }, 0);
    const imageArea = imageData.width * imageData.height;
    const faceRatio = faceArea / imageArea;

    if (faceRatio > 0.03) return 'portrait';
  }

  // 未检测到足够大的人脸，通过色彩分析判断场景类型
  const pixels = imageData.data;
  let totalSaturation = 0;
  let totalBrightness = 0;
  let greenDominance = 0;
  let pixelCount = pixels.length / 4;

  // 采样分析
  const step = Math.max(1, Math.floor(pixelCount / 5000));
  let sampledCount = 0;

  for (let i = 0; i < pixels.length; i += step * 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const bright = (r + g + b) / 3;

    totalSaturation += sat;
    totalBrightness += bright;

    if (g > r * 1.1 && g > b * 1.1) greenDominance++;

    sampledCount++;
  }

  if (sampledCount === 0) return 'still_life';

  const avgSat = totalSaturation / sampledCount;
  const avgBright = totalBrightness / sampledCount;
  const greenRatio = greenDominance / sampledCount;

  // 分类逻辑
  if (greenRatio > 0.3 && avgSat > 0.15) {
    return 'landscape'; // 高绿色占比 + 中等饱和度 -> 风景
  }

  if (avgSat < 0.08 && avgBright > 0.45 && avgBright < 0.7) {
    return 'street'; // 低饱和中性亮度 -> 人文街景
  }

  return 'still_life'; // 默认静物
}

export function getEmotionFromFace(face: FaceMeshResult): {
  label: string;
  confidence: number;
} {
  // 基于面部特征点关系推断情绪
  // 简化实现：分析眉眼距、嘴角角度、眼眶开合度
  const lm = face.landmarks;
  if (!lm || lm.length < 400) {
    return { label: 'gentle', confidence: 0.6 };
  }

  // 眉眼距离 (左眼中心到左眉)
  const eyeCenter = { x: (lm[33].x + lm[133].x) / 2, y: (lm[33].y + lm[133].y) / 2 };
  const browCenter = { x: (lm[46].x + lm[276].x) / 2, y: (lm[46].y + lm[276].y) / 2 };
  const eyeBrowDist = Math.abs(eyeCenter.y - browCenter.y);

  // 嘴角分析
  const leftCorner = lm[61];
  const rightCorner = lm[291];
  const mouthCenter = lm[17];
  const mouthCurve = (leftCorner.y + rightCorner.y) / 2 - mouthCenter.y;

  // 归一化
  const faceHeight = face.boundingBox.height;
  const normalizedEyeBrow = eyeBrowDist / faceHeight;
  const normalizedMouth = mouthCurve / faceHeight;

  if (normalizedMouth > 0.015 && normalizedEyeBrow > 0.12) {
    return { label: '开心', confidence: 0.85 };
  } else if (normalizedMouth < -0.005 && normalizedEyeBrow < 0.08) {
    return { label: '悲伤', confidence: 0.78 };
  } else if (normalizedEyeBrow < 0.07 && Math.abs(normalizedMouth) < 0.008) {
    return { label: '倔强', confidence: 0.65 };
  }

  return { label: '温柔', confidence: 0.7 };
}

export function getEmotionLabel(emotion: string): 'happy' | 'sad' | 'stubborn' | 'gentle' {
  const map: Record<string, 'happy' | 'sad' | 'stubborn' | 'gentle'> = {
    '开心': 'happy',
    '悲伤': 'sad',
    '倔强': 'stubborn',
    '温柔': 'gentle',
  };
  return map[emotion] || 'gentle';
}
