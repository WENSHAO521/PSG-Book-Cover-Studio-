/** Shared application-level legal link; keep the editor open in its existing tab. */
export function LegalNoticeLink({ compact = false }: { compact?: boolean }) {
  return (
    <a href="/#/legal" target="_blank" rel="noopener noreferrer"
      className={compact ? 'icon-btn' : 'btn btn-quiet btn-sm legal-notice-link'}
      aria-label="版權與授權（在新分頁開啟）" title="版權與授權（在新分頁開啟）">
      {compact ? <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><path d="M8 7v4M8 4.5v1"/></svg> : '版權與授權'}
    </a>
  );
}
