import { elemLabel } from '../cover/engine/edits';

/**
 * 封面上可加工的元素：從實際渲染的封面讀出（每款母版的 DOM 不同，不假設結構），
 * 所以面板只列這本書封面上真的有的元素；母版沒有的元素不會出現。
 */
export type FinishGroupId = 'front' | 'spine' | 'art' | 'structure' | 'back';

export interface FinishElement {
  key: string;
  label: string;
  group: FinishGroupId;
  /** 專業編輯隱藏（不上版、不做效果） */
  hidden: boolean;
}

const FX_LABEL: Record<string, string> = {
  frame: '外框', slip: '題簽底框', 'title.hi': '點題字（印章塊）', orn1: '飾線一', orn2: '飾線二', orn3: '飾線三', bigChar: '大字', seal: '印章',
};

/** 結構元素（data-fx）與圖像輪廓的顯示名稱。 */
export function finishLabel(key: string): string {
  let m = /^base\.(panel|rule|pattern)(\d+)$/.exec(key);
  if (m) return `版面・${{ panel: '色塊', rule: '飾線', pattern: '紋樣' }[m[1] as 'panel']}${m[2] === '1' ? '' : ' ' + m[2]}`;
  if (key === 'base.frame') return '版面・外框';
  m = /^art\.([^.]+)\.(frame|cut)$/.exec(key);
  if (m) return `${elemLabel('art.' + m[1])}・${m[2] === 'frame' ? '圖框線' : '有效輪廓（去背）'}`;
  m = /^front\.(title\.hi|slip|orn\d|bigChar|seal)$/.exec(key);
  if (m) return `封面・${FX_LABEL[m[1]!] ?? m[1]}`;
  if (/^front\.shape\d+$/.test(key)) return `封面・幾何圖形 ${key.slice(11)}`;
  if (/^front\.big\d*$/.test(key)) return `封面・巨字${key.length > 9 ? ' ' + key.slice(9) : ''}`;
  if (key === 'front.seriesMark') return '封面・書系色塊';
  if (key === 'front.watermark') return '封面・書法水印';
  return elemLabel(key);
}

/** 不提供加工的元素：條碼、QR 碼、價格等要讓機器讀取或法規要求的內容，以及整層容器、底紋。 */
const EXCLUDE = /(barcode|isbn|qr|price|ean)/i;

function groupOf(key: string): FinishGroupId {
  if (key.startsWith('base.') || /^front\.(shape|seriesMark|big|title\.hi|slip|orn|bigChar|seal)/.test(key) || key.startsWith('deco:') || key.endsWith('.frame')) return 'structure';
  if (key.startsWith('art.')) return 'art';
  if (key.startsWith('front.')) return 'front';
  if (key.startsWith('spine.')) return 'spine';
  return 'back';
}

/** 讀出封面上可加工的元素（依面板、鍵的出現順序）。 */
export function discoverElements(root: ParentNode | null | undefined): FinishElement[] {
  if (!root) return [];
  const seen = new Map<string, FinishElement>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-el], [data-fx]')) {
    if (el.hasAttribute('data-layer') || el.hasAttribute('data-ghost-of')) continue;
    const key = el.dataset.el ?? el.dataset.fx;
    if (!key || EXCLUDE.test(key) || key === 'art.texture' || seen.has(key)) continue;
    // 區段裡的元素（例如封底段落）以面板鍵為準；書名造型的分段也列出
    const hidden = el.hasAttribute('data-hidden') || !!el.closest('[data-hidden]');
    seen.set(key, { key, label: finishLabel(key), group: groupOf(key), hidden });
  }
  return [...seen.values()];
}

export const GROUP_LABEL: Record<FinishGroupId, string> = { front: '封面文字', spine: '書脊', structure: '框線、色塊、紋樣與圖形', art: '圖像', back: '封底與勒口' };
export const GROUP_ORDER: FinishGroupId[] = ['front', 'structure', 'art', 'spine', 'back'];
