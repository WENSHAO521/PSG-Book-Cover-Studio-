import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createProject } from '../src/core/project';
import { Jacket } from '../src/template/Jacket';
import { Sheet } from '../src/template/Sheet';
import { standaloneHtml } from '../src/template/standalone';

describe('jacket template', () => {
  it('renders every panel and the project text', () => {
    const p = createProject('sample');
    const { container } = render(<Jacket project={p} />);
    expect([...container.querySelectorAll('[data-panel]')].map((e) => e.getAttribute('data-panel'))).toEqual([
      'backFlap', 'back', 'spine', 'front', 'frontFlap',
    ]);
    expect(container.querySelector('.line1')?.textContent).toBe('中国发展战略');
    expect(container.querySelector('.circ')?.textContent).toBe('与');
    expect(container.querySelectorAll('.bio-list li')).toHaveLength(5);
    expect(container.querySelectorAll('.bars rect').length).toBeGreaterThan(25);
  });
  it('omits flaps for paperback and the barcode for an invalid ISBN', () => {
    const p = createProject('sample');
    p.spec.binding = 'paperback';
    p.content.isbn = '123';
    const { container } = render(<Jacket project={p} />);
    expect(container.querySelector('.flap')).toBeNull();
    expect(container.querySelector('.bars')).toBeNull();
  });
  it('only draws proof marks on the proof sheet', () => {
    const p = createProject('sample');
    expect(render(<Sheet project={p} mode="print" />).container.querySelector('.psg-proof')).toBeNull();
    expect(render(<Sheet project={p} mode="proof" />).container.querySelector('.psg-proof')).not.toBeNull();
  });
  it('writes a standalone HTML with the exact page size and escaped title', () => {
    const p = createProject('sample');
    p.content.titleLine1 = '<script>';
    const html = standaloneHtml(p, 'print');
    expect(html).toContain('@page{size:534mm 246mm;margin:0}');
    expect(html).not.toContain('<title><script>');
  });
});
