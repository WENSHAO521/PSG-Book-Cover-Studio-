/** Standalone CSL renderer trial for the three product-supported locales. */
import type { CslItem } from '../core/types';

export type CslEngine = {
  rebuildProcessorState(citations: unknown[], mode: string, uncited: string[]): [string, number, string][];
  makeBibliography(): [unknown, string[]] | false;
};
type RuntimeEngine = CslEngine & {
  setOutputFormat(format: string): void;
  opt: { development_extensions: { wrap_url_and_doi: boolean } };
};
type EngineConstructor = new (
  sys: { retrieveItem(id: string): CslItem; retrieveLocale(lang: string): string | false },
  style: string, lang: string, forceLang: boolean
) => RuntimeEngine;

const localeLoaders: Record<string, () => Promise<{ default: string }>> = {
  'en-US': () => import('./csl/locales-en-US.xml?raw'),
  'zh-CN': () => import('./csl/locales-zh-CN.xml?raw'),
  'zh-TW': () => import('./csl/locales-zh-TW.xml?raw'),
};

export async function directCslEngine(data: CslItem[], style: string, lang: string): Promise<CslEngine> {
  if (!Object.hasOwn(localeLoaders, lang)) throw new Error('Unsupported CSL locale: ' + lang);
  // The exact existing transitive citeproc 2.4.63 is used in this isolated trial.
  // @ts-ignore — upstream CommonJS distribution has no TypeScript declarations.
  const mod = await import('citeproc');
  const CslEngine = (mod.default?.Engine ?? mod.Engine) as EngineConstructor;
  if (typeof CslEngine !== 'function') throw new Error('CSL.Engine unavailable');
  const locales = new Map(await Promise.all(Object.entries(localeLoaders).map(async ([key, load]) => [key, (await load()).default] as const)));
  // Give each render a fresh engine and isolated records: prevent mutations or
  // stale bibliography state from leaking into another document or render.
  const items = new Map(data.map(item => [String(item.id), structuredClone(item)]));
  const engine = new CslEngine({
    retrieveItem(id) {
      const item = items.get(String(id));
      if (!item) throw new Error('Unknown citation id: ' + id);
      return item;
    },
    retrieveLocale(code) {
      const key = code.replace('_', '-');
      return locales.get(key === 'us' ? 'en-US' : key) ?? false;
    },
  }, style, lang, true);
  engine.setOutputFormat('html');
  engine.opt.development_extensions.wrap_url_and_doi = false;
  return engine;
}
