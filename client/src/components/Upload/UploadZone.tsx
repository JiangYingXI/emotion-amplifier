import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useAppStore } from '../../store/useAppStore';
import { validateFile, getImageDimensions, formatFileSize } from '../../utils/imageUtils';
import type { UploadFileInfo } from '../../types';

export function UploadZone() {
  const setUploadFile = useAppStore((s) => s.setUploadFile);
  const isProcessing = useAppStore((s) => s.isProcessing);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0) return;
      setError(null);

      const file = acceptedFiles[0];
      const validation = validateFile(file);

      if (!validation.valid) {
        setError(validation.error!);
        return;
      }

      setIsLoading(true);
      try {
        const dimensions = await getImageDimensions(file);
        const previewUrl = URL.createObjectURL(file);

        const info: UploadFileInfo = {
          file,
          previewUrl,
          width: dimensions.width,
          height: dimensions.height,
          sizeBytes: file.size,
          format: file.type || file.name.split('.').pop()?.toUpperCase() || 'Unknown',
        };

        setUploadFile(info);
      } catch {
        setError('图片加载失败，文件可能已损坏或格式不受支持');
      } finally {
        setIsLoading(false);
      }
    },
    [setUploadFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
      'image/heic': ['.heic', '.heif'],
    },
    maxFiles: 1,
    disabled: isProcessing,
    maxSize: 30 * 1024 * 1024,
  });

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={`
          relative film-card p-8 sm:p-12 cursor-pointer transition-all duration-300
          ${isDragActive ? 'border-accent bg-accent/5 scale-[1.01]' : 'hover:border-accent/30 hover:bg-accent/[0.02]'}
          ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}
          ${isLoading ? 'animate-pulse-slow' : ''}
        `}
      >
        <input {...getInputProps()} />

        <div className="flex flex-col items-center gap-4 text-center">
          {/* 上传图标 */}
          <div className={`
            w-16 h-16 rounded-full border-2 border-dashed
            flex items-center justify-center transition-colors duration-300
            ${isDragActive ? 'border-accent bg-accent/10' : 'border-border-light dark:border-border-dark'}
          `}>
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              className={isDragActive ? 'text-accent' : 'text-muted-light dark:text-muted-dark'}
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>

          <div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              {isDragActive
                ? '释放以上传图片'
                : '拖放图片到此处或点击上传'}
            </p>
            <p className="text-xs text-muted-light dark:text-muted-dark mt-1.5">
              支持 JPG / PNG / WebP / HEIC · 单文件上限 30MB
            </p>
          </div>

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-accent animate-breathe">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-spin">
                <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="32" />
              </svg>
              正在解析图片...
            </div>
          )}
        </div>

        {/* 胶片齿孔装饰 */}
        <div className="absolute top-3 left-3 right-3 flex justify-between pointer-events-none">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full border border-accent/15 dark:border-accent/25"
            />
          ))}
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex justify-between pointer-events-none">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full border border-accent/15 dark:border-accent/25"
            />
          ))}
        </div>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="mt-3 p-3 film-card border-red-400/30 bg-red-50/50 dark:bg-red-950/20">
          <div className="flex items-start gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-red-500 mt-0.5 shrink-0">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
              <button
                onClick={() => setError(null)}
                className="text-xs text-red-500 hover:text-red-600 mt-1 underline underline-offset-2"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function UploadedFileInfo() {
  const uploadFile = useAppStore((s) => s.uploadFile);
  const setUploadFile = useAppStore((s) => s.setUploadFile);
  const isProcessing = useAppStore((s) => s.isProcessing);

  if (!uploadFile) return null;

  return (
    <div className="film-card p-4 animate-fade-in">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-sm overflow-hidden bg-border-light dark:bg-border-dark shrink-0">
          <img
            src={uploadFile.previewUrl}
            alt="preview"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
            {uploadFile.file.name}
          </p>
          <p className="text-xs text-muted-light dark:text-muted-dark mt-0.5">
            {uploadFile.width} × {uploadFile.height} · {formatFileSize(uploadFile.sizeBytes)} · {uploadFile.format}
          </p>
        </div>
        {!isProcessing && (
          <button
            onClick={() => setUploadFile(null)}
            className="text-muted-light hover:text-red-500 dark:text-muted-dark dark:hover:text-red-400 transition-colors"
            title="移除"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
