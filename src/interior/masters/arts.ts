/**
 * PSG 原創插畫登記表：編號 → 名稱、設計成品尺寸（mm）與生成器。
 * 樣張庫與組版引擎共用；同一編號每次輸出相同。
 */
import { inkLandscape, plumBranch, waveEngraving, nebula, skyline, leafPlate, specimenPlate, dunhuangPlate, abstractWork } from './paint';
import { patternBand, rubbing, hall, gate, bamboo, leafCluster, dotMatrix, isoCube, flowLines, arcs, gridBlock, worldDots, globe, softRidges } from './paint2';
import { huizhouElevation, caisson, chartRose, starChart, abstractComposition } from './art';

export interface ArtEntry {
  name: string;
  w: number;
  h: number;
  make: (w: number, h: number) => string;
  /** 向量圖形（不含點陣化濾鏡） */
  vector?: boolean;
}

export const ARTS: Record<string, ArtEntry> = {
  'A01-wenheng-landscape': { name: '朱墨雙色淡山', w: 170, h: 96, make: (w, h) => inkLandscape(w, h, { seed: 12, layers: 5, vermilion: '#b4473a', far: '#b9bcc0', top: 0.1, peak: 0.72 }) },
  'A17-qingxu-plum': { name: '朱色梅枝', w: 124, h: 104, make: (w, h) => plumBranch(w, h, { seed: 8 }) },
  'A41-ink-landscape-opening': { name: '水墨遠山雲霧', w: 165, h: 146, make: (w, h) => inkLandscape(w, h, { seed: 3, layers: 6, top: 0.12, base: 1.02, peak: 0.3 }) },
  'A41-ink-landscape-spread': { name: '水墨跨頁', w: 330, h: 235, make: (w, h) => inkLandscape(w, h, { seed: 27, layers: 7, top: 0.22, base: 1.0, peak: 0.22 }) },
  'A43-dunhuang-mural': { name: '敦煌紋樣原創圖版', w: 185, h: 260, make: (w, h) => dunhuangPlate(w, h) },
  'A44-maritime-wave': { name: '靛藍浪紋（雕版線）', w: 185, h: 260, make: (w, h) => waveEngraving(w, h) },
  'A45-cosmic-nebula': { name: '星雲與山脊', w: 185, h: 260, make: (w, h) => nebula(w, h) },
  'A46-urban-skyline': { name: '城市天際線', w: 200, h: 138, make: (w, h) => skyline(w, h, { seed: 41 }) },
  'A46-urban-street': { name: '街區近景', w: 166, h: 92, make: (w, h) => skyline(w, h, { seed: 77, near: true }) },
  'A47-arts-artwork': { name: '抽象作品（原創）', w: 210, h: 270, make: (w, h) => abstractWork(w, h) },
  'A48-natural-leaf': { name: '葉片與葉脈', w: 190, h: 162, make: (w, h) => leafPlate(w, h, { seed: 51 }) },
  'A48-natural-specimen': { name: '葉形標本線圖', w: 152, h: 150, make: (w, h) => specimenPlate(w, h) },
  'A02-yunzhang-band': { name: '深青回紋直條', w: 26, h: 240, make: (w, h) => patternBand(w, h, 'meander', '#d9cfb4', '#1f4e5a') },
  'A03-shuyuan-circle': { name: '圓窗淡墨山水', w: 70, h: 70, make: (w, h) => inkLandscape(w, h, { seed: 5, layers: 4, top: 0.22, base: 1.05, peak: 0.6 }) },
  'A04-jinshi-rubbing': { name: '拓片紋理條', w: 18, h: 240, make: (w, h) => rubbing(w, h) },
  'A06-gezhi-landscape': { name: '淡藍山水', w: 170, h: 70, make: (w, h) => inkLandscape(w, h, { seed: 61, layers: 4, far: '#c9d6e6', ink: '#3d6a98', top: 0.12, peak: 0.18 }) },
  'A07-boya-ridges': { name: '淡墨遠山', w: 176, h: 58, make: (w, h) => inkLandscape(w, h, { seed: 70, layers: 4, far: '#d3cfc8', ink: '#6d6a64', top: 0.1, peak: 0.55, trees: false }) },
  'A08-xueyuan-hall': { name: '學院殿堂線描', w: 128, h: 62, make: (w, h) => hall(w, h, { ink: '#1b3a6b', style: 'academy', bays: 7 }) },
  'A12-guancha-arcs': { name: '暖灰同心弧', w: 185, h: 120, make: (w, h) => arcs(w, h, ['#efe6d8', '#e6d9c4', '#dccbb0', '#cdb894'], { cx: 1.05, cy: 1.35, band: 9 }) },
  'A14-celue-grid': { name: '幾何網格與斜塊', w: 185, h: 92, make: (w, h) => gridBlock(w, h, '#2c6fb7') },
  'A15-pinggu-dots': { name: '朱色點陣', w: 92, h: 92, make: (w, h) => dotMatrix(w, h, '#b23a2a') },
  'A16-moxing-cube': { name: '線框立方體', w: 46, h: 46, make: (w, h) => isoCube(w, h, '#222831') },
  'A18-modian-landscape': { name: '淡墨遠山（墨典）', w: 150, h: 92, make: (w, h) => inkLandscape(w, h, { seed: 44, layers: 5, top: 0.15, peak: 0.4 }) },
  'A19-yaji-bamboo': { name: '墨竹', w: 72, h: 120, make: (w, h) => bamboo(w, h) },
  'A20-cangshu-band': { name: '深朱錢紋條', w: 30, h: 240, make: (w, h) => patternBand(w, h, 'coin', '#c9a45c', '#7f1d1d') },
  'A21-fengwu-landscape': { name: '山川與聚落', w: 185, h: 130, make: (w, h) => inkLandscape(w, h, { seed: 18, layers: 6, far: '#bccbc3', ink: '#2e4a3f', top: 0.1, peak: 0.62 }) },
  'A22-boya-flower': { name: '淡紫花枝', w: 110, h: 100, make: (w, h) => plumBranch(w, h, { seed: 22, blossom: '#8e7cc3', ink: '#5b5560' }) },
  'A23-shiyi-vine': { name: '米色卷草條', w: 20, h: 210, make: (w, h) => patternBand(w, h, 'vine', '#a88a5a', '#f1e9d8') },
  'A24-shilun-hall': { name: '殿堂水墨立面', w: 170, h: 78, make: (w, h) => hall(w, h, { wash: true, ink: '#2a2826' }) },
  'A26-eh-ridges': { name: '藍色淡山', w: 156, h: 60, make: (w, h) => inkLandscape(w, h, { seed: 9, layers: 4, far: '#cfd9e7', ink: '#2c4f80', top: 0.1, trees: false }) },
  'A28-ma-arcs': { name: '藍色同心弧帶', w: 170, h: 110, make: (w, h) => arcs(w, h, ['#1f4e8c', '#2a6fb0', '#5d93c9', '#a9c6e4'], { cx: 1.0, cy: 1.3, band: 8 }) },
  'A30-global-map': { name: '世界陸地點陣', w: 170, h: 66, make: (w, h) => worldDots(w, h, '#3e6d8e') },
  'A31-inter-flow': { name: '灰色流線', w: 176, h: 120, make: (w, h) => flowLines(w, h, '#5a6b7a') },
  'A32-intl-globe': { name: '線描地球', w: 92, h: 92, make: (w, h) => globe(w, h, '#3b5b7a') },
  'A33-hexu-gate': { name: '朱色鳥居', w: 64, h: 48, make: (w, h) => gate(w, h) },
  'A34-dongya-plum': { name: '朱色短梅枝', w: 100, h: 96, make: (w, h) => plumBranch(w, h, { seed: 34, scale: 0.85 }) },
  'A36-choson-hall': { name: '韓式殿堂立面', w: 170, h: 72, make: (w, h) => hall(w, h, { style: 'kr', ink: '#2a2a2a' }) },
  'A38-keji-flow': { name: '光點流線', w: 185, h: 110, make: (w, h) => flowLines(w, h, '#6fa8ff', { count: 26, amp: 8, dots: '#cfe6ff' }) },
  'A39-shengtai-leaves': { name: '綠葉疊印', w: 110, h: 100, make: (w, h) => leafCluster(w, h, ['#7fb069', '#a7c957', '#4f8a3c', '#c5d86d']) },
  'A40-zonghe-ridges': { name: '淡紫山形', w: 170, h: 80, make: (w, h) => softRidges(w, h, ['#ebe6f4', '#d6cdea', '#bcaedd', '#9b8bc8']) },

  'V42-huizhou-elevation': { name: '徽派馬頭牆正立面測繪線圖', w: 146, h: 76, make: (w, h) => huizhouElevation(w, h), vector: true },
  'V43-dunhuang-caisson': { name: '斗四套疊藻井', w: 120, h: 120, make: (w) => caisson(w), vector: true },
  'V44-maritime-rose': { name: '海圖羅盤玫瑰與經緯網', w: 185, h: 150, make: (w, h) => chartRose(w, h), vector: true },
  'V45-cosmic-stars': { name: '星圖坐標網與軌道', w: 185, h: 170, make: (w, h) => starChart(w, h), vector: true },
  'V47-arts-composition': { name: '幾何抽象構成', w: 200, h: 250, make: (w, h) => abstractComposition(w, h).replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" '), vector: true },
};
