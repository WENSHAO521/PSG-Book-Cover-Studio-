type MarkKind = 'hill' | 'sun' | 'frame' | 'ring' | 'seal' | 'roof' | 'lines' | 'grid' | 'steps' | 'line' | 'orbit' | 'wave' | 'columns' | 'bars' | 'dots' | 'branch' | 'blossom' | 'leaf' | 'torii' | 'rosette' | 'skyline';

interface ArtMark {
  kind: MarkKind;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation: number;
}

/** 章首插畫框內的百分比，與實際紙張／成品開本無關。 */
function mark(kind: MarkKind, x: number, y: number, width: number, height: number, opacity: number, rotation = 0): ArtMark {
  return { kind, x, y, width, height, opacity, rotation };
}

/** 每款沿用原母版題材，分別設定形態、疊放與負空間。 */
const CSS_ART: Readonly<Partial<Record<string, readonly ArtMark[]>>> = {
  'psg-wenheng': [mark('hill', 0, 36, 100, 64, 0.56), mark('hill', 28, 18, 74, 82, 0.26), mark('sun', 74, 12, 12, 25, 0.65)],
  'psg-yunzhang': [mark('frame', 9, 10, 82, 78, 0.67), mark('ring', 23, 17, 58, 66, 0.56), mark('seal', 44, 38, 23, 26, 0.72)],
  'psg-shuyuan': [mark('ring', 12, 4, 76, 90, 0.64), mark('roof', 19, 42, 62, 40, 0.78), mark('hill', 2, 68, 96, 32, 0.26)],
  'psg-jinshi': [mark('lines', 7, 10, 83, 74, 0.5), mark('seal', 14, 24, 48, 57, 0.66), mark('frame', 38, 9, 55, 83, 0.68)],
  'psg-jingshi': [mark('grid', 40, 12, 54, 72, 0.42), mark('steps', 9, 37, 85, 53, 0.72), mark('line', 9, 16, 26, 4, 0.91)],
  'psg-gezhi': [mark('hill', 0, 32, 94, 68, 0.46), mark('orbit', 46, 11, 46, 59, 0.5, -14), mark('sun', 71, 28, 9, 16, 0.64)],
  'psg-boya-research': [mark('hill', 13, 26, 87, 74, 0.32), mark('wave', 0, 58, 100, 31, 0.55), mark('ring', 61, 8, 21, 30, 0.45)],
  'psg-xueyuan': [mark('roof', 3, 40, 92, 56, 0.64), mark('columns', 19, 52, 59, 31, 0.83), mark('line', 13, 90, 73, 3, 0.75)],
  'psg-jingwei': [mark('grid', 0, 5, 78, 90, 0.5), mark('steps', 28, 24, 72, 66, 0.68), mark('line', 4, 23, 30, 4, 0.92)],
  'psg-lixing': [mark('line', 10, 59, 81, 2, 0.86), mark('ring', 63, 13, 18, 40, 0.62), mark('line', 10, 68, 26, 2, 0.39)],
  'psg-shuju': [mark('grid', 8, 13, 81, 76, 0.37), mark('bars', 13, 26, 79, 63, 0.76), mark('line', 11, 93, 83, 3, 0.89)],
  'psg-guancha': [mark('orbit', 15, 7, 62, 74, 0.49, -18), mark('ring', 47, 25, 33, 48, 0.7), mark('line', 9, 79, 82, 3, 0.65)],
  'psg-lunzheng': [mark('steps', 3, 27, 65, 68, 0.67), mark('frame', 44, 12, 47, 72, 0.77), mark('line', 24, 57, 58, 4, 0.88)],
  'psg-celue': [mark('grid', 4, 12, 92, 75, 0.53), mark('steps', 38, 19, 55, 62, 0.67), mark('line', 7, 76, 61, 5, 0.96, -13)],
  'psg-pinggu': [mark('dots', 1, 18, 97, 65, 0.46), mark('bars', 31, 28, 57, 56, 0.86), mark('line', 27, 85, 64, 4, 0.85)],
  'psg-moxing': [mark('frame', 18, 17, 52, 67, 0.68), mark('frame', 36, 7, 49, 61, 0.57), mark('line', 19, 34, 52, 2, 0.54, -14)],
  'psg-qingxu': [mark('branch', 5, 9, 77, 77, 0.81, -14), mark('blossom', 29, 19, 25, 30, 0.8), mark('blossom', 60, 11, 22, 29, 0.59)],
  'psg-modian': [mark('hill', 0, 32, 100, 68, 0.66), mark('hill', 33, 6, 70, 86, 0.26), mark('wave', 6, 63, 79, 28, 0.39)],
  'psg-yaji': [mark('branch', 17, 3, 60, 85, 0.78, 24), mark('leaf', 51, 12, 38, 24, 0.61, -23), mark('leaf', 2, 49, 49, 27, 0.74, 31)],
  'psg-cangshu': [mark('frame', 9, 12, 83, 74, 0.59), mark('lines', 20, 16, 58, 66, 0.56), mark('seal', 59, 38, 25, 36, 0.69)],
  'psg-fengwu': [mark('hill', 1, 33, 99, 67, 0.55), mark('orbit', 32, 8, 49, 75, 0.37, -10), mark('wave', 0, 65, 89, 30, 0.53)],
  'psg-boya-humanities': [mark('branch', 12, 6, 77, 81, 0.68, 15), mark('blossom', 20, 10, 29, 37, 0.56), mark('blossom', 54, 40, 26, 32, 0.73)],
  'psg-shiyi': [mark('lines', 11, 2, 75, 84, 0.32), mark('leaf', 48, 19, 41, 40, 0.67, 12), mark('sun', 18, 50, 17, 29, 0.36)],
  'psg-shilun': [mark('roof', 5, 30, 90, 66, 0.63), mark('steps', 14, 57, 67, 30, 0.43), mark('line', 12, 87, 80, 3, 0.71)],
  'psg-collegiate': [mark('frame', 17, 19, 68, 70, 0.7), mark('line', 27, 36, 46, 3, 0.72), mark('line', 33, 57, 35, 3, 0.54)],
  'psg-english-humanities': [mark('hill', 10, 40, 90, 60, 0.38), mark('line', 8, 24, 70, 3, 0.64), mark('ring', 71, 10, 18, 30, 0.51)],
  'psg-english-theory': [mark('frame', 22, 15, 52, 66, 0.74), mark('steps', 5, 26, 66, 63, 0.42), mark('line', 35, 52, 53, 3, 0.84, -20)],
  'psg-modern-academic': [mark('orbit', 13, 3, 69, 76, 0.62, -29), mark('grid', 52, 15, 43, 72, 0.35), mark('steps', 42, 48, 54, 44, 0.55)],
  'psg-comparative': [mark('frame', 7, 13, 42, 74, 0.76), mark('frame', 52, 13, 41, 74, 0.56), mark('bars', 16, 39, 68, 32, 0.55)],
  'psg-global-studies': [mark('dots', 2, 12, 94, 74, 0.48), mark('ring', 30, 8, 43, 84, 0.7), mark('orbit', 10, 21, 80, 55, 0.5, -14)],
  'psg-interdisciplinary': [mark('orbit', 2, 19, 80, 54, 0.61, 18), mark('orbit', 21, 22, 73, 54, 0.7, -22), mark('grid', 27, 11, 45, 77, 0.34)],
  'psg-international': [mark('ring', 24, 5, 48, 83, 0.66), mark('orbit', 9, 21, 78, 49, 0.58), mark('hill', 19, 64, 79, 36, 0.3)],
  'psg-hexu': [mark('torii', 12, 22, 76, 65, 0.84), mark('sun', 59, 11, 20, 31, 0.54), mark('line', 6, 86, 89, 2, 0.57)],
  'psg-dongya': [mark('branch', 20, 10, 72, 76, 0.75, 19), mark('leaf', 24, 27, 27, 30, 0.67, -20), mark('frame', 9, 17, 35, 64, 0.42)],
  'psg-fengya': [mark('sun', 32, 8, 36, 70, 0.69), mark('line', 16, 81, 70, 2, 0.63), mark('ring', 22, 15, 53, 63, 0.32)],
  'psg-chosonhak': [mark('roof', 4, 29, 92, 61, 0.73), mark('columns', 24, 50, 51, 31, 0.62), mark('sun', 64, 12, 19, 36, 0.47)],
  'psg-yanxiu': [mark('grid', 8, 15, 86, 69, 0.47), mark('steps', 19, 31, 66, 51, 0.77), mark('line', 9, 88, 84, 3, 0.69)],
  'psg-keji': [mark('grid', 18, 14, 68, 69, 0.42), mark('wave', 7, 43, 87, 44, 0.77), mark('dots', 13, 5, 76, 48, 0.39)],
  'psg-shengtai': [mark('branch', 12, 58, 76, 7, 0.83, -24), mark('leaf', 13, 29, 49, 42, 0.6, -25), mark('leaf', 54, 13, 38, 48, 0.72, 20)],
  'psg-zonghe': [mark('steps', 3, 37, 90, 53, 0.67), mark('orbit', 29, 11, 54, 61, 0.45, 21), mark('sun', 15, 20, 22, 24, 0.48)],
  'psg-ink-landscape': [mark('hill', 0, 31, 100, 69, 0.78), mark('hill', 4, 12, 79, 85, 0.3), mark('wave', 9, 64, 88, 28, 0.25), mark('sun', 69, 11, 13, 23, 0.33)],
  'psg-huizhou': [mark('roof', 2, 51, 60, 40, 0.74), mark('roof', 33, 37, 64, 49, 0.58), mark('steps', 11, 71, 79, 22, 0.46), mark('grid', 0, 9, 100, 84, 0.2)],
  'psg-dunhuang': [mark('frame', 9, 9, 82, 82, 0.68), mark('ring', 22, 19, 55, 62, 0.73), mark('rosette', 31, 26, 38, 49, 0.82), mark('seal', 41, 37, 17, 25, 0.67)],
  'psg-maritime': [mark('wave', 0, 30, 100, 66, 0.8), mark('wave', 9, 45, 86, 48, 0.46), mark('orbit', 63, 8, 30, 42, 0.71, -25), mark('grid', 10, 12, 70, 65, 0.24)],
  'psg-cosmic': [mark('dots', 4, 5, 91, 83, 0.74), mark('orbit', 11, 10, 77, 70, 0.69, -23), mark('orbit', 33, 19, 58, 57, 0.5, 29), mark('sun', 52, 31, 14, 23, 0.94)],
  'psg-urban': [mark('skyline', 2, 17, 96, 72, 0.83), mark('grid', 4, 10, 92, 81, 0.26), mark('line', 9, 91, 84, 2, 0.77), mark('line', 18, 94, 65, 2, 0.49)],
  'psg-creative-arts': [mark('sun', 2, 4, 48, 70, 0.65), mark('steps', 34, 41, 62, 53, 0.72), mark('ring', 38, 6, 53, 80, 0.67), mark('line', 17, 75, 69, 3, 0.77, -13)],
  'psg-natural-sciences': [mark('frame', 7, 8, 86, 80, 0.44), mark('leaf', 22, 10, 53, 75, 0.77, -21), mark('branch', 25, 66, 55, 8, 0.91, -27), mark('line', 59, 84, 24, 2, 0.74)],
};

/** 裝飾層只從登記的形態與數值生成，沒有外部資源。 */
export function cssArtHTML(id: string): string {
  const marks = CSS_ART[id];
  if (!marks) return '';
  return '<span class="psg-css-art">' + marks.map(({ kind, x, y, width, height, opacity, rotation }) =>
    `<span class="psg-css-mark mark-${kind}" style="left:${x}%;top:${y}%;width:${width}%;height:${height}%;opacity:${opacity};--mark-rotation:${rotation}deg"></span>`,
  ).join('') + '</span>';
}
