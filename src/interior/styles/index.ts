/** 正文樣式系統 3.0 的入口：註冊中心、解析器、資料與遷移。 */
import type { Interior, InteriorLayout } from '../../core/types';
export * from './types';
export * from './registry';
export * from './resolver';
export * from './data';
export * from './apply';
export * from './numbering';

const derived = new WeakMap<object, InteriorLayout>();

/**
 * 排版用的版式：書稿的 layout 加上 interior.styles 的引用。只在排版時臨時組出，不寫回書稿；
 * 預覽、量測、列印與 PDF 都從這裡取，同一份樣式只解析一次。
 */
export function renderLayout(interior: Pick<Interior, 'layout' | 'styles'>): InteriorLayout {
  if (!interior.styles) return interior.layout;
  const key = interior.layout;
  const hit = derived.get(key);
  if (hit && hit.styles === interior.styles) return hit;
  const out = { ...interior.layout, styles: interior.styles };
  derived.set(key, out);
  return out;
}
