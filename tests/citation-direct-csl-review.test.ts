/**
 * Isolated feasibility trial: use the already-locked citeproc package directly
 * via its documented CSL.Engine API, compared with the current plugin output.
 * This file does not replace the product import/render path.
 * API: https://citeproc-js.readthedocs.io/en/latest/running.html
 */
import { describe, expect, it } from 'vitest';
import { CSL_STYLES } from '../src/interior/cite';
import en from '../src/interior/csl/locales-en-US.xml?raw';
import sc from '../src/interior/csl/locales-zh-CN.xml?raw';
import tc from '../src/interior/csl/locales-zh-TW.xml?raw';

type Entry = Record<string, unknown> & { id: string };
type Engine = {
  setOutputFormat(format: string): void;
  opt: { development_extensions: { wrap_url_and_doi: boolean } };
  rebuildProcessorState(citations: unknown[], mode: string, uncited: string[]): unknown;
  makeBibliography(): false | [unknown, string[]];
};
type Constructor = new (
  sys: { retrieveItem(id: string): Entry; retrieveLocale(lang: string): string | false },
  style: string, lang: string, forceLang: boolean
) => Engine;

const locales = new Map([['en-US', en], ['zh-CN', sc], ['zh-TW', tc]]);
const fixtures: Entry[] = [
  { id: 'a', type: 'article-journal', title: 'Administrative capacity', author: [{ given: 'Elena', family: 'Rivera' }],
    issued: { 'date-parts': [[2024, 2, 29]] }, 'container-title': 'Institutional Studies',
    volume: '8', issue: '2', page: '11-29', DOI: '10.1234/example.2024', language: 'en-US' },
  { id: 'b', type: 'book', title: '公共治理研究', author: [{ family: '王', given: '明' }, { literal: '公共政策研究中心' }],
    issued: { 'date-parts': [[2024]] }, publisher: '研究出版社', language: 'zh-CN' },
  { id: 'c', type: 'article-journal', title: 'Public institutions', author: [{ given: 'Elena', family: 'Rivera' }],
    issued: { 'date-parts': [[2024]] }, 'container-title': 'Institutional Studies', language: 'en-US' },
];
const clusters = [
  { citationID: 'first', citationItems: [{ id: 'a', locator: '15', label: 'page' }], properties: { noteIndex: 1 } },
  { citationID: 'second', citationItems: [{ id: 'b' }, { id: 'c' }], properties: { noteIndex: 2 } },
  { citationID: 'third', citationItems: [{ id: 'a', 'suppress-author': true }], properties: { noteIndex: 3 } },
];
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

async function direct(style: string, lang: string) {
  // citeproc is a transitive dependency already pinned to 2.4.63 for this trial.
  // @ts-ignore — upstream CommonJS package does not provide a TS declaration.
  const mod = await import('citeproc');
  const CslEngine = (mod.default?.Engine ?? mod.Engine) as Constructor;
  const items = new Map(clone(fixtures).map(item => [item.id, item]));
  const engine = new CslEngine({
    retrieveItem(id) {
      const item = items.get(String(id));
      if (!item) throw new Error('Unknown citation id: ' + id);
      return item;
    },
    retrieveLocale(lang) {
      const key = lang.replace('_', '-');
      return locales.get(key === 'us' ? 'en-US' : key) ?? false;
    },
  }, style, lang, true);
  engine.setOutputFormat('html');
  engine.opt.development_extensions.wrap_url_and_doi = false;
  return engine;
}

async function existing(style: string, lang: string, id: string) {
  const { plugins } = await import('@citation-js/core');
  await import('@citation-js/plugin-csl');
  const config = plugins.config.get('@csl') as {
    styles: { add(key: string, value: string): void };
    locales: { add(key: string, value: string): void; has(key: string): boolean };
    engine(data: Entry[], style: string, lang: string, format: string): Engine;
  };
  for (const [key, xml] of locales) if (!config.locales.has(key)) config.locales.add(key, xml);
  config.styles.add(id, style);
  return config.engine(clone(fixtures), id, lang, 'html');
}

function output(engine: Engine) {
  const citations = engine.rebuildProcessorState(clone(clusters), 'html', []);
  const bib = engine.makeBibliography();
  if (!bib) throw new Error('No bibliography');
  return { citations, bibliography: bib[1] };
}

describe('direct CSL engine feasibility', () => {
  for (const style of CSL_STYLES) {
    for (const lang of ['en-US', 'zh-CN', 'zh-TW']) {
      it(style.id + ' / ' + lang + ': exact rendered output', async () => {
        const xml = await style.load();
        const baseline = output(await existing(xml, lang, 'psg-review-' + style.id + '-' + lang));
        const candidate = output(await direct(xml, lang));
        expect(candidate).toEqual(baseline);
        expect(candidate.bibliography).toHaveLength(3);
      });
    }
  }
});
