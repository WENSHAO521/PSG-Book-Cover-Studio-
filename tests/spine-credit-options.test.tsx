import { act, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Contributor } from '../src/core/contributors';
import { bookOf } from '../src/core/project';
import { SpineCreditOptions } from '../src/ui/SpineCreditOptions';
import { useEditor } from '../src/ui/store';
import { caseB, caseE } from './fixtures/contributor-cases';

function Editor() {
  const project = useEditor((s) => s.project)!;
  return <SpineCreditOptions project={project} book={bookOf(project)} />;
}
const spine = () => useEditor.getState().project!.content.credits?.spine;

afterEach(() => useEditor.getState().close());

describe('書脊署名設定介面', () => {
  it('預設印全部署名；可改排列、責任方式與只印主要署名，取消設定後不留空殼', () => {
    useEditor.getState().open(caseE());
    const view = render(<Editor />);
    const scope = view.getByLabelText('書脊署名') as HTMLSelectElement;
    expect(scope.value).toBe('all');
    const arr = view.getByLabelText('多人排列') as HTMLSelectElement;
    fireEvent.change(arr, { target: { value: 'stackH' } });
    expect(spine()).toEqual({ arrangement: 'stackH' });
    fireEvent.change(view.getByLabelText('責任方式'), { target: { value: 'each' } });
    expect(spine()?.roleMode).toBe('each');
    expect(view.queryByLabelText('責任方式位置')).toBeNull();
    fireEvent.change(scope, { target: { value: 'primary' } });
    expect(spine()?.scope).toBe('primary');
    fireEvent.change(scope, { target: { value: 'all' } });
    fireEvent.change(arr, { target: { value: 'auto' } });
    fireEvent.change(view.getByLabelText('責任方式'), { target: { value: 'shared' } });
    expect(spine()).toEqual({ scope: 'all' });
    view.unmount();
  });

  it('上下橫排：設定後即時顯示目前排法', () => {
    const p = caseB();
    p.content.contributors = (['劉洋', '陳曉東'] as const).map((n, i): Contributor => ({ id: 'b' + i, kind: 'person', name: n, bio: '', roles: [{ role: 'compiler-author' }] }));
    p.content.credits = { spine: { arrangement: 'stackH' } };
    Object.assign(p.volumes[0]!.spec, { autoSpine: false, spine: 20 });
    useEditor.getState().open(p);
    const view = render(<Editor />);
    expect(view.getByRole('status').textContent).toContain('上下橫排');
    view.unmount();
  });

  it('簡略署名只在使用者選擇時生效；「指定的人」可勾選保留誰', () => {
    useEditor.getState().open(caseE());
    const view = render(<Editor />);
    const ab = view.getByLabelText('簡略署名') as HTMLSelectElement;
    expect(ab.value).toBe('full');
    fireEvent.change(ab, { target: { value: 'selected' } });
    expect(spine()?.abbreviate).toEqual({ mode: 'selected', ids: ['e1'] });
    const box = view.getByRole('group', { name: /書脊保留的貢獻者/ });
    fireEvent.click(within(box).getByLabelText('宋成文'));
    expect(spine()?.abbreviate?.ids).toEqual(['e1', 'e2']);
    fireEvent.change(ab, { target: { value: 'custom' } });
    fireEvent.change(view.getByLabelText(/書脊署名文字/), { target: { value: '王亞南 等著' } });
    expect(spine()?.abbreviate).toEqual({ mode: 'custom', text: '王亞南 等著' });
    fireEvent.change(ab, { target: { value: 'full' } });
    expect(spine()?.abbreviate).toBeUndefined();
    view.unmount();
  });

  it('完整署名放不下時只提示並提供按鈕，按下才改為「第一位 等」', () => {
    const p = caseB();
    p.content.contributors = Array.from({ length: 14 }, (_, i): Contributor => ({ id: 'n' + i, kind: 'person', name: '甲乙丙'.slice(0, 2 + (i % 2)) + i, bio: '', roles: [{ role: 'compiler-author' }] }));
    Object.assign(p.volumes[0]!.spec, { autoSpine: false, spine: 7, trimHeight: 150 });
    useEditor.getState().open(p);
    const view = render(<Editor />);
    expect(spine()?.abbreviate).toBeUndefined();
    const btn = view.getByRole('button', { name: '改用「第一位 等」' });
    expect(view.getByRole('status').textContent).toContain('不會自動省略作者');
    act(() => { fireEvent.click(btn); });
    expect(spine()?.abbreviate).toEqual({ mode: 'first' });
    view.unmount();
  });

  it('進階數值：空白為自動，超出範圍會夾在合理值內', () => {
    useEditor.getState().open(caseE());
    const view = render(<Editor />);
    fireEvent.change(view.getByLabelText(/最小字級/), { target: { value: '2' } });
    expect(spine()?.minPt).toBe(4);
    fireEvent.change(view.getByLabelText(/責任方式字級比例/), { target: { value: '70' } });
    expect(spine()?.roleScale).toBeCloseTo(0.7);
    fireEvent.change(view.getByLabelText(/最小字級/), { target: { value: '' } });
    expect(spine()?.minPt).toBeUndefined();
    view.unmount();
  });
});
