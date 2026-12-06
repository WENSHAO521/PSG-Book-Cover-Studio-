/** 異步編碼保留相同 MIME/品質與尺寸，避免同步 toDataURL 長時間佔用輸入執行緒。 */
export async function encodeCanvas(canvas, type, quality) {
    if (typeof canvas.toBlob !== 'function')
        return canvas.toDataURL(type, quality);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, quality));
    if (!blob)
        return canvas.toDataURL(type, quality);
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('圖片編碼失敗'));
        reader.onerror = () => reject(reader.error ?? new Error('圖片編碼失敗'));
        reader.readAsDataURL(blob);
    });
}
