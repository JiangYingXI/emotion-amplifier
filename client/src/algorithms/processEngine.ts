/* ═══════════════════════════════════════════════════════════
   处理引擎 v3 — 智能算法路由
   根据素材类型+情绪标签+场景特征，选择性组合算法

   核心逻辑：
   - 人像 → 7算法全链路，面部Mesh锁死
   - 风景 → 光影+色彩+对比度+PQ，无面部算法
   - 静物 → 对比度+光影+PQ，保留物体质感
   - 人文街景 → 光影+色彩+颗粒+PQ，氛围优先
   - 悲伤/压抑情绪 → 禁止提亮，以柔化为主
   - 开心/热烈情绪 → 禁止压暗，以暖调提亮为主
   ═══════════════════════════════════════════════════════════ */

import type {
  AlgorithmParams,
  EmotionLabel,
  MaterialType,
  PQParams,
  ProcessingProgress,
  ProcessingResult,
} from '../types';
import {
  classifyMaterialType,
  detectFaces,
  getEmotionFromFace,
  getEmotionLabel,
  loadFaceDetectionModel,
  type FaceMeshResult,
} from './faceDetection';
import { applyMicroExpression } from './microExpression';
import { applyEyeEnhancement } from './eyeEnhancement';
import { applyLightingReshape } from './lightingReshape';
import { applyColorMapping } from './colorMapping';
import { applyTextureRetention } from './textureRetention';
import { applyDynamicContrast } from './dynamicContrast';
import { applyGrainOverlay } from './grainOverlay';
import { applyPQTuning } from './pqTuning';

export type ProgressCallback = (progress: ProcessingProgress) => void;

// ── 算法路由表 ──
// key: materialType, value: 该类型下启用的算法列表
interface AlgorithmRoute {
  name: string;
  id: string;
  // 条件：在什么情绪下需要调整参数
  emotionModifier?: (emotion: EmotionLabel) => boolean;
}

const ALGORITHM_ROUTES: Record<MaterialType, AlgorithmRoute[]> = {
  portrait: [
    { name: '微表情增强', id: 'microExpression' },
    { name: '眼部情绪强化', id: 'eyeEnhancement' },
    { name: '纹理选择性保留', id: 'textureRetention' },
    { name: '情绪色彩映射', id: 'colorMapping' },
    { name: '光影情绪重塑', id: 'lightingReshape' },
    { name: '动态分区对比度', id: 'dynamicContrast' },
    { name: '颗粒质感叠加', id: 'grainOverlay' },
    { name: 'PQ调色', id: 'pqTuning' },
  ],
  landscape: [
    { name: '光影情绪重塑', id: 'lightingReshape' },
    { name: '情绪色彩映射', id: 'colorMapping' },
    { name: '动态分区对比度', id: 'dynamicContrast' },
    { name: '颗粒质感叠加', id: 'grainOverlay' },
    { name: 'PQ调色', id: 'pqTuning' },
  ],
  still_life: [
    { name: '动态分区对比度', id: 'dynamicContrast' },
    { name: '光影情绪重塑', id: 'lightingReshape' },
    { name: '情绪色彩映射', id: 'colorMapping' },
    { name: 'PQ调色', id: 'pqTuning' },
  ],
  street: [
    { name: '光影情绪重塑', id: 'lightingReshape' },
    { name: '情绪色彩映射', id: 'colorMapping' },
    { name: '颗粒质感叠加', id: 'grainOverlay' },
    { name: '动态分区对比度', id: 'dynamicContrast' },
    { name: 'PQ调色', id: 'pqTuning' },
  ],
};

// ── 情绪→算法参数调节 ──
// 某些情绪下调整特定算法行为
const EMOTION_PARAM_OVERRIDES: Record<EmotionLabel, Record<string, Record<string, number>>> = {
  happy: {
    lightingReshape: { intensity: 0.5, shadowRatio: 0.2 },  // 轻阴影
    colorMapping: { temperature: 18, saturation: 6 },        // 暖调
    grainOverlay: { intensity: 0.4 },                         // 弱颗粒
  },
  sad: {
    lightingReshape: { intensity: 0.8, shadowRatio: 0.6 },  // 深阴影(但柔和)
    colorMapping: { temperature: -10, saturation: -12 },     // 冷调降饱和
    grainOverlay: { intensity: 1.0 },                         // 强颗粒
    microExpression: { intensity: 0.5 },                     // 弱增强
  },
  stubborn: {
    lightingReshape: { intensity: 0.7, shadowRatio: 0.5 },
    colorMapping: { temperature: 0, saturation: -15 },
    grainOverlay: { intensity: 0.8 },
    dynamicContrast: { edgeContrast: 0.18 },
  },
  gentle: {
    lightingReshape: { intensity: 0.35, shadowRatio: 0.15 },
    colorMapping: { temperature: 10, saturation: 8 },
    grainOverlay: { intensity: 0.5 },
    microExpression: { intensity: 0.4 },
  },
};

// ── 默认算法参数 ──
export function getDefaultParams(
  emotion: EmotionLabel,
  materialType: MaterialType
): AlgorithmParams {
  const isPortrait = materialType === 'portrait';
  const overrides = EMOTION_PARAM_OVERRIDES[emotion];

  const base: AlgorithmParams = {
    microExpression: {
      emotion,
      intensity: isPortrait ? 60 : 0,
      ageGroup: 'middle',
      gender: 'female',
    },
    eyeEnhancement: {
      irisContrastBoost: isPortrait ? 25 : 0,
      highlightPreserve: true,
      scleraDesaturate: 0.3,
      socketShadowDepth: isPortrait ? 0.12 : 0,
    },
    lightingReshape: {
      asymmetricSide: 'right',
      intensity: 0.55,
      softness: emotion === 'gentle' ? 0.9 : emotion === 'stubborn' ? 0.4 : emotion === 'sad' ? 0.5 : 0.7,
      shadowRatio: emotion === 'sad' ? 0.55 : emotion === 'stubborn' ? 0.45 : 0.3,
    },
    colorMapping: {
      temperature: emotion === 'happy' ? 15 : emotion === 'sad' ? -12 : emotion === 'stubborn' ? 0 : 8,
      saturation: emotion === 'stubborn' ? -15 : emotion === 'sad' ? -10 : 5,
      skinProtect: isPortrait,
    },
    textureRetention: {
      emotionZoneStrength: isPortrait ? 0.55 : 0,
      blemishReduction: isPortrait ? 0.4 : 0,
    },
    dynamicContrast: {
      featureContrast: isPortrait ? 0.15 : 0.1,
      skinSmoothness: isPortrait ? 0.08 : 0.03,
      edgeContrast: emotion === 'stubborn' ? 0.15 : 0.1,
    },
    grainOverlay: {
      intensity: emotion === 'happy' ? 0.4 : emotion === 'stubborn' ? 0.8 : emotion === 'sad' ? 1.0 : 0.5,
      shadowOnly: true,
    },
  };

  // 应用情绪参数覆写 (仅覆盖非零值)
  if (overrides) {
    for (const [algoId, over] of Object.entries(overrides)) {
      const target = (base as any)[algoId];
      if (target) {
        for (const [key, val] of Object.entries(over)) {
          if (target[key] !== undefined && target[key] !== 0) {
            target[key] = Math.min(target[key] * 1.2, val); // 取情绪值但不超过120%默认值
          }
        }
      }
    }
  }

  return base;
}

// ── 主处理流水线 ──
export async function processImage(
  imageData: ImageData,
  onProgress: ProgressCallback
): Promise<ProcessingResult> {
  const startTime = performance.now();

  // ── 阶段1: 场景感知 ──
  onProgress({
    stage: 'emotion_recognition',
    percent: 5,
    message: '正在加载 AI 模型...',
    startTime,
  });

  await loadFaceDetectionModel();

  onProgress({
    stage: 'emotion_recognition',
    percent: 12,
    message: '正在识别素材类型与场景特征...',
    startTime,
  });

  const materialType = await classifyMaterialType(imageData);
  const isPortrait = materialType === 'portrait';

  let faceMeshes: FaceMeshResult[] = [];
  let emotionLabel: EmotionLabel = 'gentle';
  let emotionText = '温柔';

  if (isPortrait) {
    faceMeshes = await detectFaces(imageData);
    if (faceMeshes.length > 0 && faceMeshes[0].landmarks.length > 10) {
      const emotion = getEmotionFromFace(faceMeshes[0]);
      emotionText = emotion.label;
      emotionLabel = getEmotionLabel(emotion.label);
    }
  } else {
    // 非人像素材的氛围推断
    emotionLabel = inferAtmosphereFromImage(imageData, materialType);
    emotionText = atmosphereLabel(emotionLabel);
  }

  // ── 确定算法路由 ──
  const routes = ALGORITHM_ROUTES[materialType];

  onProgress({
    stage: 'emotion_recognition',
    percent: 25,
    message: `识别完成：${materialLabel(materialType)} — ${emotionText}`,
    startTime,
  });

  const params = getDefaultParams(emotionLabel, materialType);
  const enabledModules: string[] = [];
  let result = imageData;

  // ── 阶段2: 算法按路由选择性执行 ──
  let progressPct = 30;
  const totalAlgos = routes.length;
  const pctPerAlgo = 60 / totalAlgos; // 30%→90% 给算法

  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];

    // 跳过PQ (放到最后)
    if (route.id === 'pqTuning') continue;

    onProgress({
      stage: 'algorithm_rendering',
      percent: Math.round(progressPct),
      message: `${route.name}处理中...`,
      startTime,
    });

    switch (route.id) {
      case 'microExpression':
        if (isPortrait) {
          result = applyMicroExpression(result, faceMeshes, params.microExpression);
          enabledModules.push('微表情增强');
        }
        break;
      case 'eyeEnhancement':
        if (isPortrait) {
          result = applyEyeEnhancement(result, faceMeshes, params.eyeEnhancement);
          enabledModules.push('眼部情绪强化');
        }
        break;
      case 'textureRetention':
        if (isPortrait) {
          result = applyTextureRetention(result, faceMeshes, params.textureRetention);
          enabledModules.push('纹理选择性保留');
        }
        break;
      case 'lightingReshape':
        result = applyLightingReshape(result, faceMeshes, params.lightingReshape, emotionLabel, isPortrait);
        enabledModules.push('光影情绪重塑');
        break;
      case 'colorMapping':
        result = applyColorMapping(result, faceMeshes, params.colorMapping, emotionLabel, isPortrait);
        enabledModules.push('情绪色彩映射');
        break;
      case 'dynamicContrast':
        result = applyDynamicContrast(result, faceMeshes, params.dynamicContrast, materialType);
        enabledModules.push('动态分区对比度');
        break;
      case 'grainOverlay':
        result = applyGrainOverlay(result, faceMeshes, params.grainOverlay, emotionLabel, materialType);
        enabledModules.push('颗粒质感叠加');
        break;
    }

    progressPct += pctPerAlgo;
  }

  // ── 阶段3: PQ 调色（所有类型通用） ──
  onProgress({
    stage: 'color_grading',
    percent: 92,
    message: 'PQ 调色叠加中...',
    startTime,
  });

  const pqResult = applyPQTuning(result);
  result = pqResult.imageData;
  enabledModules.push('PQ调色');

  // ── 完成 ──
  onProgress({
    stage: 'finalizing',
    percent: 98,
    message: '正在完成输出...',
    startTime,
  });

  const endTime = performance.now();
  const processingTime = endTime - startTime;
  const memoryEstimate = Math.round((result.data.byteLength * 2.5) / (1024 * 1024));

  const nonPortraitCutNotes: string[] = [];
  if (!isPortrait) {
    nonPortraitCutNotes.push(
      `非人像素材（${materialLabel(materialType)}）已自动裁剪面部专属算法（微表情增强、眼部情绪强化、纹理选择性保留）；启用${enabledModules.length}个适配算法`
    );
  }

  onProgress({
    stage: 'completed',
    percent: 100,
    message: '处理完成',
    startTime,
  });

  return {
    originalImage: imageData,
    processedImage: result,
    materialType,
    emotionLabel,
    algorithmParams: params,
    pqParams: pqResult.params,
    processingTime,
    memoryEstimate,
    algorithmModules: enabledModules,
    nonPortraitCutNotes,
    timestamp: Date.now(),
  };
}

// ── 非人像素材的氛围推断 ──
function inferAtmosphereFromImage(
  imageData: ImageData,
  _materialType: MaterialType
): EmotionLabel {
  const pixels = imageData.data;
  let totalSat = 0;
  let totalBright = 0;
  let warmBias = 0; // 暖色偏向
  const step = Math.max(1, Math.floor((pixels.length / 4) / 6000));
  let count = 0;

  for (let i = 0; i < pixels.length; i += step * 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    totalSat += max > 0 ? (max - min) / max : 0;
    totalBright += (r + g + b) / 3;
    warmBias += r - b; // 正值=暖，负值=冷
    count++;
  }

  if (count === 0) return 'gentle';

  const avgSat = totalSat / count;
  const avgBright = totalBright / (count * 255);
  const avgWarm = warmBias / count;

  // 高饱和+暖色 → 开心/热烈
  if (avgSat > 0.25 && avgWarm > 8) return 'happy';
  // 低亮+低饱和+冷色 → 悲伤/压抑
  if (avgBright < 0.35 && avgSat < 0.12 && avgWarm < -3) return 'sad';
  // 低饱和+中性 → 倔强
  if (avgSat < 0.1 && Math.abs(avgWarm) < 6) return 'stubborn';
  // 默认温柔
  return 'gentle';
}

// ── 标签工具 ──
function materialLabel(t: MaterialType): string {
  const map: Record<MaterialType, string> = {
    portrait: '人像',
    landscape: '风景',
    still_life: '静物',
    street: '人文街景',
  };
  return map[t];
}

function atmosphereLabel(e: EmotionLabel): string {
  const map: Record<EmotionLabel, string> = {
    happy: '温暖/明快',
    sad: '沉静/压抑',
    stubborn: '中性/硬朗',
    gentle: '柔和/通透',
  };
  return map[e];
}
