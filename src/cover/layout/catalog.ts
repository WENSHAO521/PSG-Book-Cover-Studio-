import type { MasterSpec } from './spec';
import { aCalli, aCenter, aDarkV, aFrame } from './styles/pure';
import { bBlock, bClassic, bIntro } from './styles/serieskit';
import { cBlock, cDetail, cSlip, cSlips } from './styles/oriental';
import { dBleed, dObject, dWindow } from './styles/image';
import { eBars, eCircles, eLetter, eNumber, ePhoto } from './styles/geometric';
import { fAlbum, fDisc, fGhost, fMark, fMoonGate, fScroll, fStagger, fColophon } from './styles/glyph';
import { gCeladon, gFan, gFlame, gNight, gSnow, gSong } from './styles/literary';
import { hBishan, hCongshu, hShanju, hWenyang } from './styles/classic';

/**
 * 新母版：版式＋館藏圖＋四色＋樣式表預設。編號 101 起（01 文衡保留）。
 * 同一個版式可以再配出更多款：複製一筆，換 pal、art 或 type 即可。
 */
export const LAYOUT_MASTER_SPECS: MasterSpec[] = [
  /* A 純字排・大留白 */
  { id: 'pcm-a-zhukuang', no: 101, zh: '朱框', en: 'Red Frame', series: 'pure', layout: aFrame,
    pal: { paper: '#fbfaf7', ink: '#1b1b1b', accent: '#c4291c', mute: '#6f6a64' } },
  { id: 'pcm-a-sujian', no: 102, zh: '素箋', en: 'Plain Leaf', series: 'pure', layout: aCenter,
    pal: { paper: '#f5f2ea', ink: '#26221d', accent: '#8a6a3a', mute: '#7d766c' } },
  { id: 'pcm-a-yedu', no: 103, zh: '夜讀', en: 'Night Reading', series: 'pure', layout: aDarkV,
    pal: { paper: '#1f3157', ink: '#f3efe4', accent: '#d9b66c', mute: '#9fb0cc' } },
  { id: 'pcm-a-mohen', no: 104, zh: '墨痕', en: 'Ink Trace', series: 'pure', layout: aCalli,
    pal: { paper: '#f4f3f0', ink: '#1d1d1d', accent: '#9b2d20', mute: '#8c8c8c' } },

  /* B 書系色碼 */
  { id: 'pcm-b-wenku', no: 111, zh: '文庫', en: 'Library', series: 'serieskit', layout: bBlock,
    pal: { paper: '#ffffff', ink: '#1a1a1a', accent: '#b8322a', mute: '#77716a' } },
  { id: 'pcm-b-jingdian', no: 112, zh: '經典', en: 'Classics', series: 'serieskit', layout: bClassic,
    pal: { paper: '#f6f4ef', ink: '#161616', accent: '#d27a1e', mute: '#8a8580' },
    art: [{ met: 716834, focus: '50% 40%' }] },
  { id: 'pcm-b-tongshi', no: 113, zh: '通識', en: 'Introductions', series: 'serieskit', layout: bIntro,
    pal: { paper: '#ffffff', ink: '#1b2430', accent: '#2f6db5', mute: '#6b7480' },
    art: [{ met: 348799, focus: '50% 40%' }] },

  /* C 東方古典意趣 */
  { id: 'pcm-c-tiqian', no: 121, zh: '題簽', en: 'Title Slip', series: 'oriental', layout: cSlip,
    pal: { paper: '#24406a', ink: '#f3ecdc', accent: '#b8893e', mute: '#3c5d8f' } },
  { id: 'pcm-c-huayi', no: 122, zh: '畫意', en: 'Painting Detail', series: 'oriental', layout: cDetail,
    pal: { paper: '#f6f3ec', ink: '#191715', accent: '#a3271d', mute: '#7a7268' },
    art: [{ met: 36089, focus: '20% 70%' }] },
  { id: 'pcm-c-zheshu', no: 123, zh: '赭書', en: 'Ochre', series: 'oriental', layout: cBlock,
    pal: { paper: '#efebe4', ink: '#2a2420', accent: '#9a4a2c', mute: '#b9ada0' } },
  { id: 'pcm-c-jiandu', no: 124, zh: '簡牘', en: 'Bamboo Slips', series: 'oriental', layout: cSlips,
    pal: { paper: '#2f5b56', ink: '#f1ede2', accent: '#d8c49a', mute: '#a9c2bc' } },

  /* D 圖像主導 */
  { id: 'pcm-d-chuangjing', no: 131, zh: '窗景', en: 'Window', series: 'image', layout: dWindow,
    pal: { paper: '#a7b2b5', ink: '#17212a', accent: '#f3efe6', mute: '#37444d' },
    art: [{ met: 39654, focus: '50% 50%' }] },
  { id: 'pcm-d-changtian', no: 132, zh: '長天', en: 'Open Sky', series: 'image', layout: dBleed,
    pal: { paper: '#f4f2ec', ink: '#1a1c1e', accent: '#7a1f17', mute: '#5c6166' },
    art: [{ met: 288555, focus: '50% 50%' }],
    text: { box: { x: 18, y: 18, w: 140, h: 72 }, on: '#e9e5da' }, press: { on: '#3a3a30' } },
  { id: 'pcm-d-qiwu', no: 133, zh: '器物', en: 'Object', series: 'image', layout: dObject,
    pal: { paper: '#e9e6df', ink: '#1e1e1e', accent: '#7a6a55', mute: '#77736c' },
    art: [{ met: 61239 }] },

  /* E 現代平面・幾何 */
  { id: 'pcm-e-sejie', no: 141, zh: '色階', en: 'Gradation', series: 'geometric', layout: eBars,
    pal: { paper: '#fbfaf7', ink: '#161616', accent: '#d2361f', mute: '#7a7a7a' } },
  { id: 'pcm-e-zibiao', no: 142, zh: '字標', en: 'Letterform', series: 'geometric', layout: eLetter,
    pal: { paper: '#e6e6e3', ink: '#141414', accent: '#d2361f', mute: '#6d6d6d' } },
  { id: 'pcm-e-yuanrong', no: 143, zh: '圖版', en: 'Plate', series: 'geometric', layout: eCircles,
    pal: { paper: '#f2f0ea', ink: '#161616', accent: '#3f6b4a', mute: '#6f7a6c' },
    art: [{ met: 45797, focus: '40% 50%' }] },
  { id: 'pcm-e-qihao', no: 144, zh: '期號', en: 'Issue Number', series: 'geometric', layout: eNumber,
    pal: { paper: '#d8b66e', ink: '#2a2118', accent: '#7a2e17', mute: '#6b5634' } },
  { id: 'pcm-e-xiaojing', no: 145, zh: '小景', en: 'Small View', series: 'geometric', layout: ePhoto,
    pal: { paper: '#aebbc2', ink: '#14202a', accent: '#7a2e22', mute: '#3c4a55' },
    art: [{ met: 45070, focus: '50% 50%' }] },

  /* F 書名造型（2026-12-05 參考 40 款書名排字樣稿：只取排字結構，圖用館藏 CC0） */
  { id: 'pcm-f-tiba', no: 151, zh: '題跋', en: 'Colophon', series: 'glyph', layout: fColophon,
    pal: { paper: '#f4efe4', ink: '#1d1a16', accent: '#a8332a', mute: '#8a8073' },
    art: [{ met: 48932, focus: '50% 50%' }] },
  { id: 'pcm-f-cuoluo', no: 152, zh: '錯落', en: 'Offset Columns', series: 'glyph', layout: fStagger,
    pal: { paper: '#f6f3ec', ink: '#1c1a17', accent: '#5b6b4e', mute: '#7d766c' } },
  { id: 'pcm-f-yinzi', no: 153, zh: '印字', en: 'Marked Character', series: 'glyph', layout: fMark,
    pal: { paper: '#ffffff', ink: '#141414', accent: '#6b6766', mute: '#7a7672' } },
  { id: 'pcm-f-yuanyue', no: 154, zh: '圓月', en: 'Full Moon', series: 'glyph', layout: fDisc,
    pal: { paper: '#f4f1ea', ink: '#1b1d22', accent: '#a8452f', mute: '#b9b3a8' } },
  { id: 'pcm-f-yingzi', no: 155, zh: '中軸', en: 'Center Column', series: 'glyph', layout: fGhost,
    pal: { paper: '#fcfbf8', ink: '#1a1a1a', accent: '#2f4f6f', mute: '#9a9da3' } },
  { id: 'pcm-f-ceye', no: 156, zh: '冊頁', en: 'Album Leaves', series: 'glyph', layout: fAlbum,
    pal: { paper: '#f7f4ee', ink: '#1c1b19', accent: '#7b5a3a', mute: '#9a9286' },
    art: [{ met: 36089, focus: '50% 50%' }, { met: 36090, focus: '50% 50%' }, { met: 36091, focus: '50% 50%' }] },
  { id: 'pcm-f-yuemen', no: 157, zh: '月門', en: 'Moon Gate', series: 'glyph', layout: fMoonGate,
    pal: { paper: '#f3efe6', ink: '#1e1b17', accent: '#8a3b2a', mute: '#857b6d' },
    art: [{ met: 36091, focus: '50% 55%' }] },
  { id: 'pcm-f-juanzhou', no: 158, zh: '卷軸', en: 'Handscroll', series: 'glyph', layout: fScroll,
    pal: { paper: '#f5f2ea', ink: '#1a1814', accent: '#7a5a2e', mute: '#7d7568' },
    art: [{ met: 36019, focus: '35% 50%' }] },

  /* G 文學書衣（2026-12-10 參考兩本書的整套書籍設計：只取構圖，圖用館藏 CC0） */
  { id: 'pcm-g-fenjin', no: 161, zh: '焚金', en: 'Burning Gold', series: 'literary', layout: gFlame,
    pal: { paper: '#a07d4c', ink: '#221d19', accent: '#9b1c17', mute: '#4d3b28' },
    art: [{ met: 749407, focus: '50% 30%' }] },
  { id: 'pcm-g-yege', no: 162, zh: '夜窗', en: 'Night Window', series: 'literary', layout: gNight,
    pal: { paper: '#1f1d1b', ink: '#c8a46b', accent: '#a52a20', mute: '#8b7a60' },
    art: [{ met: 55417, focus: '70% 60%' }] },
  { id: 'pcm-g-xuege', no: 163, zh: '雪晴', en: 'Clear After Snow', series: 'literary', layout: gSnow,
    pal: { paper: '#f7f5f0', ink: '#1c2331', accent: '#b23a2a', mute: '#6b7282' },
    art: [{ met: 55417, focus: '60% 55%' }] },
  { id: 'pcm-g-songyun', no: 164, zh: '宋韻', en: 'Song Grace', series: 'literary', layout: gSong,
    pal: { paper: '#ffffff', ink: '#2a2a28', accent: '#7a9c62', mute: '#85857c' },
    art: [{ met: 40004, focus: '50% 50%' }] },
  { id: 'pcm-g-qingci', no: 165, zh: '青瓷', en: 'Celadon', series: 'literary', layout: gCeladon,
    pal: { paper: '#b7d6cf', ink: '#24403b', accent: '#3f6b63', mute: '#4f6e68' },
    art: [{ met: 40433, focus: '50% 62%' }] },
  { id: 'pcm-g-tuanshan', no: 166, zh: '團扇', en: 'Round Fan', series: 'literary', layout: gFan,
    pal: { paper: '#f3efe4', ink: '#2a2925', accent: '#557f52', mute: '#837d70' },
    art: [{ met: 40063, focus: '50% 50%' }] },

  /* H 古典書衣（2026-12-11 參考一組古籍、中醫與文化讀物的書籍設計：只取構圖，山水、山月、紋樣由程式畫成） */
  { id: 'pcm-h-shanju', no: 171, zh: '山居', en: 'Mountain Dwelling', series: 'classic', layout: hShanju,
    pal: { paper: '#efe5cf', ink: '#2b2722', accent: '#a5352a', mute: '#857a68' } },
  { id: 'pcm-h-bishan', no: 172, zh: '碧山', en: 'Jade Mountains', series: 'classic', layout: hBishan,
    pal: { paper: '#1e3a33', ink: '#e2cf9c', accent: '#c9a55e', mute: '#7e968a' } },
  { id: 'pcm-h-zhebian', no: 173, zh: '赭編', en: 'Ochre Series', series: 'classic', layout: hCongshu,
    pal: { paper: '#f4efe4', ink: '#2a241d', accent: '#9a5b2e', mute: '#8a7f6f' } },
  { id: 'pcm-h-qingbian', no: 174, zh: '青編', en: 'Indigo Series', series: 'classic', layout: hCongshu,
    pal: { paper: '#f1f1ec', ink: '#1d2630', accent: '#2f5573', mute: '#7a8590' } },
  { id: 'pcm-h-mobian', no: 175, zh: '墨編', en: 'Ink Series', series: 'classic', layout: hCongshu,
    pal: { paper: '#f3f1ea', ink: '#1c1c1a', accent: '#2b2b29', mute: '#86837b' } },
  { id: 'pcm-h-jijin', no: 176, zh: '吉金', en: 'Auspicious Bronze', series: 'classic', layout: hWenyang,
    pal: { paper: '#2a2521', ink: '#e4d6b4', accent: '#b48d4c', mute: '#5c5145' } },
  { id: 'pcm-h-yunlei', no: 177, zh: '雲雷', en: 'Cloud and Thunder', series: 'classic', layout: hWenyang,
    pal: { paper: '#ece5d5', ink: '#2a241e', accent: '#8a3324', mute: '#c3b69c' } },
];

/** 方向（書系欄）說明，樣張庫與選擇器分組用。 */
export const LAYOUT_SERIES = [
  { id: 'pure', zh: 'A 純字排・大留白', en: 'A · Typographic' },
  { id: 'serieskit', zh: 'B 書系色碼', en: 'B · Series Colour' },
  { id: 'oriental', zh: 'C 東方古典意趣', en: 'C · Oriental Classic' },
  { id: 'image', zh: 'D 圖像主導', en: 'D · Image-led' },
  { id: 'geometric', zh: 'E 現代平面・幾何', en: 'E · Modern Geometric' },
  { id: 'glyph', zh: 'F 書名造型', en: 'F · Title Glyphs' },
  { id: 'literary', zh: 'G 文學書衣', en: 'G · Literary Jackets' },
  { id: 'classic', zh: 'H 古典書衣', en: 'H · Classical Jackets' },
] as const;
