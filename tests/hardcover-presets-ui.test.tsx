import { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { caseDims, DEFAULT_HARDCOVER, HARDCOVER_PRESET_GROUPS, HARDCOVER_PRESETS, matchHardcoverPreset, parseHardcover, suggestedRoundExtra } from '../src/core/hardcover';
import { createProject, DEFAULT_SPEC, parseProject, serializeProject } from '../src/core/project';
import type { Hardcover } from '../src/core/types';
import { HardcoverGroup } from '../src/ui/HardcoverGroup';

const standard = { ...DEFAULT_HARDCOVER, enabled: true };
const preset = (id: string): Hardcover => ({ enabled: true, ...HARDCOVER_PRESETS.find(p => p.id === id)!.values });

function Fixture({ initial = standard }: { initial?: Hardcover }) {
  const [hc, setHc] = useState(initial);
  return <HardcoverGroup spec={{ ...DEFAULT_SPEC, hardcover: hc }} onChange={setHc} />;
}

describe('精裝印廠參數選擇器', () => {
  it('八款參數分組、原三款參數兼容、逐款存讀檔與書殼幾何', () => {
    expect(HARDCOVER_PRESET_GROUPS.map(g => [g.id, g.presets.length])).toEqual([['general', 5], ['psg', 3]]);
    const expected = [
      ['light', 1.5, 2, 6, 15, 2, 'square', 0],
      ['thin', 2, 3, 7, 15, 3, 'square', 0],
      ['std', 2.5, 3, 8, 15, 3, 'square', 0],
      ['heavy', 3, 3, 9, 18, 3, 'square', 0],
      ['round', 3, 3, 10, 18, 3, 'round', 3],
      ['academic', 2.5, 3, 8, 18, 3, 'square', 0],
      ['collector', 3.5, 4, 11, 20, 4, 'round', 4],
      ['art', 3, 4, 10, 20, 4, 'square', 0],
    ];
    expect(HARDCOVER_PRESETS.map(({ id, values: v }) =>
      [id, v.board, v.square, v.hinge, v.wrap, v.setback, v.shape, v.roundExtra])).toEqual(expected);
    for (const entry of HARDCOVER_PRESETS) {
      const hc = preset(entry.id);
      const p = createProject('blank');
      p.volumes[0]!.spec.hardcover = hc;
      const s = parseProject(serializeProject(p)).volumes[0]!.spec;
      expect(matchHardcoverPreset(s.hardcover!)?.id).toBe(entry.id);
      expect(s.hardcover).toEqual(hc);
      const d = caseDims(s, hc);
      expect(d.boardHeight).toBe(s.trimHeight + 2 * hc.square);
      expect(d.spine).toBe(s.spine + 2 * hc.board + (hc.shape === 'round' ? hc.roundExtra : 0));
      expect(d.sheetWidth).toBe(d.width + 2 * hc.wrap);
      expect(d.sheetHeight).toBe(d.height + 2 * hc.wrap);
    }
  });

  it('所有預設可從分組選單選取；圓脊建議補償須明確套用', () => {
    const view = render(<Fixture />);
    const select = view.getByLabelText('印廠參數') as HTMLSelectElement;
    expect(Array.from(select.querySelectorAll('optgroup')).map(g => [g.label, g.children.length]))
      .toEqual([['常規精裝', 5], ['PSG · 專業出版精裝', 3]]);
    for (const p of HARDCOVER_PRESETS) {
      fireEvent.change(select, { target: { value: p.id } });
      expect(select.value).toBe(p.id);
      for (const [label, key] of [['灰板厚', 'board'], ['飄口', 'square'], ['書槽', 'hinge'], ['包邊', 'wrap'], ['灰板退讓', 'setback']] as const) {
        expect(Number((view.getByLabelText(label) as HTMLInputElement).value)).toBe(p.values[key]);
      }
    }
    fireEvent.change(select, { target: { value: 'collector' } });
    expect(Number((view.getByLabelText('圓脊弧度補償') as HTMLInputElement).value)).toBe(4);
    fireEvent.click(view.getByRole('button', { name: '套用建議補償值' }));
    expect(Number((view.getByLabelText('圓脊弧度補償') as HTMLInputElement).value)).toBe(suggestedRoundExtra(DEFAULT_SPEC.spine));
    expect(select.value).toBe('');
  });

  it('逐一識別預設、手動修改、方脊未使用的圓脊補償', () => {
    for (const p of HARDCOVER_PRESETS) {
      const hc = { ...p.values, enabled: true };
      expect(matchHardcoverPreset(hc)?.id).toBe(p.id);
      for (const key of ['board', 'square', 'hinge', 'wrap', 'setback'] as const) {
        expect(matchHardcoverPreset({ ...hc, [key]: hc[key] + 0.5 })).toBeUndefined();
      }
    }
    expect(matchHardcoverPreset({ ...standard, roundExtra: 3 })?.id).toBe('std');
    expect(matchHardcoverPreset({ ...preset('round'), roundExtra: 4 })).toBeUndefined();
    expect(matchHardcoverPreset({ ...preset('round'), shape: 'square' })).toBeUndefined();
  });

  it('選擇後保留名稱，參數同步變更，手動修改後顯示自訂', () => {
    const view = render(<Fixture />);
    const select = view.getByLabelText('印廠參數') as HTMLSelectElement;
    expect(select.value).toBe('std');
    fireEvent.change(select, { target: { value: 'thin' } });
    expect(select.value).toBe('thin');
    expect(Number((view.getByLabelText('灰板厚') as HTMLInputElement).value)).toBe(2);
    expect(Number((view.getByLabelText('書槽') as HTMLInputElement).value)).toBe(7);
    fireEvent.change(view.getByLabelText('灰板厚'), { target: { value: '2.2' } });
    expect(select.value).toBe('');
    expect(select.selectedOptions[0]?.textContent).toBe('自訂印廠參數');
    fireEvent.change(select, { target: { value: 'round' } });
    expect(select.value).toBe('round');
    expect(Number((view.getByLabelText('圓脊弧度補償') as HTMLInputElement).value)).toBe(3);
    fireEvent.click(view.getByRole('radio', { name: '方脊' }));
    expect(select.value).toBe('');
  });

  it('重新讀檔或外部參數改變時由資料推導，不依賴元件內部狀態', () => {
    const p = createProject('blank');
    p.volumes[0]!.spec.hardcover = preset('thin');
    const spec = parseProject(serializeProject(p)).volumes[0]!.spec;
    const view = render(<HardcoverGroup spec={spec} onChange={() => {}} />);
    expect((view.getByLabelText('印廠參數') as HTMLSelectElement).value).toBe('thin');
    view.rerender(<HardcoverGroup spec={{ ...spec, hardcover: parseHardcover(preset('round')) }} onChange={() => {}} />);
    expect((view.getByLabelText('印廠參數') as HTMLSelectElement).value).toBe('round');
    view.rerender(<HardcoverGroup spec={{ ...spec, hardcover: { ...standard, wrap: 16 } }} onChange={() => {}} />);
    expect((view.getByLabelText('印廠參數') as HTMLSelectElement).value).toBe('');
  });
});
