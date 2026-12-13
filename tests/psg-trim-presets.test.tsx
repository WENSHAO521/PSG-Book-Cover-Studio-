import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SPEC, createProject, parseProject, serializeProject } from '../src/core/project';
import { ALL_TRIMS, PSG_TRIM_GROUP, TRIM_GROUPS, matchTrim, validatedTrimId } from '../src/core/trimSizes';
import { geometry } from '../src/core/geometry';
import { DEFAULT_HARDCOVER, effectiveSpec } from '../src/core/hardcover';
import { seriesSeed, fromSeries } from '../src/core/series';
import { useEditor } from '../src/ui/store';
import { TrimPresets } from '../src/ui/Sections';

describe('PSG 出版開本 V1.0', () => {
  it('八款成品規格、ID、排序與既有分類', () => {
    expect(TRIM_GROUPS[0]).toBe(PSG_TRIM_GROUP);
    expect(PSG_TRIM_GROUP.sizes.map(t => [t.id, t.W, t.H])).toEqual([
      ['psg-01', 105, 148], ['psg-02', 120, 180], ['psg-03', 130, 190], ['psg-04', 148, 210],
      ['psg-05', 150, 230], ['psg-06', 170, 240], ['psg-07', 176, 250], ['psg-08', 210, 297],
    ]);
    expect(new Set(ALL_TRIMS.map(t => t.id)).size).toBe(ALL_TRIMS.length);
    expect(matchTrim(170, 240)?.id).toBe('16k');
    expect(matchTrim(148, 210)?.id).toBe('a5');
    expect(matchTrim(150, 230)).toBeUndefined();
    expect(matchTrim(170, 240, 'psg-06')?.id).toBe('psg-06');
    expect(matchTrim(148, 210, 'tw25k')?.id).toBe('tw25k');
    expect(validatedTrimId('psg-06', 170.01, 240)).toBeUndefined();
  });

  it('各預設存檔、讀檔、書系沿用；成品尺寸和出血獨立', () => {
    for (const t of PSG_TRIM_GROUP.sizes) {
      const p = createProject('blank');
      const spec = p.volumes[0]!.spec;
      Object.assign(spec, { trimWidth: t.W, trimHeight: t.H, trimPresetId: t.id });
      const restored = parseProject(serializeProject(p));
      expect(restored.volumes[0]!.spec).toEqual(spec);
      expect(fromSeries(seriesSeed(p), '新書').volumes[0]!.spec.trimPresetId).toBe(t.id);
      const g = geometry(spec, 'print');
      expect(g.trim.height).toBe(t.H);
      expect(g.bleedBox.height).toBe(t.H + 2 * spec.bleed);
      const caseSpec = effectiveSpec({ ...spec, hardcover: { ...DEFAULT_HARDCOVER, enabled: true } }, 'case');
      expect(caseSpec.trimPresetId).toBeUndefined();
    }
  });

  it('舊書稿、未知或尺寸不符的 ID 不會被自動重新分類或修改尺寸', () => {
    const p = createProject('blank');
    expect(p.volumes[0]!.spec).toEqual(DEFAULT_SPEC);
    const spec = p.volumes[0]!.spec;
    expect(parseProject(serializeProject(p)).volumes[0]!.spec.trimPresetId).toBeUndefined();
    for (const id of ['unknown', 'psg-05']) {
      spec.trimPresetId = id;
      const out = parseProject(serializeProject(p)).volumes[0]!.spec;
      expect(out.trimPresetId).toBeUndefined();
      expect(out.trimWidth).toBe(170);
      expect(out.trimHeight).toBe(240);
    }
  });

  it('不同尺寸入口使舊 ID 失效，復原與重做保留正確身份', () => {
    const p = createProject('blank');
    p.volumes[0]!.spec.trimPresetId = 'psg-06';
    const editor = useEditor.getState();
    editor.open(p);
    try {
      editor.edit('spec.trim', draft => { draft.volumes[0]!.spec.trimWidth = 169; });
      expect(useEditor.getState().project!.volumes[0]!.spec.trimPresetId).toBeUndefined();
      editor.undo();
      expect(useEditor.getState().project!.volumes[0]!.spec.trimPresetId).toBe('psg-06');
      editor.redo();
      expect(useEditor.getState().project!.volumes[0]!.spec.trimPresetId).toBeUndefined();
      editor.undo();
      editor.sync(draft => { draft.volumes[0]!.spec.trimHeight = 241; });
      expect(useEditor.getState().project!.volumes[0]!.spec.trimPresetId).toBeUndefined();
    } finally { editor.close(); }
  });

  it('選擇器保留同尺寸別名，快速按鈕不會同時選中', () => {
    const onPick = vi.fn();
    const view = render(<TrimPresets W={170} H={240} presetId="psg-06" onPick={onPick} />);
    const select = view.getByLabelText('全球常用尺寸') as HTMLSelectElement;
    expect(select.value).toBe('psg-06');
    expect(select.querySelector('optgroup')?.label).toBe(PSG_TRIM_GROUP.label);
    expect(view.getByRole('radio', { name: 'PSG-06' }).getAttribute('aria-checked')).toBe('true');
    expect(view.getByRole('radio', { name: '16 開' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.change(select, { target: { value: '16k' } });
    expect(onPick).toHaveBeenLastCalledWith(170, 240, '16k');
    fireEvent.click(view.getByRole('radio', { name: 'PSG-05' }));
    expect(onPick).toHaveBeenLastCalledWith(150, 230, 'psg-05');
  });
});
