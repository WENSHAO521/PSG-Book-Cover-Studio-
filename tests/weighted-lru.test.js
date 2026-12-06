import { describe, expect, it } from 'vitest';
import { WeightedLru } from '../src/core/weightedLru';
describe('weighted chapter cache', () => {
    it('evicts least recently used entries by weight and count', () => {
        const cache = new WeightedLru(2, 10);
        cache.set('a', 1, 4);
        cache.set('b', 2, 4);
        expect(cache.get('a')).toBe(1);
        cache.set('c', 3, 4);
        expect(cache.get('b')).toBeUndefined();
        expect(cache.weight).toBe(8);
        cache.set('a', 10, 9);
        expect(cache.get('c')).toBeUndefined();
        expect(cache.get('a')).toBe(10);
        expect(cache.weight).toBe(9);
        cache.set('huge', 4, 11);
        expect(cache.get('huge')).toBeUndefined();
        expect(cache.size).toBe(1);
    });
});
