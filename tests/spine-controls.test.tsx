import { act, fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createProject, spineTitle } from '../src/core/project';
import { SpineTitleOptions } from '../src/ui/SpineTitleOptions';
import { useEditor } from '../src/ui/store';

function SpineEditor() {
  const project = useEditor((s) => s.project)!;
  return <SpineTitleOptions project={project} />;
}

describe('書脊書名排版控制', () => {
  it('文衡可選擇策略與自訂斷點，書名更動後提示重新選擇', () => {
    const p = createProject('sample', 'classic');
    useEditor.getState().open(p);
    const view = render(<SpineEditor />);
    const strategy = view.getByLabelText('書脊書名排版') as HTMLSelectElement;
    expect(strategy.value).toBe('single');
    fireEvent.change(strategy, { target: { value: 'smart' } });
    expect(useEditor.getState().project!.style.spineTitleLayout?.strategy).toBe('smart');
    fireEvent.change(strategy, { target: { value: 'custom' } });
    const split = view.getByLabelText('自訂分列位置') as HTMLSelectElement;
    const prefix = [...spineTitle(p.content)].slice(0, 4).join('');
    fireEvent.change(split, { target: { value: prefix } });
    expect(useEditor.getState().project!.style.spineTitleLayout).toEqual({ strategy: 'custom', splitAfter: prefix });
    expect(view.queryByRole('alert')).toBeNull();
    act(() => useEditor.getState().edit('content.spineTitle', (draft) => { draft.content.spineTitle = '另一個完整書名'; }));
    expect(view.getByRole('alert').textContent).toContain('選擇目前書名');
    fireEvent.change(strategy, { target: { value: 'single' } });
    expect(view.queryByLabelText('自訂分列位置')).toBeNull();
    expect(useEditor.getState().project!.style.spineTitleLayout?.strategy).toBe('single');
    view.unmount();
    useEditor.getState().close();
  });
});
