import { bookClass, bookVars } from '../src/interior/engine';
import { DESIGN_META, isRedesigned } from '../src/interior/design';
import { CATALOG } from '../src/interior/masters';
import { layoutFor } from '../src/core/interior';
describe('正文模板 3.0 切換', () => {
    it('legacy 母版仍輸出舊樣式層', () => {
        const legacyId = CATALOG.map((c) => c.id).find((id) => !isRedesigned(id));
        if (!legacyId)
            return;
        const c = bookClass(layoutFor(legacyId, 'tc'));
        expect(c).not.toContain('psg-v3');
        expect(c).toContain('tpl-' + legacyId);
    });
    it('v3 母版只輸出機制 class，不帶舊樣式層與舊變數', () => {
        const saved = DESIGN_META['psg-ch-swiss'];
        DESIGN_META['psg-ch-swiss'] = { id: 'psg-ch-swiss', status: 'v3', character: 'test' };
        try {
            const layout = layoutFor('psg-ch-swiss', 'tc');
            const c = bookClass(layout).split(/\s+/);
            expect(c).toContain('psg-v3');
            expect(c).toContain('tpl-psg-ch-swiss');
            expect(c).toContain('cols-' + layout.columns);
            for (const old of c)
                expect(old).not.toMatch(/^(tpl-(modern|swiss|classic)|psg-design-r2|psg-components-r5|psg-toc-r6|psg-editorial-body|ed-|ec-|et-|mk-|rhs-|hf-|tn-|title-series-|wenheng-42|psg-universal-master)$/);
            const vars = bookVars(layout, { width: 170, height: 240 });
            expect(vars['--ed-indent']).toBeUndefined();
            expect(vars['--et-font']).toBeUndefined();
            expect(vars['--pw']).toBe('170mm');
        }
        finally {
            if (saved)
                DESIGN_META['psg-ch-swiss'] = saved;
            else
                delete DESIGN_META['psg-ch-swiss'];
        }
    });
});
