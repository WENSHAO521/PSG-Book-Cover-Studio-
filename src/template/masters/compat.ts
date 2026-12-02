import { DEFAULT_TEMPLATE, TEMPLATES } from '../templates';
import { COVER_MASTERS, coverMaster, upgradeMasterId } from './registry';
import type { CoverMaster } from './types';

/**
 * 舊 ID 映射。
 *
 * 書稿的 style.template 存的是 Jacket 認得的模板 ID：文衡存 classic，舊模板存原 ID。
 * 這樣舊檔案不用改寫，jacket.css 的作用域也不變，外觀零改動。
 * 讀檔時若遇到母版 ID（例如之後版本存下的 pcm-wenheng），換回它的模板 ID。
 * 02–50 新母版沒有對應的 Jacket 模板，書稿直接存母版 ID（pcm-…），由母版引擎渲染。
 */

/** 書稿中的模板 ID → 對應母版。classic → 文衡；舊模板 → 同名 retired 母版。 */
export function masterForTemplate(templateId: string): CoverMaster | undefined {
  return COVER_MASTERS.find((m) => m.templateId === templateId) ?? coverMaster(templateId);
}

export interface ResolvedTemplate {
  /** 可交給 Jacket 渲染的模板 ID。 */
  template: string;
  /** 原值是否是認得的 ID；false 表示退回預設，呼叫端可提示使用者。 */
  known: boolean;
}

/**
 * 讀檔時決定 style.template：
 * - 現有模板 ID（含 19 款 retired）原樣保留；
 * - 有對應模板 ID 的母版（pcm-wenheng）換成它的模板 ID；
 * - 正式可選（active）的引擎母版原樣保留母版 ID；
 * - 退役的 02–50 換成對應的 A–E 新款（upgradeMasterId）；
 * - preview 母版與不認得的值退回文衡，並標記 known: false。
 */
export function resolveStoredTemplate(raw: unknown): ResolvedTemplate {
  if (typeof raw !== 'string') return { template: DEFAULT_TEMPLATE, known: false };
  if (TEMPLATES.some((t) => t.id === raw)) return { template: raw, known: true };
  const up = upgradeMasterId(raw);
  if (up) return { template: up, known: true };
  const m = coverMaster(raw);
  if (m?.templateId) return { template: m.templateId, known: true };
  if (m && m.status === 'active' && m.renderer === 'engine') return { template: m.id, known: true };
  return { template: DEFAULT_TEMPLATE, known: false };
}
