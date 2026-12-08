import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { defaultBookSet } from '../src/core/bookset';
import { createProject, createVolume } from '../src/core/project';
import { SetWorkbench } from '../src/ui/SetPage';
import { useEditor } from '../src/ui/store';

// 保留實際的表單與 store，隔離與本測試無關的預覽及外層工作區。
vi.mock('../src/ui/ColophonStudio', () => ({ ColophonCard: () => null, CurrencyInput: () => null }));
vi.mock('../src/ui/Canvas', () => ({ Canvas: () => null }));
vi.mock('../src/ui/Shell', () => ({ ProjectHeader: () => null }));
vi.mock('../src/ui/InfoNav', () => ({ InfoNav: () => null }));
vi.mock('../src/ui/PanelResizer', () => ({ PanelResizer: () => null }));
vi.mock('../src/ui/Thumbs', () => ({ BackThumb: () => null }));
vi.mock('../src/ui/Sections', () => ({ Group: ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section> }));

function Editor() {
  const project = useEditor((state) => state.project);
  return project ? <SetWorkbench project={project} /> : null;
}

afterEach(() => { cleanup(); useEditor.getState().close(); });

describe('多冊定價編輯', () => {
  it('切換三種模式時隱藏不適用欄位並保留已填資料', () => {
    const p = createProject('blank', 'classic', '測試', 'tc');
    p.volumes[0]!.label = '上冊';
    p.volumes[0]!.price = 'HKD 160.00';
    p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '下冊'), price: 'HKD 180.00' });
    p.set = { ...defaultBookSet(), isbn: '978-7-01-026817-0', price: 'HKD 368.00' };
    useEditor.getState().open(p);
    render(<Editor />);
    expect(screen.getByRole('radio', { name: '僅整套發行' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('textbox', { name: '上冊定價' })).toBeNull();
    expect((screen.getByRole('textbox', { name: '全套定價' }) as HTMLInputElement).value).toBe('HKD 368.00');

    fireEvent.click(screen.getByRole('radio', { name: '各冊獨立發行' }));
    expect(screen.queryByRole('textbox', { name: '全套定價' })).toBeNull();
    expect((screen.getByRole('textbox', { name: '上冊定價' }) as HTMLInputElement).value).toBe('HKD 160.00');
    expect(useEditor.getState().project!.set!.price).toBe('HKD 368.00');

    fireEvent.click(screen.getByRole('radio', { name: '整套及分冊均可發行' }));
    fireEvent.click(screen.getByRole('radio', { name: '各冊定價加總' }));
    expect(screen.getAllByText('全套定價：HKD 340.00（全兩冊）').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('radio', { name: '手動填寫' }));
    expect((screen.getByRole('textbox', { name: '全套定價' }) as HTMLInputElement).value).toBe('HKD 368.00');
    fireEvent.click(screen.getByRole('radio', { name: '僅整套發行' }));
    expect(screen.queryByRole('textbox', { name: '上冊定價' })).toBeNull();
    expect(useEditor.getState().project!.volumes.map((v) => v.price)).toEqual(['HKD 160.00', 'HKD 180.00']);
  });

  it('舊版各冊發行書稿補全套 ISBN 時不會擅自切換售價模式', () => {
    const p = createProject('blank', 'classic', '舊書', 'tc');
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    useEditor.getState().open(p);
    render(<Editor />);
    expect(screen.getByRole('radio', { name: '各冊獨立發行' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.change(screen.getByRole('textbox', { name: '全套 ISBN' }), { target: { value: '978-7-01-026817-0' } });
    expect(useEditor.getState().project!.set).toMatchObject({ isbn: '978-7-01-026817-0', distribution: 'volume' });
    expect(screen.getByRole('radio', { name: '各冊獨立發行' }).getAttribute('aria-checked')).toBe('true');
  });
});
