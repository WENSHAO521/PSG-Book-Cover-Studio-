/**
 * PSG Adaptive Typography Engine（全景自適應排版引擎）
 *
 * 分層：
 * - units / geometry：成品毫米座標、版心、安全區（純計算）
 * - typography：字級、字數、行數、均衡分欄（純計算）
 * - search：放得下的最大值（全站唯一的縮字搜尋）
 * - collision：重疊、超出安全區、侵入保留區（純幾何）
 * - quality：構圖指標與出版品質驗收（純計算）
 * - measure：DOM 實際量測，換成成品毫米（與畫面縮放無關）
 *
 * 規範見 docs/adaptive/README.md。
 */
export * from './units';
export * from './geometry';
export * from './typography';
export * from './search';
export * from './collision';
export * from './quality';
export * from './measure';
