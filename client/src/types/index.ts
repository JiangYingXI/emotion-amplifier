/* ═══════════════════════════════════════════════════════════════
   情绪放大影像系统 — 核心类型定义
   ═══════════════════════════════════════════════════════════════ */

// ── 素材类型 ──
export type MaterialType = 'portrait' | 'landscape' | 'still_life' | 'street';

// ── 情绪标签 ──
export type EmotionLabel = 'happy' | 'sad' | 'stubborn' | 'gentle';

// ── 主题模式 ──
export type ThemeMode = 'light' | 'dark';

// ── 处理状态 ──
export type ProcessingStage =
  | 'idle'
  | 'uploading'
  | 'emotion_recognition'
  | 'algorithm_rendering'
  | 'color_grading'
  | 'finalizing'
  | 'completed'
  | 'error';

// ── 算力模式 ──
export type ComputeMode = 'local' | 'cloud';

// ── 对比模式 ──
export type CompareMode = 'side_by_side' | 'slider';

// ── 导出格式 ──
export type ExportFormat = 'jpg' | 'png' | 'webp';

// ── 缓存有效期 ──
export type CacheDuration = 24 | 72 | 168; // 小时

// ── 处理进度 ──
export interface ProcessingProgress {
  stage: ProcessingStage;
  percent: number;
  message: string;
  startTime: number;
}

// ── 算法参数 ──
export interface AlgorithmParams {
  // 微表情增强
  microExpression: {
    emotion: EmotionLabel;
    intensity: number;       // 0-100, 受上限约束
    ageGroup: 'young' | 'middle' | 'senior';
    gender: 'male' | 'female';
  };
  // 眼部情绪强化
  eyeEnhancement: {
    irisContrastBoost: number;   // default +25%
    highlightPreserve: boolean;
    scleraDesaturate: number;    // 冷降饱和
    socketShadowDepth: number;
  };
  // 光影重塑
  lightingReshape: {
    asymmetricSide: 'left' | 'right';
    intensity: number;
    softness: number;         // 温柔浅对比 vs 倔强硬边界
    shadowRatio: number;      // 暗部占比
  };
  // 色彩映射
  colorMapping: {
    temperature: number;      // -100(冷) ~ +100(暖)
    saturation: number;
    skinProtect: boolean;
  };
  // 纹理保留
  textureRetention: {
    emotionZoneStrength: number;  // 眼周/嘴角/法令纹
    blemishReduction: number;      // 痘痘/痘印弱化
  };
  // 动态对比度
  dynamicContrast: {
    featureContrast: number;      // 五官对比
    skinSmoothness: number;       // 皮肤通透
    edgeContrast: number;         // 轮廓边缘
  };
  // 颗粒叠加
  grainOverlay: {
    intensity: number;        // 5%-15%
    shadowOnly: boolean;
  };
}

// ── PQ 调色参数 ──
export interface PQParams {
  shadowLift: number;        // 暗部提升 (保守)
  highlightSuppress: number; // 高光压暗
  globalUnderexpose: number; // 全局微欠曝 EV
  preserveShadowDetail: boolean;
}

// ── 处理结果 ──
export interface ProcessingResult {
  originalImage: ImageData;
  processedImage: ImageData;
  materialType: MaterialType;
  emotionLabel: EmotionLabel;
  algorithmParams: AlgorithmParams;
  pqParams: PQParams;
  processingTime: number;      // ms
  memoryEstimate: number;      // MB
  algorithmModules: string[];
  nonPortraitCutNotes: string[];
  timestamp: number;
}

// ── 上传文件信息 ──
export interface UploadFileInfo {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
}

// ── 处理信息输出（可复制文本） ──
export interface ProcessingInfo {
  materialType: MaterialType;
  materialLabel: string;
  emotionLabel: string;
  enabledModules: string[];
  keyParams: Record<string, string>;
  pqParams: Record<string, string>;
  processingTime: string;
  memoryEstimate: string;
  nonPortraitNotes: string;
}

// ── 错误状态 ──
export interface AppError {
  code: string;
  message: string;
  retryable: boolean;
  suggestLocalMode: boolean;
}

// ── 缓存数据结构 ──
export interface CacheEntry {
  id: string;
  originalFileName: string;
  originalDataUrl: string;
  processedDataUrl: string;
  result: ProcessingResult | null;
  timestamp: number;
  expiry: number; // 过期时间戳
}

// ── API 响应类型 ──
export interface CloudProcessResponse {
  success: boolean;
  processedUrl?: string;
  error?: string;
  requestId: string;
}

// ── 隐私声明 ──
export interface PrivacyDeclaration {
  localMode: string[];
  cloudMode: string[];
  retentionHours: number;
}
