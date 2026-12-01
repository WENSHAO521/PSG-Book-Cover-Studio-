import provenance from '../../cover/masters/art/provenance.json';
import type { CoverAsset } from './types';

/**
 * 素材登記：母版引用的每一件外部素材都要在這裡有一筆，記錄授權、來源與檔案。
 * 館藏圖像的完整來源資料（物件編號、原圖網址、裁切、各放置位置的有效解析度）
 * 在 src/cover/masters/art/provenance.json；這裡只摘出正式編輯器需要的欄位，不載入圖檔。
 */

interface ProvenanceRecord {
  id: string;
  title: string;
  artist: string | null;
  date: string;
  sourcePage: string;
  rights: string;
  rightsBasis: string;
  preview: { file: string; sha256: string };
  uses: { printReady: boolean }[];
  visuallyReviewed: boolean;
}

const ARTWORK_ASSETS: CoverAsset[] = (provenance as ProvenanceRecord[]).map((r) => ({
  id: r.id,
  kind: 'artwork',
  title: [r.artist, r.title, r.date].filter(Boolean).join('，'),
  license: r.rights,
  rightsNote: r.rightsBasis,
  sourcePage: r.sourcePage,
  file: 'cover/masters/art/' + r.preview.file,
  sha256: r.preview.sha256,
  printReady: r.uses.every((u) => u.printReady),
  reviewed: r.visuallyReviewed,
}));

const DATASET_ASSETS: CoverAsset[] = [
  {
    id: 'data-bright-stars',
    kind: 'dataset',
    title: '亮星表（視星等 4.5 以內 921 顆，源自 Hipparcos 星表）',
    license: 'BSD-3-Clause',
    rightsNote: 'Copyright (c) 2015, Olaf Frohn. All rights reserved. 須保留授權聲明，全文見 brightStars.LICENSE.txt',
    sourcePage: 'https://github.com/ofrohn/d3-celestial/blob/master/data/stars.6.json',
    file: 'cover/masters/brightStars.ts',
    reviewed: true,
  },
  {
    id: 'data-natural-earth-land',
    kind: 'dataset',
    title: '世界陸地點陣（Natural Earth 1:110m，經緯 2° 取樣）',
    license: 'ISC',
    rightsNote: 'Natural Earth 為公有領域；經 world-atlas 套件（ISC）取得，生成方式見 docs/masters/README.md',
    sourcePage: 'https://www.naturalearthdata.com/',
    file: 'interior/masters/worldDots.ts',
    reviewed: true,
  },
];

export const COVER_ASSETS: CoverAsset[] = [...ARTWORK_ASSETS, ...DATASET_ASSETS];

export const coverAsset = (id: string) => COVER_ASSETS.find((a) => a.id === id);
