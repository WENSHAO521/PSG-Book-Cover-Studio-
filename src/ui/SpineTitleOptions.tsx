import { customTitleRows, titleGraphemes, type SpineTitleStrategy } from '../cover/engine/spineLayout';
import { spineTitle } from '../core/project';
import type { Project } from '../core/types';
import { Field } from './fields';
import { useEditor } from './store';

/** 所有母版共用的書脊書名排版選擇。 */
export function SpineTitleOptions({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const title = spineTitle(project.content);
  const layout = project.style.spineTitleLayout;
  const strategy = layout?.strategy ?? 'single';
  const prefix = layout?.splitAfter ?? '';
  const valid = !!customTitleRows(title, prefix);
  const hasBreak = /[\r\n\u2028\u2029]/u.test(title);
  const chars = hasBreak ? [] : titleGraphemes(title);
  return (
    <>
      <Field name="spineTitleLayout" label="書脊書名排版" hint="智能分列會比較單列與雙列；西文橫排仍按字詞換行。">
        {(id) => <select id={id} name="spineTitleLayout" className="input" value={strategy} onChange={(e) => {
          const next = e.target.value as SpineTitleStrategy;
          edit('style.spineTitleLayout', (p) => {
            const splitAfter = p.style.spineTitleLayout?.splitAfter;
            p.style.spineTitleLayout = { strategy: next, ...(splitAfter ? { splitAfter } : {}) };
          });
        }}>
          <option value="single">單列（預設）</option>
          <option value="smart">智能分列</option>
          <option value="custom">自訂分列</option>
        </select>}
      </Field>
      {strategy === 'custom' && (
        <Field name="spineTitleSplit" label="自訂分列位置" hint="選擇兩列之間的斷點；書名原文不會變動。" error={!valid ? (hasBreak ? '書名含換行，請先移除換行或選擇單列。' : '請選擇目前書名的斷列位置。') : null}>
          {(id) => <select id={id} name="spineTitleSplit" className="input" value={valid ? prefix : ''} onChange={(e) => {
            const splitAfter = e.target.value;
            edit('style.spineTitleLayout.splitAfter', (p) => { p.style.spineTitleLayout = { strategy: 'custom', ...(splitAfter ? { splitAfter } : {}) }; });
          }}>
            <option value="">選擇斷列位置</option>
            {chars.slice(0, -1).map((_, i) => {
              const left = chars.slice(0, i + 1).join('');
              return <option key={i} value={left}>{left}｜{chars.slice(i + 1).join('')}</option>;
            })}
          </select>}
        </Field>
      )}
    </>
  );
}
