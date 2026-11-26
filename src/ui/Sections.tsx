import { geometry, suggestedSpine } from '../core/geometry';
import { validateIsbn } from '../core/isbn';
import { fullTitle, ORIGINAL_PALETTE, uid, WATERMARKS } from '../core/project';
import type { Content, Palette, Project, Spec } from '../core/types';
import { Field, Icon, ListInput, move, NumberInput, RowActions, TextArea, TextInput } from './fields';
import type { SectionId } from './route';
import { useEditor } from './store';

export const SECTION_LABEL: Record<SectionId, string> = {
  cover: '封面',
  spine: '書脊',
  back: '封底',
  flaps: '勒口',
  spec: '開本',
  style: '樣式',
};

/** 畫布上被點選的元素屬於哪一個編輯分頁。 */
export function sectionOf(field: string): SectionId {
  if (field.startsWith('panel:')) {
    const k = field.slice(6);
    return k === 'front' ? 'cover' : k === 'spine' ? 'spine' : k === 'back' ? 'back' : 'flaps';
  }
  if (['spineTitle'].includes(field)) return 'spine';
  if (['headings.abstract', 'abstract', 'keywords', 'meta', 'price', 'isbn'].includes(field)) return 'back';
  if (field.startsWith('headings.') || ['publisherIntro', 'publisherUrl', 'publisher', 'intro', 'values', 'readers'].includes(field)) return 'flaps';
  if (['trimWidth', 'trimHeight', 'spine', 'frontFlap', 'backFlap', 'bleed', 'binding', 'pages'].includes(field)) return 'spec';
  if (['palette', 'watermarkStyle'].includes(field)) return 'style';
  return 'cover';
}

function useContent() {
  const edit = useEditor((s) => s.edit);
  return <K extends keyof Content>(key: K, value: Content[K]) => edit(`content.${key}`, (p) => { p.content[key] = value; });
}

export function SectionPanel({ project, section }: { project: Project; section: SectionId }) {
  switch (section) {
    case 'cover': return <CoverSection c={project.content} />;
    case 'spine': return <SpineSection c={project.content} />;
    case 'back': return <BackSection c={project.content} />;
    case 'flaps': return <FlapsSection project={project} />;
    case 'spec': return <SpecSection spec={project.spec} />;
    case 'style': return <StyleSection project={project} />;
  }
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="group">
      <legend className="group-title">{title}</legend>
      {children}
    </fieldset>
  );
}

function CoverSection({ c }: { c: Content }) {
  const set = useContent();
  return (
    <>
      <Group title="書名">
        <TextInput name="titleLine1" label="第一行" value={c.titleLine1} onChange={(v) => set('titleLine1', v)} />
        <div className="field-pair">
          <TextInput name="titleConnector" label="圓圈字" value={c.titleConnector} onChange={(v) => set('titleConnector', v.slice(0, 2))} hint="留空不顯示" />
          <TextInput name="titleLine2" label="第二行" value={c.titleLine2} onChange={(v) => set('titleLine2', v)} />
        </div>
        <TextArea name="pinyin" label="拼音" value={c.pinyin} rows={2} onChange={(v) => set('pinyin', v)} hint="換行即在封面換行" />
        <TextArea name="subtitle" label="副書名" value={c.subtitle} rows={2} onChange={(v) => set('subtitle', v)} />
      </Group>
      <Group title="作者">
        <AuthorsField c={c} />
        <TextInput name="authorRole" label="著作方式" value={c.authorRole} onChange={(v) => set('authorRole', v)} hint="例如：著、编著、主编、译" />
      </Group>
      <Group title="水印">
        <TextInput name="watermark" label="水印文字" value={c.watermark} onChange={(v) => set('watermark', v)} hint="直排於封面右上角，字體在「樣式」中選擇" />
      </Group>
    </>
  );
}

function AuthorsField({ c }: { c: Content }) {
  const edit = useEditor((s) => s.edit);
  const select = useEditor((s) => s.select);
  const setAuthors = (authors: Content['authors']) => edit('content.authors', (p) => { p.content.authors = authors; });
  return (
    <Field name="authors" label="作者與簡介" hint="姓名顯示在封面與書脊，簡介顯示在後勒口">
      {(id) => (
        <div className="list" id={id} role="group" aria-label="作者">
          {c.authors.map((a, i) => (
            <div className="list-row list-row-stack" key={a.id}>
              <div className="stack">
                <input className="input" name={`author-name-${i}`} aria-label={`作者 ${i + 1} 姓名`} placeholder="姓名" value={a.name} onFocus={() => select('authors')}
                  onChange={(e) => setAuthors(c.authors.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)))} />
                <textarea className="input" name={`author-bio-${i}`} aria-label={`作者 ${i + 1} 簡介`} placeholder="簡介" rows={2} value={a.bio} onFocus={() => select('authors')}
                  onChange={(e) => setAuthors(c.authors.map((x) => (x.id === a.id ? { ...x, bio: e.target.value } : x)))} />
              </div>
              <RowActions index={i} count={c.authors.length} label={`作者 ${i + 1}`} onMove={(to) => setAuthors(move(c.authors, i, to))} onRemove={() => setAuthors(c.authors.filter((x) => x.id !== a.id))} />
            </div>
          ))}
          <button type="button" className="btn btn-quiet" onClick={() => setAuthors([...c.authors, { id: uid(), name: '', bio: '' }])}>
            <Icon name="plus" /> 新增作者
          </button>
        </div>
      )}
    </Field>
  );
}

function SpineSection({ c }: { c: Content }) {
  const set = useContent();
  return (
    <Group title="書脊文字">
      <TextInput name="spineTitle" label="書脊書名" value={c.spineTitle} placeholder={fullTitle(c)} onChange={(v) => set('spineTitle', v)} hint="留空則使用完整書名" />
      <p className="note">書脊作者取自封面作者，每三位一行；出版社標誌與社名固定在書脊下方。</p>
    </Group>
  );
}

function BackSection({ c }: { c: Content }) {
  const set = useContent();
  const isbn = validateIsbn(c.isbn);
  const isbnError =
    isbn.status === 'format' ? 'ISBN-13 應為 978 或 979 開頭的 13 位數字' : isbn.status === 'checksum' ? `校驗位應為 ${isbn.expected}` : null;
  return (
    <>
      <Group title="內容提要">
        <Heading k="abstract" c={c} />
        <ListInput name="abstract" label="段落" items={c.abstract} rows={5} addLabel="新增段落" onChange={(v) => set('abstract', v)} />
        <ListInput name="keywords" label="關鍵詞" items={c.keywords} single addLabel="新增關鍵詞" onChange={(v) => set('keywords', v)} />
      </Group>
      <Group title="書號與定價">
        <TextInput name="isbn" label="ISBN" mono value={c.isbn} error={isbnError} onChange={(v) => set('isbn', v)} hint={isbn.status === 'valid' ? '校驗通過，封底會產生 EAN-13 條碼' : '可含連字號'} />
        <TextInput name="price" label="定價" value={c.price} onChange={(v) => set('price', v)} placeholder="定价 128.00 元" />
        <ListInput name="meta" label="出版資訊" items={c.meta} single addLabel="新增一行" onChange={(v) => set('meta', v)} hint="出版發行、裝幀設計、上架建議等" />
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

function FlapsSection({ project }: { project: Project }) {
  const c = project.content;
  const set = useContent();
  const edit = useEditor((s) => s.edit);
  const select = useEditor((s) => s.select);
  if (project.spec.binding === 'paperback') {
    return <p className="note">目前為無勒口平裝。到「開本」把裝幀改為帶勒口，即可編輯勒口內容。</p>;
  }
  const setValues = (values: Content['values']) => edit('content.values', (p) => { p.content.values = values; });
  return (
    <>
      <Group title="前勒口">
        <Heading k="intro" c={c} />
        <ListInput name="intro" label="著作簡介" items={c.intro} rows={4} addLabel="新增段落" onChange={(v) => set('intro', v)} />
        <Heading k="values" c={c} />
        <Field name="values" label="研究價值" hint="小標題加粗，接續說明文字">
          {(id) => (
            <div className="list" id={id} role="group" aria-label="研究價值">
              {c.values.map((v, i) => (
                <div className="list-row list-row-stack" key={v.id}>
                  <div className="stack">
                    <input className="input" name={`value-title-${i}`} aria-label={`價值 ${i + 1} 小標題`} placeholder="小標題" value={v.title} onFocus={() => select('values')}
                      onChange={(e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, title: e.target.value } : x)))} />
                    <textarea className="input" name={`value-text-${i}`} aria-label={`價值 ${i + 1} 說明`} rows={2} value={v.text} onFocus={() => select('values')}
                      onChange={(e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, text: e.target.value } : x)))} />
                  </div>
                  <RowActions index={i} count={c.values.length} label={`價值 ${i + 1}`} onMove={(to) => setValues(move(c.values, i, to))} onRemove={() => setValues(c.values.filter((x) => x.id !== v.id))} />
                </div>
              ))}
              <button type="button" className="btn btn-quiet" onClick={() => setValues([...c.values, { id: uid(), title: '', text: '' }])}>
                <Icon name="plus" /> 新增一項
              </button>
            </div>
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
      <Group title="出版社標誌">
        <TextInput name="publisher" label="中文社名" value={c.publisherZh} onChange={(v) => set('publisherZh', v)} hint="字距自動撐滿標誌寬度" />
        <TextInput name="publisherEn" label="英文社名" value={c.publisherEn} onChange={(v) => set('publisherEn', v)} />
      </Group>
    </>
  );
}

function SpecSection({ spec }: { spec: Spec }) {
  const edit = useEditor((s) => s.edit);
  const setSpec = <K extends keyof Spec>(k: K, v: Spec[K]) => edit(`spec.${k}`, (p) => { p.spec[k] = v; });
  const g = geometry(spec, 'print');
  const suggested = suggestedSpine(spec);
  return (
    <>
      <Group title="成品尺寸">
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
        {spec.binding === 'flapped' && (
          <div className="field-pair">
            <NumberInput name="backFlap" label="後勒口" value={spec.backFlap} min={30} max={200} onChange={(v) => setSpec('backFlap', v)} />
            <NumberInput name="frontFlap" label="前勒口" value={spec.frontFlap} min={30} max={200} onChange={(v) => setSpec('frontFlap', v)} />
          </div>
        )}
        <div className="field-pair">
          <NumberInput name="spine" label="書脊" value={spec.spine} min={2} max={120} onChange={(v) => setSpec('spine', v)} />
          <NumberInput name="bleed" label="出血" value={spec.bleed} min={0} max={15} onChange={(v) => setSpec('bleed', v)} hint="一般 3 mm" />
        </div>
        <dl className="readout">
          <dt>展開淨尺寸</dt>
          <dd className="num">{g.trim.width} × {g.trim.height} mm</dd>
          <dt>含出血</dt>
          <dd className="num">{g.bleedBox.width} × {g.bleedBox.height} mm</dd>
        </dl>
      </Group>
      <Group title="書脊試算">
        <div className="field-pair">
          <NumberInput name="pages" label="頁數" value={spec.pages} min={0} max={5000} step={2} unit="頁" onChange={(v) => setSpec('pages', v)} />
          <NumberInput name="paperThickness" label="每張紙厚" value={spec.paperThickness} min={0} max={2} step={0.005} onChange={(v) => setSpec('paperThickness', v)} />
        </div>
        <NumberInput name="bindingAllowance" label="裝訂預留" value={spec.bindingAllowance} min={0} max={20} step={0.5} onChange={(v) => setSpec('bindingAllowance', v)} />
        <div className="calc">
          <p>
            {suggested === null ? '填入頁數與紙厚後試算書脊厚度。' : <>試算書脊 <b className="num">{suggested} mm</b>，實際厚度以印廠打樣為準。</>}
          </p>
          <button type="button" className="btn btn-outline" disabled={suggested === null || suggested === spec.spine} onClick={() => suggested !== null && setSpec('spine', suggested)}>
            套用到書脊
          </button>
        </div>
      </Group>
    </>
  );
}

const PALETTE_LABEL: Record<keyof Palette, string> = { ink: '深色（書名第一行、標題）', accent: '強調色（書名第二行、飾線）', band: '書脊色帶', price: '定價' };

function StyleSection({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const { style } = project;
  return (
    <>
      <Group title="封面水印字體">
        <Field name="watermarkStyle" label="字體" hint="原版模板提供的六種書法水印">
          {(id) => (
            <div className="choice-grid" id={id} role="radiogroup" aria-label="水印字體">
              {WATERMARKS.map((w) => (
                <button key={w.id} type="button" role="radio" aria-checked={style.watermark === w.id} className="choice"
                  onClick={() => edit('style.watermark', (p) => { p.style.watermark = w.id; })}>
                  <span className="choice-sample" style={w.family ? { fontFamily: `"${w.family}", serif` } : undefined} aria-hidden="true">
                    {w.family ? (project.content.watermark.trim()[0] ?? '書') : '—'}
                  </span>
                  <span className="choice-label" lang={w.family?.endsWith('TC') ? 'zh-Hant' : w.family ? 'zh-Hans' : undefined}>{w.label}</span>
                </button>
              ))}
            </div>
          )}
        </Field>
      </Group>
      <Group title="配色">
        {(Object.keys(PALETTE_LABEL) as (keyof Palette)[]).map((k) => (
          <Field key={k} name="palette" label={PALETTE_LABEL[k]}>
            {(id) => (
              <div className="color-row">
                <input id={id} type="color" className="swatch" value={style.palette[k]} aria-label={PALETTE_LABEL[k]}
                  onChange={(e) => edit(`style.palette.${k}`, (p) => { p.style.palette[k] = e.target.value; })} />
                <code className="num">{style.palette[k].toUpperCase()}</code>
              </div>
            )}
          </Field>
        ))}
        <button type="button" className="btn btn-outline" onClick={() => edit('style.palette.reset', (p) => { p.style.palette = { ...ORIGINAL_PALETTE }; })}>
          恢復原版配色
        </button>
      </Group>
    </>
  );
}
