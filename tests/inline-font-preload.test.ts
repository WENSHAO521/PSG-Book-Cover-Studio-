import { describe, expect, it, vi } from 'vitest';
import { defaultInterior } from '../src/core/interior';
import { loadFonts } from '../src/interior/engine';

vi.mock('../src/core/fontLoader', async importOriginal => ({
  ...await importOriginal<typeof import('../src/core/fontLoader')>(),
  ensureFamilies: vi.fn(async () => undefined),
}));

describe('inline publishing font preloading', () => {
  it('waits for cold italic and bold-italic resources, including overlapping jobs', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(document,'fonts');
    let release!: () => void;
    const held = new Promise<FontFace[]>(resolve => { release = () => resolve([]); });
    const load = vi.fn((font:string) => font.startsWith('italic ') && font.includes('"Literata Variable"') ? held : Promise.resolve([]));
    Object.defineProperty(document,'fonts',{configurable:true,value:{load}});
    try {
      const layout = defaultInterior('tc').layout;
      const text = 'Cold cache italic test';
      const first = loadFonts(layout,text,['Literata Variable']);
      await vi.waitFor(() => {
        expect(load.mock.calls.some(([font]) => font.startsWith('italic 400 ') && font.includes('"Literata Variable"'))).toBe(true);
        expect(load.mock.calls.some(([font]) => font.startsWith('italic 700 ') && font.includes('"Literata Variable"'))).toBe(true);
      });
      let completed = false;
      const second = loadFonts(layout,text,['Literata Variable']).then(() => { completed = true; });
      await new Promise(resolve => setTimeout(resolve,0));
      expect(completed).toBe(false);
      release();
      await Promise.all([first,second]);
      expect(completed).toBe(true);
    } finally {
      release();
      if (descriptor) Object.defineProperty(document,'fonts',descriptor);
      else Reflect.deleteProperty(document,'fonts');
    }
  });
});
