-- TechnoFront blog comments. Run this once in the existing stockpilot-visitor-counter D1 database.
-- This does not modify visitor_counter or reset its value.
CREATE TABLE IF NOT EXISTS blog_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id TEXT NOT NULL,
  parent_id INTEGER,
  nickname TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at INTEGER NOT NULL,
  ip_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_blog_comments_article_status_created
  ON blog_comments(article_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_blog_comments_parent
  ON blog_comments(parent_id);
CREATE TABLE IF NOT EXISTS blog_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
