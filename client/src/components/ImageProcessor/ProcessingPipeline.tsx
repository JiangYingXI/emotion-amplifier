import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { processImage } from '../../algorithms/processEngine';
import { fileToImageData, imageDataToDataUrl } from '../../utils/imageUtils';
import { uploadToCloud } from '../../services/cloudApi';
import { saveToCache, generateCacheId, getCacheExpiryTime } from '../../utils/cacheManager';

export function ProcessingPipeline() {
  const uploadFile = useAppStore((s) => s.uploadFile);
  const computeMode = useAppStore((s) => s.computeMode);
  const setComputeMode = useAppStore((s) => s.setComputeMode);
  const setProgress = useAppStore((s) => s.setProgress);
  const setResult = useAppStore((s) => s.setResult);
  const setOriginalDataUrl = useAppStore((s) => s.setOriginalDataUrl);
  const setProcessedDataUrl = useAppStore((s) => s.setProcessedDataUrl);
  const setIsProcessing = useAppStore((s) => s.setIsProcessing);
  const setError = useAppStore((s) => s.setError);
  const cacheDuration = useAppStore((s) => s.cacheDuration);
  const processingRef = useRef(false);

  const handleProcess = useCallback(async () => {
    if (!uploadFile || processingRef.current) return;

    processingRef.current = true;
    setIsProcessing(true);
    setError(null);
    setResult(null);
    setProcessedDataUrl(null);

    try {
      let imageData = await fileToImageData(uploadFile.file);
      const originalUrl = imageDataToDataUrl(imageData);
      setOriginalDataUrl(originalUrl);

      if (computeMode === 'local') {
        // 本地 AI 运算
        const result = await processImage(imageData, (progress) => {
          setProgress(progress);
        });

        const processedUrl = imageDataToDataUrl(result.processedImage);
        setProcessedDataUrl(processedUrl);
        setResult(result);

        // 保存到缓存
        const cacheId = generateCacheId(uploadFile.file.name);
        saveToCache({
          id: cacheId,
          originalFileName: uploadFile.file.name,
          originalDataUrl: originalUrl,
          processedDataUrl: processedUrl,
          result,
          timestamp: Date.now(),
          expiry: getCacheExpiryTime(cacheDuration),
        });
      } else {
        // 云端备用处理
        setProgress({
          stage: 'uploading',
          percent: 0,
          message: '正在上传至云端服务器...',
          startTime: performance.now(),
        });

        const response = await uploadToCloud(uploadFile.file, (pct) => {
          setProgress({
            stage: 'uploading',
            percent: pct,
            message: `正在上传...${pct}%`,
            startTime: performance.now(),
          });
        });

        if (response.success && response.processedUrl) {
          setProcessedDataUrl(response.processedUrl);

          setProgress({
            stage: 'completed',
            percent: 100,
            message: '云端处理完成',
            startTime: performance.now(),
          });
        } else {
          throw new Error(response.error || '云端处理失败');
        }
      }
    } catch (err: any) {
      const message = err.message || '处理失败，请重试';
      setError(message);

      // 本地处理失败时建议云端
      if (computeMode === 'local') {
        setError(`${message}。建议切换至云端运算模式或尝试重新上传`);
      }
    } finally {
      setIsProcessing(false);
      processingRef.current = false;
    }
  }, [uploadFile, computeMode, cacheDuration]);

  // 上传新文件后自动开始处理
  useEffect(() => {
    if (uploadFile && !processingRef.current) {
      handleProcess();
    }
  }, [uploadFile]);

  // 处理中不渲染UI (由 ProgressBar 组件处理)
  return null;
}
