-- Blog posts. Apply with: npx wrangler d1 execute anaagat --remote --file schema.sql  (use --local for local dev)
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  sources TEXT NOT NULL DEFAULT '[]',
  topic TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS posts_status_published ON posts (status, published_at DESC);

-- Quote-form enquiries (functions/api/quote.js). The team works them in RecruitKr OS;
-- synced_at is set once the OS has confirmed it took the enquiry.
CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,           -- the cleaned form fields, as JSON
  ip TEXT NOT NULL DEFAULT '',  -- a hash of the sender's address, for the rate limit only
  created_at TEXT NOT NULL,
  synced_at TEXT
);
CREATE INDEX IF NOT EXISTS quotes_unsynced ON quotes (synced_at, created_at);
