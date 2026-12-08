import { useRef } from 'react';
import { bookSetOf, defaultBookSet, plainSetPrice, resolvedBarcode, resolvePricing, SET_SHOW, setIsbnClashes, volumeUsesSetIsbn } from '../core/bookset';
import { flaps } from '../core/geometry';
import { checkSet } from '../core/preflight';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { bookOf, volumeName } from '../core/project';
import type { BookSet, Project, SetDistribution, SetShow } from '../core/types';
import { ColophonCard, CurrencyInput } from './ColophonStudio';
import { ProjectHeader } from './Shell';
import { InfoNav } from './InfoNav';
import { Canvas } from './Canvas';
import { PanelResizer } from './PanelResizer';
import { Icon, TextInput } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
import { projectRoute, routeHref } from './route';
import { BackThumb } from './Thumbs';

/** 「全套」頁：多卷本的全套書號與全套定價，以及各冊書號、定價一覽。 */
function useEditSet() {
  const edit = useEditor((s) => s.edit);
  return <K extends keyof BookSet>(k: K, v: BookSet[K]) =>
    edit(`set.${k}`, (p) => {
      p.set ??= { ...defaultBookSet(), distribution: 'volume' };
      p.set[k] = v;
    });
}

export function SetWorkbench({ project }: { project: Project }) {
  const form = useRef<HTMLDivElement>(null);
  const rawVolume = useEditor((s) => s.volume);
  const volume = Math.min(rawVolume, project.volumes.length - 1);
  const multi = project.volumes.length > 1;
  const book = bookOf(project, volume);
  return (
    <div className="workbench info-bench is-set">
      <ProjectHeader project={project} title="出版資訊" />
      <InfoNav project={project} current="set" form={form} />
      <aside className="panel panel-edit" aria-label="全套書號與定價">
        <PanelResizer />
        <div className="panel-scroll" ref={form}>
          <h1 className="info-panel-title">全套書號與定價</h1>
          <p className="note">
            選擇發行模式，分別管理全套與各冊的書號、條碼及定價。切換模式會保留已填資料。
          </p>
          {multi ? <SetEditor project={project} volume={volume} /> : <SingleVolume project={project} />}
        </div>
      </aside>
      {multi ? <section className="canvas info-canvas" aria-label="預覽"><SetPreview project={project} volume={volume} /></section> : <Canvas book={book} onPick={() => undefined} />}
    </div>
  );
}

function SingleVolume({ project }: { project: Project }) {
  return (
    <section className="set-empty">
      <h2>目前是單冊</h2>
      <p className="note">全套書號與全套定價用於兩冊以上的多卷本。先在出版資訊的「分冊」分頁新增分冊，再回到這裡填寫。</p>
      <a className="btn btn-primary" href={routeHref(projectRoute(project.id, 'info', 'volumes'))}>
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
  const edit = useEditor((s) => s.edit);
  // 有後勒口的冊次，QR Code 印在勒口上，不佔封底高度
  const hasBackFlap = project.volumes.every((v) => flaps(v.spec).back > 0);
  const script = project.style.script;
  const pricing = resolvePricing(project, volume);
  const sum = pricing.sum;
  const clashes = setIsbnClashes(project);
  const setIsbn = validateIsbn(set.isbn);
  const findings = checkSet(project).filter((f) => f.severity !== 'pass');
  const count = project.volumes.length;
  const setMode = (mode: SetDistribution) => edit('set.distribution', (p) => {
    p.set ??= defaultBookSet();
    if (!p.set.distribution) p.set.barcodeManual = true;
    p.set.enabled = true;
    p.set.distribution = mode;
  });
  const barcode = resolvedBarcode(project);
  const setBarcode = (value: SetShow) => edit('set.backBarcode', (p) => {
    p.set ??= defaultBookSet();
    p.set.backBarcode = value;
    p.set.barcodeManual = true;
  });

  return (
      <div className="set-form">
        <Group title={`發行模式（共 ${count} 冊）`}>
          <div className="segmented" role="radiogroup" aria-label="發行模式">
            {([['set', '僅整套發行'], ['volume', '各冊獨立發行'], ['both', '整套及分冊均可發行']] as const).map(([mode, label]) => (
              <button key={mode} type="button" role="radio" aria-checked={pricing.mode === mode} className="segment" onClick={() => setMode(mode)}>{label}</button>
            ))}
          </div>
          {project.set && !project.set.distribution && <p className="field-hint">目前沿用舊版顯示設定；重新選擇模式後套用新的發行規則。</p>}
        </Group>

        <div className="set-body">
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
                hint={setIsbn.status === 'valid' ? '校驗通過；正式編配請核對書號紀錄。' : '套書書號與各冊書號分別管理，請填寫已編配的 ISBN。'}
                onChange={(v) => editSet('isbn', v)} />
              <MiniBarcode isbn={set.isbn} />
            </div>
          </Group>

          {pricing.requiresSet && <Group title="全套定價">
            {pricing.mode === 'both' && (
            <div className="segmented" role="radiogroup" aria-label="全套定價">
              <button type="button" role="radio" aria-checked={set.autoPrice} className="segment" onClick={() => editSet('autoPrice', true)}>各冊定價加總</button>
              <button type="button" role="radio" aria-checked={!set.autoPrice} className="segment"
                onClick={() => editSet('autoPrice', false)}>
                手動填寫
              </button>
            </div>
            )}
            {pricing.autoSet ? (
              <div className="set-sum" data-field-wrap="set.price">
                <p className="set-sum-value">{pricing.set || '—'}</p>
                <p className="field-hint">
                  {sum.mixed ? '各冊幣別不一致，請統一幣別或手動填寫全套定價。' : sum.total === null
                    ? `${sum.missing.map((i) => volumeName(project, i)).join('、')}還沒有定價，補上後自動加總。`
                    : '已按各冊定價加總。'}
                </p>
              </div>
            ) : (
              <><TextInput name="set.price" label="全套定價" value={set.price} placeholder={sum.text || (script === 'tc' ? '全套定價 368.00 元' : '全套定价 368.00 元')}
                hint="輸出時自動標示全套及總冊數；不會分攤到各冊。"
                onChange={(v) => editSet('price', v)} />
                <CurrencyInput name="set.currency" price={set.price} value={set.currency} onChange={(v) => editSet('currency', v)} />
              </>
            )}
          </Group>}

          <Group title="各冊書號與定價">
            {!pricing.requiresVolume && <p className="note">僅整套發行，無須填寫各冊定價；已填的分冊價格會保留。</p>}
            <VolumeTable project={project} current={volume} showPrices={pricing.requiresVolume} showTotal={pricing.mode === 'both'} setTotal={sum.total !== null ? plainSetPrice(sum.text) : null} />
          </Group>

          {pricing.requiresSet && <Group title="封底條碼">
            <ShowPicker label="封底條碼" name="set.backBarcode" value={barcode} onPick={setBarcode} />
            <p className="note">各冊可單獨購買時，通常印本冊條碼；只成套銷售時改印全套條碼。兩者都印時，兩個條碼上下疊放、縮為 85%，並在書號前標出冊次與「全套」。</p>
            {barcode === 'both' && project.content.qr.show && !hasBackFlap && (
              <p className="note set-warn">平裝無勒口時 QR Code 也印在封底，三個碼疊在一起需要較多高度；若印前檢查顯示封底超出版面，請精簡內容提要或關閉 QR Code。</p>
            )}
          </Group>}
        </div>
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
function VolumeTable({ project, current, showPrices, showTotal, setTotal }: { project: Project; current: number; showPrices: boolean; showTotal: boolean; setTotal: string | null }) {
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
            {showPrices && <th scope="col">定價</th>}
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
                  <input className="input num" name={`volumes.${i}.isbn`} aria-label={`${name} ISBN`} autoComplete="off" value={v.isbn} placeholder={volumeUsesSetIsbn(project, i) ? '選填（沿用全套）' : '978-7-…'}
                    aria-invalid={msg ? true : undefined} onChange={(e) => edit(`volume.${i}.isbn`, (p) => { p.volumes[i]!.isbn = e.target.value; })} />
                  {msg && <span className="set-cell-error" role="alert">{msg}</span>}
                </td>
                {showPrices && <td>
                  <input className="input" name={`volumes.${i}.price`} aria-label={`${name}定價`} autoComplete="off" value={v.price}
                    placeholder={project.style.script === 'tc' ? '定價 128.00 元' : '定价 128.00 元'}
                    onChange={(e) => edit(`volume.${i}.price`, (p) => { p.volumes[i]!.price = e.target.value; })} />
                </td>}
              </tr>
            );
          })}
        </tbody>
        {showTotal && <tfoot>
          <tr>
            <th scope="row">各冊合計</th>
            <td />
            <td className="set-total">{setTotal ?? '定價未填齊'}</td>
          </tr>
        </tfoot>}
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
  const id = project.id;
  return (
    <aside className="set-preview" aria-label="預覽">
      <h2 className="set-preview-title">{volumeName(project, volume)}的封底</h2>
      <a className="set-back" href={routeHref(projectRoute(id, 'cover', 'back'))} title="到封面編輯封底">
        <BackThumb book={book} height={420} />
      </a>
      <h2 className="set-preview-title">{volumeName(project, volume)}的版權頁</h2>
      <ColophonCard project={project} volume={volume} />
      <p className="note">
        版權頁其他欄位在
        <a href={routeHref(projectRoute(id, 'info', 'colophon'))}>「版權頁」頁面</a>
        填寫；封面與內文排版用的是同一張版權頁。
      </p>
    </aside>
  );
}
