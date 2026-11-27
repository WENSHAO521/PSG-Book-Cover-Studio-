import { cnNumber, esc, textHTML } from './render';
import { STROKE_DATA, STROKE_FROM } from './strokes';
import { ORDER_ALPHABET, ORDER_DATA, ORDER_FROM, STROKE_BOUNDS } from './strokeorder';
/**
 * 解析詞表：一行一個詞。「孔丘、仲尼 = 孔子」把左邊各詞歸入右邊的索引詞；
 * 「改革!農村改革」只找最後一段「農村改革」，歸在「改革」之下；「陶淵明 → 陶潛」是參見條目；# 開頭為備註。
 */
export function parseTerms(text) {
    const rules = [];
    const refs = [];
    const seen = new Set();
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#'))
            continue;
        if (/→|->/.test(line)) {
            const [a, b] = line.split(/→|->/).map((x) => x.trim());
            if (a && b)
                refs.push(`${a}→${b}`);
            continue;
        }
        const eq = line.search(/[=＝]/);
        const key = normKey(eq >= 0 ? line.slice(eq + 1) : line);
        if (!key)
            continue;
        const finds = eq >= 0 ? line.slice(0, eq).split(/[,，、;；]/) : [key.split('!').pop()];
        for (const f of finds) {
            const t = f.trim();
            if (!t || seen.has(t))
                continue;
            seen.add(t);
            rules.push({ text: t, key });
        }
    }
    return { rules, refs };
}
const normKey = (k) => k.split(/[!！]/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('!');
const LATIN_EDGE = /[A-Za-z0-9]/;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 長詞優先；西文詞前後不能緊貼字母或數字（AI 不會匹配 MAIN）。 */
export function termMatcher(rules) {
    if (!rules.length)
        return null;
    const sorted = [...rules].sort((a, b) => b.text.length - a.text.length);
    const src = sorted
        .map((r) => {
        const body = escRe(r.text);
        const pre = LATIN_EDGE.test(r.text[0]) ? '(?<![A-Za-z0-9])' : '';
        const post = LATIN_EDGE.test(r.text[r.text.length - 1]) ? '(?![A-Za-z0-9])' : '';
        return pre + body + post;
    })
        .join('|');
    return { re: new RegExp(src, 'g'), keyOf: new Map(rules.map((r) => [r.text, r.key])) };
}
/** 在文字裡每個詞出現處前面插入索引標記（程式碼不標）。 */
export function markRuns(runs, m) {
    if (!m)
        return runs;
    const isText = (r) => !!r.t && !r.code && !r.fn && !r.br && !r.ix;
    const out = [];
    let i = 0;
    while (i < runs.length) {
        if (!isText(runs[i])) {
            out.push(runs[i]);
            i++;
            continue;
        }
        // 相連的文字段（粗體、強調等格式不同也算）合起來比對，詞可以跨格式，西文詞邊界也看整段
        let j = i;
        while (j < runs.length && isText(runs[j]))
            j++;
        const seg = runs.slice(i, j);
        const text = seg.map((r) => r.t).join('');
        const starts = [];
        const re = new RegExp(m.re.source, 'g');
        let hit;
        while ((hit = re.exec(text))) {
            if (!hit[0]) {
                re.lastIndex++;
                continue;
            }
            const key = m.keyOf.get(hit[0]);
            if (key)
                starts.push({ pos: hit.index, key });
        }
        let pos = 0;
        let k = 0;
        for (const r of seg) {
            const stop = pos + r.t.length;
            let from = pos;
            while (k < starts.length && starts[k].pos < stop) {
                const p = starts[k].pos;
                if (p > from)
                    out.push({ ...r, t: r.t.slice(from - pos, p - pos) });
                out.push({ t: '', ix: starts[k].key });
                from = p;
                k++;
            }
            if (from < stop)
                out.push(from === pos ? r : { ...r, t: r.t.slice(from - pos) });
            pos = stop;
        }
        i = j;
    }
    return out;
}
// ---------- 收集頁碼 ----------
/** 頁面 HTML 裡的索引標記。 */
export function marksIn(html) {
    const out = [];
    const re = /<span class="ip-ix" data-ix="([^"]*)"><\/span>/g;
    let m;
    while ((m = re.exec(html)))
        out.push(unesc(m[1]));
    return out;
}
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// ---------- 排序與分組 ----------
const unihanStrokes = (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    const i = cp - STROKE_FROM;
    if (i < 0 || i >= STROKE_DATA.length)
        return 0;
    return Number.parseInt(STROKE_DATA[i], 36) || 0;
};
const ALPHA_VALUE = new Map([...ORDER_ALPHABET].map((c, i) => [c, i]));
/** 全字庫筆順名次（依筆畫數、筆順 1橫 2豎 3撇 4點 5折排序）；全字庫沒有這個字時為 0。 */
export function cnsRank(ch) {
    const cp = ch.codePointAt(0) ?? 0;
    const i = (cp - ORDER_FROM) * 3;
    if (i < 0 || i + 3 > ORDER_DATA.length)
        return 0;
    return (ALPHA_VALUE.get(ORDER_DATA[i]) << 12) | (ALPHA_VALUE.get(ORDER_DATA[i + 1]) << 6) | ALPHA_VALUE.get(ORDER_DATA[i + 2]);
}
/** 由全字庫名次推回筆畫數。 */
function cnsStrokes(rank) {
    let lo = 0, hi = STROKE_BOUNDS.length - 1, n = 0;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (STROKE_BOUNDS[mid] <= rank) {
            n = mid + 1;
            lo = mid + 1;
        }
        else
            hi = mid - 1;
    }
    return n;
}
/** 筆畫數：全字庫有的字用全字庫筆順的筆數（和起筆排序一致），其餘用 Unihan。 */
const strokeOf = (ch, order = 'cns') => {
    if (order === 'cns') {
        const r = cnsRank(ch);
        if (r)
            return cnsStrokes(r);
    }
    return unihanStrokes(ch);
};
/** 漢字筆畫數；沒有資料（罕用字、非漢字）時為 0。 */
export const strokes = strokeOf;
const isHan = (ch) => /\p{Script=Han}/u.test(ch);
const PINYIN_LETTERS = 'ABCDEFGHJKLMNOPQRSTWXYZ';
/** ICU 拼音排序下各字母的第一個字：二分比對就能得到漢字的拼音首字母，和排序結果一致。 */
const PINYIN_BOUNDS = [...'阿八嚓哒妸发旮哈讥咔垃妈拏噢妑七呥仨他屲夕丫帀'];
let pinyinCollator = null;
let strokeCollator = null;
const collator = (kind) => {
    try {
        if (kind === 'pinyin')
            return (pinyinCollator ??= new Intl.Collator('zh-u-co-pinyin'));
        return (strokeCollator ??= new Intl.Collator('zh-Hant-u-co-stroke'));
    }
    catch {
        return new Intl.Collator();
    }
};
/** 漢字的拼音首字母（A–Z）。 */
export function pinyinLetter(ch) {
    const c = collator('pinyin');
    let g = '';
    for (let i = 0; i < PINYIN_BOUNDS.length; i++)
        if (c.compare(ch, PINYIN_BOUNDS[i]) >= 0)
            g = PINYIN_LETTERS[i];
    return g || 'A';
}
const firstChar = (s) => [...s.trim()][0] ?? '';
function groupOf(term, sort, script, en, order) {
    const ch = firstChar(term);
    if (/[A-Za-z]/.test(ch)) {
        const u = ch.toUpperCase();
        // 筆畫排序時西文條目排在漢字之後
        return { order: (sort === 'stroke' ? 1000 : 0) + u.charCodeAt(0), label: u };
    }
    if (isHan(ch)) {
        if (sort === 'pinyin') {
            const l = pinyinLetter(ch);
            return { order: l.charCodeAt(0), label: l };
        }
        const n = strokeOf(ch, order);
        if (!n)
            return { order: 999, label: en ? 'Other' : script === 'tc' ? '其他' : '其他' };
        return { order: n, label: `${cnNumber(n)}${script === 'tc' ? '畫' : '画'}` };
    }
    return { order: -1, label: en ? 'Symbols' : script === 'tc' ? '符號與數字' : '符号与数字' };
}
/**
 * 筆畫排序：逐字比筆畫數；同筆畫時，cns 依全字庫筆順逐筆比（先比起筆：橫、豎、撇、點、折），
 * icu 依瀏覽器內建的 Unicode 筆畫字序。都分不出時比碼位。
 */
function compareStroke(a, b, order = 'cns') {
    const A = [...a];
    const B = [...b];
    const c = collator('stroke');
    for (let i = 0; i < Math.min(A.length, B.length); i++) {
        if (A[i] === B[i])
            continue;
        const sa = isHan(A[i]) ? strokeOf(A[i], order) : 0;
        const sb = isHan(B[i]) ? strokeOf(B[i], order) : 0;
        if (sa !== sb)
            return sa - sb;
        if (order === 'cns') {
            const ra = cnsRank(A[i]), rb = cnsRank(B[i]);
            if (ra && rb)
                return ra - rb;
        }
        const k = c.compare(A[i], B[i]);
        if (k)
            return k;
        return A[i].codePointAt(0) - B[i].codePointAt(0);
    }
    return A.length - B.length;
}
export function compareTerms(a, b, sort, order = 'cns') {
    if (sort === 'stroke')
        return compareStroke(a, b, order);
    return collator('pinyin').compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}
/** 把各詞的出現頁與參見條目整理成分組、排序好的索引。 */
export function buildIndex(hits, refs, sort, script, en = false, order = 'cns') {
    const main = new Map();
    const entry = (t) => {
        let e = main.get(t);
        if (!e)
            main.set(t, (e = { term: t, hits: [], subs: [] }));
        return e;
    };
    const sub = (e, t) => {
        let s = e.subs.find((x) => x.term === t);
        if (!s)
            e.subs.push((s = { term: t, hits: [] }));
        return s;
    };
    const add = (key, list, see) => {
        const [m, ...rest] = key.split('!');
        if (!m)
            return;
        const e = entry(m);
        const target = rest.length ? sub(e, rest.join('，')) : e;
        target.hits.push(...list);
        if (see)
            target.see = see;
    };
    for (const [key, list] of hits) {
        if (key.includes('→')) {
            const [a, b] = key.split('→');
            if (a && b)
                add(normKey(a), [], b.trim());
            continue;
        }
        add(normKey(key), list);
    }
    for (const r of refs) {
        const [a, b] = r.split('→');
        if (a && b)
            add(normKey(a), [], b.trim());
    }
    const groups = new Map();
    for (const e of main.values()) {
        e.hits = dedupe(e.hits);
        for (const s of e.subs)
            s.hits = dedupe(s.hits);
        e.subs.sort((a, b) => compareTerms(a.term, b.term, sort, order));
        const g = groupOf(e.term, sort, script, en, order);
        const slot = groups.get(g.label) ?? { g, entries: [] };
        slot.entries.push(e);
        groups.set(g.label, slot);
    }
    return [...groups.values()]
        .sort((a, b) => a.g.order - b.g.order)
        .map(({ g, entries }) => ({ label: g.label, entries: entries.sort((a, b) => compareTerms(a.term, b.term, sort, order)) }));
}
const dedupe = (list) => {
    const seen = new Set();
    return list
        .filter((h) => {
        const k = `${h.volume}:${h.page}`;
        if (seen.has(k))
            return false;
        seen.add(k);
        return true;
    })
        .sort((a, b) => a.volume - b.volume || a.page - b.page);
};
/**
 * 頁碼串：相連的頁合併成「12–14」。volumeLabel 有值時在每冊的頁碼前加冊名（各冊頁碼不連續時）。
 */
export function folioList(hits, opts) {
    const sep = opts.en ? ', ' : '，';
    const parts = [];
    let v = -1;
    let chunk = [];
    const flush = () => {
        if (!chunk.length)
            return;
        const label = opts.volumeLabel && v >= 0 ? `${opts.volumeLabel(v)} ` : '';
        parts.push(label + chunk.join(sep));
        chunk = [];
    };
    for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (h.volume !== v) {
            flush();
            v = h.volume;
        }
        let j = i;
        while (j + 1 < hits.length && hits[j + 1].volume === h.volume && hits[j + 1].page === hits[j].page + 1 && sameSystem(hits[j].folio, hits[j + 1].folio))
            j++;
        chunk.push(j > i ? `${h.folio}–${hits[j].folio}` : h.folio);
        i = j;
    }
    flush();
    const text = parts.join(opts.en ? '; ' : '；');
    return textHTML(text, opts.vertical);
}
/** 羅馬數字（書前）與阿拉伯數字（正文）頁碼不能合併成一個範圍。 */
const sameSystem = (a, b) => /^\d+$/.test(a) === /^\d+$/.test(b);
export function indexAtoms(groups, opts) {
    const seeWord = opts.en ? 'see ' : opts.script === 'tc' ? '見' : '见';
    const line = (cls, term, hits, see) => {
        const pages = hits.length ? `<span class="ip-ixp">${folioList(hits, opts)}</span>` : '';
        const ref = see ? `<span class="ip-ixs">${esc(seeWord)}${textHTML(see, opts.vertical)}</span>` : '';
        return `<p class="ip-ixe ${cls}"><span class="ip-ixt">${textHTML(term, opts.vertical)}</span>${pages}${ref}</p>`;
    };
    const out = [];
    for (const g of groups) {
        const label = opts.vertical && /^[A-Z]$/.test(g.label) ? `<span class="ip-up">${g.label}</span>` : textHTML(g.label, opts.vertical);
        out.push({ html: `<p class="ip-ixg">${label}</p>`, keep: true });
        for (const e of g.entries) {
            out.push({ html: line('l1', e.term, e.hits, e.see), keep: e.subs.length > 0 && !e.hits.length && !e.see });
            for (const s of e.subs)
                out.push({ html: line('l2', s.term, s.hits, s.see) });
        }
    }
    return out;
}
