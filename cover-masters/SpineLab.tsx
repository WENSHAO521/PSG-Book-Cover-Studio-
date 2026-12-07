import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { checkSafety, type SafetyIssue } from '../src/cover/engine';
import { MasterCover } from '../src/cover/engine/MasterCover';
import { geo } from '../src/cover/masters/Flat';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS, masterById } from '../src/cover/masters/registry';
import { masterCode } from '../src/template/masters/registry';
import { useFontsVersion } from '../src/cover/masters/kit';
import { uid } from '../src/core/project';
import type { Book } from '../src/core/types';

/**
 * 書脊實驗室（#/spines）：每款母版 × 多種書脊厚度 × 多種內容（語言、長書名、多作者、分冊），
 * 一次看完所有書脊，驗收自動書脊排版引擎。只有書脊面板，按淨尺寸裁切。
 */

export const LAB_CASES = ['std', 'long', 'multi', 'mixed', 'en', 'ja', 'ko', 'vols', 'full'] as const;
export type LabCase = (typeof LAB_CASES)[number];
const CASE_LABEL: Record<LabCase, string> = { std: '標準', long: '長書名', multi: '多作者', mixed: '中英混排', en: '英文書', ja: '日文書', ko: '韓文書', vols: '多分冊', full: '完整壓力' };
export const LAB_SPINES = [3, 5, 7, 10, 14, 20, 28, 40, 60];

type Con = Book['content']['contributors'][number];
const person = (name: string, nameLang: Con['nameLang']): Con => ({ id: uid(), kind: 'person', name, nameLang, bio: '', roles: [{ role: 'author' }] });

/** 書脊實驗室的一冊。 */
export function labBook(masterId: string, kase: LabCase, S: number, H = 240, W = 170): Book {
  const preset = kase === 'long' || kase === 'multi' || kase === 'mixed' || kase === 'full' ? kase : 'std';
  const vols = kase === 'vols' ? 3 : 1;
  const b = sampleBook({ masterId, templateId: masterId === 'pcm-wenheng' ? 'classic' : masterId, preset, part: 'flapped', trim: { W, H, S }, vols, vol: kase === 'vols' ? 1 : 0, own: kase === 'std' });
  const c = structuredClone(b.content);
  const lang = (l: string): Book => ({ ...b, content: c, lang: { language: l as never } });
  if (kase === 'en') {
    Object.assign(c, { titleLine1: 'The Political Economy of', titleConnector: '', titleLine2: 'Development Strategy', spineTitle: '', subtitle: '' });
    c.contributors = [person('Margaret L. Hughes', 'en'), person('David Chen', 'en')];
    return lang('en');
  }
  if (kase === 'ja') {
    Object.assign(c, { titleLine1: '東アジア仏教思想史の研究', titleConnector: '', titleLine2: '', spineTitle: '' });
    c.contributors = [person('山田太郎', 'ja')];
    return lang('ja');
  }
  if (kase === 'ko') {
    Object.assign(c, { titleLine1: '한국 근대 사상사 연구', titleConnector: '', titleLine2: '', spineTitle: '' });
    c.contributors = [person('김민수', 'ko')];
    return lang('ko');
  }
  return b;
}

function SpineCell({ masterId, kase, S, H, scale }: { masterId: string; kase: LabCase; S: number; H: number; scale: number }) {
  const book = useMemo(() => labBook(masterId, kase, S, H), [masterId, kase, S, H]);
  const g = geo('flapped', book.spec.trimWidth, H, S);
  const ref = useRef<HTMLDivElement>(null);
  const fonts = useFontsVersion();
  const [issues, setIssues] = useState<SafetyIssue[] | null>(null);
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => {
      const flat = ref.current?.querySelector<HTMLElement>('.cm-flat');
      if (!flat) return;
      setIssues(checkSafety(flat).filter((i) => i.panel === 'spine' || i.panel === '書脊'));
    }));
    return () => cancelAnimationFrame(id);
  }, [fonts, masterId, kase, S, H]);
  const mode = ref.current?.querySelector<HTMLElement>('[data-spine-mode]')?.dataset.spineMode;
  return (
    <figure className="lab-cell" data-lab-cell="" data-s={S} data-safety={issues === null ? 'pending' : issues.length ? JSON.stringify(issues) : 'ok'}>
      <div className="crop-win" style={{ width: S * scale + 'mm', height: H * scale + 'mm' }}>
        <div ref={ref} style={{ position: 'absolute', left: -(g.x.spine + g.b) * scale + 'mm', top: -g.b * scale + 'mm', transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <MasterCover book={book} masterId={masterId} />
        </div>
      </div>
      <figcaption>{S}<small>mm</small>{mode ? <i>{mode}</i> : null}{issues && issues.length > 0 && <b title={JSON.stringify(issues)}>!</b>}</figcaption>
    </figure>
  );
}

export function SpineLab({ ids, kase, spines, scale, setKase, tile }: { ids: string[]; kase: LabCase; spines: number[]; scale: number; setKase: (k: LabCase) => void; tile?: boolean }) {
  const list = ids.length ? ids.map((x) => masterById(x)!).filter(Boolean) : MASTERS;
  return (
    <>
      <div className="bar">
        <a className="back" href="#/">← 圖庫</a>
        <span className="grp">內容{LAB_CASES.map((k) => <button key={k} className={k === kase ? 'on' : ''} onClick={() => setKase(k)}>{CASE_LABEL[k]}</button>)}</span>
      </div>
      <main className={'lab' + (tile ? ' tile' : '')}>
        {list.map((m) => (
          <section key={m.id} className="lab-row" data-lab-master={m.id}>
            <h4>{masterCode(m.no)} {m.zh}</h4>
            <div className="lab-cells">
              {spines.map((S) => <SpineCell key={S} masterId={m.id} kase={kase} S={S} H={240} scale={scale} />)}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
