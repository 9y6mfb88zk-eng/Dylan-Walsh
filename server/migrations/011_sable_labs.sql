-- SABLE OS 7.0: workspace results (Business Lab, Content Studio, Game Studio, Trading Lab).
-- Everything here was generated on request or written by the user. Drafts are kept until saved or dismissed.
CREATE TABLE lab_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace TEXT NOT NULL,                 -- business | content | game | trading
  kind TEXT NOT NULL DEFAULT 'card',       -- card | doc | note
  tool TEXT,                               -- the generator that made it (ideas, script, gdd…), or 'manual'
  title TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',    -- draft | saved | archived
  tone TEXT,                               -- blue | gold | purple | green | red
  parent_id INTEGER REFERENCES lab_items(id) ON DELETE SET NULL,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  batch TEXT,
  scheduled_for TEXT,                      -- content calendar date (YYYY-MM-DD)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX lab_items_ws ON lab_items(workspace, status, updated_at);
CREATE INDEX lab_items_parent ON lab_items(parent_id);

-- SABLE stays on demand: the background idea generator (an AI request every 30 minutes) is switched off on upgrade.
-- It can be turned back on in Settings → AI.
UPDATE kv SET v = json_set(v, '$.ideas.enabled', json('false')) WHERE k = 'settings' AND json_valid(v);
