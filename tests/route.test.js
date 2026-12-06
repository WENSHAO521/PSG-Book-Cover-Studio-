import { describe, expect, it } from 'vitest';
import { interiorTabRoute, parseRoute, projectRoute, routeHref, WORKSPACE_PANELS, WORKSPACES } from '../src/ui/route';
describe('workspace routes', () => {
    it('has the six book workspaces', () => {
        expect(WORKSPACES).toEqual(['info', 'manuscript', 'cover', 'layout', 'check', 'deliver']);
    });
    it('round-trips every workspace and panel', () => {
        for (const ws of WORKSPACES) {
            for (const panel of WORKSPACE_PANELS[ws]) {
                const r = projectRoute('a b', ws, panel);
                expect(parseRoute(routeHref(r))).toEqual(r);
            }
        }
    });
    it('falls back to the first panel of a workspace', () => {
        expect(parseRoute('#/p/x/info')).toEqual({ view: 'project', id: 'x', ws: 'info', panel: 'book' });
        expect(parseRoute('#/p/x/layout')).toEqual({ view: 'project', id: 'x', ws: 'layout', panel: 'design' });
        expect(parseRoute('#/p/x/layout/nope')).toEqual({ view: 'project', id: 'x', ws: 'layout', panel: 'design' });
        expect(parseRoute('#/p/x/nope')).toEqual({ view: 'project', id: 'x', ws: 'cover', panel: 'cover' });
        expect(parseRoute('#/')).toEqual({ view: 'library' });
        expect(parseRoute('#/p')).toEqual({ view: 'library' });
    });
    it('maps every old link to the same panel in its new workspace', () => {
        const old = [
            ['#/book/x/cover', '#/p/x/cover/cover'],
            ['#/book/x/volumes', '#/p/x/info/volumes'],
            ['#/book/x/spec', '#/p/x/info/spec'],
            ['#/book/x/colophon', '#/p/x/info/colophon'],
            ['#/book/x/style', '#/p/x/cover/style'],
            ['#/book/x', '#/p/x/cover/cover'],
            ['#/layout/x/text', '#/p/x/manuscript/text'],
            ['#/layout/x/images', '#/p/x/manuscript/images'],
            ['#/layout/x/design', '#/p/x/layout/design'],
            ['#/layout/x/pages', '#/p/x/layout/pages'],
            ['#/layout/x/refs', '#/p/x/layout/refs'],
            ['#/layout/x/index', '#/p/x/layout/index'],
            ['#/layout/x/check', '#/p/x/check/interior'],
            ['#/layout/x', '#/p/x/manuscript/text'],
            ['#/set/x', '#/p/x/info/set'],
            ['#/colophon/x', '#/p/x/info/colophon'],
        ];
        for (const [from, to] of old)
            expect(routeHref(parseRoute(from))).toBe(to);
    });
    it('sends each interior tab to the workspace that owns it', () => {
        expect(interiorTabRoute('x', 'images')).toMatchObject({ ws: 'manuscript', panel: 'images' });
        expect(interiorTabRoute('x', 'index')).toMatchObject({ ws: 'layout', panel: 'index' });
        expect(interiorTabRoute('x', 'check')).toMatchObject({ ws: 'check', panel: 'interior' });
    });
});
