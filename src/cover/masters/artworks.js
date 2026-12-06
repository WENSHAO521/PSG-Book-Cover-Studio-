import provenance from './art/provenance.json';
export const ARTWORKS = provenance;
const files = import.meta.glob('./art/*.jpg', { eager: true, query: '?url', import: 'default' });
/** 以 Met 物件編號取得預覽圖。 */
export function img(objectId) {
    const r = ARTWORKS.find((a) => a.objectId === objectId);
    if (!r)
        throw new Error('未登記的館藏作品：' + objectId);
    return { url: files['./art/' + r.preview.file], w: r.preview.width, h: r.preview.height };
}
// 縮圖（母版清單、書庫）用的小尺寸版本：原圖最大 4000 px，縮圖只顯示一兩百 px，解碼整張原圖很耗時。
const thumbs = import.meta.glob('./art/thumb/*.jpg', { eager: true, query: '?url', import: 'default' });
const thumbByUrl = new Map(Object.entries(files).flatMap(([k, url]) => {
    const t = thumbs[k.replace('./art/', './art/thumb/')];
    return t ? [[url, t]] : [];
}));
/** 館藏圖的縮圖網址；不是館藏圖（例如書稿自己上傳的圖片）就原樣回傳。 */
export const thumbUrl = (url) => thumbByUrl.get(url) ?? url;
