/**
 * 內文用的 Markdown 解析：只做排書需要的子集，輸出排版引擎直接使用的區塊。
 *
 * 支援：# 章名、## ### #### 標題、段落、**粗體**、*強調*、`程式碼`、^上標^、~下標~、
 * 引文（>）、清單（- 1.）、表格（| |）、獨立一行的圖片 ![圖說](檔名){width=60%}、
 * 注釋 [^1] 與 [^1]: 內容、行內注 ^[內容]、分隔線（---）、分頁（<!-- pagebreak --> 或 \newpage）、程式碼區塊、
 * 索引標記 [[詞]]、[[顯示文字|索引詞]]、[[|只標記不顯示]]（索引詞可寫「主詞!子詞」或「別名→參見詞」）、
 * 對齊區塊 ::: right … :::（也可寫 ::: center、::: {.right}，與 Pandoc 的 fenced div 相容），用於署名、落款。
 * 學術區塊 ::: 定理 標題 … :::（定義、定理、命題、研究假設、證明、案例、編者按、說明、資料來源、課後練習、本章小結；
 * 也可寫 ::: {.theorem}）。區塊裡的段落各自帶著區塊資訊，照一般段落分頁，跨頁時兩邊都保留框線與底色。
 */
/** 學術區塊的名稱（稿件寫哪個詞就印哪個詞）。前四種依章編號。 */
export const BOX_WORDS = {
    definition: ['定義', '定义', 'Definition'],
    theorem: ['定理', 'Theorem'],
    proposition: ['命題', '命题', 'Proposition'],
    hypothesis: ['研究假設', '研究假设', '假設', '假设', 'Hypothesis'],
    proof: ['證明', '证明', 'Proof'],
    case: ['政策案例', '研究案例', '臨床案例', '临床案例', '案例', 'Case'],
    editor: ['編者按', '编者按', "Editor's note"],
    note: ['說明', '说明', 'Note'],
    source: ['資料來源', '资料来源', 'Source'],
    exercise: ['課後練習', '课后练习', '練習', '练习', '思考題', '思考题', 'Exercises', 'Exercise'],
    summary: ['章末總結', '章末总结', '本章小結', '本章小结', '本章總結', '本章总结', 'Summary'],
};
export const NUMBERED_BOXES = ['definition', 'theorem', 'proposition', 'hypothesis'];
/** ::: {.theorem} 寫法沒有寫出名稱時用的預設名稱（繁、簡、英） */
export const BOX_DEFAULT = {
    definition: ['定義', '定义', 'Definition'], theorem: ['定理', '定理', 'Theorem'], proposition: ['命題', '命题', 'Proposition'],
    hypothesis: ['研究假設', '研究假设', 'Hypothesis'], proof: ['證明', '证明', 'Proof'], case: ['案例', '案例', 'Case'],
    editor: ['編者按', '编者按', "Editor's note"], note: ['說明', '说明', 'Note'], source: ['資料來源', '资料来源', 'Source'],
    exercise: ['練習', '练习', 'Exercises'], summary: ['本章小結', '本章小结', 'Summary'],
};
function findClose(s, from, marker) {
    for (let i = from; i < s.length; i++) {
        if (s[i] === '\\') {
            i++;
            continue;
        }
        if (s.startsWith(marker, i)) {
            // 單一 * 不可匹配到 ** 的一半
            if (marker.length === 1 && s[i + 1] === marker && (marker === '*' || marker === '_')) {
                i++;
                continue;
            }
            if (i > from)
                return i;
        }
    }
    return -1;
}
const WORD = /[A-Za-z0-9]/;
export function parseInline(src, ctx = { notes: new Map(), inlineCount: { n: 0 } }, flags = {}) {
    const out = [];
    let buf = '';
    const flush = () => {
        if (buf)
            out.push({ t: buf, ...flags });
        buf = '';
    };
    const s = src;
    let i = 0;
    while (i < s.length) {
        const c = s[i];
        const rest = s.slice(i);
        if (c === '\\' && i + 1 < s.length) {
            buf += s[i + 1];
            i += 2;
            continue;
        }
        // 行內公式 $…$：開頭 $ 後不是空白、結尾 $ 前不是空白且後面不接數字（$100、US$5 不會被當成公式）
        if (c === '$' && s[i + 1] && !/[\s$]/.test(s[i + 1])) {
            let j = i + 1;
            while (j < s.length && s[j] !== '$')
                j += s[j] === '\\' ? 2 : 1;
            if (j < s.length && !/\s/.test(s[j - 1]) && !/\d/.test(s[j + 1] ?? '')) {
                flush();
                out.push({ t: '', ...flags, math: s.slice(i + 1, j) });
                i = j + 1;
                continue;
            }
        }
        if (c === '{' && s[i + 1] === '{') {
            const m = /^\{\{[夾夹]注[:：]([^\n]*?)\}\}/.exec(rest);
            if (m && m[1].trim()) {
                flush();
                out.push({ t: '', wari: m[1].trim() });
                i += m[0].length;
                continue;
            }
        }
        if (c === '`') {
            const end = s.indexOf('`', i + 1);
            if (end > i) {
                flush();
                out.push({ t: s.slice(i + 1, end), ...flags, code: true });
                i = end + 1;
                continue;
            }
        }
        let m;
        if ((m = /^\[\^([^\]\s]+)\]/.exec(rest))) {
            flush();
            out.push({ t: '', fn: m[1] });
            i += m[0].length;
            continue;
        }
        if (c === '[' && s[i + 1] === '[') {
            const end = s.indexOf(']]', i + 2);
            const inner = end > i + 2 ? s.slice(i + 2, end) : '';
            if (inner && !inner.includes('\n')) {
                flush();
                const bar = inner.indexOf('|');
                const shown = bar >= 0 ? inner.slice(0, bar) : inner;
                const shownRuns = shown ? parseInline(shown, ctx, flags) : [];
                const key = (bar >= 0 ? inner.slice(bar + 1) : runsText(shownRuns)).replace(/\s+/g, ' ').trim();
                // 標記放在詞的前面：詞跨頁時算第一頁
                if (key)
                    out.push({ t: '', ix: key });
                out.push(...shownRuns);
                i = end + 2;
                continue;
            }
        }
        if (c === '^' && s[i + 1] === '[') {
            const end = matchBracket(s, i + 1);
            if (end > 0) {
                flush();
                const id = `__inline${++ctx.inlineCount.n}`;
                ctx.notes.set(id, parseInline(s.slice(i + 2, end), ctx));
                out.push({ t: '', fn: id });
                i = end + 1;
                continue;
            }
        }
        if ((m = /^!\[([^\]]*)\]\(([^)]*)\)/.exec(rest))) {
            // 段落中的圖片只保留說明文字
            buf += m[1];
            i += m[0].length;
            continue;
        }
        if (c === '[') {
            const end = matchBracket(s, i);
            if (end > 0 && s[end + 1] === '(') {
                const close = s.indexOf(')', end + 2);
                if (close > 0) {
                    flush();
                    out.push(...parseInline(s.slice(i + 1, end), ctx, flags));
                    i = close + 1;
                    continue;
                }
            }
        }
        if ((m = /^<(https?:\/\/[^>\s]+)>/.exec(rest))) {
            buf += m[1];
            i += m[0].length;
            continue;
        }
        if ((m = /^<br\s*\/?>/i.exec(rest))) {
            flush();
            out.push({ t: '', br: true });
            i += m[0].length;
            continue;
        }
        if ((m = /^<(sup|sub|b|strong|i|em)>([\s\S]*?)<\/\1>/i.exec(rest))) {
            flush();
            const tag = m[1].toLowerCase();
            const f = tag === 'sup' ? { sup: true } : tag === 'sub' ? { sub: true } : tag === 'b' || tag === 'strong' ? { b: true } : { i: true };
            out.push(...parseInline(m[2], ctx, { ...flags, ...f }));
            i += m[0].length;
            continue;
        }
        if ((m = /^<\/?[a-z][^>]*>/i.exec(rest))) {
            i += m[0].length;
            continue;
        }
        if ((c === '*' || c === '_') && s[i + 1] === c) {
            const marker = c + c;
            const end = findClose(s, i + 2, marker);
            if (end > 0 && !(c === '_' && WORD.test(s[i - 1] ?? ''))) {
                flush();
                out.push(...parseInline(s.slice(i + 2, end), ctx, { ...flags, b: true }));
                i = end + 2;
                continue;
            }
        }
        if (c === '*' || (c === '_' && !WORD.test(s[i - 1] ?? ''))) {
            const end = findClose(s, i + 1, c);
            if (end > 0 && s[i + 1] !== ' ' && !(c === '_' && WORD.test(s[end + 1] ?? ''))) {
                flush();
                out.push(...parseInline(s.slice(i + 1, end), ctx, { ...flags, i: true }));
                i = end + 1;
                continue;
            }
        }
        if (c === '~' && s[i + 1] === '~') {
            const end = s.indexOf('~~', i + 2);
            if (end > 0) {
                buf += '';
                flush();
                out.push(...parseInline(s.slice(i + 2, end), ctx, flags));
                i = end + 2;
                continue;
            }
        }
        if (c === '^' || c === '~') {
            const end = s.indexOf(c, i + 1);
            if (end > i + 1 && !/\s/.test(s.slice(i + 1, end))) {
                flush();
                out.push(...parseInline(s.slice(i + 1, end), ctx, { ...flags, ...(c === '^' ? { sup: true } : { sub: true }) }));
                i = end + 1;
                continue;
            }
        }
        buf += c;
        i++;
    }
    flush();
    return mergeRuns(out);
}
function matchBracket(s, open) {
    let depth = 0;
    for (let i = open; i < s.length; i++) {
        if (s[i] === '\\') {
            i++;
            continue;
        }
        if (s[i] === '[')
            depth++;
        else if (s[i] === ']' && --depth === 0)
            return i;
    }
    return -1;
}
const sameFlags = (a, b) => !a.fn && !b.fn && !a.br && !b.br && !a.ix && !b.ix && !!a.b === !!b.b && !!a.i === !!b.i && !!a.code === !!b.code && !!a.sup === !!b.sup && !!a.sub === !!b.sub;
function mergeRuns(runs) {
    const out = [];
    for (const r of runs) {
        const last = out[out.length - 1];
        if (last && r.math === undefined && last.math === undefined && r.wari === undefined && last.wari === undefined && sameFlags(last, r))
            last.t += r.t;
        else if (r.t || r.fn || r.br || r.ix || r.math !== undefined || r.wari !== undefined)
            out.push({ ...r });
    }
    return out;
}
export const runsText = (runs) => runs.map((r) => (r.br ? ' ' : r.t)).join('');
// ---------- 區塊 ----------
const CJK_END = /[⺀-鿿豈-﫿＀-￯\u3000-〿]$/;
const CJK_START = /^[⺀-鿿豈-﫿＀-￯\u3000-〿]/;
/** 段落內換行：中文之間直接相接，西文之間補一個空格；行尾兩個空格或反斜線為強制換行。 */
function joinLines(lines) {
    let out = '';
    lines.forEach((raw, i) => {
        const hard = / {2,}$/.test(raw) || /\\$/.test(raw);
        const line = raw.replace(/\\$/, '').trim();
        if (i > 0 && out && !out.endsWith('<br>')) {
            if (!(CJK_END.test(out) || CJK_START.test(line)))
                out += ' ';
        }
        out += line;
        if (hard && i < lines.length - 1)
            out += '<br>';
    });
    return out;
}
const PAGEBREAK = /^(<!--\s*(pagebreak|newpage|page-break)\s*-->|\\newpage|\\pagebreak|\\clearpage|<div[^>]*page-break-(before|after)\s*:\s*always[^>]*>\s*(<\/div>)?)$/i;
const HR = /^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const FIGURE = /^!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["']([^"']*)["'])?\s*\)\s*(\{[^}]*\})?$/;
const HTML_IMG = /^<img\s[^>]*src=["']([^"']+)["'][^>]*>$/i;
/** 對齊區塊的開頭：::: right、::: {.right}、:::{.center} */
const DIV_OPEN = /^:{3,}\s*\{?\s*\.?(right|center|flushright|align-right|align-center)\s*\}?\s*$/i;
const DIV_CLOSE = /^:{3,}\s*$/;
const BOX_ALIASES = Object.entries(BOX_WORDS).flatMap(([k, ws]) => ws.map((w) => [w, k])).sort((a, b) => b[0].length - a[0].length);
const BOX_CLASS = /^:{3,}\s*\{\s*\.([a-z-]+)\s*\}\s*(.*)$/i;
/** 學術區塊的開頭：::: 定理 標題、::: {.theorem} 標題。回傳種類、印出的名稱與標題。 */
export function boxOpen(line) {
    const c = BOX_CLASS.exec(line);
    if (c) {
        const kind = c[1].toLowerCase();
        if (!(kind in BOX_WORDS))
            return null;
        return { kind, word: '', title: c[2].trim() };
    }
    const m = /^:{3,}\s*(.+?)\s*$/.exec(line);
    if (!m)
        return null;
    for (const [w, kind] of BOX_ALIASES) {
        if (m[1].toLowerCase().startsWith(w.toLowerCase())) {
            const rest = m[1].slice(w.length);
            if (rest && !/^[\s\u3000:：]/.test(rest))
                continue;
            return { kind, word: m[1].slice(0, w.length), title: rest.replace(/^[\s\u3000:：]+/, '') };
        }
    }
    return null;
}
const FOOTDEF = /^\[\^([^\]\s]+)\]:\s?(.*)$/;
const TABLE_CAPTION_BEFORE = /^(?:表|Table)\s*(?:[\d一二三四五六七八九十]+(?:[-－.．]\d+)?\s*[:：.．]?|[⺀-鿿][-－]\d+\s*[:：.．]?|[:：])\s*(.{1,80})$/i;
/** 稿件自己寫的圖表編號：「表0-1 標題」「图 2-3 标题」「表结-1 标题」「Table 1.2: Title」，排版時照用，不自動改號。 */
const OWN_NUMBER = /^((?:表|圖|图|Table|Figure|Fig\.)\s*(?:[\d一二三四五六七八九十〇]+(?:[-－.．·]\d+)*|[⺀-鿿](?:[-－.．·]\d+)+))[\s\u3000]*[:：.．]?[\s\u3000]*/i;
export const takeOwnNumber = (text) => {
    const m = OWN_NUMBER.exec(text.trim());
    return m && m[0].length < text.trim().length ? { text: text.trim().slice(m[0].length), own: m[1].replace(/\s+/g, ' ').trim() } : { text };
};
const TABLE_CAPTION_AFTER = /^(?:Table:|:)\s+(.+)$/i;
/** 交叉引用的錨點：標題、表題行尾的 {#名稱}，或圖片屬性裡的 {#名稱 width=60%}。 */
const ANCHOR_TAIL = /\s*\{#([^\s{}#]+)\}\s*$/;
export const takeAnchor = (text) => {
    const m = ANCHOR_TAIL.exec(text);
    return m ? { text: text.slice(0, m.index), id: m[1] } : { text };
};
const attrAnchor = (attrs) => (attrs ? /(?:^|[\s{])#([^\s{}#]+)/.exec(attrs)?.[1] : undefined);
function splitRow(line) {
    let t = line.trim();
    if (t.startsWith('|'))
        t = t.slice(1);
    if (t.endsWith('|') && !t.endsWith('\\|'))
        t = t.slice(0, -1);
    const cells = [];
    let cur = '';
    for (let i = 0; i < t.length; i++) {
        if (t[i] === '\\' && t[i + 1] === '|') {
            cur += '|';
            i++;
        }
        else if (t[i] === '|') {
            cells.push(cur.trim());
            cur = '';
        }
        else
            cur += t[i];
    }
    cells.push(cur.trim());
    return cells;
}
function figureWidth(attrs) {
    const m = attrs && /width\s*=\s*["']?(\d{1,3})%/.exec(attrs);
    if (!m)
        return undefined;
    const w = Number(m[1]);
    return w >= 10 && w <= 100 ? w : undefined;
}
/** 表注的開頭：注、說明、資料來源、Note、Source 等，後接冒號 */
const TABLE_NOTE = /^(?:注|註|附注|附註|说明|說明|资料来源|資料來源|数据来源|數據來源|来源|來源|Notes?|Sources?)\s*\d*\s*[:：]/i;
/** 表格後緊接的「注：」「資料來源：」段落併入表格，排成表注（一律在表下、比正文小、靠左）。 */
function attachTableNotes(blocks) {
    for (let i = 0; i < blocks.length; i++) {
        const t = blocks[i];
        if (t.type !== 'table')
            continue;
        while (true) {
            const next = blocks[i + 1];
            if (next?.type !== 'para' || next.role || !TABLE_NOTE.test(runsText(next.runs).trim()))
                break;
            (t.note ??= []).push(next.runs);
            blocks.splice(i + 1, 1);
        }
    }
}
export function parseChapter(md) {
    const ctx = { notes: new Map(), inlineCount: { n: 0 } };
    const lines = md.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').split('\n');
    // 先收集注釋定義（可以寫在任何地方）
    const body = [];
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
        // 程式碼區塊裡的內容原樣保留，不當注釋定義
        const f = /^\s*(`{3,}|~{3,})/.exec(lines[i]);
        if (f && (!fence || f[1].startsWith(fence)))
            fence = fence ? null : f[1];
        const m = fence || f ? null : FOOTDEF.exec(lines[i]);
        if (!m) {
            body.push(lines[i]);
            continue;
        }
        const parts = [m[2]];
        while (i + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[i + 1]))
            parts.push(lines[++i].trim());
        ctx.notes.set(m[1], parseInline(joinLines(parts), ctx));
    }
    let title = [];
    let titleText = '';
    let titleId;
    const blocks = parseBlocks(body, ctx, (runs, id) => {
        if (titleText)
            return false;
        title = runs;
        titleText = runsText(runs).trim();
        titleId = id;
        return true;
    });
    // 章名後緊接的引文當作題詞
    const first = blocks[0];
    if (first?.type === 'para' && first.role === 'quote') {
        let j = 0;
        while (blocks[j]?.type === 'para' && blocks[j].role === 'quote') {
            blocks[j].role = 'epigraph';
            j++;
        }
    }
    attachTableNotes(blocks);
    // 稿件自己給表格編號時，沒有表題的表格（例如專欄、引文裡的表）不再自動編號，以免和稿件的編號混在一起
    if (blocks.some((b) => b.type === 'table' && b.own))
        for (const b of blocks)
            if (b.type === 'table' && !b.own && !b.caption.length)
                b.own = '';
    return { title, titleText, titleId, blocks, notes: ctx.notes };
}
function parseBlocks(lines, ctx, onTitle, nested = false) {
    const blocks = [];
    let para = [];
    const flushPara = () => {
        if (para.length) {
            const text = joinLines(para);
            if (text.trim())
                blocks.push({ type: 'para', runs: parseInline(text, ctx) });
        }
        para = [];
    };
    let i = 0;
    // 首行的 YAML front matter（只看整份稿件開頭，不看引文、對齊區塊裡面）
    if (!nested && lines[0]?.trim() === '---') {
        const end = lines.findIndex((l, j) => j > 0 && (l.trim() === '---' || l.trim() === '...'));
        if (end > 0 && lines.slice(1, end).every((l) => /^\s*[\w-]+\s*:|^\s*$|^\s+-/.test(l)))
            i = end + 1;
    }
    for (; i < lines.length; i++) {
        const raw = lines[i];
        const line = raw.trim();
        if (!line) {
            flushPara();
            continue;
        }
        // 程式碼區塊
        const fence = /^(```|~~~)/.exec(line);
        if (fence) {
            flushPara();
            const code = [];
            while (++i < lines.length && !lines[i].trim().startsWith(fence[1]))
                code.push(lines[i].replace(/\t/g, '    '));
            blocks.push({ type: 'code', lines: code.length ? code : [''] });
            continue;
        }
        // 獨立公式：$$ … $$（可跨行），後面可加 {#eq:名稱}
        if (line.startsWith('$$')) {
            const tex = [];
            let rest = line.slice(2);
            let j = i;
            let end = rest.indexOf('$$');
            while (end < 0 && j + 1 < lines.length) {
                tex.push(rest);
                rest = lines[++j].trim();
                end = rest.indexOf('$$');
            }
            if (end >= 0) {
                flushPara();
                tex.push(rest.slice(0, end));
                const id = /^\s*\{#([^}\s]+)\}\s*$/.exec(rest.slice(end + 2))?.[1];
                blocks.push({ type: 'math', tex: tex.join('\n').trim(), ...(id ? { id } : {}) });
                i = j;
                continue;
            }
        }
        if (PAGEBREAK.test(line)) {
            flushPara();
            blocks.push({ type: 'pagebreak' });
            continue;
        }
        if (/^<!--[\s\S]*-->$/.test(line))
            continue;
        if (line.startsWith('<!--')) {
            while (i < lines.length && !lines[i].includes('-->'))
                i++;
            continue;
        }
        // Setext 標題：上一行是段落、這一行是 === 或 ---
        if (para.length === 1 && /^(=+|-+)$/.test(line)) {
            const text = para[0];
            para = [];
            const runs = parseInline(text.trim(), ctx);
            if (line.startsWith('=')) {
                if (!(onTitle?.(runs)))
                    blocks.push({ type: 'heading', level: 2, runs });
            }
            else
                blocks.push({ type: 'heading', level: 2, runs });
            continue;
        }
        const h = HEADING.exec(line);
        if (h) {
            flushPara();
            const a = takeAnchor(h[2]);
            const runs = parseInline(a.text, ctx);
            const level = h[1].length;
            if (level === 1 && onTitle?.(runs, a.id))
                continue;
            blocks.push({ type: 'heading', level: Math.min(4, Math.max(2, level)), runs, ...(a.id ? { id: a.id } : {}) });
            continue;
        }
        if (HR.test(line) && para.length === 0) {
            blocks.push({ type: 'rule' });
            continue;
        }
        const fig = FIGURE.exec(line) ?? null;
        const htmlImg = fig ? null : HTML_IMG.exec(line);
        if (fig || htmlImg) {
            flushPara();
            if (fig) {
                const rawCaption = (fig[3] || fig[1] || '').trim();
                const { text: caption, own: figOwn } = takeOwnNumber(rawCaption);
                const captionRuns = parseInline(caption, ctx);
                const alt = (fig[3] ? fig[1] : runsText(captionRuns)).trim();
                const id = attrAnchor(fig[4]);
                blocks.push({ type: 'figure', src: fig[2], caption: captionRuns, width: figureWidth(fig[4]), alt, ...(id ? { id } : {}), ...(figOwn ? { own: figOwn } : {}) });
            }
            else {
                const alt = /alt=["']([^"']*)["']/i.exec(line)?.[1] ?? '';
                const w = /width=["']?(\d{1,3})%/i.exec(line)?.[1];
                blocks.push({ type: 'figure', src: htmlImg[1], caption: parseInline(alt, ctx), width: w ? figureWidth(`width=${w}%`) : undefined, alt });
            }
            continue;
        }
        // 表格
        if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-') && (lines[i + 1].includes('|') || line.trim().startsWith('|'))) {
            // 表格前一段若是「表 1 標題」就當表題
            let caption = [];
            let tableId;
            let tableOwn;
            const cap = (text) => {
                const a = takeAnchor(text);
                tableId ??= a.id;
                return a.text;
            };
            // 表題前若寫了表號（表0-1），記下來照用
            const own = (whole, rest) => {
                const o = takeOwnNumber(whole);
                if (o.own)
                    tableOwn ??= o.own;
                return rest;
            };
            if (para.length === 1 && TABLE_CAPTION_BEFORE.test(para[0].trim())) {
                caption = parseInline(cap(own(para[0].trim(), TABLE_CAPTION_BEFORE.exec(para[0].trim())[1])), ctx);
                para = [];
            }
            else {
                flushPara();
                // 表題與表格之間隔一個空行也算
                const prev = blocks[blocks.length - 1];
                const m = prev?.type === 'para' && !prev.role ? TABLE_CAPTION_BEFORE.exec(runsText(prev.runs).trim()) : null;
                if (m && prev?.type === 'para') {
                    blocks.pop();
                    const rest = own(runsText(prev.runs).trim(), m[1]);
                    caption = prev.runs.length === 1 ? parseInline(cap(rest), ctx) : [{ t: cap(rest) }];
                }
            }
            const head = splitRow(line);
            const align = splitRow(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
                const cells = splitRow(lines[i]);
                rows.push(head.map((_, k) => parseInline(cells[k] ?? '', ctx)));
                i++;
            }
            // 表格後的「Table: 標題」或「: 標題」
            let j = i;
            while (j < lines.length && !lines[j].trim())
                j++;
            const after = j < lines.length ? TABLE_CAPTION_AFTER.exec(lines[j].trim()) : null;
            if (after && !caption.length) {
                const o = takeOwnNumber(after[1]);
                if (o.own)
                    tableOwn ??= o.own;
                caption = parseInline(cap(o.text), ctx);
                i = j;
            }
            else
                i--;
            const headRuns = head.every((c) => !c) ? null : head.map((c) => parseInline(c, ctx));
            blocks.push({ type: 'table', head: headRuns, rows, align: head.map((_, k) => align[k] ?? ''), caption, ...(tableId ? { id: tableId } : {}), ...(tableOwn ? { own: tableOwn } : {}) });
            continue;
        }
        // 對齊區塊：::: right … :::，裡面的段落靠右（或置中）、不縮排
        const div = DIV_OPEN.exec(line);
        if (div) {
            flushPara();
            const inner = [];
            // 區塊裡的程式碼可以有字面上的 :::，不當結尾
            let code = null;
            let comment = false;
            while (++i < lines.length && (code || comment || !DIV_CLOSE.test(lines[i].trim()))) {
                const t = lines[i].trim();
                // 與下面的區塊解析一致：多行 HTML 注釋裡的內容不算程式碼圍欄
                if (comment)
                    comment = !t.includes('-->');
                else if (!code && t.startsWith('<!--'))
                    comment = !t.includes('-->');
                else {
                    const f = /^(`{3,}|~{3,})/.exec(t);
                    if (f && (!code || f[1].startsWith(code)))
                        code = code ? null : f[1];
                }
                inner.push(lines[i]);
            }
            const role = /center/i.test(div[1]) ? 'center' : 'right';
            for (const b of parseBlocks(inner, ctx, undefined, true))
                blocks.push(b.type === 'para' && !b.role ? { ...b, role } : b);
            continue;
        }
        // 學術區塊：::: 定理 … :::，段落帶上區塊資訊，照一般段落分頁
        const box = !DIV_CLOSE.test(line) ? boxOpen(line) : null;
        if (box) {
            flushPara();
            const inner = [];
            let code = null;
            while (++i < lines.length && (code || !DIV_CLOSE.test(lines[i].trim()))) {
                const f = /^(`{3,}|~{3,})/.exec(lines[i].trim());
                if (f && (!code || f[1].startsWith(code)))
                    code = code ? null : f[1];
                inner.push(lines[i]);
            }
            const parsed = parseBlocks(inner, ctx, undefined, true);
            const paras = parsed.filter((b) => b.type === 'para');
            if (!paras.length)
                parsed.unshift({ type: 'para', runs: [] });
            const info = { kind: box.kind, word: box.word };
            const title = box.title ? parseInline(box.title, ctx) : undefined;
            let seen = 0;
            const total = parsed.filter((b) => b.type === 'para').length;
            for (const b of parsed) {
                if (b.type !== 'para') {
                    blocks.push(b);
                    continue;
                }
                seen++;
                blocks.push({ ...b, box: { ...info, ...(seen === 1 ? { first: true, ...(title ? { title } : {}) } : {}), ...(seen === total ? { last: true } : {}) } });
            }
            continue;
        }
        // 落單的 ::: 不排出來
        if (DIV_CLOSE.test(line)) {
            flushPara();
            continue;
        }
        // 引文
        if (line.startsWith('>')) {
            flushPara();
            const quote = [];
            while (i < lines.length && lines[i].trim().startsWith('>')) {
                quote.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            i--;
            for (const b of parseBlocks(quote, ctx, undefined, true)) {
                if (b.type === 'para')
                    blocks.push({ ...b, role: b.role ?? 'quote' });
                else
                    blocks.push(b);
            }
            continue;
        }
        // 清單
        const li = LIST.exec(raw);
        if (li && (para.length === 0 || /^\s*([-*+]|1[.)])\s/.test(raw))) {
            flushPara();
            const items = [];
            const counters = [];
            const indents = [];
            while (i < lines.length) {
                const cur = lines[i];
                const m = LIST.exec(cur);
                if (m) {
                    const indent = m[1].replace(/\t/g, '    ').length;
                    while (indents.length && indent < indents[indents.length - 1]) {
                        indents.pop();
                        counters.pop();
                    }
                    if (!indents.length || indent > indents[indents.length - 1]) {
                        indents.push(indent);
                        counters.push(0);
                    }
                    const depth = indents.length - 1;
                    const ordered = /\d/.test(m[2]);
                    counters[depth] = ordered ? (counters[depth] || Number.parseInt(m[2], 10) - 1) + 1 : 0;
                    const marker = ordered ? `${counters[depth]}${m[2].endsWith(')') ? ')' : '.'}` : depth % 2 ? '◦' : '•';
                    items.push({ depth, marker, lines: [m[3]] });
                    i++;
                }
                else if (cur.trim() && (/^\s{2,}/.test(cur) || (items.length && !/^\s*$/.test(cur) && !HEADING.test(cur.trim()) && !cur.trim().startsWith('>') && !cur.includes('|') && !/^\s*$/.test(lines[i - 1] ?? '')))) {
                    items[items.length - 1].lines.push(cur);
                    i++;
                }
                else if (!cur.trim() && LIST.test(lines[i + 1] ?? '')) {
                    i++;
                }
                else
                    break;
            }
            i--;
            for (const it of items)
                blocks.push({ type: 'para', role: 'li', marker: it.marker, depth: it.depth, runs: parseInline(joinLines(it.lines), ctx) });
            continue;
        }
        para.push(raw);
    }
    flushPara();
    return blocks;
}
