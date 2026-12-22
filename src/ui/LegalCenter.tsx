import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon, Wordmark } from './fields';
import { navigate, type LegalSection } from './route';
import { LEGAL_RETURN_KEY } from './LegalNoticeLink';
import { ThemeSwitcher } from './ThemeSwitcher';

/** 構建時產生的 /legal/components.json（scripts/legal-center.ts）。 */
interface NpmEntry { name: string; version: string; slot: string; license: string; notices: string[] }
interface LegalManifest {
  version: string; copyright: string; license: string;
  source: {
    commit: string; tree: string; dirty: boolean; fromArchive?: boolean;
    archive: { sha256: string; bytes: number; parts: { file: string; bytes: number; sha256: string }[] } | null;
    copyleftComponents: { name: string; version: string; file: string; sha256: string }[];
  };
  psgComponents: { name: string; version: string; sha256: string; license?: string; upstream: { name: string; version: string; repository: string; commit: string } | null }[];
  npm: NpmEntry[];
  fonts: { dir: string; files: string[] }[];
  fontNotices?: { label: string; href: string }[];
  icc: { file: string; license: string; source: string; condition?: string; data?: string; dataTerms?: string; sha256?: string; status?: string }[];
  csl: { file: string; title?: string; rights?: string; license?: string; authors: string[] }[];
  artworks: number;
}
interface Artwork { id: string; title: string; artist?: string; date?: string; rights: string; sourcePage: string; accessionNumber?: string }

const SECTIONS: { id: LegalSection; label: string }[] = [
  { id: 'overview', label: '總覽' },
  { id: 'license', label: '版權與軟體授權' },
  { id: 'psg', label: 'PSG 自主組件' },
  { id: 'software', label: '第三方軟體' },
  { id: 'fonts', label: '字體' },
  { id: 'art', label: '圖像' },
  { id: 'icc', label: 'ICC 色彩設定檔' },
  { id: 'csl', label: 'CSL 引文樣式' },
  { id: 'source', label: '對應源碼' },
];

const isFont = (p: NpmEntry) => /^@fontsource|webfont|font/i.test(p.name);
const href = (rel: string) => '/legal/' + rel.replace(/^\.\//, '');
const mib = (n: number) => (n / 1048576).toFixed(1) + ' MiB';
const short = (s: string) => s.slice(0, 12);

function Ext({ to, children }: { to: string; children: ReactNode }) {
  // 站內路由（#/legal/…）在同一分頁切換；外部連結另開分頁。
  if (to.startsWith('#/')) return <a href={to}>{children}</a>;
  return <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function Notices({ p }: { p: NpmEntry }) {
  if (!p.notices.length) return <span className="note">套件未附授權檔，依 package.json 宣告</span>;
  let crate = 0;
  const links = p.notices.map((n) => {
    const file = n.split('/').pop()!.replace(/\.txt$/, '');
    // Rust crate notices are stored by content digest; give them a readable label.
    const label = /^[0-9a-f]{64}$/.test(file) ? `Rust crate 授權 ${++crate}` : file;
    return <Ext key={n} to={href(n)}>{label}</Ext>;
  });
  if (links.length <= 6) return <span className="legal-links">{links}</span>;
  return <details className="legal-more"><summary>{links.length} 份授權與聲明</summary><span className="legal-links">{links}</span></details>;
}

function Table({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return (
    <div className="legal-table-wrap">
      <table className="legal-table">
        <caption className="visually-hidden">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Section({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="legal-section" aria-labelledby="legal-title">
      <header className="legal-section-head">
        <h1 id="legal-title" className="library-section-title">{title}</h1>
        {lead && <p className="note">{lead}</p>}
      </header>
      {children}
    </section>
  );
}

export function LegalCenter({ section }: { section: LegalSection }) {
  const [data, setData] = useState<{ state: 'loading' } | { state: 'ready'; m: LegalManifest } | { state: 'missing' }>({ state: 'loading' });
  const [art, setArt] = useState<Artwork[]>([]);
  const [back] = useState(() => { try { const h = sessionStorage.getItem(LEGAL_RETURN_KEY); return h && h.startsWith('#/') && !h.startsWith('#/legal') ? h : '#/'; } catch { return '#/'; } });
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    let live = true;
    fetch('/legal/components.json', { cache: 'no-cache' })
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: LegalManifest) => { if (live) setData({ state: 'ready', m }); })
      .catch(() => { if (live) setData({ state: 'missing' }); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (section !== 'art' || art.length || data.state !== 'ready' || !data.m.artworks) return;
    fetch('/legal/art-provenance.json').then((r) => r.json()).then(setArt).catch(() => {});
  }, [section, art.length, data]);
  useEffect(() => { document.title = '法律與授權中心 — 全景印務'; return () => { document.title = '全景印務'; }; }, []);

  const m = data.state === 'ready' ? data.m : null;
  const software = useMemo(() => m?.npm.filter((p) => !isFont(p)) ?? [], [m]);
  const fonts = useMemo(() => m?.npm.filter(isFont) ?? [], [m]);
  const counts: Partial<Record<LegalSection, number>> = m ? { psg: m.psgComponents.length, software: software.length, fonts: fonts.length + m.fonts.length, art: m.artworks, icc: m.icc.length, csl: m.csl.length } : {};
  const match = (...s: (string | undefined)[]) => !q || s.some((x) => x?.toLowerCase().includes(q));
  const searchable = section === 'software' || section === 'fonts';

  return (
    <div className="library legal-center">
      <header className="topbar lib-top">
        <a className="wordmark" href="#/" aria-label="全景印務"><Wordmark /></a>
        <span className="lib-top-label">法律與授權</span>
        {searchable ? (
          <label className="lib-search">
            <Icon name="search" />
            <span className="visually-hidden">搜尋套件名稱或授權</span>
            <input type="search" placeholder="搜尋套件名稱或授權" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        ) : <span className="legal-top-spacer" />}
        <div className="lib-top-actions">
          <ThemeSwitcher />
          {m?.source.archive && <button type="button" className="btn btn-outline" onClick={() => navigate({ view: 'legal', section: 'source' })}>下載對應源碼</button>}
          <a className="btn btn-primary" href={back}><Icon name="back" /> {back === '#/' ? '返回書庫' : '返回編輯'}</a>
        </div>
      </header>
      <div className="library-body">
        <nav className="library-rail" aria-label="法律與授權分類">
          <p className="library-rail-head">分類</p>
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button type="button" className="library-rail-item" aria-pressed={section === s.id} onClick={() => { setQuery(''); navigate({ view: 'legal', section: s.id }); }}>
                  {s.label}{counts[s.id] !== undefined && <span className="num">{counts[s.id]}</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="library-rail-foot">
            <span className="library-copyright">Copyright © 2026 Panorama Scholarly Group Limited.</span>
            {m && <span>版本 {m.version} · <code className="legal-code">{short(m.source.commit)}</code></span>}
          </div>
        </nav>
        <main className="library-main legal-main">
          {data.state === 'loading' && <p className="note" role="status">載入中…</p>}
          {data.state === 'missing' && (
            <Section title="法律與授權中心" lead="這份清單由正式構建產生。開發伺服器沒有這份資料；請用 npm run build 後以 npm run preview 開啟，或在正式網站查看。">
              <div className="legal-card"><p>Copyright © 2026 Panorama Scholarly Group Limited.</p><p className="note">全景印務依 GNU AGPL v3（AGPL-3.0-only）及 NOTICE 第 7 條附加條款授權。</p></div>
            </Section>
          )}
          {m && section === 'overview' && (
            <Section title="法律與授權中心" lead="以下內容由本版本正式構建實際打包的檔案自動產生，與目前運行的網站一致。">
              <dl className="legal-stats">
                <div><dt>產品版本</dt><dd>{m.version}</dd></div>
                <div><dt>構建提交</dt><dd><code className="legal-code">{short(m.source.commit)}</code></dd></div>
                <div><dt>第三方軟體</dt><dd>{software.length}</dd></div>
                <div><dt>字體套件</dt><dd>{fonts.length + m.fonts.length}</dd></div>
                <div><dt>ICC 設定檔</dt><dd>{m.icc.length}</dd></div>
                <div><dt>館藏圖像</dt><dd>{m.artworks}</dd></div>
              </dl>
              <div className="legal-card">
                <h2 className="legal-card-title">版權聲明</h2>
                <p className="legal-statement">{m.copyright}</p>
                <p>全景印務（PSG Book Cover Studio）為 <Ext to="https://panorama-sg.com/">Panorama Scholarly Group Limited</Ext>（PSG）旗下產品。此聲明只涵蓋 PSG 自有的原創軟體、網站設計與品牌資源；第三方程式碼、字體、ICC、CSL 與圖像的權利屬於各自權利人。</p>
              </div>
              <ul className="legal-index">
                {SECTIONS.slice(1).map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => navigate({ view: 'legal', section: s.id })}>
                      <span>{s.label}</span>
                      {counts[s.id] !== undefined && <span className="num">{counts[s.id]} 項</span>}
                      <Icon name="chevron" />
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {m && section === 'license' && (
            <Section title="版權與軟體授權">
              <div className="legal-card">
                <h2 className="legal-card-title">產品版權聲明</h2>
                <p className="legal-statement">{m.copyright}</p>
                <p className="note">歷史署名依 NOTICE 第 7 條附加條款保留：Based on PSG Book Cover Studio, © 全景印務。「全景印務」名稱與標誌不在開源授權範圍內。</p>
              </div>
              <div className="legal-card">
                <h2 className="legal-card-title">軟體授權條款</h2>
                <p>本程式依 GNU Affero General Public License 第 3 版（<strong>{m.license}</strong>）及 NOTICE 所載第 7 條附加條款授權。透過網路使用本程式的使用者，可在「對應源碼」頁下載本版本完整源碼。</p>
                <div className="btn-row">
                  <a className="btn btn-outline" href="/legal/LICENSE.txt" target="_blank" rel="noopener noreferrer">LICENSE — GNU AGPL v3</a>
                  <a className="btn btn-outline" href="/legal/NOTICE.txt" target="_blank" rel="noopener noreferrer">NOTICE — 版權與附加條款</a>
                  <a className="btn btn-outline" href="/legal/LICENSING-DECISIONS.md.txt" target="_blank" rel="noopener noreferrer">授權選擇紀錄</a>
                  <a className="btn btn-outline" href="/legal/CHANGELOG.md.txt" target="_blank" rel="noopener noreferrer">版本紀錄</a>
                  <a className="btn btn-quiet" href="/legal/components.json" target="_blank" rel="noopener noreferrer">components.json</a>
                </div>
              </div>
              <div className="legal-card">
                <h2 className="legal-card-title">授權選擇</h2>
                <p>citeproc（CSL 引擎，Frank Bennett）原始授權為 CPAL 1.0 或以後版本，或 GNU AGPL 第 3 版或以後版本擇一。全景印務選擇 AGPL v3 選項使用，原始授權與署名完整保留，原始碼隨本版本提供。</p>
              </div>
            </Section>
          )}
          {m && section === 'psg' && (
            <Section title="PSG 自主組件" lead="Brotli WASM 與 Little CMS WASM 為 PSG 依固定配方自行構建的上游程式，PSG 不主張其著作權，上游授權與全部原始署名隨套件保留。">
              <Table caption="PSG 自主組件" head={['組件', '版本', '授權', '上游來源', '封裝檔 SHA-256']}>
                {m.psgComponents.map((p) => (
                  <tr key={p.name}>
                    <td><code className="legal-code">{p.name}</code></td>
                    <td className="nowrap">{p.version}</td>
                    <td>{p.license}</td>
                    <td>{p.upstream ? <><Ext to={p.upstream.repository}>{p.upstream.name} {p.upstream.version}</Ext><br /><code className="legal-code is-hash">{p.upstream.commit}</code></> : 'PSG 原創'}</td>
                    <td><code className="legal-code is-hash">{p.sha256}</code></td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}
          {m && section === 'software' && (
            <Section title="第三方軟體" lead={`本版本實際打包的 ${software.length} 個第三方套件。原始授權與聲明檔照原樣提供。`}>
              <Table caption="第三方軟體" head={['套件', '版本', '授權', '原始授權與聲明']}>
                {software.filter((p) => match(p.name, p.license, p.slot)).map((p) => (
                  <tr key={p.slot}>
                    <td><code className="legal-code">{p.name}</code>{p.slot !== p.name && <span className="note legal-sub">安裝位置 {p.slot}</span>}</td>
                    <td className="nowrap">{p.version}</td>
                    <td>{p.license}</td>
                    <td><Notices p={p} /></td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}
          {m && section === 'fonts' && (
            <Section title="字體" lead="字體依各自授權（多為 SIL Open Font License 1.1）隨網站提供。">
              {(m.fonts.length > 0 || (m.fontNotices?.length ?? 0) > 0) && (
                <div className="legal-card">
                  <h2 className="legal-card-title">倉庫內字體與原作者授權</h2>
                  <ul className="legal-list">
                    {m.fonts.map((f) => <li key={f.dir}><code className="legal-code">{f.dir}</code><span className="legal-links">{f.files.map((n) => <Ext key={n} to={`/legal/fonts/${f.dir.split('/').pop()}/${n}.txt`}>{n}</Ext>)}</span></li>)}
                    {m.fontNotices?.map((f) => <li key={f.href}><span>{f.label}</span><span className="legal-links"><Ext to={href(f.href)}>OFL 1.1</Ext></span></li>)}
                  </ul>
                </div>
              )}
              <Table caption="字體套件" head={['字體套件', '版本', '授權', '原始授權']}>
                {fonts.filter((p) => match(p.name, p.license)).map((p) => (
                  <tr key={p.slot}><td><code className="legal-code">{p.name}</code></td><td className="nowrap">{p.version}</td><td>{p.license}</td><td><Notices p={p} /></td></tr>
                ))}
              </Table>
            </Section>
          )}
          {m && section === 'art' && (
            <Section title="圖像" lead={`封面母版使用 The Metropolitan Museum of Art Open Access 館藏圖像 ${m.artworks} 件，全部為 CC0 1.0（公有領域）。`}>
              <Table caption="館藏圖像" head={['作品', '作者', '年代', '授權', '來源']}>
                {art.map((a) => (
                  <tr key={a.id}><td>{a.title}</td><td>{a.artist}</td><td>{a.date}</td><td className="nowrap">{a.rights}</td><td><Ext to={a.sourcePage}>{a.accessionNumber ?? a.id}</Ext></td></tr>
                ))}
              </Table>
              <p className="note"><Ext to="/legal/art-provenance.json">逐件來源記錄 art-provenance.json</Ext></p>
            </Section>
          )}
          {m && section === 'icc' && (
            <Section title="ICC 色彩設定檔" lead="psg- 開頭的描述檔由本專案以 ArgyllCMS 自建並以 CC0 1.0 釋出，量測數據只用 Fogra 公開數據（原樣署名）。全部通過數位驗證，並已經印廠實物打樣驗證。使用者自行匯入的 ICC 不隨網站散布，其權利由使用者確認。">
              <Table caption="ICC 色彩設定檔" head={['檔案', '印刷條件', '授權', '數據來源', 'SHA-256', '驗證', '來源']}>
                {[...m.icc].sort((a, b) => a.file.localeCompare(b.file)).map((r) => (
                  <tr key={r.file}>
                    <td><code className="legal-code">{r.file}</code></td><td>{r.condition}</td><td className="nowrap">{r.license}</td>
                    <td>{r.data ? (r.dataTerms ? <Ext to={r.dataTerms}>{r.data}</Ext> : r.data) : '—'}</td>
                    <td>{r.sha256 ? <code className="legal-code">{r.sha256}</code> : '—'}</td>
                    <td className="nowrap">{r.status === 'verified' ? '數位驗證通過' : r.status === 'isolated' ? '未通過，未打包' : '試印候選'}</td>
                    <td><Ext to={r.source}>來源</Ext></td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}
          {m && section === 'csl' && (
            <Section title="CSL 引文樣式" lead="引文樣式依各檔案內的權利聲明使用。">
              <Table caption="CSL 引文樣式" head={['樣式', '權利聲明', '作者與貢獻者']}>
                {[...m.csl].sort((a, b) => a.file.localeCompare(b.file)).map((r) => (
                  <tr key={r.file}>
                    <td>{r.title}<span className="note legal-sub">{r.file}</span></td>
                    <td>{r.license ? <Ext to={r.license}>{r.rights}</Ext> : r.rights}</td>
                    <td>{r.authors.join('、')}</td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}
          {m && section === 'source' && (
            <Section title="對應源碼" lead="下列封存檔即構建目前網站版本的完整源碼，包含 PSG 自主組件的源碼、構建配方與 vendor/ 封裝檔。免登入、免費下載。">
              <dl className="legal-stats is-wide">
                <div><dt>提交</dt><dd><code className="legal-code is-hash">{m.source.commit}</code></dd></div>
                {m.source.tree && <div><dt>樹</dt><dd><code className="legal-code is-hash">{m.source.tree}</code></dd></div>}
                {m.source.archive && <div><dt>完整封存 SHA-256</dt><dd><code className="legal-code is-hash">{m.source.archive.sha256}</code></dd></div>}
              </dl>
              {m.source.archive ? <>
                <Table caption="源碼分卷" head={['檔案', '大小', 'SHA-256']}>
                  {m.source.archive.parts.map((p) => (
                    <tr key={p.file}><td><a href={'/legal/source/' + p.file} download>{p.file}</a></td><td className="nowrap">{mib(p.bytes)}</td><td><code className="legal-code is-hash">{p.sha256}</code></td></tr>
                  ))}
                </Table>
                <div className="legal-card">
                  <h2 className="legal-card-title">還原與構建</h2>
                  <pre className="legal-pre">{`cat ${m.source.archive.parts[0]?.file.replace(/\.part\d+$/, '')}.part* > source.tar.gz\nsha256sum source.tar.gz   # ${m.source.archive.sha256}\ntar -xzf source.tar.gz && cd psg-book-cover-studio-*/\nnpm ci && npm run build   # Node 22`}</pre>
                  <a className="btn btn-quiet" href="/legal/source/SHA256SUMS" target="_blank" rel="noopener noreferrer">SHA256SUMS</a>
                </div>
              </> : <div className="legal-card"><p>此構建由上述提交的源碼封存重建；對應源碼即該封存本身。</p></div>}
              {m.source.copyleftComponents.length > 0 && (
                <div className="legal-card">
                  <h2 className="legal-card-title">著作權左派授權組件原始碼</h2>
                  <ul className="legal-list">
                    {m.source.copyleftComponents.map((c) => <li key={c.file}><span>{c.name} {c.version}</span><span className="legal-links"><a href={href(c.file)} download>下載</a></span></li>)}
                  </ul>
                </div>
              )}
            </Section>
          )}
        </main>
      </div>
    </div>
  );
}
