import { useEditor } from './store';
import { Field } from './fields';
import type { BookLanguage } from '../interior/language';
import { TOC_NAMES, tocNamesFor, type TocNameKey } from '../interior/tocNames';

/** 目錄類標題：自由輸入，中文書另附常用名稱（含古籍用法）一鍵套用。 */
export function TocNameInput({ kind, name, label, value, lang, onChange }: {
  kind: TocNameKey; name: string; label: string; value: string; lang: BookLanguage; onChange: (v: string) => void;
}) {
  const select = useEditor((s) => s.select);
  const names = tocNamesFor(kind, lang);
  const hints = TOC_NAMES[kind].map((n) => n.hint);
  const current = value.trim();
  return (
    <Field name={name} label={label} hint={names.length ? '點選常用名稱，或直接輸入自訂名稱。' : undefined}>
      {(id) => (
        <>
          <input id={id} name={name} className="input" type="text" autoComplete="off" value={value} aria-describedby={`${id}-hint`}
            onFocus={() => select(name)} onChange={(e) => onChange(e.target.value)} />
          {names.length > 0 && (
            <div className="chip-row toc-names" role="group" aria-label={`${label}常用名稱`}>
              {names.map((n, i) => (
                <button key={n} type="button" className="chip" aria-pressed={current === n} title={hints[i]} onClick={() => onChange(n)}>{n}</button>
              ))}
            </div>
          )}
        </>
      )}
    </Field>
  );
}
