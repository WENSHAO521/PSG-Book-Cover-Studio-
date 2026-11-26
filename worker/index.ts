import { createRemoteJWKSet, jwtVerify } from 'jose';
import { parseProject, ProjectFileError, serializeProject } from '../src/core/project';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** Cloudflare Access 團隊網域，例如 https://psg.cloudflareaccess.com */
  TEAM_DOMAIN?: string;
  /** Access 應用的 Application Audience (AUD) 標籤 */
  POLICY_AUD?: string;
  /** 只在本機開發（.dev.vars）使用的假身分 */
  DEV_USER?: string;
}

const MAX_BODY = 2 * 1024 * 1024;
const jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });

/** 驗證 Cloudflare Access 簽發的 JWT，回傳登入者 email；沒有有效身分時回傳 null。 */
async function identify(req: Request, env: Env): Promise<string | null> {
  if (env.DEV_USER) return env.DEV_USER;
  if (!env.TEAM_DOMAIN || !env.POLICY_AUD) return null;
  const token =
    req.headers.get('cf-access-jwt-assertion') ??
    /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1];
  if (!token) return null;
  const issuer = env.TEAM_DOMAIN.replace(/\/$/, '');
  let set = jwks.get(issuer);
  if (!set) {
    set = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    jwks.set(issuer, set);
  }
  try {
    const { payload } = await jwtVerify(token, set, { issuer, audience: env.POLICY_AUD });
    return typeof payload.email === 'string' ? payload.email.toLowerCase() : typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const owner = await identify(req, env);
  if (!owner) return json({ error: '尚未登入或登入已過期，請重新整理頁面。' }, 401);

  if (url.pathname === '/api/me') return json({ email: owner });

  if (url.pathname === '/api/projects' && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT data FROM projects WHERE owner = ? ORDER BY updated_at DESC').bind(owner).all<{ data: string }>();
    return json({ projects: results.map((r) => JSON.parse(r.data)) });
  }

  const m = /^\/api\/projects\/([\w-]{1,64})$/.exec(url.pathname);
  if (!m) return json({ error: 'Not found' }, 404);
  const id = m[1]!;

  if (req.method === 'GET') {
    const row = await env.DB.prepare('SELECT data FROM projects WHERE owner = ? AND id = ?').bind(owner, id).first<{ data: string }>();
    return row ? json({ project: JSON.parse(row.data) }) : json({ error: '找不到這本書' }, 404);
  }

  if (req.method === 'PUT') {
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({ error: 'Expected JSON' }, 415);
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: '書稿超過 2 MB 上限' }, 413);
    let project;
    try {
      project = parseProject(text);
    } catch (e) {
      return json({ error: e instanceof ProjectFileError ? e.message : '書稿格式錯誤' }, 400);
    }
    if (project.id !== id) return json({ error: '書稿 ID 不一致' }, 400);
    const data = JSON.stringify(JSON.parse(serializeProject(project)).project);
    await env.DB.prepare(
      `INSERT INTO projects (owner, id, name, data, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (owner, id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = excluded.updated_at`,
    )
      .bind(owner, id, project.name, data, project.updatedAt)
      .run();
    return json({ ok: true });
  }

  if (req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM projects WHERE owner = ? AND id = ?').bind(owner, id).run();
    return json({ ok: true });
  }

  return json({ error: 'Method not allowed' }, 405);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      // 只接受同源請求，避免其他網站代替登入者寫入
      const origin = req.headers.get('origin');
      if (req.method !== 'GET' && origin && origin !== url.origin) return json({ error: 'Forbidden' }, 403);
      try {
        return await api(req, env, url);
      } catch {
        return json({ error: '伺服器暫時無法處理，請稍後再試。' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
