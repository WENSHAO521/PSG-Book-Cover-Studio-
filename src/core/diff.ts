import { chapterTitle } from './interior';
import type { Project } from './types';
import { trimById } from './trimSizes';

/** 快照與目前書稿的差異，列成給人看的清單。 */
export interface Change {
  area: string;
  text: string;
}

const CONTENT: Record<string, string> = {
  pinyin: '拼音', titleLine1: '書名第一行', titleConnector: '書名連接字', titleLine2: '書名第二行', subtitle: '副書名',
  authors: '作者', authorRole: '著作方式', spineTitle: '書脊書名', watermark: '底紋字', abstract: '內容摘要', keywords: '關鍵詞',
  meta: '叢書資訊', intro: '作者簡介', values: '本書價值', readers: '讀者對象', publisherIntro: '出版社簡介', publisherUrl: '網址',
  publisherZh: '出版社中文名', publisherEn: '出版社英文名', headings: '欄目標題', qr: 'QR Code', colophon: '版權頁',
};
const SPEC: Record<string, string> = {
  trimPresetId: '開本預設', trimWidth: '成品寬', trimHeight: '成品高', spine: '書脊', frontFlap: '前勒口', backFlap: '後勒口', bleed: '出血', binding: '裝訂',
  pages: '頁數', paperThickness: '紙厚', paper: '內文紙種', bindingAllowance: '裝訂預留', autoSpine: '自動書脊', bindingSide: '翻頁方向',
};
/** 規格欄位的顯示值：翻頁方向沒存時是左翻。 */
const specText = (k: string, v: unknown) => k === 'trimPresetId'
  ? (typeof v === 'string' ? trimById(v)?.label ?? v : '依尺寸識別')
  : k === 'bindingSide' ? (v === 'right' ? '右翻' : '左翻') : String(v);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const short = (v: unknown) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 24 ? `${s.slice(0, 24)}…` : s || '（空）';
};

export function diffProjects(before: Project, after: Project): Change[] {
  const out: Change[] = [];
  if (before.name !== after.name) out.push({ area: '書稿', text: `名稱「${before.name}」→「${after.name}」` });
  for (const [k, label] of Object.entries(CONTENT)) {
    const a = before.content[k as keyof Project['content']];
    const b = after.content[k as keyof Project['content']];
    if (same(a, b)) continue;
    out.push({ area: '封面文字', text: typeof a === 'string' && typeof b === 'string' ? `${label}「${short(a)}」→「${short(b)}」` : `${label}有修改` });
  }
  if (before.style.template !== after.style.template) out.push({ area: '樣式', text: `模板 ${before.style.template} → ${after.style.template}` });
  else if (!same(before.style, after.style)) out.push({ area: '樣式', text: '顏色、字型或版面細節有修改' });
  if (before.volumes.length !== after.volumes.length) out.push({ area: '分冊', text: `冊數 ${before.volumes.length} → ${after.volumes.length}` });
  after.volumes.forEach((v, i) => {
    const o = before.volumes.find((x) => x.id === v.id);
    const name = v.label || `第 ${i + 1} 冊`;
    if (!o) return void out.push({ area: '分冊', text: `新增「${name}」` });
    if (o.label !== v.label) out.push({ area: '分冊', text: `冊名「${o.label}」→「${v.label}」` });
    if (o.isbn !== v.isbn) out.push({ area: name, text: `ISBN ${short(o.isbn)} → ${short(v.isbn)}` });
    if (o.price !== v.price) out.push({ area: name, text: `定價 ${short(o.price)} → ${short(v.price)}` });
    for (const [k, label] of Object.entries(SPEC)) {
      const a = o.spec[k as keyof typeof o.spec];
      const b = v.spec[k as keyof typeof v.spec];
      if (specText(k, a) !== specText(k, b)) out.push({ area: name, text: `${label} ${specText(k, a)} → ${specText(k, b)}` });
    }
  });
  for (const o of before.volumes) if (!after.volumes.some((v) => v.id === o.id)) out.push({ area: '分冊', text: `刪除「${o.label || '未命名分冊'}」` });
  if (!same(before.set, after.set)) out.push({ area: '全套', text: '全套書號、定價或顯示方式有修改' });

  const bi = before.interior;
  const ai = after.interior;
  if (bi || ai) {
    const bc = bi?.chapters ?? [];
    const ac = ai?.chapters ?? [];
    const title = (md: string) => chapterTitle(md) || '未命名章節';
    for (const c of ac) {
      const o = bc.find((x) => x.id === c.id);
      if (!o) out.push({ area: '內文', text: `新增「${title(c.md)}」` });
      else if (o.md !== c.md) {
        const delta = c.md.length - o.md.length;
        out.push({ area: '內文', text: `「${title(c.md)}」有修改（${delta >= 0 ? '多' : '少'} ${Math.abs(delta)} 字元）` });
      } else if (o.volume !== c.volume || o.kind !== c.kind) out.push({ area: '內文', text: `「${title(c.md)}」改了分冊或類型` });
    }
    for (const o of bc) if (!ac.some((c) => c.id === o.id)) out.push({ area: '內文', text: `刪除「${title(o.md)}」` });
    // 只調整先後順序時，內容都沒變，但章號、圖表號與分頁都會變
    const common = new Set(ac.map((c) => c.id).filter((id) => bc.some((o) => o.id === id)));
    const order = (list: typeof ac) => list.filter((c) => common.has(c.id)).map((c) => c.id);
    const [bo, ao] = [order(bc), order(ac)];
    const moved = ao.filter((id, i) => bo[i] !== id);
    if (moved.length) out.push({ area: '內文', text: `章節順序有調整（${moved.slice(0, 3).map((id) => `「${title(ac.find((c) => c.id === id)!.md)}」`).join('')}${moved.length > 3 ? ' 等' : ''}）` });
    const bImg = new Map((bi?.images ?? []).map((x) => [x.id, x]));
    const aImg = new Map((ai?.images ?? []).map((x) => [x.id, x]));
    const added = [...aImg.values()].filter((x) => !bImg.has(x.id));
    const removed = [...bImg.values()].filter((x) => !aImg.has(x.id));
    const replaced = [...aImg.values()].filter((x) => bImg.has(x.id) && bImg.get(x.id)!.src !== x.src);
    if (added.length) out.push({ area: '圖片', text: `新增 ${added.map((x) => x.name).slice(0, 5).join('、')}${added.length > 5 ? ` 等 ${added.length} 張` : ''}` });
    if (removed.length) out.push({ area: '圖片', text: `刪除 ${removed.map((x) => x.name).slice(0, 5).join('、')}${removed.length > 5 ? ` 等 ${removed.length} 張` : ''}` });
    if (replaced.length) out.push({ area: '圖片', text: `替換 ${replaced.map((x) => x.name).slice(0, 5).join('、')}` });
    if (!same(bi?.layout, ai?.layout)) out.push({ area: '內文', text: bi?.layout.template !== ai?.layout.template ? `版式模板 ${bi?.layout.template ?? '無'} → ${ai?.layout.template ?? '無'}` : '版式細節有修改' });
    if (!same(bi?.front, ai?.front) || !same(bi?.paging, ai?.paging)) out.push({ area: '內文', text: '書前頁或頁碼設定有修改' });
    if (!same(bi?.index, ai?.index)) out.push({ area: '內文', text: '索引設定或詞表有修改' });
  }
  return out;
}
