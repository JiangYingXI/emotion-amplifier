import { useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { downloadImage } from '../../utils/imageUtils';
import type { ExportFormat } from '../../types';

const FORMAT_OPTIONS: { value: ExportFormat; label: string; mime: string }[] = [
  { value: 'jpg', label: 'JPG', mime: 'image/jpeg' },
  { value: 'png', label: 'PNG', mime: 'image/png' },
  { value: 'webp', label: 'WebP', mime: 'image/webp' },
];

export function DownloadPanel() {
  const result = useAppStore((s) => s.result);
  const originalDataUrl = useAppStore((s) => s.originalDataUrl);
  const processedDataUrl = useAppStore((s) => s.processedDataUrl);
  const uploadFile = useAppStore((s) => s.uploadFile);
  const exportFormat = useAppStore((s) => s.exportFormat);
  const setExportFormat = useAppStore((s) => s.setExportFormat);
  const exportQuality = useAppStore((s) => s.exportQuality);
  const setExportQuality = useAppStore((s) => s.setExportQuality);

  if (!result || !processedDataUrl) return null;

  const handleDownload = () => {
    downloadImage(
      result.processedImage,
      exportFormat,
      exportQuality,
      uploadFile?.file.name || 'emotion_enhanced'
    );
  };

  return (
    <div className="film-card p-5 animate-slide-up">
      <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-4">
        输出设置
      </h3>

      {/* 格式选择 */}
      <div className="mb-4">
        <label className="text-xs text-muted-light dark:text-muted-dark mb-1.5 block">
          导出格式
        </label>
        <div className="flex gap-2">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setExportFormat(opt.value)}
              className={`flex-1 py-2 text-xs font-medium rounded-sm border transition-colors ${
                exportFormat === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:border-accent/30'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 质量调节 */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs text-muted-light dark:text-muted-dark">
            画质压缩等级
          </label>
          <span className="text-xs font-mono text-accent">{exportQuality}%</span>
        </div>
        <input
          type="range"
          min={10}
          max={100}
          step={1}
          value={exportQuality}
          onChange={(e) => setExportQuality(Number(e.target.value))}
          className="range-slider"
        />
      </div>

      {/* 下载按钮 */}
      <button
        onClick={handleDownload}
        className="w-full py-2.5 text-sm font-medium bg-accent/20 hover:bg-accent/30 border border-accent/30 hover:border-accent/50 text-gray-800 dark:text-gray-100 rounded-sm transition-all duration-200"
      >
        下载增强图片
      </button>
    </div>
  );
}
