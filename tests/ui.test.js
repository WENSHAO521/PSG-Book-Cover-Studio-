import { jsx as _jsx } from "react/jsx-runtime";
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createProject } from '../src/core/project';
import { NumberInput } from '../src/ui/fields';
const saved = [];
vi.mock('../src/core/storage', () => ({
    saveProject: (p) => {
        saved.push(p.name);
        return Promise.resolve();
    },
}));
describe('number fields', () => {
    it('lets the user type through values below the minimum and clamps on blur', () => {
        const onChange = vi.fn();
        const { getByLabelText } = render(_jsx(NumberInput, { name: "trimHeight", label: "\u9AD8", value: 240, min: 100, max: 500, onChange: onChange }));
        const input = getByLabelText('高');
        fireEvent.change(input, { target: { value: '3' } });
        expect(input.value).toBe('3');
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: '300' } });
        expect(onChange).toHaveBeenLastCalledWith(300);
        fireEvent.change(input, { target: { value: '30' } });
        fireEvent.blur(input);
        expect(onChange).toHaveBeenLastCalledWith(100);
    });
});
describe('autosave', () => {
    it('writes a pending edit immediately when flushed', async () => {
        const { flushSave, scheduleSave } = await import('../src/ui/saver');
        const p = createProject('blank');
        p.name = '剛改的書名';
        scheduleSave(p);
        expect(saved).toEqual([]);
        await flushSave();
        expect(saved).toEqual(['剛改的書名']);
    });
});
