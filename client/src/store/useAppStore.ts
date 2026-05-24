/* ═══════════════════════════════════════════════════════════
   Zustand 全局状态管理
   ═══════════════════════════════════════════════════════════ */

import { create } from 'zustand';
import type {
  ThemeMode,
  CompareMode,
  ComputeMode,
  ExportFormat,
  CacheDuration,
  ProcessingProgress,
  ProcessingResult,
  UploadFileInfo,
} from '../types';

interface AppState {
  // 主题
  theme: ThemeMode;
  toggleTheme: () => void;

  // 上传
  uploadFile: UploadFileInfo | null;
  setUploadFile: (file: UploadFileInfo | null) => void;

  // 处理
  computeMode: ComputeMode;
  setComputeMode: (mode: ComputeMode) => void;
  progress: ProcessingProgress | null;
  setProgress: (progress: ProcessingProgress | null) => void;
  result: ProcessingResult | null;
  setResult: (result: ProcessingResult | null) => void;
  originalDataUrl: string | null;
  setOriginalDataUrl: (url: string | null) => void;
  processedDataUrl: string | null;
  setProcessedDataUrl: (url: string | null) => void;
  isProcessing: boolean;
  setIsProcessing: (v: boolean) => void;

  // 对比模式
  compareMode: CompareMode;
  setCompareMode: (mode: CompareMode) => void;
  sliderPosition: number;
  setSliderPosition: (pos: number) => void;

  // 导出
  exportFormat: ExportFormat;
  setExportFormat: (format: ExportFormat) => void;
  exportQuality: number;
  setExportQuality: (q: number) => void;

  // 缓存
  cacheDuration: CacheDuration;
  setCacheDuration: (d: CacheDuration) => void;

  // 隐私声明确认
  privacyAccepted: boolean;
  setPrivacyAccepted: (v: boolean) => void;

  // 错误
  error: string | null;
  setError: (err: string | null) => void;

  // 重置
  resetAll: () => void;
}

const initialState = {
  uploadFile: null,
  computeMode: 'local' as ComputeMode,
  progress: null,
  result: null,
  originalDataUrl: null,
  processedDataUrl: null,
  isProcessing: false,
  compareMode: 'side_by_side' as CompareMode,
  sliderPosition: 50,
  exportFormat: 'jpg' as ExportFormat,
  exportQuality: 92,
  cacheDuration: 72 as CacheDuration,
  privacyAccepted: false,
  error: null,
};

export const useAppStore = create<AppState>((set, get) => ({
  theme: (() => {
    // 从 localStorage 或系统偏好读取初始主题
    try {
      const stored = localStorage.getItem('emotion_theme');
      if (stored === 'dark' || stored === 'light') return stored;
    } catch {}
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  })(),

  toggleTheme: () => {
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('emotion_theme', next); } catch {}
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    });
  },

  ...initialState,

  setUploadFile: (file) => set({ uploadFile: file, error: null }),
  setComputeMode: (mode) => set({ computeMode: mode }),
  setProgress: (progress) => set({ progress }),
  setResult: (result) => set({ result }),
  setOriginalDataUrl: (url) => set({ originalDataUrl: url }),
  setProcessedDataUrl: (url) => set({ processedDataUrl: url }),
  setIsProcessing: (v) => set({ isProcessing: v }),
  setCompareMode: (mode) => set({ compareMode: mode }),
  setSliderPosition: (pos) => set({ sliderPosition: pos }),
  setExportFormat: (format) => set({ exportFormat: format }),
  setExportQuality: (q) => set({ exportQuality: q }),
  setCacheDuration: (d) => {
    try { localStorage.setItem('emotion_cache_duration', String(d)); } catch {}
    set({ cacheDuration: d });
  },
  setPrivacyAccepted: (v) => set({ privacyAccepted: v }),
  setError: (err) => set({ error: err, isProcessing: false }),

  resetAll: () => {
    set({
      ...initialState,
      uploadFile: null,
      result: null,
      originalDataUrl: null,
      processedDataUrl: null,
      progress: null,
      isProcessing: false,
      error: null,
    });
  },
}));

// 初始化暗色主题 class
if (typeof document !== 'undefined') {
  const stored = (() => { try { return localStorage.getItem('emotion_theme'); } catch { return null; } })();
  const isDark = stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', isDark);
}
