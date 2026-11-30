/** 有限容量的 LRU：權重是保守估計，不是瀏覽器 heap 實測。 */
export class WeightedLru<K, V> {
  private entries = new Map<K, { value: V; weight: number }>();
  private total = 0;
  constructor(private readonly maxEntries: number, private readonly maxWeight: number) {}
  get size() { return this.entries.size; }
  get weight() { return this.total; }
  get(key: K): V | undefined {
    const item = this.entries.get(key);
    if (!item) return undefined;
    this.entries.delete(key);
    this.entries.set(key, item);
    return item.value;
  }
  set(key: K, value: V, weight: number): void {
    const old = this.entries.get(key);
    if (old) { this.total -= old.weight; this.entries.delete(key); }
    const w = Math.max(1, Math.ceil(weight));
    if (!Number.isFinite(w) || w > this.maxWeight) return;
    this.entries.set(key, { value, weight: w });
    this.total += w;
    while (this.entries.size > this.maxEntries || this.total > this.maxWeight) {
      const first = this.entries.keys().next();
      if (first.done) break;
      const item = this.entries.get(first.value)!;
      this.total -= item.weight;
      this.entries.delete(first.value);
    }
  }
}
