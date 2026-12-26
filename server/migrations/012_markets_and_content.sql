-- Trading Lab: how much history to keep, when prices were last checked, and what went wrong if a check failed.
ALTER TABLE market_series ADD COLUMN days INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE market_series ADD COLUMN checked_at TEXT;          -- last attempt, successful or not
ALTER TABLE market_series ADD COLUMN error TEXT;               -- why the last attempt failed; NULL when it worked

-- The latest single price per market. Kept apart from the daily history so the two can never be mixed up.
CREATE TABLE market_quotes (
  symbol TEXT PRIMARY KEY,
  price REAL NOT NULL,
  currency TEXT NOT NULL,
  source TEXT NOT NULL,
  quoted_at TEXT NOT NULL,                      -- when the market gave this price
  fetched_at TEXT NOT NULL                      -- when SABLE received it
);

-- Video and Content Studio. One row is one piece of content, from idea to published.
CREATE TABLE content_items (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'youtube',
  channel TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea',
  premise TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  originality TEXT NOT NULL DEFAULT '',
  competition TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT '',
  potential TEXT NOT NULL DEFAULT '',
  titles TEXT NOT NULL DEFAULT '',              -- one candidate title per line
  thumbnail TEXT NOT NULL DEFAULT '',
  outline TEXT NOT NULL DEFAULT '',
  script TEXT NOT NULL DEFAULT '',
  storyboard TEXT NOT NULL DEFAULT '',
  production TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',         -- the public description, written for search
  tags TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '[]',          -- [{claim, url, kind}]
  publish_on TEXT,
  results TEXT NOT NULL DEFAULT '',             -- what happened after publishing, entered by you
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  run_id TEXT,
  origin TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX content_publish ON content_items (publish_on);
