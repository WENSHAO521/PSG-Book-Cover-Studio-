import { useState, type ReactNode } from 'react';

const KEY = 'qjyw.folds';
function load(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}
const state = load();

/**
 * 可收合的設定群組：常用設定直接展開，專業設定預設收起。
 * 展開與否記在這台瀏覽器（各書稿共用），換工作區或重新整理後保持原樣。
 */
export function Fold({ id, title, defaultOpen = false, children }: { id: string; title: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(state[id] ?? defaultOpen);
  return (
    <details className="group fold" open={open} onToggle={(e) => {
      const el = e.currentTarget as HTMLDetailsElement;
      const v = el.open;
      if (v === open) return;
      setOpen(v);
      // 設定搜尋暫時展開的群組（data-sf）不記住，清掉搜尋就恢復原樣
      if (el.dataset.sf) { if (!v) delete el.dataset.sf; return; }
      state[id] = v;
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        // 存不了只影響下次開啟
      }
    }}>
      <summary className="group-title fold-title">{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
