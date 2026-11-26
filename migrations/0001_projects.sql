-- 每位使用者的書稿。owner 取自 Cloudflare Access 登入身分。
CREATE TABLE IF NOT EXISTS projects (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS projects_owner_updated ON projects (owner, updated_at DESC);
