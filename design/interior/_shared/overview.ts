/** 正文模板設計樣張總覽：按系列列出，標示哪些已改為 3.0 新版。 */
import './design.css';
import { CATALOG, SERIES, SPECS } from '../../../src/interior/masters';
import { DESIGN_META } from '../../../src/interior/design';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const done = CATALOG.filter((c) => DESIGN_META[c.id]?.status === 'v3').length;
document.querySelector('#app')!.innerHTML = `<header class="ds-head"><h1>正文模板 3.0 <small>設計樣張 · ${done} / ${CATALOG.length} 款已重新設計</small></h1>
<p class="ds-char">每款一個 HTML 設計樣張，由正式組版引擎排同一份標準樣稿。外觀在各款的 <code>design/interior/&lt;id&gt;/template.css</code>。</p></header>
<div class="ds-out ov">${SERIES.map((s) => `<section><h2>${s.no}\u3000${esc(s.name)} <small>${esc(s.en)}</small></h2><ol>${CATALOG.filter((c) => c.series === s.id).map((c) => {
  const m = DESIGN_META[c.id];
  const sp = SPECS[c.id];
  return `<li class="${m?.status === 'v3' ? 'is-v3' : ''}"><a href="./${c.id}/"><b>${String(c.no).padStart(2, '0')} ${esc(c.name)}</b> <span>${esc(c.en)}</span></a><p>${esc(m?.character || c.concept)}</p><small>${sp ? sp.trim.join(' × ') + ' mm' : ''} · ${m?.status === 'v3' ? '3.0 新版' : '待重新設計'}</small></li>`;
}).join('')}</ol></section>`).join('')}</div>`;
