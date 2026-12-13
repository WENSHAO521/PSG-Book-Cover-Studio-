import type { MasterSpec } from './spec';
import { aCalli, aCenter, aDarkV, aFrame } from './styles/pure';
import { bBlock, bClassic, bIntro } from './styles/serieskit';
import { cBlock, cDetail, cSlip, cSlips } from './styles/oriental';
import { dBleed, dObject, dWindow } from './styles/image';
import { eBars, eCircles, eLetter, eNumber, ePhoto } from './styles/geometric';
import { fAlbum, fDisc, fGhost, fMark, fMoonGate, fScroll, fStagger, fColophon } from './styles/glyph';
import { gCeladon, gFan, gFlame, gNight, gSnow, gSong } from './styles/literary';
import { hBishan, hCongshu, hShanju, hWenyang } from './styles/classic';
import { iJingdian, iMingwen, iShuangbi, iSujian, iSumian, iXuanhu, iYundai, iZhiluo } from './styles/academic';
import { jBianju, jLiebo, jShike, jTazi, jYingzi, jYutu, jZhuanyin } from './styles/deluxe';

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

  /* I 全景經典學術（2026-12-12 使用者要的學術專用系列；參考一組人文叢書與一本中醫古方書，只取構圖，底圖與書影格線由程式畫成） */
  { id: 'pcm-i-cangcui', no: 181, zh: '蒼翠', en: 'Verdant Classics', series: 'academic', layout: iJingdian,
    pal: { paper: '#3f6b52', ink: '#f3eadb', accent: '#efc08e', mute: '#a9c3ad' } },
  { id: 'pcm-i-dianqing', no: 182, zh: '靛青', en: 'Indigo Classics', series: 'academic', layout: iJingdian,
    pal: { paper: '#1f3a66', ink: '#f1e8d6', accent: '#efc08e', mute: '#93a6c6' } },
  { id: 'pcm-i-danzhe', no: 183, zh: '丹赭', en: 'Ochre Classics', series: 'academic', layout: iJingdian,
    pal: { paper: '#a4503e', ink: '#f6ebdd', accent: '#f4c99d', mute: '#dba898' } },
  { id: 'pcm-i-shuangbi', no: 184, zh: '雙璧', en: 'Twin Titles', series: 'academic', layout: iShuangbi,
    pal: { paper: '#5b7fb5', ink: '#f5f2ea', accent: '#2c4a7c', mute: '#1d3460' } },
  { id: 'pcm-i-dancai', no: 185, zh: '淡彩', en: 'Pale Wash', series: 'academic', layout: iSujian,
    pal: { paper: '#ecebe2', ink: '#1d1d1b', accent: '#2f8a4a', mute: '#8e9c8c' } },
  { id: 'pcm-i-xuanhu', no: 186, zh: '懸壺', en: 'Healer\'s Gourd', series: 'academic', layout: iXuanhu,
    pal: { paper: '#efe9d6', ink: '#1f2a22', accent: '#2e6b4c', mute: '#6f7c6c' } },
  { id: 'pcm-i-chicheng', no: 187, zh: '赤城', en: 'Crimson Ramparts', series: 'academic', layout: iZhiluo,
    pal: { paper: '#e8e5de', ink: '#232323', accent: '#b4282c', mute: '#9a9890' } },
  { id: 'pcm-i-yundai', no: 188, zh: '雲帶', en: 'Silk Ribbon', series: 'academic', layout: iYundai,
    pal: { paper: '#fbfaf6', ink: '#1c2433', accent: '#2f6f8f', mute: '#b7c3c8' } },
  { id: 'pcm-i-mingwen', no: 189, zh: '銘文', en: 'Bronze Script', series: 'academic', layout: iMingwen,
    pal: { paper: '#e6d6b8', ink: '#3a2a1c', accent: '#8a5a2b', mute: '#b89c74' } },
  { id: 'pcm-i-shenlin', no: 190, zh: '深林', en: 'Deep Grove', series: 'academic', layout: iSumian,
    pal: { paper: '#22382e', ink: '#efe6d2', accent: '#e0823c', mute: '#5d7568' } },

  /* J 典藏特裝（2026-12-13 使用者上傳一組歷史類特裝本當參考，一張一款、略作變化；紋樣、拓字與裂帛由程式畫成，另各配一張大都會博物館 CC0 館藏古畫） */
  { id: 'pcm-j-qingbu', no: 191, zh: '青布', en: 'Blue Cloth', series: 'deluxe', layout: jYingzi,
    pal: { paper: '#5f84a9', ink: '#17222e', accent: '#22344a', mute: '#2e4560' },
    art: [{ met: 36070, focus: '50% 40%' }] },
  { id: 'pcm-j-yutu', no: 192, zh: '輿圖', en: 'Old Map', series: 'deluxe', layout: jYutu,
    pal: { paper: '#3e9a63', ink: '#123322', accent: '#f4c93c', mute: '#185a37' },
    art: [{ met: 36089, focus: '30% 60%' }] },
  { id: 'pcm-j-shike', no: 193, zh: '石刻', en: 'Stone Carving', series: 'deluxe', layout: jShike,
    pal: { paper: '#1d3d77', ink: '#efe5c7', accent: '#d8b45c', mute: '#3f69b0' },
    art: [{ met: 49134, focus: '50% 50%' }] },
  { id: 'pcm-j-haifan', no: 194, zh: '海帆', en: 'Sails at Sea', series: 'deluxe', layout: jBianju,
    pal: { paper: '#1f4aa3', ink: '#f2ead4', accent: '#e2b84e', mute: '#3d67c2' },
    art: [{ met: 36019, focus: '35% 50%' }] },
  { id: 'pcm-j-tazi', no: 195, zh: '拓字', en: 'Stone Rubbing', series: 'deluxe', layout: jTazi,
    pal: { paper: '#d8692b', ink: '#24160e', accent: '#7d2a10', mute: '#5c2510' },
    art: [{ met: 40063, focus: '50% 50%' }] },
  { id: 'pcm-j-liebo', no: 196, zh: '裂帛', en: 'Torn Silk', series: 'deluxe', layout: jLiebo,
    pal: { paper: '#b22a2c', ink: '#fbf1e2', accent: '#e7c36b', mute: '#6e1316' },
    art: [{ met: 36091, focus: '50% 60%' }] },
  { id: 'pcm-j-zhuanyin', no: 197, zh: '篆印', en: 'Seal Frames', series: 'deluxe', layout: jZhuanyin,
    pal: { paper: '#c99a2f', ink: '#2a1d08', accent: '#6b4810', mute: '#54390c' },
    art: [{ met: 39654, focus: '45% 50%' }] },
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
  { id: 'academic', zh: 'I 全景經典學術', en: 'I · PSG Academic Classics' },
  { id: 'deluxe', zh: 'J 典藏特裝', en: 'J · Collector\'s Editions' },
] as const;
