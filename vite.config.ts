import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync } from 'node:fs';
import { legalCenter } from './scripts/legal-center';

const legal = legalCenter();

/**
 * 字型全部隨網站一起部署，從自己的網域載入，不依賴 Google Fonts。
 * Fontsource 的樣式表同時列出 woff2 與 woff，現代瀏覽器都支援 woff2，
 * 打包完成後拿掉 woff 宣告與檔案，部署量少一半。
 */
function woff2Only(): Plugin {
  const WOFF = /,\s*url\(([^)]+\.woff)\)\s*format\(["']woff["']\)/g;
  return {
    name: 'woff2-only',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && name.endsWith('.css') && typeof chunk.source === 'string') chunk.source = chunk.source.replace(WOFF, '');
      }
      for (const name of Object.keys(bundle)) if (name.endsWith('.woff')) delete bundle[name];
    },
  };
}

/** design/interior/ 下的總覽頁與各款正文模板設計樣張 */
function designPages(): Record<string, string> {
  const root = 'design/interior';
  const pages: Record<string, string> = { 'design-interior': `${root}/index.html` };
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (d.isDirectory() && !d.name.startsWith('_')) pages[`design-${d.name}`] = `${root}/${d.name}/index.html`;
  }
  return pages;
}

export default defineConfig({
  plugins: [react(), woff2Only(), legal.main],
  // The font inspection worker dynamically imports Brotli; IIFE cannot code-split.
  worker: { format: 'es', plugins: () => [legal.worker] },
  build: {
    target: 'es2022', outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0,
    // 第二、三個入口：正文母版樣張庫（/masters/）與封面母版樣張庫（/cover-masters/）
    // 第四組入口：正文模板 3.0 設計樣張（/design/interior/），總覽頁＋每款一頁
    rollupOptions: { input: { main: 'index.html', masters: 'masters/index.html', coverMasters: 'cover-masters/index.html', ...designPages() } },
  },
  test: { environment: 'jsdom', globals: true, include: ['tests/**/*.test.{ts,tsx}'], css: { include: [/\.css\?raw$/] } },
});
