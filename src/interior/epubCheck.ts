import type { default as ZipArchive } from 'jszip';
import { jpegSize } from './epubAssets';
import { auditEpubChapter, type EpubAuditChapter } from './epubAudit';
import {parsePinnedBookFamily} from '../core/onlineFontReference';
import {validateOflNotice} from '../core/onlineFontPreview';

export interface EpubCheck {
  errors: string[];
  warnings: string[];
}

/** 檢查打包內容及內部參照；此檢查不取代 EPUBCheck 或閱讀器驗收。 */
export async function checkEpub(bytes: Uint8Array, requireCover = true, expected?: readonly EpubAuditChapter[]): Promise<EpubCheck> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (message: string) => { if (!errors.includes(message)) errors.push(message); };
  if (bytes.length < 30 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
    return { errors: ['檔案不是有效的 EPUB ZIP'], warnings };
  }
  const nameLength = bytes[26]! | bytes[27]! << 8;
  const first = new TextDecoder().decode(bytes.slice(30, 30 + nameLength));
  if (first !== 'mimetype' || bytes[8] !== 0 || bytes[9] !== 0) fail('mimetype 必須是第一個且未壓縮的檔案');
  const { default: JSZip } = await import('jszip');
  let zip: ZipArchive;
  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  } catch {
    return { errors: [...errors, 'EPUB ZIP 校驗失敗'], warnings };
  }
  const getText = async (name: string) => zip.file(name)?.async('string');
  if (await getText('mimetype') !== 'application/epub+zip') fail('mimetype 內容錯誤');
  const parse = async (name: string) => {
    const text = await getText(name);
    if (text === undefined) { fail('缺少檔案：' + name); return null; }
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.getElementsByTagName('parsererror').length) { fail('XML 格式錯誤：' + name); return null; }
    return xml;
  };
  const container = await parse('META-INF/container.xml');
  const packageName = container?.getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path');
  if (!packageName || packageName.startsWith('/') || packageName.includes('..')) {
    fail('EPUB 容器缺少有效的 package 路徑');
    return { errors, warnings };
  }
  const opf = await parse(packageName);
  if (!opf) return { errors, warnings };
  const base = new URL(packageName, 'https://epub.invalid/');
  const resolve = (ref: string, from: URL) => {
    try {
      const url = new URL(ref, from);
      if (url.origin !== base.origin) return null;
      return { path: decodeURIComponent(url.pathname.slice(1)), fragment: decodeURIComponent(url.hash.slice(1)) };
    } catch { return null; }
  };
  const items = new Map<string, { path: string; type: string; properties: string[] }>();
  const paths = new Set<string>();
  for (const item of [...opf.getElementsByTagNameNS('*', 'item')]) {
    const id = item.getAttribute('id') ?? '';
    const href = item.getAttribute('href') ?? '';
    const target = resolve(href, base);
    if (!id || !target || items.has(id) || paths.has(target.path)) { fail('manifest 存在重複或無效的項目'); continue; }
    items.set(id, { path: target.path, type: item.getAttribute('media-type') ?? '', properties: (item.getAttribute('properties') ?? '').split(/\s+/) });
    paths.add(target.path);
    if (!zip.file(target.path)) fail('manifest 檔案遺失：' + target.path);
  }
  for (const ref of [...opf.getElementsByTagNameNS('*', 'itemref')]) {
    const id = ref.getAttribute('idref') ?? '';
    if (!items.has(id)) fail('spine 指向不存在的項目：' + id);
  }
  const nav = [...items.values()].filter((item) => item.properties.includes('nav'));
  if (nav.length !== 1) fail('導覽文件數量錯誤');
  const covers = [...items.values()].filter((item) => item.properties.includes('cover-image'));
  if (requireCover && covers.length !== 1) fail('缺少電子書封面');
  if (covers.length > 1) fail('封面圖片重複');
  if (covers[0]) {
    const img = await zip.file(covers[0].path)?.async('uint8array');
    if (!img || covers[0].type !== 'image/jpeg' || !jpegSize(img)) fail('封面 JPEG 無法辨識');
  }

  // Font URLs in our generated stylesheet must resolve to packaged manifest
  // resources, not external files that fail during offline reading.
  const fontItems=new Map([...items.values()].map(item=>[item.path,item.type]));
  const checkedLicenses=new Set<string>();
  for (const item of items.values()) {
    if (item.type !== 'text/css') continue;
    const css = await zip.file(item.path)?.async('string') ?? '';
    for(const match of css.matchAll(/@font-face\s*\{([^{}]*)\}/gi)){
      const rule=match[1]!;
      const family=/font-family\s*:\s*["'](PSG Online [^"']+)["']/i.exec(rule)?.[1];
      if(!family)continue;
      const pin=parsePinnedBookFamily(family);
      if(!pin){fail('EPUB 線上字體缺少固定資源指紋：'+family);continue;}
      const src=/(?:^|;)\s*src\s*:\s*url\(\s*["']?(fonts\/[a-zA-Z0-9_-]+\.woff2)["']?\s*\)\s*format\(["']woff2["']\)\s*(?:;|$)/i.exec(rule)?.[1];
      const target=src?resolve(src,new URL(item.path,'https://epub.invalid/')):null;
      if(!target||fontItems.get(target.path)!=='font/woff2'||!zip.file(target.path))fail('EPUB 固定字體缺少本機 WOFF2 manifest 資源：'+pin.font);
      const license='META-INF/psg-font-licenses/'+pin.font.replaceAll(':','-')+'-'+pin.onlinePin.manifestSha256+'.txt';
      if(!checkedLicenses.has(license)){
        checkedLicenses.add(license);
        try{validateOflNotice(await getText(license)??'');}catch{fail('EPUB 固定字體缺少有效 OFL 授權：'+pin.font);}
      }
    }
    for (const match of css.matchAll(/url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/gi)) {
      const target = resolve(match[1]!,new URL(item.path,'https://epub.invalid/'));
      if (!target || !paths.has(target.path) || !zip.file(target.path)) { fail('EPUB 字體資源遺失：' + match[1]); continue; }
      const bytes = await zip.file(target.path)!.async('uint8array');
      if (String.fromCharCode(...bytes.slice(0,4)) !== 'wOF2') fail('EPUB 字體資源格式不符：' + match[1]);
    }
  }

  const parsed = new Map<string, Document>();
  for (const item of items.values()) {
    if (item.type !== 'application/xhtml+xml' && item.type !== 'image/svg+xml' && item.type !== 'application/x-dtbncx+xml') continue;
    const xml = await parse(item.path);
    if (!xml) continue;
    parsed.set(item.path, xml);
    const ids = new Set<string>();
    for (const el of [...xml.getElementsByTagName('*')]) {
      const id = el.getAttribute('id');
      if (id && ids.has(id)) fail('文件含重複 id：' + item.path + '#' + id);
      if (id) ids.add(id);
    }
  }
  for (const [path, xml] of parsed) {
    const source = new URL(path, 'https://epub.invalid/');
    for (const el of [...xml.getElementsByTagName('*')]) {
      const tag = el.localName;
      const ref = tag === 'content' ? el.getAttribute('src')
        : tag === 'img' || tag === 'script' ? el.getAttribute('src')
        : tag === 'a' || tag === 'link' || tag === 'image' ? (el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href')) : null;
      if (!ref) continue;
      if (/^https?:/i.test(ref) && tag === 'a') { warnings.push('含外部連結，離線閱讀時可能無法開啟'); continue; }
      if (/^(mailto|tel):/i.test(ref) && tag === 'a') continue;
      if (/^data:/i.test(ref) && tag === 'image') continue;
      const target = resolve(ref, source);
      if (!target || !zip.file(target.path) || !paths.has(target.path)) { fail('資源連結無效：' + path + ' → ' + ref); continue; }
      const doc = parsed.get(target.path);
      if (target.fragment && doc && ![...doc.getElementsByTagName('*')].some((node) => node.getAttribute('id') === target.fragment)) {
        fail('文件錨點不存在：' + path + ' → ' + ref);
      }
    }
  }
  if (expected) {
    const spine = Array.from(opf.getElementsByTagNameNS('*', 'itemref')).map(ref => items.get(ref.getAttribute('idref') ?? '')?.path);
    const chapters = spine.filter(path => path && /^OEBPS\/text\/ch\d+\.xhtml$/.test(path));
    if (chapters.length !== expected.length || expected.some((chapter, i) => chapter.path !== chapters[i])) fail('EPUB 正文章節順序或數量與書稿不一致');
    for (const chapter of expected) {
      const doc = parsed.get(chapter.path);
      if (!doc) fail('正文檔案遺失：' + chapter.path);
      else for (const error of auditEpubChapter(doc, chapter)) fail(error);
    }
  }
  return { errors, warnings: [...new Set(warnings)] };
}
