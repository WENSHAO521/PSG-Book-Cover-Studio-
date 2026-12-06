import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bookOf, createProject } from '../src/core/project';
import { MasterCover } from '../src/cover/engine';
describe('MasterCover 指定母版', () => {
    it('明確指定以 Jacket 版面渲染的母版時，改用該母版的模板 ID', () => {
        const qihao = bookOf(createProject('sample', 'pcm-e-qihao'));
        const wenheng = renderToStaticMarkup(_jsx(MasterCover, { book: qihao, masterId: "pcm-wenheng" }));
        expect(wenheng).toContain('tpl-classic');
    });
});
