import { Icon } from './fields';
export function DialogHeader({ id, title, onClose, closeLabel = '關閉' }: { id: string; title: string; onClose: () => void; closeLabel?: string }) {
  return <div className="dialog-head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label={closeLabel} title={closeLabel} onClick={onClose}><Icon name="remove" /></button></div>;
}
