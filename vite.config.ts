import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { ARTWORK_CANDIDATES, approvedArtworkIssues, jpegPixelSize, type ArtworkProvenance } from './src/interior/masters/artworkSources';

/** Fail the production build if local museum artwork has not passed release checks. */
function verifyApprovedArtwork(): Plugin {
  return {
    name: 'verify-approved-artwork',
    apply: 'build',
    buildStart() {
      const directory = new URL('./src/interior/masters/approved-artwork/', import.meta.url);
      const files = readdirSync(directory);
      const stems = new Set(files.filter(name => /\.(jpg|json)$/i.test(name)).map(name => name.replace(/\.(jpg|json)$/i, '')));
      for (const stem of stems) {
        const candidate = ARTWORK_CANDIDATES.find(c => stem === 'met-' + c.objectId);
        if (!candidate || !files.includes(stem + '.jpg') || !files.includes(stem + '.json')) {
          this.error('Unregistered or incomplete artwork pair: ' + stem);
        }
        const metadata = JSON.parse(readFileSync(new URL(stem + '.json', directory), 'utf8')) as ArtworkProvenance;
        const bytes = readFileSync(new URL(stem + '.jpg', directory));
        const dimensions = jpegPixelSize(bytes);
        const issues = approvedArtworkIssues(candidate!, metadata);
        if (createHash('sha256').update(bytes).digest('hex') !== metadata.sha256) issues.push('file-checksum');
        if (!dimensions || dimensions.width !== metadata.width || dimensions.height !== metadata.height) issues.push('file-dimensions');
        if (issues.length) this.error(stem + ': ' + issues.join(', '));
      }
    },
  };
}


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

export default defineConfig({
  plugins: [react(), verifyApprovedArtwork(), woff2Only()],
  build: {
    target: 'es2022', outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0,
    // 第二、三個入口：正文母版樣張庫（/masters/）與封面母版樣張庫（/cover-masters/），與主程式分開打包
    rollupOptions: { input: { main: 'index.html', masters: 'masters/index.html', coverMasters: 'cover-masters/index.html' } },
  },
  test: { environment: 'jsdom', globals: true, include: ['tests/**/*.test.{ts,tsx}'], css: false },
});
