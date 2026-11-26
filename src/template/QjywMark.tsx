/** 全景印務標誌「出血長卷」：紅色方印被白色長卷橫穿，長卷超出印章兩側如同印刷出血，墨線是一筆山水。 */
export function QjywMark({ className, size, decorative }: { className?: string; size?: number | string; decorative?: boolean }) {
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': '全景印務' };
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" {...a11y}>
      <rect className="qm-seal" x="8" y="4" width="48" height="56" rx="5" fill="#c8102e" />
      <rect className="qm-scroll" x="2" y="24" width="60" height="16" fill="#ffffff" />
      <path className="qm-ridge" d="M2 36.5C10 36.5 13 30 19 30S26 34.5 32 34.5 40 27 46 27 55 33 62 33" fill="none" stroke="#16181d" strokeWidth="3.2" />
    </svg>
  );
}

/** 文字裡提到全景印務（繁簡皆可）時，旁邊放小標誌。 */
export const mentionsQjyw = (s: string) => /全景印[務务]/.test(s);
