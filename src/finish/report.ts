import type { FinishTarget, Project } from '../core/types';
import { elKeyOf, finishEntries, isElTarget, plateFile, processLabel, usedProcesses } from '../template/finishes';
import { coverTemplateDef } from '../template/coverTemplates';
import { fullTitle } from '../core/project';
import { finishLabel } from './elements';
import { finishSettingsOf, GOLD_PRESETS, SILVER_PRESETS } from './model';
import { LOOK_LABEL, presetFor } from './presets';
import type { FinishFinding } from './preflight';

const labelOf = (t: FinishTarget) => (isElTarget(t) ? finishLabel(elKeyOf(t) ?? t) : t);
const csv = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** 工藝元素清單（CSV）：每個加工元素一列，給印廠核對分版。 */
export function finishElementsCsv(project: Project): string {
  const st = finishSettingsOf(project.style);
  const rows = [['元素鍵', '元素', '工藝', '專色版', '無色凹凸', '主印版加工處']];
  for (const e of finishEntries(project.style)) {
    rows.push([
      isElTarget(e.target) ? (elKeyOf(e.target) ?? e.target) : e.target,
      labelOf(e.target),
      e.processes.map(processLabel).join('＋'),
      e.processes.map((p) => st.prod.spot[p].name).join(' + '),
      e.blind ? '是' : '',
      e.processes.map((p) => (st.prod.underprint[p] === 'knockout' ? '鏤空' : '照印')).join(' / '),
    ]);
  }
  return '﻿' + rows.map((r) => r.map(csv).join(',')).join('\r\n') + '\r\n';
}

/** 工藝說明（純文字）：工藝、專色、疊印、工序、模擬材質與預檢結果。 */
export function finishSpecText(project: Project, findings: FinishFinding[] = [], files: string[] = []): string {
  const style = project.style;
  const st = finishSettingsOf(style);
  const used = usedProcesses(style);
  const tpl = coverTemplateDef(style.template);
  const preset = presetFor(style.template);
  const L: string[] = [];
  L.push(`特殊工藝說明｜${fullTitle(project.content) || project.name}`);
  L.push(`封面母版：${tpl.name}${preset ? `（設計推薦：${preset.looks.map((l) => LOOK_LABEL[l]).join('、')}）` : ''}`);
  L.push('');
  L.push('一、工藝與專色版');
  for (const p of used) {
    const sp = st.prod.spot[p];
    L.push(`- ${processLabel(p)}：專色 ${sp.name}，色調 ${sp.tint}%，${sp.overprint ? '疊印' : '不疊印（挖空）'}，主印版加工處${st.prod.underprint[p] === 'knockout' ? '鏤空留白' : '照印'}，分版檔名含 _${plateFile(p)}_`);
  }
  L.push(`- 刀模：專色 ${st.prod.spot.dieline.name}（向量線：裁切線、折線${project.volumes.some((v) => v.spec.caseHinge !== undefined) ? '、書槽' : ''}）`);
  L.push(`- 工序順序（建議，以印廠為準）：${st.prod.order.filter((p) => used.includes(p)).map(processLabel).join(' → ')}`);
  L.push('');
  L.push('二、加工元素');
  for (const e of finishEntries(style)) L.push(`- ${labelOf(e.target)}：${e.processes.map(processLabel).join('＋')}${e.blind ? '（無色）' : ''}`);
  L.push('');
  L.push('三、螢幕模擬設定（只用於效果校樣，不進入正式印刷檔）');
  if (used.includes('gold')) L.push(`- 燙金：${GOLD_PRESETS.find((x) => x.id === st.sim.gold.preset)?.label ?? st.sim.gold.preset}${st.sim.gold.color ? ` ${st.sim.gold.color}` : ''}，反光 ${st.sim.gold.reflect}`);
  if (used.includes('silver')) L.push(`- 燙銀：${SILVER_PRESETS.find((x) => x.id === st.sim.silver.preset)?.label ?? st.sim.silver.preset}${st.sim.silver.color ? ` ${st.sim.silver.color}` : ''}，鏡面 ${st.sim.silver.reflect}`);
  if (used.includes('uv')) L.push(`- 局部 UV 光澤 ${st.sim.uvGloss}`);
  if (used.includes('emboss') || used.includes('deboss')) L.push(`- 凹凸深度 ${st.sim.relief}`);
  L.push(`- 光源方向 ${st.sim.lightAngle}°（0° 為正上方，順時針），高度 ${st.sim.lightElevation}°`);
  L.push('');
  L.push('四、工藝預檢（門檻為可調建議值，不是印刷標準）');
  const th = st.prod.thresholds;
  L.push(`- 門檻：燙印／UV 最小字級 ${th.minTextPt} pt、最細線 ${th.minLineMm} mm；凹凸最小字級 ${th.reliefMinTextPt} pt、最細線 ${th.reliefMinLineMm} mm；距裁切線 ${th.trimMm} mm、距折線 ${th.foldMm} mm；圖像 ${th.minDpi} dpi`);
  if (!findings.length) L.push('- 沒有發現問題。');
  const sev = { error: '需修正', warning: '提醒', info: '說明' } as const;
  for (const f of findings) L.push(`- 【${sev[f.severity]}】${f.title}：${f.detail}`);
  if (files.length) {
    L.push('');
    L.push('五、交付檔案');
    for (const f of files) L.push(`- ${f}`);
  }
  L.push('');
  L.push('說明：工藝效果校樣是螢幕模擬，非交印文件。本工具未做第三方 PDF/X 預檢與實物打樣，交印前請以印廠的預檢流程與打樣確認。');
  return L.join('\n') + '\n';
}
