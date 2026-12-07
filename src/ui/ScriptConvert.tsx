import { useState } from 'react';
import type { Project } from '../core/types';
import { convertProjectScript, loadConverter, type ScriptTarget } from '../interior/convertScript';
import { useEditor } from './store';
import { isReprint } from '../core/edition';
import { interiorOf } from '../core/interior';

const TARGETS: { id: ScriptTarget; label: string; hint: string }[] = [
  { id: 'twp', label: '轉繁體（臺灣用詞）', hint: '字形與常用詞一起轉，例如软件→軟體、内存→記憶體' },
  { id: 'tw', label: '轉繁體（只轉字）', hint: '只換字形，不換用詞，例如软件→軟件' },
  { id: 'hk', label: '轉繁體（香港字形）', hint: '依香港常用字形，例如里面→裏面、启→啓（臺灣作裡面、啟）' },
  { id: 'cn', label: '轉簡體', hint: '繁體（含臺灣用詞）轉成大陸簡體，例如軟體→软件' },
];

/** 稿件管理：整本稿件繁簡一鍵轉換（用 OpenCC 字典，在本機轉換；可以按復原）。 */
export function ScriptConvert({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const [target, setTarget] = useState<ScriptTarget>(project.style.script === 'tc' ? 'cn' : 'twp');
  const [quotes, setQuotes] = useState(true);
  const [meta, setMeta] = useState(true);
  const [state, setState] = useState<{ kind: 'idle' | 'busy' } | { kind: 'done'; text: string } | { kind: 'error' }>({ kind: 'idle' });
  const toTc = target !== 'cn';
  // 文獻再版：原文字形、異體字與繁簡都要保留，轉換前必須另外確認
  const reprint = isReprint(interiorOf(project));
  const [confirmed, setConfirmed] = useState(false);
  const run = async () => {
    setState({ kind: 'busy' });
    try {
      const conv = await loadConverter(target);
      let chapters = 0;
      edit('script.convert', (p) => { chapters = convertProjectScript(p, conv, target, { quotes, meta }).chapters; });
      setState({ kind: 'done', text: `已轉成${toTc ? '繁體' : '簡體'}：${chapters} 章有改動${meta ? '，書名、作者與版權頁等出版資訊一起轉了' : ''}，用字設定也改成${toTc ? '繁體' : '簡體'}。不滿意可以按復原；專有名詞與一對多的字（如「後／后」「髮／發」）請再校對一次。` });
    } catch {
      setState({ kind: 'error' });
    }
  };
  return (
    <section className="group" aria-labelledby="script-convert-title">
      <h2 id="script-convert-title" className="group-title">繁簡轉換</h2>
      <p className="note">整本稿件（所有分冊）一次轉換。圖片檔名、網址與程式碼不會被轉。</p>
      <label className="field">
        <span className="field-label">轉成</span>
        <select className="input" name="scriptTarget" value={target} onChange={(e) => setTarget(e.target.value as ScriptTarget)}>
          {TARGETS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <span className="field-hint">{TARGETS.find((t) => t.id === target)!.hint}</span>
      </label>
      <label className="toggle"><input type="checkbox" name="scriptQuotes" checked={quotes} onChange={(e) => setQuotes(e.target.checked)} /><span>{toTc ? '中文引號 “ ” 換成「 」' : '直角引號「 」換成 “ ”'}</span></label>
      <label className="toggle"><input type="checkbox" name="scriptMeta" checked={meta} onChange={(e) => setMeta(e.target.checked)} /><span>書名、作者、簡介與版權頁也一起轉</span></label>
      {reprint && (
        <div className="callout is-warn" role="note">
          <p><b>文獻再版模式會保留原文字形。</b>繁簡轉換會直接改稿件的字（含異體字），整理本與古籍再版通常不轉。</p>
          <label className="toggle"><input type="checkbox" name="scriptReprintConfirm" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><span>我確定要改動原文字形</span></label>
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="btn btn-outline btn-sm" disabled={state.kind === 'busy' || (reprint && !confirmed)} onClick={() => void run()}>{state.kind === 'busy' ? '轉換中…' : '開始轉換'}</button>
      </div>
      {state.kind === 'done' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'error' && <p className="note is-warn" role="alert">字典下載失敗，請確認網路後再試一次。</p>}
    </section>
  );
}
