import { useEffect, useRef, useState } from 'react';
import { startAutoBackup } from './autoBackup';

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Z', '復原'],
  ['Ctrl + Shift + Z 或 Ctrl + Y', '重做'],
  ['Ctrl + S', '立即儲存（平時會自動儲存）'],
  ['Esc', '關閉對話框'],
  ['?', '顯示這份快捷鍵清單'],
];

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** 全站共用：按 ? 顯示快捷鍵，網站更新後提示重新整理。 */
export function Global() {
  const [help, setHelp] = useState(false);
  const outdated = useUpdateCheck();
  useEffect(startAutoBackup, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !typing(e.target)) {
        e.preventDefault();
        setHelp((v) => !v);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <>
      {help && <ShortcutDialog onClose={() => setHelp(false)} />}
      {outdated && (
        <div className="toast toast-update" role="status">
          <span>網站已更新。存好目前的修改後重新整理，就能用新版。</span>
          <button type="button" className="btn btn-quiet btn-sm toast-undo" onClick={() => location.reload()}>重新整理</button>
        </div>
      )}
    </>
  );
}

function ShortcutDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="keys-title" onClose={onClose}>
      <div className="dialog-body">
        <h2 id="keys-title">快捷鍵</h2>
        <dl className="readout">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>
          ))}
        </dl>
        <p className="note">Mac 上 Ctrl 換成 ⌘。點畫布上的文字會跳到對應欄位；內文預覽可用滑鼠滾輪或 PageUp、PageDown 翻頁。</p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={() => ref.current?.close()}>知道了</button>
        </div>
      </div>
    </dialog>
  );
}

/** 目前頁面載入的程式檔名（Vite 建置時帶雜湊）。開發模式沒有雜湊，不檢查。 */
const currentBundle = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;

export const bundleIn = (html: string) => /<script[^>]+type="module"[^>]+src="([^"]*\/assets\/[^"]+)"/.exec(html)?.[1] ?? /<script[^>]+src="([^"]*\/assets\/[^"]+)"[^>]+type="module"/.exec(html)?.[1] ?? null;

const CHECK_EVERY = 15 * 60 * 1000;

function useUpdateCheck() {
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    const mine = currentBundle();
    if (!mine) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const html = await (await fetch('/', { cache: 'no-store' })).text();
        const live = bundleIn(html);
        if (live && live !== mine) setOutdated(true);
      } catch {
        /* 離線時略過 */
      }
    };
    const timer = window.setInterval(() => void check(), CHECK_EVERY);
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return outdated;
}
