/* ═══════════════════════════════════════════════════════════
   本地缓存管理器 — LocalStorage 实现
   ═══════════════════════════════════════════════════════════ */

import type { CacheDuration, CacheEntry } from '../types';

const CACHE_PREFIX = 'emotion_cache_';
const CACHE_INDEX_KEY = 'emotion_cache_index';

interface CacheIndex {
  entries: { id: string; expiry: number }[];
}

function getCacheIndex(): CacheIndex {
  try {
    const raw = localStorage.getItem(CACHE_INDEX_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { entries: [] };
}

function saveCacheIndex(index: CacheIndex): void {
  try {
    localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(index));
  } catch {}
}

export function saveToCache(entry: CacheEntry): void {
  try {
    // 检查是否有空间 (估算)
    const dataSize = entry.originalDataUrl.length + (entry.processedDataUrl?.length || 0);
    if (dataSize > 10 * 1024 * 1024) {
      // 超过10MB的数据不缓存
      console.warn('缓存数据过大，跳过存储');
      return;
    }

    // 清理过期条目
    cleanExpiredCache();

    const key = CACHE_PREFIX + entry.id;
    localStorage.setItem(key, JSON.stringify(entry));

    // 更新索引
    const index = getCacheIndex();
    index.entries = index.entries.filter(e => e.id !== entry.id);
    index.entries.push({ id: entry.id, expiry: entry.expiry });
    saveCacheIndex(index);
  } catch (e) {
    // localStorage 满了，清理最旧的缓存
    console.warn('缓存空间不足，正在清理旧数据...');
    const index = getCacheIndex();
    if (index.entries.length > 0) {
      index.entries.sort((a, b) => a.expiry - b.expiry);
      const oldest = index.entries.shift()!;
      localStorage.removeItem(CACHE_PREFIX + oldest.id);
      saveCacheIndex(index);
      // 重试一次
      try {
        saveToCache(entry);
      } catch {}
    }
  }
}

export function loadFromCache(id: string): CacheEntry | null {
  try {
    const key = CACHE_PREFIX + id;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const entry: CacheEntry = JSON.parse(raw);

    // 检查过期
    if (Date.now() > entry.expiry) {
      localStorage.removeItem(key);
      removeFromIndex(id);
      return null;
    }

    return entry;
  } catch {
    return null;
  }
}

export function removeFromCache(id: string): void {
  try {
    localStorage.removeItem(CACHE_PREFIX + id);
    removeFromIndex(id);
  } catch {}
}

function removeFromIndex(id: string): void {
  const index = getCacheIndex();
  index.entries = index.entries.filter(e => e.id !== id);
  saveCacheIndex(index);
}

export function cleanExpiredCache(): void {
  const now = Date.now();
  const index = getCacheIndex();
  const expired = index.entries.filter(e => now > e.expiry);

  for (const e of expired) {
    try { localStorage.removeItem(CACHE_PREFIX + e.id); } catch {}
  }

  if (expired.length > 0) {
    index.entries = index.entries.filter(e => now <= e.expiry);
    saveCacheIndex(index);
  }
}

export function clearAllCache(): void {
  const index = getCacheIndex();
  for (const e of index.entries) {
    try { localStorage.removeItem(CACHE_PREFIX + e.id); } catch {}
  }
  saveCacheIndex({ entries: [] });
}

export function getCacheExpiryTime(duration: CacheDuration): number {
  return Date.now() + duration * 60 * 60 * 1000;
}

export function generateCacheId(fileName: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const safeName = fileName.replace(/[^a-zA-Z0-9一-龥]/g, '_').substring(0, 30);
  return `${safeName}_${timestamp}_${random}`;
}

// 启动时清理过期缓存
if (typeof window !== 'undefined') {
  cleanExpiredCache();
}
