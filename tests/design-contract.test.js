import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { CATALOG } from '../src/interior/masters';
/** 正文模板 3.0：每款一個資料夾，template.css 只能寫自己的範圍與 DOM 契約裡的 class。 */
const root = 'design/interior';
const dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_')).map((d) => d.name);
const ALLOWED = [/^ip-/, /^psg-/, /^tpl-/, /^kind-/, /^matter-/, /^is-/, /^has-/, /^k-/, /^cols-/, /^folio-/, /^rh-/, /^part-/, /^script-/, /^l[1-4]$/, /^in-part$/, /^chapter-inline$/, /^v3-master-opening$/, /^katex/];
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** 取出所有規則的選擇器（展開 @media、@supports 裡的規則，略過 @font-face、@page、@keyframes） */
function selectors(css) {
    const out = [];
    const src = strip(css);
    let depth = 0, buf = '', skip = -1;
    for (const ch of src) {
        if (ch === '{') {
            const head = buf.trim();
            if (skip < 0 && /^@(font-face|page|keyframes|-webkit-keyframes)/.test(head))
                skip = depth;
            else if (skip < 0 && !head.startsWith('@'))
                out.push(head);
            depth++;
            buf = '';
        }
        else if (ch === '}') {
            depth--;
            if (skip === depth)
                skip = -1;
            buf = '';
        }
        else if (ch === ';')
            buf = '';
        else
            buf += ch;
    }
    return out;
}
/** 只在最外層的逗號切開（:is()、:has() 裡的逗號不算） */
function splitTop(sel) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of sel) {
        if (ch === '(')
            depth++;
        if (ch === ')')
            depth--;
        if (ch === ',' && depth === 0) {
            out.push(cur);
            cur = '';
        }
        else
            cur += ch;
    }
    return [...out, cur];
}
describe('正文模板 3.0 設計資料夾', () => {
    it('48 款母版各有一個資料夾', () => {
        expect(dirs.sort()).toEqual(CATALOG.map((c) => c.id).sort());
    });
    for (const id of dirs) {
        describe(id, () => {
            const meta = JSON.parse(readFileSync(`${root}/${id}/meta.json`, 'utf8'));
            const css = readFileSync(`${root}/${id}/template.css`, 'utf8');
            it('meta.json 與資料夾一致', () => {
                expect(meta.id).toBe(id);
                expect(['legacy', 'v3']).toContain(meta.status);
                expect(existsSync(`${root}/${id}/index.html`)).toBe(true);
                expect(readFileSync(`${root}/${id}/index.html`, 'utf8')).toContain(`content="${id}"`);
                if (meta.status === 'v3')
                    expect(String(meta.character ?? '').length).toBeGreaterThan(10);
            });
            it('選擇器只寫自己的範圍', () => {
                for (const sel of selectors(css))
                    for (const part of splitTop(sel)) {
                        expect(part.trim().startsWith(`.psg-v3.tpl-${id}`), `${id}: ${part.trim()}`).toBe(true);
                    }
            });
            it('只用 DOM 契約裡的 class', () => {
                const used = new Set([...strip(css).matchAll(/\.(-?[a-z_][a-z0-9_-]*)/gi)].map((m) => m[1]));
                for (const c of used)
                    if (!/^\d/.test(c))
                        expect(ALLOWED.some((r) => r.test(c)), `${id}: .${c}`).toBe(true);
            });
        });
    }
});
