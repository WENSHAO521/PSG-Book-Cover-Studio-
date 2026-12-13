import { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDCOVER, HARDCOVER_PRESETS, matchHardcoverPreset, parseHardcover } from '../src/core/hardcover';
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
