import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
/**
 * 字型全部隨網站一起部署，從自己的網域載入，不依賴 Google Fonts。
 * Fontsource 的樣式表同時列出 woff2 與 woff，現代瀏覽器都支援 woff2，
 * 打包完成後拿掉 woff 宣告與檔案，部署量少一半。
 */
function woff2Only() {
    const WOFF = /,\s*url\(([^)]+\.woff)\)\s*format\(["']woff["']\)/g;
    return {
        name: 'woff2-only',
        apply: 'build',
        generateBundle(_, bundle) {
            for (const [name, chunk] of Object.entries(bundle)) {
                if (chunk.type === 'asset' && name.endsWith('.css') && typeof chunk.source === 'string')
                    chunk.source = chunk.source.replace(WOFF, '');
            }
            for (const name of Object.keys(bundle))
                if (name.endsWith('.woff'))
                    delete bundle[name];
        },
    };
}
export default defineConfig({
    plugins: [react(), woff2Only()],
    build: { target: 'es2022', outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0 },
    test: { environment: 'jsdom', globals: true, include: ['tests/**/*.test.{ts,tsx}'], css: false },
});
