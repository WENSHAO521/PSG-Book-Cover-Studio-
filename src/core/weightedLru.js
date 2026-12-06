/** 有限容量的 LRU：權重是保守估計，不是瀏覽器 heap 實測。 */
export class WeightedLru {
    maxEntries;
    maxWeight;
    entries = new Map();
    total = 0;
    constructor(maxEntries, maxWeight) {
        this.maxEntries = maxEntries;
        this.maxWeight = maxWeight;
    }
    get size() { return this.entries.size; }
    get weight() { return this.total; }
    get(key) {
        const item = this.entries.get(key);
        if (!item)
            return undefined;
        this.entries.delete(key);
        this.entries.set(key, item);
        return item.value;
    }
    set(key, value, weight) {
        const old = this.entries.get(key);
        if (old) {
            this.total -= old.weight;
            this.entries.delete(key);
        }
        const w = Math.max(1, Math.ceil(weight));
        if (!Number.isFinite(w) || w > this.maxWeight)
            return;
        this.entries.set(key, { value, weight: w });
        this.total += w;
        while (this.entries.size > this.maxEntries || this.total > this.maxWeight) {
            const first = this.entries.keys().next();
            if (first.done)
                break;
            const item = this.entries.get(first.value);
            this.total -= item.weight;
            this.entries.delete(first.value);
        }
    }
}
