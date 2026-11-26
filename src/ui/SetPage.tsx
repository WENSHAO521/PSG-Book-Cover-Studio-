import { useEffect, useState } from 'react';
import { bookSetOf, cnCount, defaultBookSet, SET_SHOW, setIsbnClashes, sumPrices } from '../core/bookset';
import { colophonText } from '../core/colophon';
import { flaps } from '../core/geometry';
import { checkSet } from '../core/preflight';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { bookOf, volumeName } from '../core/project';
import { loadProject } from '../core/storage';
import type { BookSet, Project, SetShow } from '../core/types';
import { mentionsQjyw, QjywMark } from '../template/QjywMark';
import { useAutosave, useShortcuts, VolumeSwitcher } from './Editor';
import { Icon, TextInput, Wordmark } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
import { StudioSwitch } from './StudioSwitch';
import { BackThumb } from './Thumbs';

/** 「全套」頁：多卷本的全套書號與全套定價，以及各冊書號、定價一覽。 */
export function SetPage({ id }: { id: string }) {
  const project = useEditor((s) => s.project);
  const open = useEditor((s) => s.open);
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>(project?.id === id ? 'ready' : 'loading');
  useEffect(() => {
    if (useEditor.getState().project?.id === id) {
      setState('ready');
      return;
    }
    let alive = true;
    loadProject(id)
      .then((p) => {
        if (!alive) return;
        if (p) {
          open(p);
          setState('ready');
        } else setState('missing');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, open]);
  if (state === 'loading' || !project || project.id !== id) {
    if (state === 'missing' || state === 'error') {
      return (
        <div className="empty-page">
          <h1>{state === 'missing' ? '找不到這本書' : '書稿讀取失敗'}</h1>
          <p>{state === 'missing' ? '它可能已被刪除，或存在另一個瀏覽器裡。' : '書稿讀取失敗，請重新整理後再試。'}</p>
          <a className="btn btn-primary" href="#/">回到書庫</a>
        </div>
      );
    }
    return <div className="editor-skeleton" aria-busy="true" aria-label="正在開啟書稿" />;
  }
  return <SetWorkbench project={project} />;
}

function useEditSet() {
  const edit = useEditor((s) => s.edit);
  return <K extends keyof BookSet>(k: K, v: BookSet[K]) =>
    edit(`set.${k}`, (p) => {
      p.set ??= defaultBookSet();
      p.set[k] = v;
    });
}

function SetWorkbench({ project }: { project: Project }) {
  const rawVolume = useEditor((s) => s.volume);
  const volume = Math.min(rawVolume, project.volumes.length - 1);
  useAutosave(project);
  useShortcuts();
  const multi = project.volumes.length > 1;
  return (
    <div className="setpage">
      <SetTopBar project={project} />
      <main className="set-main">
        <header className="set-head">
          <h1>全套書號與定價</h1>
          <p className="note">
            多卷本除了每一冊各自的書號與定價，通常還有一個全套書號（套書 ISBN）和全套定價。這裡集中管理全套與各冊的書號、定價，並決定封底與版權頁要印哪些。
          </p>
        </header>
        {multi ? <SetEditor project={project} volume={volume} /> : <SingleVolume project={project} />}
      </main>
    </div>
  );
}

function SetTopBar({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const saveState = useEditor((s) => s.saveState);
  const saveText = { idle: '', saving: '儲存中', saved: '已儲存', error: '無法儲存，請下載專案檔備份' }[saveState];
  return (
    <header className="topbar">
      <a className="wordmark" href="#/" aria-label="回到書庫">
        <Icon name="back" />
        <Wordmark />
      </a>
      <div className="topbar-doc">
        <input className="doc-name" name="projectName" aria-label="書稿名稱" value={project.name} onChange={(e) => edit('name', (p) => { p.name = e.target.value; })} />
        <span className={`save-state${saveState === 'error' ? ' is-error' : ''}`} role="status">{saveText}</span>
      </div>
      <StudioSwitch project={project} current="set" />
      {project.volumes.length > 1 && <VolumeSwitcher project={project} />}
      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="復原" title="復原（Ctrl+Z）" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
        <button type="button" className="icon-btn" aria-label="重做" title="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
      </div>
    </header>
  );
}

function SingleVolume({ project }: { project: Project }) {
  return (
    <section className="set-empty">
      <h2>目前是單冊</h2>
      <p className="note">全套書號與全套定價用於兩冊以上的多卷本。先在封面的「分冊」分頁新增分冊，再回到這裡填寫。</p>
      <a className="btn btn-primary" href={`#/book/${encodeURIComponent(project.id)}/volumes`}>
        <Icon name="plus" /> 到「分冊」新增一冊
      </a>
    </section>
  );
}

const isbnError = (value: string) => {
  const v = validateIsbn(value);
  return v.status === 'format' ? 'ISBN-13 應為 978 或 979 開頭的 13 位數字' : v.status === 'checksum' ? `校驗位應為 ${v.expected}` : null;
};

function SetEditor({ project, volume }: { project: Project; volume: number }) {
  const set = bookSetOf(project);
  const editSet = useEditSet();
  // 有後勒口的冊次，QR Code 印在勒口上，不佔封底高度
  const hasBackFlap = project.volumes.every((v) => flaps(v.spec).back > 0);
  const script = project.style.script;
  const sum = sumPrices(project.volumes.map((v) => v.price), script, set.countNote);
  const clashes = setIsbnClashes(project);
  const setIsbn = validateIsbn(set.isbn);
  const findings = checkSet(project).filter((f) => f.severity !== 'pass');
  // 還沒有全套資料的書稿視為未啟用；改任何全套欄位時才寫入並啟用
  const enabled = !!project.set?.enabled;
  const off = !enabled;
  const count = project.volumes.length;

  return (
    <div className="set-grid">
      <div className="set-form">
        <label className="toggle set-switch">
          <input type="checkbox" name="set.enabled" checked={enabled} onChange={(e) => editSet('enabled', e.target.checked)} />
          <span>這套書有全套書號與全套定價（共 {count} 冊）</span>
        </label>
        {off && <p className="note">未啟用：封底與版權頁只印各冊自己的書號與定價。勾選上方即可啟用。</p>}

        <div className={`set-body${off ? ' is-off' : ''}`}>
          {findings.length > 0 && (
            <ul className="set-issues">
              {findings.map((f) => (
                <li key={f.id} className={`check check-${f.severity}`}>
                  <span className="check-badge">{f.severity === 'error' ? '需修正' : '提醒'}</span>
                  <div className="check-body">
                    <p className="check-title">{f.title}</p>
                    <p className="check-detail">{f.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <Group title="全套書號">
            <div className="set-isbn">
              <TextInput name="set.isbn" label="全套 ISBN" mono value={set.isbn} placeholder="978-7-…"
                error={isbnError(set.isbn) ?? (clashes.length ? `與「${volumeName(project, clashes[0]!)}」的書號相同` : null)}
                hint={setIsbn.status === 'valid' ? '校驗通過，與各冊書號都不同' : '套書另外申請的書號，與各冊書號不同'}
                onChange={(v) => editSet('isbn', v)} />
              <MiniBarcode isbn={set.isbn} />
            </div>
          </Group>

          <Group title="全套定價">
            <div className="segmented" role="radiogroup" aria-label="全套定價">
              <button type="button" role="radio" aria-checked={set.autoPrice} className="segment" onClick={() => editSet('autoPrice', true)}>各冊定價加總</button>
              <button type="button" role="radio" aria-checked={!set.autoPrice} className="segment"
                onClick={() => {
                  // 改成手動時，先帶入目前的合計，方便直接改成優惠價
                  if (!set.price.trim() && sum.text) editSet('price', sum.text);
                  editSet('autoPrice', false);
                }}>
                手動填寫
              </button>
            </div>
            {set.autoPrice ? (
              <div className="set-sum" data-field-wrap="set.price">
                <p className="set-sum-value">{sum.text || '—'}</p>
                <p className="field-hint">
                  {sum.total === null
                    ? `${sum.missing.map((i) => volumeName(project, i)).join('、')}還沒有定價，補上後自動加總。`
                    : `${project.volumes.map((v) => v.price.trim()).join(' ＋ ')}`}
                </p>
                <label className="toggle">
                  <input type="checkbox" name="set.countNote" checked={set.countNote} onChange={(e) => editSet('countNote', e.target.checked)} />
                  <span>後面加上冊數，例如「（全{cnCount(count)}{script === 'tc' ? '冊' : '册'}）」</span>
                </label>
              </div>
            ) : (
              <TextInput name="set.price" label="全套定價" value={set.price} placeholder={sum.text || (script === 'tc' ? '全套定價 368.00 元' : '全套定价 368.00 元')}
                hint={sum.total !== null ? `各冊合計 ${sum.text}。全套優惠價可以低於合計。` : '各冊定價尚未填齊，無法提供合計。'}
                onChange={(v) => editSet('price', v)} />
            )}
          </Group>

          <Group title="各冊書號與定價">
            <VolumeTable project={project} current={volume} setTotal={sum.total !== null ? sum.text : null} />
          </Group>

          <Group title="印在哪裡">
            <ShowPicker label="封底定價" name="set.backPrice" value={set.backPrice} onPick={(v) => editSet('backPrice', v)} />
            <ShowPicker label="封底條碼" name="set.backBarcode" value={set.backBarcode} onPick={(v) => editSet('backBarcode', v)} />
            <p className="note">各冊可單獨購買時，通常印本冊條碼；只成套銷售時改印全套條碼。兩者都印時，兩個條碼上下疊放、縮為 85%，並在書號前標出冊次與「全套」。</p>
            {set.backBarcode === 'both' && project.content.qr.show && !hasBackFlap && (
              <p className="note set-warn">平裝無勒口時 QR Code 也印在封底，三個碼疊在一起需要較多高度；若印前檢查顯示封底超出版面，請精簡內容提要或關閉 QR Code。</p>
            )}
            <label className="toggle toggle-field">
              <input type="checkbox" name="set.colophon" checked={set.colophon} onChange={(e) => editSet('colophon', e.target.checked)} />
              <span>版權頁與 CIP 加上全套書號與全套定價</span>
            </label>
          </Group>
        </div>
      </div>
      <SetPreview project={project} volume={volume} />
    </div>
  );
}

function ShowPicker({ label, name, value, onPick }: { label: string; name: string; value: SetShow; onPick: (v: SetShow) => void }) {
  return (
    <div className="field" data-field-wrap={name}>
      <span className="field-label" id={`${name}-label`}>{label}</span>
      <div className="segmented" role="radiogroup" aria-labelledby={`${name}-label`}>
        {SET_SHOW.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className="segment" onClick={() => onPick(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 各冊一覽：直接在表格裡改書號與定價，重複的書號會標出來。 */
function VolumeTable({ project, current, setTotal }: { project: Project; current: number; setTotal: string | null }) {
  const edit = useEditor((s) => s.edit);
  const setVolume = useEditor((s) => s.setVolume);
  const setDigits = validateIsbn(bookSetOf(project).isbn);
  const digits = project.volumes.map((v) => { const x = validateIsbn(v.isbn); return x.status === 'valid' ? x.digits : ''; });
  return (
    <div className="set-table-wrap">
      <table className="set-table">
        <thead>
          <tr>
            <th scope="col">分冊</th>
            <th scope="col">ISBN</th>
            <th scope="col">定價</th>
          </tr>
        </thead>
        <tbody>
          {project.volumes.map((v, i) => {
            const err = isbnError(v.isbn);
            const dup = digits[i] && digits.some((d, j) => j !== i && d === digits[i]);
            const clash = digits[i] && setDigits.status === 'valid' && setDigits.digits === digits[i];
            const msg = err ?? (dup ? '與其他分冊重複' : clash ? '與全套書號相同' : null);
            const name = volumeName(project, i);
            return (
              <tr key={v.id} className={i === current ? 'is-current' : undefined}>
                <th scope="row">
                  <button type="button" className="link-btn" onClick={() => setVolume(i)} aria-current={i === current ? 'true' : undefined} title="在右側預覽這一冊">
                    {name}
                  </button>
                </th>
                <td>
                  <input className="input num" name={`volumes.${i}.isbn`} aria-label={`${name} ISBN`} autoComplete="off" value={v.isbn} placeholder="978-7-…"
                    aria-invalid={msg ? true : undefined} onChange={(e) => edit(`volume.${i}.isbn`, (p) => { p.volumes[i]!.isbn = e.target.value; })} />
                  {msg && <span className="set-cell-error" role="alert">{msg}</span>}
                </td>
                <td>
                  <input className="input" name={`volumes.${i}.price`} aria-label={`${name}定價`} autoComplete="off" value={v.price}
                    placeholder={project.style.script === 'tc' ? '定價 128.00 元' : '定价 128.00 元'}
                    onChange={(e) => edit(`volume.${i}.price`, (p) => { p.volumes[i]!.price = e.target.value; })} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">合計</th>
            <td />
            <td className="set-total">{setTotal ?? '定價未填齊'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function MiniBarcode({ isbn }: { isbn: string }) {
  const v = validateIsbn(isbn);
  const modules = v.status === 'valid' ? ean13Modules(v.digits) : null;
  if (!modules) return <div className="set-barcode is-empty" aria-hidden="true"><span>條碼</span></div>;
  return (
    <div className="set-barcode">
      <svg viewBox={`0 0 ${modules.length} 62`} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={`全套條碼 EAN-13 ${v.digits}`}>
        {modules.map((m, i) => (m.bar ? <rect key={i} x={i} y={0} width={1} height={m.guard ? 62 : 55} /> : null))}
      </svg>
      <span className="num">{humanReadable(v.digits)}</span>
    </div>
  );
}

/** 右側預覽：目前分冊的封底與版權頁。 */
function SetPreview({ project, volume }: { project: Project; volume: number }) {
  const book = bookOf(project, volume);
  const text = colophonText(project, volume);
  const markOn = project.content.colophon.mark;
  const id = encodeURIComponent(project.id);
  return (
    <aside className="set-preview" aria-label="預覽">
      <h2 className="set-preview-title">{volumeName(project, volume)}的封底</h2>
      <a className="set-back" href={`#/book/${id}/back`} title="到封面編輯封底">
        <BackThumb book={book} height={420} />
      </a>
      <h2 className="set-preview-title">{volumeName(project, volume)}的版權頁</h2>
      <div className="colophon-preview" aria-label="版權頁預覽">
        <div className="colophon-cip">
          {text.cip.map((line, i) => <p key={i} className={i === 0 ? 'cip-head' : undefined}>{line}</p>)}
        </div>
        <dl className="colophon-rows">
          {text.rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{markOn && mentionsQjyw(v) && <QjywMark className="qjyw-inline" />}{v}</dd></div>
          ))}
        </dl>
      </div>
      <p className="note">
        版權頁其他欄位在封面的
        <a href={`#/book/${id}/colophon`}>「版權頁」分頁</a>
        填寫；內文排版的版權頁也會一起更新。
      </p>
    </aside>
  );
}
