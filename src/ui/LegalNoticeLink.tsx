import { parseRoute } from './route';
import { parkEditorSession } from './store';

export const LEGAL_RETURN_KEY = 'psg-legal-return';

/** Shared application-level legal link; opens the Legal Center in place and remembers where to return. */
export function LegalNoticeLink({ compact = false }: { compact?: boolean }) {
  return (
    <a href="#/legal"
      onClick={() => {
        if (location.hash.startsWith('#/legal')) return;
        const from = parseRoute(location.hash);
        if (from.view === 'project') parkEditorSession(from.id);
        try { sessionStorage.setItem(LEGAL_RETURN_KEY, location.hash || '#/'); } catch { /* storage unavailable */ }
      }}
      className={compact ? 'icon-btn' : 'btn btn-quiet btn-sm legal-notice-link'}
      aria-label="版權與授權" title="版權與授權">
      {compact ? <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><path d="M8 7v4M8 4.5v1"/></svg> : '版權與授權'}
    </a>
  );
}
