/** Same book styles and cascade as the application, without workspace UI or
 * the full unfiltered font library. Vite raw imports keep this in sync with
 * the current source, without copying template CSS into an export fork. */
import base from '../../design/interior/_shared/v3-base.css?raw';
import interior from './interior.css?raw';
import masters from './masters/masters.css?raw';
import presets from './styles/presets.css?raw';
import vertical from './styles/vertical-presets.css?raw';
import colophon from '../styles/colophon.css?raw';

const templates = import.meta.glob<string>('/design/interior/*/template.css', { eager: true, query: '?raw', import: 'default' });
export function fixedEditorialCss(): string {
  const sources = [
    // Match the page-relevant defaults of the application, without inheriting
    // editor themes or the UI display font.
    'html,body{margin:0;padding:0;} p{margin:0;text-wrap:pretty;} h1,h2,h3{margin:0;min-width:0;overflow-wrap:break-word;}',
    interior, masters, base,
    ...Object.keys(templates).sort().map(path => templates[path]!),
    presets, vertical, colophon,
  ];
  return sources.join('\n');
}
