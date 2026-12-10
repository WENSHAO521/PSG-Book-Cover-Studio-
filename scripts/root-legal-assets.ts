import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

/**
 * Deliver the existing application-level documents verbatim.
 * This does not elect a component license, certify third-party notices,
 * or provide corresponding source.
 */
export function rootLegalAssets(): Plugin {
  return {
    name: 'psg-root-legal-assets',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['LICENSE', 'NOTICE'] as const;
      for (const name of files) {
        const fileName = 'legal/' + name + '.txt';
        if (Object.hasOwn(bundle, fileName)) throw new Error('Conflicting legal asset: ' + fileName);
        const source = readFileSync(fileURLToPath(new URL(name, root)));
        if (!source.length) throw new Error('Empty application legal document: ' + name);
        this.emitFile({ type: 'asset', fileName, source });
      }
      for (const id of ['chiron-hei-hk', 'chiron-sung-hk']) {
        const fileName = 'legal/fonts/' + id + '-OFL.txt';
        if (Object.hasOwn(bundle, fileName)) throw new Error('Conflicting font notice: ' + fileName);
        const source = readFileSync(fileURLToPath(new URL('docs/third-party-notices/' + id + '-official-OFL-review.md', root)));
        if (!source.length) throw new Error('Missing original Chiron OFL notice');
        this.emitFile({ type: 'asset', fileName, source });
      }
      const fileName = 'legal/index.html';
      if (Object.hasOwn(bundle, fileName)) throw new Error('Conflicting legal index');
      this.emitFile({
        type: 'asset', fileName,
        source: [
          '<!doctype html>',
          '<html lang="zh-Hant"><head><meta charset="utf-8">',
          '<meta name="viewport" content="width=device-width, initial-scale=1">',
          '<title>全景印務 — 版權與授權 / Legal notices</title>',
          '<style>body{font:1rem/1.7 system-ui,sans-serif;max-width:48rem;margin:3rem auto;padding:0 1.25rem}a{color:inherit;text-underline-offset:.2em}li{margin:.65rem 0}</style>',
          '</head><body><main><h1>版權與授權 / Legal notices</h1>',
          '<p>Copyright © 2026 Panorama Scholarly Group Ltd.</p>',
          '<p>全景印務為 <a href="https://panorama-sg.com/">Panorama Scholarly Group Ltd.</a>（PSG）旗下產品。</p>',
          '<p lang="en">PSG Book Cover Studio is a product of Panorama Scholarly Group Ltd.</p>',
          '<p>Based on PSG Book Cover Studio, © 全景印務</p>',
          '<ul><li><a href="./LICENSE.txt">GNU AGPL v3 — LICENSE</a></li>',
          '<li><a href="./NOTICE.txt">版權與附加條款 — NOTICE</a></li></ul>',
          '<h2>昭源字體 / Chiron Fonts</h2>',
          '<ul><li><a href="./fonts/chiron-hei-hk-OFL.txt">昭源黑體 / Chiron Hei HK — OFL 1.1</a></li>',
          '<li><a href="./fonts/chiron-sung-hk-OFL.txt">昭源宋體 / Chiron Sung HK — OFL 1.1</a></li></ul>',
          '<p>以上為應用程式現行授權文件。第三方資源適用各自的授權條款。</p>',
          '<p lang="en">These are the existing application-level notices. Third-party components are subject to their own terms.</p>',
          '<p><a href="../">返回全景印務 / Return to Studio</a></p>',
          '</main></body></html>',
        ].join('\n') + '\n',
      });
    },
  };
}
