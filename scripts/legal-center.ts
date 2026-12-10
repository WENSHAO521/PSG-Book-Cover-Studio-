import type { Plugin } from 'vite';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/**
 * 法律與授權中心（/legal/）。
 *
 * 內容全部由「這一次正式構建實際打包的模組」推導，不讀任何手寫清單：
 * - 主程式與 Worker 兩個 Rollup 圖裡出現的 npm 套件 → 名稱、版本、授權宣告與套件內原始授權檔；
 * - 打包進來的字體、ICC、CSL、館藏圖像 → 對應的來源與授權記錄；
 * - PSG 自主構建組件 → vendor/psg-packages.json（含封裝檔摘要）；
 * - 對應源碼 → 本次構建所在 Git 提交的完整源碼封存，與網站一起部署。
 *
 * 任何打包進來、卻找不到授權來源的字體、ICC 或圖像都會讓構建失敗（寧可不發布，也不發布無據的資源）。
 */

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COPYRIGHT = 'Copyright © 2026 Panorama Scholarly Group Limited.';
const PART_BYTES = 20 * 1024 * 1024; // Cloudflare Workers 靜態檔單檔上限 25 MiB
const NOTICE_FILE = /^(licen[cs]e|copying|notice|third-party-notices|authors|copyright)([-._].*)?$/i;
const COPYLEFT = /\b(A?GPL|LGPL|CPAL|MPL|EPL|EUPL|CDDL)\b/i;
/** A dual licence with a permissive option (e.g. "MIT OR GPL-3.0") is used under the permissive one. */
const isCopyleft = (license: string) => COPYLEFT.test(license) && !(/\bOR\b/i.test(license) && /\b(MIT|Apache|BSD|ISC)\b/i.test(license));
type Bundle = Record<string, { type: string; originalFileNames?: readonly string[] }>;
/** Assets referenced from CSS url() etc. are not Rollup modules; their source paths come from originalFileNames. */
const assetSources = (bundle: Bundle) => Object.values(bundle).flatMap((o) => (o.type === 'asset' ? o.originalFileNames ?? [] : []).map((f) => join(ROOT, f)));

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const clean = (id: string) => id.replace(/^\0/, '').split('?')[0]!.replaceAll('\\', '/');
const rel = (p: string) => relative(ROOT, p).split(sep).join('/');
const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 1 << 30 });

interface NpmPkg { dir: string; slot: string; name: string; version: string; license: string; author?: string; homepage?: string; notices: string[] }

function packageRoot(path: string): string | null {
  const i = path.lastIndexOf('/node_modules/');
  if (i < 0) return null;
  const rest = path.slice(i + '/node_modules/'.length).split('/');
  const n = rest[0]?.startsWith('@') ? 2 : 1;
  return path.slice(0, i) + '/node_modules/' + rest.slice(0, n).join('/');
}

function noticeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isFile() && NOTICE_FILE.test(d.name)) out.push(d.name);
    if (d.isDirectory() && /^licen[cs]es$/i.test(d.name)) {
      const walk = (p: string) => { for (const e of readdirSync(join(dir, p), { withFileTypes: true })) { if (e.isDirectory()) walk(p + '/' + e.name); else out.push(p + '/' + e.name); } };
      walk(d.name);
    }
  }
  return out.sort();
}

function readPkg(dir: string): NpmPkg {
  const meta = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const author = typeof meta.author === 'string' ? meta.author : meta.author?.name;
  const repo = typeof meta.repository === 'string' ? meta.repository : meta.repository?.url;
  const lic = typeof meta.license === 'string' ? meta.license : meta.license?.type ?? (meta.licenses ?? []).map((l: { type: string }) => l.type).join(' OR ');
  return { dir, slot: rel(dir).replace(/^.*node_modules\//, ''), name: meta.name, version: meta.version, license: lic || '（未宣告）', author, homepage: meta.homepage ?? repo, notices: noticeFiles(dir) };
}

/** 依路徑找 ICC 來源記錄。 */
function iccRecords() {
  const map = new Map<string, { license: string; source: string; condition?: string; data?: string; dataTerms?: string; sha256?: string; status?: string }>();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'src/icc/resource-manifest.json'), 'utf8'));
  for (const p of manifest.profiles ?? []) map.set(basename(p.path), { license: p.license, source: p.source, condition: p.condition });
  const intl = JSON.parse(readFileSync(join(ROOT, 'src/icc/international-candidates.json'), 'utf8'));
  for (const p of intl.candidates ?? []) map.set(p.file, { license: p.license, source: p.source, condition: p.condition });
  // PSG Open Color Profiles 2.0：本專案以 ArgyllCMS 自建（scripts/icc-build），數據來源與驗證狀態取自 manifest。
  const v2 = JSON.parse(readFileSync(join(ROOT, 'src/icc/open-v2/manifest.json'), 'utf8'));
  const v2report = JSON.parse(readFileSync(join(ROOT, 'src/icc/open-v2/verification-report.json'), 'utf8'));
  const sources = JSON.parse(readFileSync(join(ROOT, 'scripts/icc-build/sources.json'), 'utf8'));
  for (const [id, p] of Object.entries<{ file: string; description: string; sha256: string; input: { name: string; publisher: string; aims?: string } }>(v2.profiles)) {
    const data = p.input.publisher === 'Fogra' ? `Fogra ${p.input.name}` : `PSG ${p.input.name}（以 Fogra 數據為底，對齊公開目標值）`;
    map.set(p.file, {
      license: 'CC0-1.0', source: '#/legal/source', condition: p.description, data,
      dataTerms: sources.data['fogra-archive'].terms, sha256: p.sha256,
      status: v2report.profiles[id]?.pass === true ? 'verified' : 'isolated',
    });
  }
  return map;
}

function cslRights(path: string) {
  const xml = readFileSync(path, 'utf8');
  const pick = (re: RegExp) => xml.match(re)?.[1]?.replace(/\s+/g, ' ').trim();
  return {
    title: pick(/<title>([\s\S]*?)<\/title>/),
    rights: pick(/<rights[^>]*>([\s\S]*?)<\/rights>/),
    license: xml.match(/<rights[^>]*license="([^"]+)"/)?.[1],
    authors: [...xml.matchAll(/<(?:author|contributor)>[\s\S]*?<name>([\s\S]*?)<\/name>/g)].map((m) => m[1]!.trim()),
  };
}

export function legalCenter(): { main: Plugin; worker: Plugin } {
  const workerIds = new Set<string>();
  const worker: Plugin = {
    name: 'psg-legal-center-worker',
    apply: 'build',
    generateBundle(_o, bundle) { for (const id of [...this.getModuleIds(), ...assetSources(bundle as Bundle)]) workerIds.add(id); },
  };
  const main: Plugin = {
    name: 'psg-legal-center',
    apply: 'build',
    generateBundle(_o, bundle) {
      const emit = (fileName: string, source: string | Uint8Array) => {
        if (Object.hasOwn(bundle, fileName)) throw new Error('Conflicting legal asset: ' + fileName);
        this.emitFile({ type: 'asset', fileName, source });
      };
      const ids = new Set([...this.getModuleIds(), ...assetSources(bundle as Bundle), ...workerIds].map(clean).filter((p) => p.startsWith('/')));
      const appPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

      // ---------- 對應源碼 ----------
      // 在 Git 工作副本中構建：把 HEAD 完整封存並隨網站部署。
      // 從源碼封存本身重建（沒有 .git）：SOURCE_COMMIT 由 git archive 填入提交，
      // 此時不再重新封存，頁面指向原封存。正式部署（CI）必須有 Git。
      let commit: string, tree = '', dirty = false, archiveSha = '', archiveBytes = 0, fromArchive = false;
      const parts: { file: string; bytes: number; sha256: string }[] = [];
      let stem = '';
      try {
        commit = git('rev-parse', 'HEAD').toString().trim();
      } catch {
        const recorded = readFileSync(join(ROOT, 'SOURCE_COMMIT'), 'utf8').trim();
        if (process.env.CI || process.env.WORKERS_CI || !/^[0-9a-f]{40}$/.test(recorded)) throw new Error('Legal center: production builds must run in a Git checkout');
        commit = recorded;
        fromArchive = true;
      }
      if (!fromArchive) {
        tree = git('rev-parse', 'HEAD^{tree}').toString().trim();
        dirty = git('status', '--porcelain', '--untracked-files=no').toString().trim() !== '';
        stem = `psg-book-cover-studio-${appPkg.version}-${commit.slice(0, 12)}`;
        const archive = gzipSync(git('archive', '--format=tar', `--prefix=${stem}/`, 'HEAD'), { level: 9 });
        for (let o = 0, i = 0; o < archive.length; o += PART_BYTES, i++) {
          const chunk = archive.subarray(o, o + PART_BYTES);
          const file = `${stem}.tar.gz.part${String(i).padStart(2, '0')}`;
          emit('legal/source/' + file, chunk);
          parts.push({ file, bytes: chunk.length, sha256: sha256(chunk) });
        }
        archiveSha = sha256(archive);
        archiveBytes = archive.length;
      }

      // ---------- npm 組件（實際打包） ----------
      const pkgs = new Map<string, NpmPkg>();
      for (const id of ids) {
        const root = packageRoot(id);
        if (root && !pkgs.has(root) && existsSync(join(root, 'package.json'))) pkgs.set(root, readPkg(root));
      }
      const npm = [...pkgs.values()].sort((a, b) => a.name.localeCompare(b.name));
      const slug = (p: NpmPkg) => (p.name + '@' + p.version).replace(/[^A-Za-z0-9@._-]+/g, '_');
      for (const p of npm) for (const f of p.notices) emit(`legal/third-party/${slug(p)}/${f}.txt`, readFileSync(join(p.dir, f)));
      // 著作權左派組件（如 citeproc）：同時提供其原始碼封存
      const copyleft = npm.filter((p) => isCopyleft(p.license) && !p.name.startsWith('@psg/'));
      const copyleftSources = copyleft.map((p) => {
        const tar = execFileSync('tar', ['-cf', '-', '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '-C', dirname(p.dir), basename(p.dir)], { maxBuffer: 1 << 30 });
        const gz = gzipSync(tar, { level: 9 });
        const file = `legal/source/third-party/${slug(p)}.tar.gz`;
        emit(file, gz);
        return { name: p.name, version: p.version, file: file.replace('legal/', './'), sha256: sha256(gz) };
      });

      // ---------- PSG 自主構建組件 ----------
      const psg = JSON.parse(readFileSync(join(ROOT, 'vendor/psg-packages.json'), 'utf8')).packages as { name: string; version: string; archive: string; sha256: string }[];
      const release = JSON.parse(readFileSync(join(ROOT, 'packages/psg-release-manifest.json'), 'utf8')).components;
      for (const p of psg) if (!npm.some((n) => n.name === p.name && n.version === p.version)) throw new Error('Legal center: PSG component not in build: ' + p.name);

      // ---------- 倉庫內資源 ----------
      const icc = iccRecords();
      const iccRows: { file: string; license: string; source: string; condition?: string; data?: string; dataTerms?: string; sha256?: string; status?: string }[] = [];
      const fontDirs = new Set<string>();
      const cslRows: (ReturnType<typeof cslRights> & { file: string })[] = [];
      const art = new Set<string>();
      for (const id of ids) {
        if (id.includes('/node_modules/') || !id.startsWith(ROOT.replace(/\/$/, ''))) continue;
        const r = rel(id);
        if (r.endsWith('.icc')) {
          const rec = icc.get(basename(r));
          if (!rec) throw new Error('Legal center: ICC profile without licence record: ' + r);
          iccRows.push({ file: basename(r), ...rec });
        } else if (r.startsWith('src/fonts/') && /\.(woff2?|ttf|otf)$/.test(r)) fontDirs.add(r.split('/').slice(0, 3).join('/'));
        else if (r.endsWith('.csl')) cslRows.push({ file: basename(r), ...cslRights(id) });
        else if (r.startsWith('src/cover/masters/art/') && /\.(jpe?g|png|webp)$/.test(r)) art.add(r);
      }
      const fontNotes = [...fontDirs].sort().map((d) => {
        const files = readdirSync(join(ROOT, d)).filter((f) => NOTICE_FILE.test(f) || /^readme\.md$/i.test(f) || /OFL|license/i.test(f));
        if (!files.length) throw new Error('Legal center: bundled fonts without licence notes: ' + d);
        for (const f of files) emit(`legal/fonts/${basename(d)}/${f}.txt`, readFileSync(join(ROOT, d, f)));
        return { dir: d, files };
      });
      const fontNotices: { label: string; href: string }[] = [];
      for (const [id, label] of [['chiron-hei-hk', '昭源黑體 Chiron Hei HK（原作者官方授權）'], ['chiron-sung-hk', '昭源宋體 Chiron Sung HK（原作者官方授權）']] as const) {
        if (!npm.some((p) => p.name === id + '-webfont-truetype')) continue;
        emit(`legal/fonts/${id}-OFL.txt`, readFileSync(join(ROOT, 'docs/third-party-notices', id + '-official-OFL-review.md')));
        fontNotices.push({ label, href: `./fonts/${id}-OFL.txt` });
      }
      const provenance = JSON.parse(readFileSync(join(ROOT, 'src/cover/masters/art/provenance.json'), 'utf8')) as { id: string; title: string; artist?: string; rights: string; sourcePage: string }[];
      if (art.size) emit('legal/art-provenance.json', readFileSync(join(ROOT, 'src/cover/masters/art/provenance.json')));
      const artBad = provenance.filter((a) => a.rights !== 'CC0-1.0');
      if (art.size && artBad.length) throw new Error('Legal center: non-CC0 artwork in provenance: ' + artBad.map((a) => a.id).join(', '));

      // ---------- 應用程式授權文件 ----------
      for (const name of ['LICENSE', 'NOTICE']) emit(`legal/${name}.txt`, readFileSync(join(ROOT, name)));
      emit('legal/CHANGELOG.md.txt', readFileSync(join(ROOT, 'CHANGELOG.md')));
      emit('legal/LICENSING-DECISIONS.md.txt', readFileSync(join(ROOT, 'docs/licensing-decisions.md')));

      const manifest = {
        schemaVersion: 1, product: '全景印務 PSG Book Cover Studio', version: appPkg.version, copyright: COPYRIGHT, license: appPkg.license,
        source: { commit, tree, dirty, fromArchive, archive: fromArchive ? null : { sha256: archiveSha, bytes: archiveBytes, parts }, copyleftComponents: copyleftSources },
        psgComponents: psg.map((p) => ({ ...p, upstream: release[p.name]?.upstream ?? null, license: release[p.name]?.license })),
        npm: npm.map((p) => ({ name: p.name, version: p.version, slot: p.slot, license: p.license, notices: p.notices.map((f) => `./third-party/${slug(p)}/${f}.txt`) })),
        fonts: fontNotes, fontNotices, icc: iccRows, csl: cslRows, artworks: art.size ? provenance.length : 0,
      };
      emit('legal/components.json', JSON.stringify(manifest, null, 2) + '\n');
      emit('legal/source/SHA256SUMS', [...parts.map((p) => `${p.sha256}  ${p.file}`), ...(fromArchive ? [] : [`${archiveSha}  ${stem}.tar.gz`]), ...copyleftSources.map((c) => `${c.sha256}  ${c.file.replace('./source/', '')}`)].join('\n') + '\n');

      const row = (cells: unknown[]) => '<tr>' + cells.map((c) => `<td>${c}</td>`).join('') + '</tr>';
      const links = (p: NpmPkg) => p.notices.length ? p.notices.map((f) => `<a href="./third-party/${esc(slug(p))}/${esc(f)}.txt">${esc(f)}</a>`).join('<br>') : '<span class="muted">套件未附授權檔，依 package.json 宣告</span>';
      const isFont = (p: NpmPkg) => /^@fontsource|webfont|font/i.test(p.name);
      const table = (head: string[], rows: string[]) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
      const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>全景印務 — 法律與授權中心 / Legal Center</title>
<meta name="author" content="Panorama Scholarly Group Limited">
<script>location.replace('/#/legal' + (location.hash && location.hash !== '#copyright' ? '/' + ({'#license':'license','#psg':'psg','#npm':'software','#fonts':'fonts','#art':'art','#icc':'icc','#csl':'csl','#decisions':'license','#source':'source'}[location.hash] || '') : ''));</script>
<style>
body{font:15px/1.7 system-ui,-apple-system,"Noto Sans TC",sans-serif;color:#1f2a28;background:#F4F5F0;margin:0}
main{max-width:64rem;margin:0 auto;padding:2.5rem 1.25rem 4rem}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.15rem;margin:2.5rem 0 .5rem;padding-top:1rem;border-top:1px solid #d8ddd5}
a{color:#2f5d57;text-underline-offset:.2em}nav a{margin-right:1rem;white-space:nowrap}
table{border-collapse:collapse;width:100%;font-size:.86rem}th,td{text-align:left;vertical-align:top;padding:.4rem .5rem;border-bottom:1px solid #e1e5de}
th{font-weight:600;background:#eceee7}.scroll{overflow-x:auto}.muted{color:#6b7570}code{font-size:.85em;word-break:break-all}
.meta{color:#4A746E}
</style></head><body><main>
<p class="meta">全景印務 ${esc(appPkg.version)} · 構建提交 <code>${esc(commit)}</code>${dirty ? '（含未提交修改的本機構建）' : ''}</p>
<h1>法律與授權中心 <span class="muted" lang="en">/ Legal Center</span></h1>
<nav><a href="#copyright">版權</a><a href="#license">軟體授權</a><a href="#psg">PSG 自主組件</a><a href="#npm">第三方組件</a><a href="#fonts">字體</a><a href="#art">圖像</a><a href="#icc">ICC</a><a href="#csl">CSL</a><a href="#decisions">授權選擇</a><a href="#source">對應源碼</a></nav>

<h2 id="copyright">產品版權聲明</h2>
<p>${esc(COPYRIGHT)}</p>
<p>全景印務（PSG Book Cover Studio）為 <a href="https://panorama-sg.com/">Panorama Scholarly Group Limited</a>（PSG）旗下產品。此版權聲明只涵蓋 PSG 自有的原創軟體、網站設計與品牌資源；第三方程式碼、字體、ICC、CSL、圖像等資源的權利屬於各自權利人，依下列各自授權使用。</p>
<p class="muted">歷史署名（保留，依 NOTICE 第 7 條附加條款）：Based on PSG Book Cover Studio, © 全景印務。「全景印務」名稱與標誌不在開源授權範圍內。</p>

<h2 id="license">軟體授權條款</h2>
<p>本程式依 GNU Affero General Public License 第 3 版（<strong>${esc(appPkg.license)}</strong>）及 NOTICE 所載第 7 條附加條款授權。透過網路使用本程式的使用者，可於本頁<a href="#source">下載本版本完整對應源碼</a>。</p>
<ul><li><a href="./LICENSE.txt">LICENSE — GNU AGPL v3</a></li><li><a href="./NOTICE.txt">NOTICE — 版權與附加條款</a></li><li><a href="./LICENSING-DECISIONS.md.txt">授權選擇紀錄</a></li><li><a href="./CHANGELOG.md.txt">版本紀錄 CHANGELOG</a></li><li><a href="./components.json">機器可讀清單 components.json</a></li></ul>

<h2 id="psg">PSG 自主構建組件與上游來源</h2>
${table(['組件', '版本', '授權', '上游來源', '封裝檔 SHA-256'], psg.map((p) => {
        const r = release[p.name] ?? {};
        const up = r.upstream ? `<a href="${esc(r.upstream.repository)}">${esc(r.upstream.name)} ${esc(r.upstream.version)}</a><br><code>${esc(r.upstream.commit)}</code>` : 'PSG 原創（取代 ' + esc(r.replaces) + '）';
        return row([`<code>${esc(p.name)}</code>`, esc(p.version), esc(r.license), up, `<code>${esc(p.sha256)}</code>`]);
      }))}
<p class="muted">Brotli WASM 與 Little CMS WASM 為 PSG 依固定配方自行構建的上游程式，PSG 不主張其著作權，上游授權與全部原始署名隨套件保留；構建配方與驗收紀錄見源碼中的 <code>packages/</code>。</p>

<h2 id="npm">第三方軟體組件（本版本實際打包，共 ${npm.filter((p) => !isFont(p)).length} 個）</h2>
${table(['套件', '版本', '授權宣告', '原始授權與聲明'], npm.filter((p) => !isFont(p)).map((p) => row([`<code>${esc(p.name)}</code>${p.slot !== p.name ? `<br><span class="muted">安裝位置 ${esc(p.slot)}</span>` : ''}`, esc(p.version), esc(p.license), links(p)])))}

<h2 id="fonts">字體及圖形資源授權</h2>
${table(['字體套件', '版本', '授權', '原始授權'], npm.filter(isFont).map((p) => row([`<code>${esc(p.name)}</code>`, esc(p.version), esc(p.license), links(p)])))}
${fontNotes.length ? '<p>倉庫內字體：</p><ul>' + fontNotes.map((f) => `<li><code>${esc(f.dir)}</code>：${f.files.map((n) => `<a href="./fonts/${esc(basename(f.dir))}/${esc(n)}.txt">${esc(n)}</a>`).join('、')}</li>`).join('') + '</ul>' : ''}
${npm.some((p) => /^chiron-/.test(p.name)) ? '<p>昭源字體原作者官方授權：<a href="./fonts/chiron-hei-hk-OFL.txt">昭源黑體 OFL 1.1</a>、<a href="./fonts/chiron-sung-hk-OFL.txt">昭源宋體 OFL 1.1</a></p>' : ''}

<h2 id="art">圖像資源</h2>
<p>封面母版使用 The Metropolitan Museum of Art Open Access 館藏圖像 ${provenance.length} 件，全部為 CC0 1.0（公有領域）。逐件館藏編號、作者與來源見 <a href="./art-provenance.json">art-provenance.json</a>。</p>

<h2 id="icc">ICC 色彩設定檔授權</h2>
${table(['檔案', '印刷條件', '授權', '來源'], iccRows.sort((a, b) => a.file.localeCompare(b.file)).map((r) => row([`<code>${esc(r.file)}</code>`, esc(r.condition), esc(r.license), `<a href="${esc(r.source)}">來源</a>`])))}
<p class="muted">使用者自行匯入的 ICC 設定檔不隨本網站散布，其權利由使用者自行確認。</p>

<h2 id="csl">CSL 引文樣式</h2>
${table(['檔案', '標題', '權利聲明', '作者／貢獻者'], cslRows.sort((a, b) => a.file.localeCompare(b.file)).map((r) => row([`<code>${esc(r.file)}</code>`, esc(r.title), r.license ? `<a href="${esc(r.license)}">${esc(r.rights)}</a>` : esc(r.rights), esc(r.authors.join('、'))])))}

<h2 id="decisions">授權選擇紀錄</h2>
<p>citeproc（CSL 引擎，Frank Bennett）原始授權為 CPAL 1.0 或以後版本，或 GNU AGPL 第 3 版或以後版本之選擇。全景印務選擇 <strong>AGPL v3</strong> 選項使用，原始授權與署名完整保留；其原始碼一併於下方提供。完整紀錄見 <a href="./LICENSING-DECISIONS.md.txt">授權選擇紀錄</a>。</p>

<h2 id="source">對應源碼下載</h2>
<p>本網站目前運行的版本為提交 <code>${esc(commit)}</code>（樹 <code>${esc(tree)}</code>）。下列封存檔即構建此版本的完整源碼，包含 PSG 自主組件的源碼、構建配方與 <code>vendor/</code> 中的封裝檔。免登入、免費下載。</p>
${fromArchive ? '<p>此構建由上述提交的源碼封存重建；對應源碼即該封存本身，可於原部署網站的本頁下載。</p>' : table(['檔案', '大小', 'SHA-256'], parts.map((p) => row([`<a href="./source/${esc(p.file)}">${esc(p.file)}</a>`, (p.bytes / 1048576).toFixed(1) + ' MiB', `<code>${esc(p.sha256)}</code>`]))) + `<p>合併還原：<code>cat ${esc(stem)}.tar.gz.part* &gt; ${esc(stem)}.tar.gz</code>，完整檔 SHA-256 <code>${esc(archiveSha)}</code>；全部摘要見 <a href="./source/SHA256SUMS">SHA256SUMS</a>。構建：<code>npm ci &amp;&amp; npm run build</code>（Node 22）。</p>`}
${copyleftSources.length ? '<p>以著作權左派授權打包的第三方組件原始碼：' + copyleftSources.map((c) => `<a href="${esc(c.file)}">${esc(c.name)} ${esc(c.version)}</a>`).join('、') + '</p>' : ''}
<p><a href="../">返回全景印務</a></p>
</main></body></html>
`;
      emit('legal/index.html', html);
    },
  };
  return { main, worker };
}
