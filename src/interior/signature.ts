import { bookOf } from '../core/project';
import type { Project } from '../core/types';
import { volumeChapters } from './useTypeset';

/** 32 位元 FNV-1a，只用來判斷「排版後內容有沒有改過」，不做安全用途。 */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * 影響某冊分頁結果的內容指紋：全部冊的稿件與頁碼設定、出版資訊、排版設定、書前、頁碼、索引、參考文獻、頁面圖片與開本。
 * 排版時記下，品質檢查與出版交付比對；不同就表示稿件在排版後改過，上次的分頁結果可能已過期。
 * 圖片只取 ID 與尺寸，不把整張 base64 算進去。
 */
export function typesetSignature(project: Project, volume: number): string | null {
  const interior = project.interior;
  const vol = project.volumes[volume];
  if (!interior || !vol) return null;
  const block = bookOf(project, volume).block;
  return fnv1a(JSON.stringify([
    // 頁碼接續、總目錄、跨冊索引與引用會用到其他冊，所以全部冊的稿件與頁碼設定都算進去
    project.volumes.map((_, v) => volumeChapters(interior, v).map((c) => [c.id, c.kind, c.role ?? null, c.md, c.importTitle ?? null, c.opts ?? null])),
    // 扉頁、版權頁取自出版資訊與各冊書號、冊名
    project.content,
    project.volumes,
    volume,
    interior.layout,
    interior.front,
    // 加入書末空白紙（預設開）以前存下的排版結果頁數不同，一律視為過期
    'end-leaf-v1',
    // 加入書前空白紙（預設開）以前存下的排版結果頁數不同，一律視為過期
    'front-leaf-v1',
    interior.paging,
    interior.index,
    interior.indexes ?? null, interior.printImages ?? null,
    interior.bib ?? null,
    interior.overlays ?? null,
    interior.images.map((im) => [im.id, im.width, im.height]),
    [block.trimWidth, block.trimHeight],
  ]));
}
