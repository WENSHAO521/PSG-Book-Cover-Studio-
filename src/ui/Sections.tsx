import { useEffect, useState } from 'react';
import { autoSpineValue, flaps, geometry, SPINE_RANGE, suggestedSpine } from '../core/geometry';
import { CUSTOM_PAPER, outdatedPaper, PAPER_GROUPS, paperById, paperDetail, paperOf } from '../core/papers';
import { remapChapterVolumes } from '../core/interior';
import { applySeries, seriesSeed } from '../core/series';
import { deleteSeries, listSeries, saveSeries, type SeriesPreset } from '../core/storage';
import { isbnDigits, isbnUses, validateIsbn, type IsbnProduct } from '../core/isbn';
import { matchTrim, QUICK_TRIMS, TRIM_GROUPS, trimById } from '../core/trimSizes';
import { defaultBookSet, resolvePricing, setIsbnCovers, volumeUsesSetIsbn } from '../core/bookset';
import { bookLang, bookOf, createVolume, creditLang, fullTitle, uid, volumeName, WATERMARKS, WM_POSITIONS, WM_SIZE, WM_STRENGTH } from '../core/project';
import type { Book, Content, Palette, Project, Spec, VolumeMarkId, WatermarkSettings } from '../core/types';
import { VOLUME_MARKS } from '../template/templates';
import { coverTemplateDef, coverTemplateLabel, isEngineTemplate } from '../template/coverTemplates';
import { CoverMasterPicker } from './CoverStyleCenter';
import { CoverProEditor } from './CoverProEditor';
import { parseBookShadow, type BookShadowSettings } from '../cover/engine/coverType';
import { CoverTypePanel } from './CoverTypePanel';
import { SpineTitleOptions } from './SpineTitleOptions';
import { SpineCreditOptions } from './SpineCreditOptions';
import { HardcoverGroup } from './HardcoverGroup';
import { FinishGroup } from './FinishGroup';
import { interiorPairings } from '../template/coverPairing';
import { ColophonSummary, CurrencyInput } from './ColophonStudio';
import { ContributorsPanel } from './ContributorsPanel';
import { creditLines } from '../core/contributors';
import { CoverArtGroups, QrGroup, SpineArtGroup } from './SectionsExtra';
import { VolumeMarkPicker } from './Thumbs';
import { ColorInput, Field, Icon, ListInput, move, NumberInput, RangeInput, RowActions, SortableRows, TextArea, TextInput } from './fields';
import { projectRoute, routeHref, type SectionId } from './route';
import { useEditor } from './store';

export const SECTION_LABEL: Record<SectionId, string> = {
  cover: '封面',
  spine: '書脊',
  back: '封底',
  flaps: '勒口',
  volumes: '分冊',
  spec: '開本',
  style: '樣式',
  colophon: '版權頁',
  book: '書目',
};

/** 畫布上被點選的元素屬於哪一個編輯分頁。 */
export function sectionOf(field: string, hasBackFlap = false): SectionId {
  if (field.startsWith('panel:')) {
    const k = field.slice(6);
    return k === 'front' ? 'cover' : k === 'spine' ? 'spine' : k === 'back' ? 'back' : 'flaps';
  }
  if (['spineTitle'].includes(field)) return 'spine';
  // 書名與作者只在「書目」編輯
  if (['titleLine1', 'titleConnector', 'titleLine2', 'pinyin', 'subtitle', 'authors', 'byline2', 'title'].includes(field)) return 'book';
  if (['headings.abstract', 'abstract', 'keywords', 'meta', 'price', 'isbn', 'currency', 'pdfIsbn', 'epubIsbn', 'pdfPrice', 'epubPrice', 'pdfCurrency', 'epubCurrency', 'volumes.pdfIsbn', 'volumes.epubIsbn'].includes(field) || /^volumes\.\d+\.(pdfIsbn|epubIsbn|pdfPrice|epubPrice|pdfCurrency|epubCurrency)$/.test(field)) return 'book';
  if (field.startsWith('headings.') || ['publisherIntro', 'publisherUrl', 'publisher', 'intro', 'values', 'readers'].includes(field)) return 'flaps';
  if (field === 'volumeLabel' || field.startsWith('volumes') || field.startsWith('spineArt') || field === 'bookshelf') return 'volumes';
  if (field.startsWith('colophon')) return 'colophon';
  // 有後勒口時 QR Code 印在出版機構下方，設定也放在「勒口」分頁
  if (field === 'qr' || field.startsWith('qr.')) return hasBackFlap ? 'flaps' : 'back';
  if (field.startsWith('art.') || field === 'style.finishes') return 'style';
  if (['trimWidth', 'trimHeight', 'spine', 'frontFlap', 'backFlap', 'bleed', 'binding', 'bindingSide', 'pages', 'paper', 'paperThickness', 'bindingAllowance', 'autoSpine'].includes(field)) return 'spec';
  if (['palette', 'watermarkStyle', 'template', 'logoTone', 'script', 'qjywMark'].includes(field) || field.startsWith('wm.') || field.startsWith('shadow.')) return 'style';
  return 'cover';
}

function useContent() {
  const edit = useEditor((s) => s.edit);
  return <K extends keyof Content>(key: K, value: Content[K], reorder = false) => edit(`content.${key}${reorder ? '.reorder' : ''}`, (p) => { p.content[key] = value; }, { coalesce: !reorder });
}

/** 修改目前分冊的資料（書號、定價、開本、名稱）。 */
function useVolumeEdit(index: number) {
  const edit = useEditor((s) => s.edit);
  return (key: string, recipe: (v: Project['volumes'][number], p: Project) => void) =>
    edit(`volume.${index}.${key}`, (p) => { const v = p.volumes[index]; if (v) recipe(v, p); });
}

export function SectionPanel({ project, book, section }: { project: Project; book: Book; section: SectionId }) {
  switch (section) {
    case 'cover': return <CoverSection c={project.content} book={book} projectId={project.id} />;
    case 'spine': return <SpineSection project={project} book={book} />;
    case 'back': return <BackSection project={project} book={book} />;
    case 'flaps': return <FlapsSection project={project} book={book} />;
    case 'volumes': return <VolumesSection project={project} book={book} />;
    case 'spec': return <SpecSection project={project} book={book} />;
    case 'style': return <StyleSection project={project} book={book} />;
    case 'colophon': return <ColophonSummary project={project} volume={book.volumeIndex} />;
    case 'book': return <BiblioSection project={project} book={book} />;
  }
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="group">
      <legend className="group-title">{title}</legend>
      {children}
    </fieldset>
  );
}

function WatermarkToggle({ on }: { on: boolean }) {
  const edit = useEditor((s) => s.edit);
  return (
    <label className="toggle toggle-field">
      <input type="checkbox" name="wm.show" checked={on} onChange={(e) => edit('style.wm.show', (p) => { p.style.wm.show = e.target.checked; })} />
      <span>在封面顯示書法水印</span>
    </label>
  );
}

function BookTitleGroup({ c }: { c: Content }) {
  const set = useContent();
  return (
    <Group title="書名">
      <div className="field-trio">
        <TextInput name="titleLine1" label="第一行" value={c.titleLine1} onChange={(v) => set('titleLine1', v)} />
        <TextInput name="titleConnector" label="圈圍字" value={c.titleConnector} onChange={(v) => set('titleConnector', v.slice(0, 2))} hint="留空不顯示" />
        <TextInput name="titleLine2" label="第二行" value={c.titleLine2} onChange={(v) => set('titleLine2', v)} />
      </div>
      <TextArea name="subtitle" label="副書名" value={c.subtitle} rows={2} onChange={(v) => set('subtitle', v)} />
      <TextArea name="pinyin" label="拼音" value={c.pinyin} rows={2} onChange={(v) => set('pinyin', v)} hint="換行即在封面換行" />
      <div className="field-stack">
        <TextInput name="seriesName" label="叢書" value={c.seriesName ?? ''} onChange={(v) => set('seriesName', v)} hint="選填；印在 B 系列封面色塊、扉頁與版權頁編目" />
        <TextInput name="seriesNo" label="本冊編號" value={c.seriesNo ?? ''} onChange={(v) => set('seriesNo', v)} hint="例如：3" />
      </div>
    </Group>
  );
}

/** 書名、作者只在出版資訊的「書目」編輯（封面、書脊、扉頁、版權頁都讀那一份）；這裡只列出來，附上編輯入口。 */
function TitleSummary({ c, book, projectId }: { c: Content; book: Book; projectId: string }) {
  const title = [c.titleLine1, c.titleConnector, c.titleLine2].filter(Boolean).join(' ');
  const lines = creditLines(c.contributors, { placement: 'cover', lang: creditLang(c, bookLang(book), 'cover'), volumeId: book.volumeId, settings: c.credits });
  return (
    <Group title="書名與作者">
      <dl className="readout title-summary">
        <dt>書名</dt><dd>{title || <span className="muted">未填</span>}</dd>
        {c.subtitle && <><dt>副書名</dt><dd>{c.subtitle}</dd></>}
        <dt>作者</dt><dd>{lines.length ? lines.map((l, i) => <div key={i} dir={l.dir}>{l.text}</div>) : <span className="muted">未填</span>}</dd>
      </dl>
      <a className="btn btn-outline btn-sm" href={routeHref(projectRoute(projectId, 'info', 'book'))}>在「書目」編輯書名、拼音與作者</a>
      <p className="field-hint">點封面上的書名或作者也會直接跳到「書目」。</p>
    </Group>
  );
}

function CoverSection({ c, book, projectId }: { c: Content; book: Book; projectId: string }) {
  const set = useContent();
  return (
    <>
      <TitleSummary c={c} book={book} projectId={projectId} />
      <Group title="水印">
        <WatermarkToggle on={book.style.wm.show} />
        {book.style.wm.show && (
          <TextInput name="watermark" label="水印文字" value={c.watermark} onChange={(v) => set('watermark', v)} hint="字體、位置、濃淡與大小在「樣式」分頁調整" />
        )}
      </Group>
    </>
  );
}

function SpineSection({ project, book }: { project: Project; book: Book }) {
  const set = useContent();
  const c = project.content;
  return (
    <>
    <Group title="書脊文字">
      <TextInput name="spineTitle" label="書脊書名" value={c.spineTitle} placeholder={fullTitle(c)} onChange={(v) => set('spineTitle', v)} hint="留空則使用完整書名" />
      <SpineTitleOptions project={project} />
      <p className="note">出版社標誌與社名固定在書脊下方。</p>
    </Group>
    <Group title="書脊署名">
      <SpineCreditOptions project={project} book={book} />
    </Group>
    </>
  );
}

function BackSection({ project, book }: { project: Project; book: Book }) {
  const c = project.content;
  return (
    <>
      <Group title="內容提要與書號">
        <dl className="readout title-summary">
          <dt>內容提要</dt><dd>{c.abstract.length ? `${c.abstract.length} 段，${c.abstract.join('').length} 字` : <span className="muted">未填</span>}</dd>
          <dt>ISBN</dt><dd className="num">{book.isbn || <span className="muted">{volumeUsesSetIsbn(project, book.volumeIndex) ? '沿用全套書號' : '未填'}</span>}</dd>
          <dt>定價</dt><dd>{[book.price, book.set?.price].filter(Boolean).join('；') || <span className="muted">未填</span>}</dd>
        </dl>
        <a className="btn btn-outline btn-sm" href={routeHref(projectRoute(project.id, 'info', 'book'))}>在「書目」編輯內容簡介、書號與定價</a>
        <p className="field-hint">點封底上的文字也會直接跳到「書目」。</p>
      </Group>
      {flaps(book.spec).back > 0 ? (
        <p className="note">QR Code 印在後勒口「{c.headings.publisher}」下方，在「勒口」分頁設定。</p>
      ) : (
        <QrGroup qr={c.qr} onFlap={false} />
      )}
    </>
  );
}

/** 本冊書號與定價：三種出版產品在同一處管理，紙本套書規則不變。 */
export function IsbnGroup({ project, book }: { project: Project; book: Book }) {
  const editVol = useVolumeEdit(book.volumeIndex);
  const current = project.volumes[book.volumeIndex]!;
  const isbn = validateIsbn(current.isbn);
  const multi = project.volumes.length > 1;
  const vol = multi ? `（${volumeName(project, book.volumeIndex)}）` : '';
  const covered = setIsbnCovers(project);
  const fieldError = (value: string, product: IsbnProduct): string | null => {
    const parsed = validateIsbn(value);
    if (parsed.status === 'format') return 'ISBN-13 應為 978 或 979 開頭的 13 位數字';
    if (parsed.status === 'checksum') return `校驗位應為 ${parsed.expected}`;
    if (parsed.status === 'valid' && (isbnUses(project).some(u => u.digits === parsed.digits &&
      !(u.product === product && u.volumeIndex === book.volumeIndex)) ||
      isbnDigits(project.set?.isbn ?? '') === parsed.digits)) return '與其他出版形式或分冊的 ISBN 重複，須獨立編配。';
    return null;
  };
  return (
    <Group title={`書號與定價${vol}`}>
      <div className="publication-product">
        <h3 className="publication-product-title">印刷版</h3>
        <TextInput name="isbn" label={covered ? '印刷版 ISBN（選填）' : '印刷版 ISBN'} mono value={current.isbn} error={fieldError(current.isbn,'print')} onChange={(v) => editVol('isbn', (x) => { x.isbn = v; })}
          placeholder={covered ? `沿用全套 ${project.set!.isbn.trim()}` : undefined}
          hint={isbn.status === 'valid' ? '校驗通過，可產生 EAN-13 條碼。正式編配請核對書號紀錄。'
            : covered ? '已設定全套書號，本冊可不另申請書號；分冊單獨發售時再填。'
            : multi ? '切換分冊後分別填寫。' : '可含連字號'} />
        {resolvePricing(project, book.volumeIndex).requiresVolume && <div className="field-pair publication-price-pair">
          <TextInput name="price" label="印刷版定價" value={current.price} onChange={(v) => editVol('price', (x) => { x.price = v; })} placeholder="HKD 128.00" />
          <CurrencyInput key={current.id+'print'} name="currency" label="印刷版幣別" price={current.price} value={current.currency}
            onChange={(v) => editVol('currency', (x) => { x.currency = v; })} />
        </div>}
        {multi && <p className="field-hint">全套書號與紙本定價在<a href={routeHref(projectRoute(project.id,'info','set'))}>全套書號與定價</a>填寫。</p>}
      </div>
      {(['pdf','epub'] as const).map(format=>{
        const isbnKey=format==='pdf'?'pdfIsbn':'epubIsbn';
        const priceKey=format==='pdf'?'pdfPrice':'epubPrice';
        const currencyKey=format==='pdf'?'pdfCurrency':'epubCurrency';
        const label=format.toUpperCase()+' 電子版';
        return <div className="publication-product" key={current.id+format}>
          <h3 className="publication-product-title">{label}</h3>
          <TextInput name={isbnKey} label={label+' ISBN'} mono value={current[isbnKey] ?? ''}
            error={fieldError(current[isbnKey] ?? '',format)} onChange={value => editVol(isbnKey,x=>{x[isbnKey]=value||undefined;})}
            hint="選填；留空不顯示書號，不沿用其他出版形式的 ISBN。" />
          <div className="field-pair publication-price-pair">
            <TextInput name={priceKey} label={label+'定價'} value={current[priceKey] ?? ''} placeholder="HKD 88.00"
              hint="選填；留空不顯示定價。" onChange={value=>editVol(priceKey,x=>{x[priceKey]=value||undefined;})}/>
            <CurrencyInput name={currencyKey} label={label+'幣別'} price={current[priceKey] ?? ''} value={current[currencyKey]}
              onChange={value=>editVol(currencyKey,x=>{x[currencyKey]=value;})}/>
          </div>
        </div>;
      })}
      <p className="field-hint">各格式獨立定價及編配 ISBN；切換分冊後分別填寫。填寫書號後請至<a href={routeHref(projectRoute(project.id,'info','colophon'))}>版權頁的 ISBN 編配與正式獲配</a>核對獲配紀錄。</p>
    </Group>
  );
}

/**
 * 出版資訊的「書目」：書名、作者、本冊書號與定價、出版資訊。
 * 封面、書脊、封底、勒口、扉頁與版權頁都讀這一份資料；封面設計裡的同名欄位是同一份資料的快捷入口。
 */
function BiblioSection({ project, book }: { project: Project; book: Book }) {
  const c = project.content;
  const set = useContent();
  const edit = useEditor((s) => s.edit);
  const col = c.colophon;
  const setCol = (key: 'place' | 'date' | 'clc', value: string) => edit(`content.colophon.${key}`, (p) => { p.content.colophon[key] = value; });
  return (
    <>
      <p className="info-lede">一處填寫，封面、書脊、扉頁、版權頁、PDF 與 EPUB 同步讀取</p>
      <BookTitleGroup c={c} />
      <Group title="作者與貢獻者">
        <ContributorsPanel project={project} />
      </Group>
      <Group title="出版者">
        <div className="field-trio">
          <TextInput name="publisher" label="出版者" value={c.publisherZh} onChange={(v) => set('publisherZh', v)} />
          <TextInput name="colophon.place" label="出版地" value={col.place} onChange={(v) => setCol('place', v)} />
          <TextInput name="colophon.date" label="出版年月" value={col.date} onChange={(v) => setCol('date', v)} placeholder="2027.1" />
        </div>
        <ListInput name="meta" label="封底出版資訊" items={c.meta} single addLabel="新增一行" onChange={(v) => set('meta', v)} onReorder={(v) => set('meta', v, true)} hint="出版發行、裝幀設計、上架建議等" />
      </Group>
      <IsbnGroup project={project} book={book} />
      <Group title="分類與主題">
        <TextInput name="colophon.clc" label="中圖分類號" mono value={col.clc} onChange={(v) => setCol('clc', v)} />
        <ListInput name="colophon.subjects" label="主題詞" items={col.subjects} single addLabel="新增主題詞" onChange={(v) => set('colophon', { ...c.colophon, subjects: v })} onReorder={(v) => set('colophon', { ...c.colophon, subjects: v }, true)} hint="例如「发展战略—研究—中国」，印在版權頁 CIP 區（編目模式為出版者編目時）" />
      </Group>
      <Group title="內容簡介">
        <Heading k="abstract" c={c} />
        <ListInput name="abstract" label="段落" items={c.abstract} rows={5} addLabel="新增段落" onChange={(v) => set('abstract', v)} onReorder={(v) => set('abstract', v, true)} hint="印在封底" />
        <ListInput name="keywords" label="關鍵詞" items={c.keywords} single addLabel="新增關鍵詞" onChange={(v) => set('keywords', v)} onReorder={(v) => set('keywords', v, true)} />
      </Group>
    </>
  );
}

function Heading({ k, c }: { k: keyof Content['headings']; c: Content }) {
  const edit = useEditor((s) => s.edit);
  return (
    <TextInput name={`headings.${k}`} label="欄目標題" value={c.headings[k]} onChange={(v) => edit(`content.headings.${k}`, (p) => { p.content.headings[k] = v; })} />
  );
}

function FlapsSection({ project, book }: { project: Project; book: Book }) {
  const c = project.content;
  const set = useContent();
  const edit = useEditor((s) => s.edit);
  const select = useEditor((s) => s.select);
  if (book.spec.binding === 'paperback') {
    return <p className="note">目前為無勒口平裝。到出版資訊的「開本與裝幀」把裝幀改為帶勒口，即可編輯勒口內容。</p>;
  }
  const setValues = (values: Content['values'], reorder = false) => edit(reorder ? 'content.values.reorder' : 'content.values', (p) => { p.content.values = values; }, { coalesce: !reorder });
  return (
    <>
      <Group title="前勒口">
        <Heading k="intro" c={c} />
        <ListInput name="intro" label="著作簡介" items={c.intro} rows={4} addLabel="新增段落" onChange={(v) => set('intro', v)} onReorder={(v) => set('intro', v, true)} />
        <Heading k="values" c={c} />
        <Field name="values" label="研究價值" hint="小標題加粗，接續說明文字">
          {(id) => (
            <SortableRows id={id} label="研究價值" items={c.values} itemKey={(v) => v.id} itemLabel={(i) => `價值 ${i + 1}`}
              onMove={(from, to) => setValues(move(c.values, from, to), true)}
              onRemove={(i) => setValues(c.values.filter((_, j) => i !== j))}
              renderItem={(v, i) => (
                  <div className="stack">
                    <input className="input" name={`value-title-${i}`} aria-label={`價值 ${i + 1} 小標題`} placeholder="小標題" value={v.title} onFocus={() => select('values')}
                      onChange={(e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, title: e.target.value } : x)))} />
                    <textarea className="input" name={`value-text-${i}`} aria-label={`價值 ${i + 1} 說明`} rows={2} value={v.text} onFocus={() => select('values')}
                      onChange={(e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, text: e.target.value } : x)))} />
                  </div>
              )}>
              <button type="button" className="btn btn-quiet" onClick={() => setValues([...c.values, { id: uid(), title: '', text: '' }])}>
                <Icon name="plus" /> 新增一項
              </button>
            </SortableRows>
          )}
        </Field>
        <Heading k="readers" c={c} />
        <TextArea name="readers" label="讀者對象" value={c.readers} onChange={(v) => set('readers', v)} />
      </Group>
      <Group title="後勒口">
        <Heading k="authors" c={c} />
        <p className="note">作者簡介在「封面」分頁的作者欄編輯。</p>
        <Heading k="publisher" c={c} />
        <TextArea name="publisherIntro" label="出版機構簡介" rows={5} value={c.publisherIntro} onChange={(v) => set('publisherIntro', v)} />
        <TextInput name="publisherUrl" label="網址" value={c.publisherUrl} onChange={(v) => set('publisherUrl', v)} />
      </Group>
      {flaps(book.spec).back > 0 && <QrGroup qr={c.qr} onFlap />}
      <Group title="出版社標誌">
        <TextInput name="publisher" label="中文社名" value={c.publisherZh} onChange={(v) => set('publisherZh', v)} hint="字距自動撐滿標誌寬度" />
        <TextInput name="publisherEn" label="英文社名" value={c.publisherEn} onChange={(v) => set('publisherEn', v)} />
      </Group>
    </>
  );
}

/** 常用開本：一鍵帶入寬高（勒口、出血不變），之後只需核對書脊。 */
export function TrimPresets({ W, H, presetId, onPick }: { W: number; H: number; presetId?: string; onPick: (W: number, H: number, id: string) => void }) {
  const cur = matchTrim(W, H, presetId);
  const pick = (id: string) => {
    const t = trimById(id);
    if (t) onPick(t.W, t.H, t.id);
  };
  return (
    <>
      <Field name="trimPreset" label="常用開本" hint={cur ? `目前：${cur.label} ${cur.W}×${cur.H} mm${cur.note ? '（' + cur.note + '）' : ''}` : '目前為自訂尺寸'}>
        {(id) => (
          <div className="segmented segmented-wrap trim-quick" id={id} role="radiogroup" aria-label="常用開本">
            {QUICK_TRIMS.map((q) => {
              const t = trimById(q)!;
              return (
                <button key={q} type="button" role="radio" aria-checked={cur?.id === t.id} className="segment" onClick={() => pick(q)} title={`${t.label} · ${t.W}×${t.H} mm`}>
                  {q.startsWith('psg-') ? q.toUpperCase() : t.label}
                </button>
              );
            })}
          </div>
        )}
      </Field>
      <Field name="trimAll" label="全球常用尺寸">
        {(id) => (
          <select id={id} name="trimAll" className="input" value={cur?.id ?? ''} onChange={(e) => pick(e.target.value)}>
            <option value="" disabled hidden={Boolean(cur)}>自訂尺寸</option>
            {TRIM_GROUPS.map((g) => (
              <optgroup key={g.id} label={g.label}>
                {g.sizes.map((t) => <option key={t.id} value={t.id}>{`${t.label}\u3000${t.W}×${t.H} mm${t.note ? '\u3000' + t.note : ''}`}</option>)}
              </optgroup>
            ))}
          </select>
        )}
      </Field>
    </>
  );
}

function SpecSection({ project, book }: { project: Project; book: Book }) {
  // 編輯的是書芯開本；精裝時封面排版另用書殼尺寸
  const spec = book.block;
  const editVol = useVolumeEdit(book.volumeIndex);
  const edit = useEditor((s) => s.edit);
  // 自動書脊打開時，頁數、紙厚或預留一改就重算書脊
  const setSpec = <K extends keyof Spec>(k: K, v: Spec[K]) => editVol(`spec.${k}`, (x) => {
    x.spec[k] = v;
    if (x.spec.autoSpine && k !== 'spine') {
      const auto = autoSpineValue(x.spec);
      if (auto !== null) x.spec.spine = auto;
    }
  });
  const paper = paperOf(spec);
  // 書稿存的是紙種更正前的舊紙厚：提示，按了才改，不自動動書脊
  const stale = outdatedPaper(spec);
  // 選紙：同時記下紙種與紙厚，自動書脊時跟著重算
  const pickPaper = (pid: string) => {
    const pp = paperById(pid);
    if (!pp) return;
    editVol('spec.paper', (x) => {
      x.spec.paper = pp.id;
      x.spec.paperThickness = pp.thickness;
      if (x.spec.autoSpine) { const auto = autoSpineValue(x.spec); if (auto !== null) x.spec.spine = auto; }
    });
  };
  const g = geometry(book.spec, 'print');
  const suggested = suggestedSpine(spec);
  const suggestedOk = suggested !== null && suggested >= SPINE_RANGE.min && suggested <= SPINE_RANGE.max;
  const multi = project.volumes.length > 1;
  const shared = (x: Spec) => JSON.stringify({ ...x, spine: 0, pages: 0 });
  // 翻頁方向是整套書的事，一次改全部分冊；左翻不寫入檔案（舊書稿沒有這一項就是左翻）
  const right = spec.bindingSide === 'right';
  const setSide = (side: 'left' | 'right') => edit('spec.bindingSide', (p) => {
    p.volumes.forEach((v) => {
      if (side === 'right') v.spec.bindingSide = 'right';
      else delete v.spec.bindingSide;
    });
  });
  const verticalBody = project.interior?.layout.direction === 'vertical';
  const same = project.volumes.every((v) => shared(v.spec) === shared(spec));
  return (
    <>
      {multi && (
        <div className="callout">
          <p>正在編輯<b>{volumeName(project, book.volumeIndex)}</b>的開本。各冊的書脊厚度通常不同，其他尺寸多半一致。</p>
          <button type="button" className="btn btn-outline btn-sm" disabled={same}
            onClick={() => edit('spec.all', (p) => { p.volumes.forEach((v) => { v.spec = { ...spec, spine: v.spec.spine, pages: v.spec.pages }; }); })}>
            {same ? '各冊尺寸一致（書脊可各自不同）' : '尺寸套用到全部分冊（保留各冊書脊與頁數）'}
          </button>
        </div>
      )}
      <Group title="成品尺寸">
        <TrimPresets W={spec.trimWidth} H={spec.trimHeight} presetId={spec.trimPresetId}
          onPick={(W, H, id) => editVol('spec.trim', (x) => {
            x.spec.trimWidth = W;
            x.spec.trimHeight = H;
            x.spec.trimPresetId = id;
          })} />
        <div className="field-pair">
          <NumberInput name="trimWidth" label="寬" value={spec.trimWidth} min={80} max={400} onChange={(v) => setSpec('trimWidth', v)} />
          <NumberInput name="trimHeight" label="高" value={spec.trimHeight} min={100} max={500} onChange={(v) => setSpec('trimHeight', v)} />
        </div>
        <Field name="binding" label="裝幀">
          {(id) => (
            <div className="segmented" id={id} role="radiogroup" aria-label="裝幀">
              {(['flapped', 'paperback'] as const).map((b) => (
                <button key={b} type="button" role="radio" aria-checked={spec.binding === b} className="segment" onClick={() => setSpec('binding', b)}>
                  {b === 'flapped' ? '帶勒口' : '無勒口平裝'}
                </button>
              ))}
            </div>
          )}
        </Field>
        <Field name="bindingSide" label="翻頁方向"
          hint={right ? '書脊在封面右側，展開面由左到右是前勒口、封面、書脊、封底、後勒口；各款封面版面照原樣，只換位置。'
            : verticalBody ? '正文是直排，一般做成右翻書（書脊在封面右側）。' : undefined}>
          {(id) => (
            <div className="segmented" id={id} role="radiogroup" aria-label="翻頁方向">
              {(['left', 'right'] as const).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={(s === 'right') === right} className="segment" onClick={() => setSide(s)}>
                  {s === 'left' ? '左翻' : '右翻'}
                </button>
              ))}
            </div>
          )}
        </Field>
        {spec.binding === 'flapped' && (
          <div className="field-pair">
            <NumberInput name="backFlap" label="後勒口" value={spec.backFlap} min={30} max={200} onChange={(v) => setSpec('backFlap', v)} />
            <NumberInput name="frontFlap" label="前勒口" value={spec.frontFlap} min={30} max={200} onChange={(v) => setSpec('frontFlap', v)} />
          </div>
        )}
        <div className="field-pair">
          <NumberInput name="spine" label="書脊" value={spec.spine} min={SPINE_RANGE.min} max={SPINE_RANGE.max}
            hint={spec.autoSpine ? '依頁數自動計算；手動修改會關閉自動' : undefined}
            onChange={(v) => editVol('spec.spine', (x) => { x.spec.spine = v; x.spec.autoSpine = false; })} />
          <NumberInput name="bleed" label="出血" value={spec.bleed} min={0} max={15} onChange={(v) => setSpec('bleed', v)} hint="一般 3 mm" />
        </div>
        <dl className="readout">
          <dt>展開淨尺寸</dt>
          <dd className="num">{g.trim.width} × {g.trim.height} mm</dd>
          <dt>含出血</dt>
          <dd className="num">{g.bleedBox.width} × {g.bleedBox.height} mm</dd>
        </dl>
      </Group>
      <HardcoverGroup spec={spec} onChange={(hc) => editVol('spec.hardcover', (x) => { x.spec.hardcover = hc; })} />
      <Group title="書脊厚度試算">
        <label className="toggle toggle-field">
          <input type="checkbox" name="autoSpine" checked={spec.autoSpine}
            onChange={(e) => setSpec('autoSpine', e.target.checked)} />
          <span>依頁數與紙張自動計算書脊</span>
        </label>
        <label className="toggle toggle-field">
          <input type="checkbox" name="pagesSync" checked={!spec.pagesManual}
            onChange={(e) => editVol('spec.pagesManual', (x) => { if (e.target.checked) delete x.spec.pagesManual; else x.spec.pagesManual = true; })} />
          <span>頁數跟著正文排版自動更新</span>
        </label>
        <div className="field-pair">
          <NumberInput name="pages" label="頁數" value={spec.pages} min={0} max={5000} step={2} unit="頁"
            onChange={(v) => editVol('spec.pages', (x) => { x.spec.pages = v; x.spec.pagesManual = true; if (x.spec.autoSpine) { const w = autoSpineValue(x.spec); if (w !== null) x.spec.spine = w; } })}
            hint={spec.pagesManual ? '手動填寫，不跟正文排版同步' : '排版後自動寫入'} />
          <NumberInput name="bindingAllowance" label="裝訂預留" value={spec.bindingAllowance} min={0} max={20} step={0.5} onChange={(v) => setSpec('bindingAllowance', v)} hint="膠裝約 1 mm，鎖線膠裝約 2 mm" />
        </div>
        <Field name="paper" label="內文紙張" hint={paper ? paperDetail(paper) : '自訂紙厚：填入紙廠或印廠提供的每張厚度'}>
          {(id) => (
            <select id={id} name="paper" className="input" value={paper?.id ?? 'custom'} onChange={(e) => pickPaper(e.target.value)}>
              {PAPER_GROUPS.map((grp) => (
                <optgroup key={grp.id} label={grp.label}>
                  {grp.papers.map((pp) => <option key={pp.id} value={pp.id}>{`${pp.label}\u3000${pp.thickness} mm`}</option>)}
                </optgroup>
              ))}
              <option value="custom" disabled={Boolean(paper)}>自訂紙厚</option>
            </select>
          )}
        </Field>
        {stale && (
          <div className="callout" data-testid="paper-outdated">
            <p>「{stale.paper.label}」的每張厚度已依紙廠資料更正為 <b className="num">{stale.current} mm</b>，這本書還是舊數據 <span className="num">{stale.old} mm</span>
              {spec.pages > 0 && <>；{spec.pages} 頁的書脊試算由 <span className="num">{suggestedSpine(spec)} mm</span> 變為 <b className="num">{suggestedSpine({ ...spec, paperThickness: stale.current })} mm</b></>}。</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => pickPaper(stale.paper.id)}>改用更正後的紙厚</button>
          </div>
        )}
        <NumberInput name="paperThickness" label="每張紙厚（兩頁）" value={spec.paperThickness} min={0} max={2} step={0.001}
          onChange={(v) => editVol('spec.paperThickness', (x) => {
            x.spec.paperThickness = v;
            // 手動改了紙厚：和選的紙不一致就記成自訂，之後不再當成舊書稿的紙去推測
            if (paperById(x.spec.paper)?.thickness !== v) x.spec.paper = CUSTOM_PAPER;
            if (x.spec.autoSpine) { const auto = autoSpineValue(x.spec); if (auto !== null) x.spec.spine = auto; }
          })}
          hint="選紙會帶入約值；紙廠或印廠提供的數據最準" />
        <div className="calc">
          <p>
            {suggested === null ? '填入頁數與紙厚後試算書脊厚度。'
              : !suggestedOk ? <>試算書脊 <b className="num">{suggested} mm</b>，超出可設定的 {SPINE_RANGE.min}–{SPINE_RANGE.max} mm，請改以印廠打樣為準。</>
              : spec.autoSpine ? <>書脊已自動設為 <b className="num">{spec.spine} mm</b>（{Math.ceil(spec.pages / 2)} 張 × {spec.paperThickness} mm + {spec.bindingAllowance} mm）。</>
              : <>試算書脊 <b className="num">{suggested} mm</b>，實際厚度以印廠打樣為準。</>}
          </p>
          {!spec.autoSpine && (
            <button type="button" className="btn btn-outline" disabled={!suggestedOk || suggested === spec.spine} onClick={() => suggestedOk && suggested !== null && setSpec('spine', suggested)}>
              套用到書脊
            </button>
          )}
        </div>
      </Group>
    </>
  );
}

const PALETTE_LABEL: Record<keyof Palette, string> = {
  paper: '紙色',
  ink: '主色（書名、標題）',
  text: '正文',
  accent: '強調色（飾線、第二行書名）',
  band: '色塊與書脊色帶',
  price: '定價',
};

/** 新母版的四色名稱（其餘兩色不顯示）。 */
const ENGINE_PALETTE_LABEL: Partial<Record<keyof Palette, string>> = {
  paper: '紙色',
  ink: '主色（書名、正文）',
  accent: '強調色（飾線、第二色、定價）',
  band: '輔助色（色塊、細線）',
};

/** 新母版不套用的舊版設定，集中說明，避免使用者以為設定失效。 */
function EngineMasterNote() {
  return (
    <Group title="母版自帶的元素">
      <p className="note">
        這款母版的插圖、版面裝飾與冊次標示由母版本身決定；出版社標誌跟母版主色走，不套用文衡的「標誌與社名配色」與「冊次樣式」。封面圖片、底紋、書脊連圖、書法水印、品牌標誌與 QR Code 照常套用。
      </p>
    </Group>
  );
}

/** 封面與正文母版的配對建議；只列出建議與前往正文版式的連結，不自動改正文。 */
function PairingGroup({ project }: { project: Project }) {
  const list = interiorPairings(project.style.template);
  if (!list.length) return null;
  const cur = project.interior?.layout.template;
  return (
    <Group title="正文配對建議">
      <ul className="pairing-list">
        {list.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong><span className="muted">・{p.sub}・{p.why}</span>
            {cur === p.id && <span className="pairing-on">目前正文使用</span>}
          </li>
        ))}
      </ul>
      <p className="note">正文母版在<a href={`#/p/${encodeURIComponent(project.id)}/layout/design`}>正文排版的「版式模板」</a>更換；換正文母版會套用該款的版式預設值。</p>
    </Group>
  );
}

function BookShadowPanel({ project, book }: { project: Project; book: Book }) {
  const edit = useEditor((s) => s.edit);
  const [chapter, setChapter] = useState('');
  const id = project.style.template;
  const quote = id === 'pcm-i-shenlin';
  if (!quote && !['pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe', 'pcm-i-xuanhu'].includes(id)) return null;
  const s = project.style.coverType?.bookShadow ?? {};
  const update = (patch?: BookShadowSettings) => edit('style.coverType.bookShadow.' + (Object.keys(patch ?? {})[0] ?? 'reset'), (p) => {
    const type = { ...p.style.coverType };
    const next = patch && parseBookShadow({ ...type.bookShadow, ...patch });
    if (next) type.bookShadow = next;
    else delete type.bookShadow;
    if (Object.keys(type).length) p.style.coverType = type;
    else delete p.style.coverType;
  });
  const chapters = s.source === 'custom' ? project.interior?.chapters.filter((ch) => ch.volume === book.volumeIndex && ch.kind === 'body') ?? [] : [];
  const selected = chapters.find((ch) => ch.id === chapter) ?? chapters[0];
  const excerpt = selected?.md.split(/\r?\n/).map((line) => line.trim())
    .find((line) => line && !/^(?:#|!\[|\x60{3}|\||<|\[\^)/.test(line))
    ?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__|^>\s*/g, '');
  return (
    <Group title="古籍書影">
      <label className="toggle toggle-field">
        <input type="checkbox" name="shadow.visible" checked={s.visible !== false} onChange={(e) => update({ visible: e.target.checked })} />
        顯示書影
      </label>
      {s.visible !== false && <>
        <Field name="shadow.source" label="文字來源" hint="書影右起直排，僅顯示版框容納的文字。設定適用於全書各冊。">
          {(key) => <select id={key} className="input" name="shadow.source" value={s.source ?? 'auto'} onChange={(e) => update({ source: e.target.value as BookShadowSettings['source'] })}>
            <option value="auto">自動（{quote ? '引文優先' : '提要優先'}）</option>
            <option value="abstract">內容提要</option>
            <option value="title">主副書名</option>
            <option value="custom">自訂引文／正文摘錄</option>
          </select>}
        </Field>
        {s.source === 'custom' && <>
          {selected && <>
            <Field name="shadow.chapter" label="本冊正文章節">
              {(key) => <select id={key} className="input" name="shadow.chapter" value={selected.id} onChange={(e) => setChapter(e.target.value)}>
                {chapters.map((ch, i) => <option key={ch.id} value={ch.id}>{ch.importTitle || ch.md.slice(0, 60).replace(/^#+\s*/, '').split('\n')[0] || '章節 ' + (i + 1)}</option>)}
              </select>}
            </Field>
            <button type="button" className="btn btn-outline btn-sm" disabled={!excerpt} onClick={() => update({ text: excerpt })}>以本章首段替換引文</button>
          </>}
          <TextArea name="shadow.text" label="書影引文" value={s.text ?? ''} rows={4} onChange={(text) => update({ text })}
            hint="最多 2000 字，留空不顯示文字。摘錄後可修改，不隨正文更新。" />
        </>}
        <Field name="shadow.font" label="書影字體">
          {(key) => <select id={key} className="input" name="shadow.font" value={s.font ?? 'serif'} onChange={(e) => update({ font: e.target.value === 'kai' ? 'kai' : 'serif' })}>
            <option value="serif">宋體</option><option value="kai">楷體</option>
          </select>}
        </Field>
        <NumberInput name="shadow.columns" label="列數" unit="列" min={3} max={12} step={1} value={s.columns ?? (quote ? 5 : id === 'pcm-i-xuanhu' ? 8 : 7)} onChange={(columns) => update({ columns })} />
        <RangeInput name="shadow.size" label="相對字級" min={60} max={125} value={s.size ?? 100} onChange={(size) => update({ size })} />
        <RangeInput name="shadow.opacity" label="文字不透明度" min={0} max={100} step={1} value={s.opacity ?? (quote ? 50 : 18)} onChange={(opacity) => update({ opacity })} />
        <label className="toggle toggle-field">
          <input type="checkbox" name="shadow.rules" checked={s.rules !== false} onChange={(e) => update({ rules: e.target.checked })} />
          顯示界欄線
        </label>
        {s.rules !== false && <RangeInput name="shadow.ruleOpacity" label="界欄線不透明度" min={0} max={100} step={1} value={s.ruleOpacity ?? (quote ? 33 : 12)} onChange={(ruleOpacity) => update({ ruleOpacity })} />}
      </>}
      <button type="button" className="btn btn-quiet btn-sm" disabled={!project.style.coverType?.bookShadow} onClick={() => update()}>恢復書影預設</button>
    </Group>
  );
}

function StyleSection({ project, book }: { project: Project; book: Book }) {
  const edit = useEditor((s) => s.edit);
  const { style } = project;
  const tpl = coverTemplateDef(style.template);
  const engine = isEngineTemplate(style.template);
  const setWm = <K extends keyof WatermarkSettings>(k: K, v: WatermarkSettings[K]) => edit(`style.wm.${k}`, (p) => { p.style.wm[k] = v; });
  // 新母版只用四色（紙、主色、強調、輔助色），正文與定價跟主色、強調色走
  const keys = (Object.keys(PALETTE_LABEL) as (keyof Palette)[]).filter((k) => !engine || ENGINE_PALETTE_LABEL[k]);
  const label = (k: keyof Palette) => (engine ? ENGINE_PALETTE_LABEL[k] : undefined) ?? PALETTE_LABEL[k];
  const changed = keys.some((k) => style.palette[k].toLowerCase() !== tpl.palette[k].toLowerCase());
  return (
    <>
      <Group title="封面模板">
        <CoverMasterPicker book={book} books={project.volumes.map((_, i) => bookOf(project, i))} value={style.template}
          onPick={(id) => edit('style.template', (p) => { const d = coverTemplateDef(id); p.style.template = d.id; p.style.palette = { ...d.palette }; })} />
      </Group>
      <Group title="配色">
        <div className="palette-grid">
          {keys.map((k) => (
            <ColorInput key={k} coverPreview={`palette.${k}`} label={label(k)} value={style.palette[k]}
              onChange={(v) => edit(`style.palette.${k}`, (p) => { p.style.palette[k] = v; })} />
          ))}
        </div>
        <button type="button" className="btn btn-outline" disabled={!changed} onClick={() => edit('style.palette.reset', (p) => { p.style.palette = { ...tpl.palette }; })}>
          恢復「{coverTemplateLabel(style.template)}」預設配色
        </button>
      </Group>
      <BookShadowPanel project={project} book={book} />
      {engine && <CoverTypePanel project={project} />}
      {(engine || style.template === 'classic') && <CoverProEditor project={project} />}
      {engine && <EngineMasterNote />}
      <CoverArtGroups project={project} />
      <FinishGroup project={project} />
      <PairingGroup project={project} />
      <Group title="中文字形">
        <Field name="script" label="封面字形" hint="同一個字在簡體與繁體字型裡寫法不同（例如「說」「骨」）。繁體書請選繁體，封面會改用思源黑體與思源宋體的繁體版">
          {(id) => (
            <div className="segmented" id={id} role="radiogroup" aria-label="封面字形">
              {([['sc', '簡體'], ['tc', '繁體']] as const).map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={style.script === v} className="segment"
                  onClick={() => edit('style.script', (p) => { p.style.script = v; })}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </Field>
      </Group>
      {!engine && (
      <Group title="出版社標誌">
        <Field name="logoTone" label="標誌與社名配色" hint="自動：深色底用淺色版（白色與 #cc0000 紅），淺色底用深色版">
          {(id) => (
            <div className="segmented" id={id} role="radiogroup" aria-label="出版社標誌配色">
              {([['auto', '自動'], ['dark', '深色版'], ['light', '淺色版']] as const).map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={style.logoTone === v} className="segment"
                  onClick={() => edit('style.logoTone', (p) => { p.style.logoTone = v; })}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </Field>
      </Group>
      )}
      <Group title="Books 品牌標誌">
        <label className="toggle toggle-field">
          <input type="checkbox" name="booksLogo" checked={style.booksLogo} onChange={(e) => edit('style.booksLogo', (p) => { p.style.booksLogo = e.target.checked; })} />
          <span>在封底左下角放 Panorama Scholarly Books 標誌</span>
        </label>
        <p className="note">{engine ? '配色依封底底色自動選深色版或淺色版。' : '配色跟上方「出版社標誌」的設定一起變。'}</p>
      </Group>
      <Group title="全景印務標誌">
        <label className="toggle toggle-field">
          <input type="checkbox" name="qjywMark" checked={style.qjywMark} onChange={(e) => edit('style.qjywMark', (p) => { p.style.qjywMark = e.target.checked; })} />
          <span>封底出版資訊裡提到全景印務的那一行，前面放小標誌</span>
        </label>
        <p className="note">例如「装帧设计 全景印務」。版權頁的標誌在「版權頁」分頁另外設定。</p>
      </Group>
      <Group title="書法水印">
        <WatermarkToggle on={style.wm.show} />
        {style.wm.show ? (
          <>
            <Field name="watermarkStyle" label="字體">
              {(id) => (
                <div className="choice-grid" id={id} role="radiogroup" aria-label="水印字體">
                  {WATERMARKS.filter((w) => w.family).map((w) => (
                    <button key={w.id} type="button" role="radio" aria-checked={style.watermark === w.id} className="choice"
                      onClick={() => edit('style.watermark', (p) => { p.style.watermark = w.id; })}>
                      <span className="choice-sample" style={{ fontFamily: `"${w.family}", serif`, fontWeight: w.weight }} aria-hidden="true">
                        {[...project.content.watermark.trim()][0] ?? '書'}
                      </span>
                      <span className="choice-label" lang={w.family?.endsWith('TC') ? 'zh-Hant' : 'zh-Hans'}>{w.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <Field name="wm.position" label="位置">
              {(id) => (
                <div className="segmented" id={id} role="radiogroup" aria-label="水印位置">
                  {WM_POSITIONS.map((pos) => (
                    <button key={pos.id} type="button" role="radio" aria-checked={style.wm.position === pos.id} className="segment"
                      onClick={() => setWm('position', pos.id)}>
                      {pos.label}
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <RangeInput name="wm.strength" coverPreview="wm.strength" label="濃淡" value={style.wm.strength} min={WM_STRENGTH.min} max={WM_STRENGTH.max} step={5}
              onChange={(v) => setWm('strength', v)} hint="100% 為原版濃度；印刷時太深會干擾書名" />
            <RangeInput name="wm.size" coverPreview="wm.size" label="大小" value={style.wm.size} min={WM_SIZE.min} max={WM_SIZE.max} step={5} onChange={(v) => setWm('size', v)} />
            <button type="button" className="btn btn-quiet btn-sm" disabled={style.wm.position === 'auto' && style.wm.strength === 100 && style.wm.size === 100}
              onClick={() => edit('style.wm.reset', (p) => { p.style.wm = { ...p.style.wm, position: 'auto', strength: 100, size: 100 }; })}>
              恢復預設位置、濃淡與大小
            </button>
          </>
        ) : (
          <p className="note">水印文字在「封面」分頁填寫，打開後可選字體、位置、濃淡與大小。</p>
        )}
      </Group>
      <SeriesGroup project={project} />
    </>
  );
}

/** 書系範本：把這本書的模板、配色、開本、出版社與內文版式存起來，新書直接套用。 */
function SeriesGroup({ project }: { project: Project }) {
  const [items, setItems] = useState<SeriesPreset[] | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const edit = useEditor((s) => s.edit);
  const refresh = () => void listSeries().then(setItems, () => setItems([]));
  useEffect(refresh, []);
  const save = async () => {
    const n = name.trim() || `${project.content.publisherZh.trim() || '我的'}書系`;
    const existing = items?.find((x) => x.name === n);
    try {
      await saveSeries({ id: existing?.id ?? uid(), name: n, at: Date.now(), seed: seriesSeed(project) });
      setMsg(existing ? `已更新「${n}」。` : `已存成「${n}」，新建書稿時可以選它。`);
      setName('');
      refresh();
    } catch {
      setMsg('儲存失敗，瀏覽器空間可能不足。');
    }
  };
  const apply = (x: SeriesPreset) => {
    edit('series.apply', (p) => applySeries(p, x.seed));
    setMsg(`已套用「${x.name}」的封面模板與配色、開本、出版社、版權頁固定欄位與內文版式；書名、作者、書號、頁數與稿件不變。不滿意可以按復原。`);
  };
  return (
    <Group title="書系範本">
      <p className="note">把封面模板與配色、開本與紙張、出版社資料、版權頁固定欄位、內文版式存成書系，同一套書系的新書一建立就套用；已經在做的書也可以按「套用到這本」統一換上。書名、作者、書號與稿件不會存進去，也不會被覆蓋。名稱相同會覆蓋。</p>
      <div className="snapshot-new">
        <label className="visually-hidden" htmlFor="series-name">書系名稱</label>
        <input id="series-name" className="input" name="seriesName" placeholder="書系名稱，例如：當代中國研究叢書" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void save()}>存成書系</button>
      </div>
      {msg && <p className="note" role="status">{msg}</p>}
      {items && items.length > 0 && (
        <ul className="series-list">
          {items.map((x) => (
            <li key={x.id}>
              <span>{x.name}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => apply(x)}>套用到這本</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => void deleteSeries(x.id).then(refresh)}>刪除</button>
            </li>
          ))}
        </ul>
      )}
    </Group>
  );
}

const LABEL_SETS: { name: string; make: (n: number) => string[] }[] = [
  { name: '上册、下册', make: (n) => (n === 2 ? ['上册', '下册'] : n === 3 ? ['上册', '中册', '下册'] : []) },
  { name: '第一卷起', make: (n) => Array.from({ length: n }, (_, i) => `第${cn(i + 1)}卷`) },
  { name: '第一册起', make: (n) => Array.from({ length: n }, (_, i) => `第${cn(i + 1)}册`) },
  { name: 'Vol. 1 起', make: (n) => Array.from({ length: n }, (_, i) => `Vol. ${i + 1}`) },
];

function cn(n: number): string {
  const d = '〇一二三四五六七八九';
  if (n < 10) return d[n]!;
  if (n < 20) return `十${n % 10 ? d[n % 10] : ''}`;
  return `${d[Math.floor(n / 10)]}十${n % 10 ? d[n % 10] : ''}`;
}

const MAX_VOLUMES = 24;

function VolumesSection({ project, book }: { project: Project; book: Book }) {
  const edit = useEditor((s) => s.edit);
  const setVolume = useEditor((s) => s.setVolume);
  const select = useEditor((s) => s.select);
  const editVol = useVolumeEdit(book.volumeIndex);
  const vols = project.volumes;
  const count = vols.length;
  const current = book.volumeIndex;

  const add = (copy: boolean) => {
    const src = vols[current]!;
    edit('volumes.add', (p) => {
      const v = createVolume(src.spec, '');
      if (copy) { v.price = src.price; v.currency = src.currency; v.format = src.format; v.pagesPerSheet = src.pagesPerSheet; }
      const before = p.volumes.map((x) => x.id);
      if (p.volumes.length === 1 && !p.set) p.set = defaultBookSet();
      p.volumes.splice(current + 1, 0, v);
      remapChapterVolumes(p, before);
    });
    setVolume(current + 1);
  };
  const remove = (i: number) => {
    edit('volumes.remove', (p) => {
      const before = p.volumes.map((x) => x.id);
      p.volumes.splice(i, 1);
      remapChapterVolumes(p, before);
    });
    if (i <= current && current > 0) setVolume(current - 1);
  };
  const reorder = (i: number, to: number) => {
    edit('volumes.move', (p) => {
      const before = p.volumes.map((x) => x.id);
      p.volumes = move(p.volumes, i, to);
      remapChapterVolumes(p, before);
    });
    if (i === current) setVolume(to);
    else if (to === current) setVolume(i);
  };

  return (
    <>
      <Group title={count > 1 ? `冊次清單（${count} 冊）` : '冊次清單'}>
        <p className="note">
          多卷本共用同一套書名、作者、簡介與樣式；每一冊有自己的冊次名稱、ISBN、定價與開本。封面與書脊會顯示冊次，輸出時可以一次印出全部分冊。
          {count > 1 && <> 全套書號與全套定價在<a href={routeHref(projectRoute(project.id, 'info', 'set'))}>「全套書號與定價」</a>。</>}
        </p>
        <div className="vol-list" role="list">
          {vols.map((v, i) => (
            <div key={v.id} role="listitem" className={`vol-item${i === current ? ' is-current' : ''}`}>
              <button type="button" className="vol-pick" aria-current={i === current ? 'true' : undefined} onClick={() => setVolume(i)}>
                <span className="vol-pick-name">{volumeName(project, i)}</span>
                <span className="vol-pick-meta num">
                  {v.isbn.trim() || (volumeUsesSetIsbn(project, i) ? '沿用全套書號' : '未填 ISBN')}，書脊 {v.spec.spine} mm
                </span>
              </button>
              {count > 1 && (
                <RowActions index={i} count={count} label={volumeName(project, i)} onMove={(to) => reorder(i, to)} onRemove={() => remove(i)} />
              )}
            </div>
          ))}
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-outline" disabled={count >= MAX_VOLUMES} onClick={() => add(false)}>
            <Icon name="plus" /> 新增一冊
          </button>
          <button type="button" className="btn btn-quiet" disabled={count >= MAX_VOLUMES} onClick={() => add(true)}>
            <Icon name="copy" /> 複製本冊的開本與定價
          </button>
        </div>
      </Group>
      <Group title={`${volumeName(project, current)}的冊次名稱`}>
        <TextInput name="volumeLabel" label="冊次名稱" value={vols[current]?.label ?? ''} placeholder={count > 1 ? `例如：第${cn(current + 1)}卷` : '單冊出版可留空'}
          onChange={(v) => editVol('label', (x) => { x.label = v; })} hint="顯示在封面副書名上方與書脊上；書號與定價在「封底」填寫" />
        {count > 1 && (
          <Field name="volumes-names" label="一次命名全部分冊">
            {(id) => (
              <div className="chip-row" id={id}>
                {LABEL_SETS.map((set) => {
                  const labels = set.make(count);
                  return (
                    <button key={set.name} type="button" className="chip" disabled={labels.length !== count}
                      onClick={() => { select('volumeLabel'); edit('volumes.labels', (p) => { p.volumes.forEach((v, i) => { v.label = labels[i] ?? v.label; }); }); }}>
                      {set.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        )}
      </Group>
      <SpineArtGroup project={project} />
      {isEngineTemplate(project.style.template) ? (
        <Group title="冊次樣式">
          <p className="note">目前的封面母版自帶冊次標示（印在書脊與封面上的冊次名稱），不套用這裡的樣式。</p>
        </Group>
      ) : <Group title="冊次樣式">
        <p className="note">封面與書脊上的冊次標示，共 {VOLUME_MARKS.length} 種，全部分冊一起套用。</p>
        <VolumeMarkPicker palette={project.style.palette} index={current} label={vols[current]?.label.trim() || (count > 1 ? `第${cn(current + 1)}册` : '上册')}
          value={project.style.volumeMark} onPick={(id) => edit('style.volumeMark', (p) => { p.style.volumeMark = id as VolumeMarkId; })} />
        {count === 1 && !vols[0]?.label.trim() && <p className="note">目前是單冊且沒有冊次名稱，封面不會顯示冊次。</p>}
      </Group>}
    </>
  );
}
