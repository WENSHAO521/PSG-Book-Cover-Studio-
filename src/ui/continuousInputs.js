/** 連續控件在儲存、復原及重做前必須提交尚未處理的最後輸入。 */
const pending = new Set();
export function registerContinuousInput(flush) {
    pending.add(flush);
    return () => { pending.delete(flush); };
}
let flushing = false;
export function flushContinuousInputs() {
    if (flushing)
        return;
    flushing = true;
    try {
        for (const flush of [...pending])
            flush();
    }
    finally {
        flushing = false;
    }
}
