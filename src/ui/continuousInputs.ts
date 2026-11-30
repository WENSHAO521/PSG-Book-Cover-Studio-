/** 連續控件在儲存、復原及重做前必須提交尚未處理的最後輸入。 */
const pending = new Set<() => void>();
export function registerContinuousInput(flush: () => void) {
  pending.add(flush);
  return () => { pending.delete(flush); };
}
export function flushContinuousInputs() {
  for (const flush of [...pending]) flush();
}
