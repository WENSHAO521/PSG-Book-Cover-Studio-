// Public metadata only. Never forward request bodies, cookies, query strings or user content.
const PREFIX = '/api/fontsource/';
const UPSTREAM = 'https://api.fontsource.org/v1/';
const MAX_BYTES = 8 * 1024 * 1024;
const error = (status, message) => new Response(JSON.stringify({error: message}), {
  status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}
});
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(PREFIX)) return env.ASSETS.fetch(request);
    if (request.method !== 'GET') return error(405, 'Method not allowed');
    const path = url.pathname.slice(PREFIX.length);
    if (url.search || !(path === 'fonts' || /^version\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) && path.length <= 108)) return error(404, 'Unknown metadata resource');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const upstream = await fetch(UPSTREAM + path, {
        method: 'GET', headers: {Accept: 'application/json'}, redirect: 'error', signal: controller.signal
      });
      if (!upstream.ok) { controller.abort(); return error(upstream.status === 429 ? 429 : 502, 'Upstream HTTP ' + upstream.status); }
      if (!/^application\/json(?:\s*;|$)/i.test(upstream.headers.get('content-type') || '') ||
          Number(upstream.headers.get('content-length') || 0) > MAX_BYTES || !upstream.body) {
        controller.abort(); return error(502, 'Invalid upstream response');
      }
      const reader = upstream.body.getReader();
      let size = 0;
      const chunks = [];
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_BYTES) { controller.abort(); return error(502, 'Upstream response too large'); }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
      const bytes = new Blob(chunks);
      let payload;
      try { payload = JSON.parse(await bytes.text()); }
      catch { return error(502, 'Invalid upstream JSON'); }
      if (path === 'fonts' ? !Array.isArray(payload) || payload.length === 0
        : !payload || typeof payload !== 'object' || Array.isArray(payload) ||
          ![payload.latest, payload.latestVariable].some(v => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v))) {
        return error(502, 'Invalid upstream metadata');
      }
      return new Response(bytes, {headers: {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      }});
    } catch {
      return error(controller.signal.aborted ? 504 : 502, 'Fontsource unavailable');
    } finally { clearTimeout(timer); }
  }
};
