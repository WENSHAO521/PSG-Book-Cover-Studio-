// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ColorControl } from '../src/ui/fields';

afterEach(cleanup);
function Harness({ disabled = false }: { disabled?: boolean }) {
  const [color, setColor] = useState('#ffffff');
  return <ColorControl label="自訂紙張底色" value={color} onChange={setColor} disabled={disabled} />;
}
describe('shared color editor', () => {
  it('synchronizes typed hex and native color changes', () => {
    render(<Harness />);
    const hex = screen.getByLabelText('自訂紙張底色色碼') as HTMLInputElement;
    const picker = screen.getByLabelText('自訂紙張底色選色器') as HTMLInputElement;
    fireEvent.change(hex, { target: { value: '#F7F1E5' } });
    expect(picker.value).toBe('#f7f1e5');
    fireEvent.blur(hex);
    fireEvent.change(picker, { target: { value: '#eaddc4' } });
    expect(hex.value).toBe('#EADDC4');
  });
  it('keeps the previous color when text is invalid', () => {
    render(<Harness />);
    const hex = screen.getByLabelText('自訂紙張底色色碼') as HTMLInputElement;
    const picker = screen.getByLabelText('自訂紙張底色選色器') as HTMLInputElement;
    fireEvent.change(hex, { target: { value: '#zzzzzz' } });
    expect(hex.getAttribute('aria-invalid')).toBe('true');
    expect(picker.value).toBe('#ffffff');
    fireEvent.blur(hex);
    expect(hex.value).toBe('#FFFFFF');
  });
  it('disables both controls together', () => {
    render(<Harness disabled />);
    expect((screen.getByLabelText('自訂紙張底色色碼') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('自訂紙張底色選色器') as HTMLInputElement).disabled).toBe(true);
  });
});
