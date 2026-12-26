-- SABLE platform: metered AI usage, durable agent runs, approvals, opportunity lab, revenue centre, studio,
-- market intelligence and the trading lab. Money is integer pence; AI cost is integer micro-dollars (USD × 1e6),
-- because that is the currency Anthropic bills in. Conversion to GBP happens on display, at a rate the user sets.

-- ---------------------------------------------------------------- Metered AI usage
CREATE TABLE ai_usage (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  purpose TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('interactive','background')),
  model TEXT NOT NULL,
  run_id TEXT,
  project_id INTEGER,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  priced INTEGER NOT NULL DEFAULT 1,          -- 0 = unknown model price, so cost_micros is an upper guess
  partial INTEGER NOT NULL DEFAULT 0          -- 1 = the call was interrupted; output is what had been counted by then
);
CREATE INDEX ai_usage_at ON ai_usage(at);
CREATE INDEX ai_usage_run ON ai_usage(run_id);

-- ---------------------------------------------------------------- Agent runs (the durable job queue)
CREATE TABLE agent_runs (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES agent_runs(id) ON DELETE CASCADE,
  step_key TEXT,                               -- the step's name inside its parent's plan
  depends_on TEXT NOT NULL DEFAULT '[]',       -- run ids that must complete first
  agent TEXT NOT NULL,
  objective TEXT NOT NULL,
  input TEXT NOT NULL DEFAULT '{}',
  project_id INTEGER,
  permission_level INTEGER NOT NULL DEFAULT 1 CHECK (permission_level IN (1,2)),
  priority INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','waiting_input','waiting_approval','paused','completed','failed','cancelled')),
  status_reason TEXT,
  phase TEXT,                                  -- thinking | researching | executing | coordinating | verifying
  origin TEXT NOT NULL DEFAULT 'user',         -- user | chat | schedule | agent
  idempotency_key TEXT UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  not_before TEXT,
  lease_owner TEXT,
  lease_until TEXT,
  steps INTEGER NOT NULL DEFAULT 0,
  max_steps INTEGER NOT NULL DEFAULT 24,
  budget_micros INTEGER NOT NULL,
  system_prompt TEXT,                          -- frozen when the run starts, so the conversation prefix never changes
  model TEXT,
  checkpoint TEXT,                             -- the full message history up to the last finished step
  container_id TEXT,
  plan TEXT,
  question TEXT,
  answer TEXT,
  output TEXT,                                 -- structured result
  verification TEXT,                           -- what was checked, and whether it passed
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at TEXT,
  finished_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX agent_runs_status ON agent_runs(status, priority, created_at);
CREATE INDEX agent_runs_parent ON agent_runs(parent_id);

CREATE TABLE run_events (
  id INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  kind TEXT NOT NULL,                          -- status | tool | note | error | cost | verification
  message TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX run_events_run ON run_events(run_id, id);

-- One row per tool call the model asked for. A finished call is never executed twice after a restart.
CREATE TABLE run_tool_calls (
  tool_use_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  input TEXT NOT NULL,
  level INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('started','ok','error','interrupted')),
  result TEXT,
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT
);
CREATE INDEX run_tool_calls_run ON run_tool_calls(run_id);

-- Web pages an agent actually retrieved. Reports may only cite these.
CREATE TABLE run_sources (
  id INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  retrieved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  cited INTEGER NOT NULL DEFAULT 0,
  UNIQUE (run_id, url)
);

-- ---------------------------------------------------------------- Approvals
CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  run_id TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
  tool_use_id TEXT UNIQUE,
  agent TEXT NOT NULL,
  action TEXT NOT NULL,
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  payload TEXT NOT NULL,                       -- exactly what will be done
  payload_hash TEXT NOT NULL,                  -- checked again at execution, so the action can't change after approval
  consequences TEXT NOT NULL,
  cost_note TEXT,
  reversible INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','executed','failed','cancelled')),
  expires_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  decision_note TEXT,
  executed_at TEXT,
  result TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX approvals_status ON approvals(status, created_at);

-- ---------------------------------------------------------------- Business Intelligence Lab
CREATE TABLE opportunities (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  target_customer TEXT NOT NULL DEFAULT '',
  problem TEXT NOT NULL DEFAULT '',
  revenue_model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','shortlisted','validating','converted','rejected')),
  status_reason TEXT,
  scores TEXT NOT NULL DEFAULT '{}',           -- {criterion: {score 0-10, why, basis}}
  overall REAL,                                -- weighted 0-100, calculated by the server
  evidence TEXT NOT NULL DEFAULT '[]',         -- [{claim, kind, url, source_ok}]
  report TEXT NOT NULL DEFAULT '{}',           -- sections of the full report
  run_id TEXT,
  project_id INTEGER,
  origin TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE opportunity_validation (
  id INTEGER PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('interview','landing_page','survey','presale','competitor','experiment','feedback','other')),
  date TEXT NOT NULL,
  result TEXT NOT NULL,
  signal TEXT NOT NULL DEFAULT 'neutral' CHECK (signal IN ('positive','neutral','negative')),
  people INTEGER,
  amount INTEGER,                              -- pence actually paid or pledged, if any
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------- Revenue Centre
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  billing TEXT NOT NULL DEFAULT 'one_off' CHECK (billing IN ('one_off','month','year')),
  project_id INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  project_id INTEGER,
  amount INTEGER NOT NULL,                     -- pence per interval, excluding tax
  interval TEXT NOT NULL DEFAULT 'month' CHECK (interval IN ('month','year')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial','active','paused','cancelled')),
  started TEXT NOT NULL,
  cancelled_on TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE income (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale','subscription','refund','other')),
  description TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL,                     -- pence excluding tax; refunds are stored positive and subtracted
  tax_amount INTEGER NOT NULL DEFAULT 0,
  tax_category TEXT NOT NULL DEFAULT 'sales',
  client_id INTEGER, product_id INTEGER, subscription_id INTEGER, invoice_id INTEGER, project_id INTEGER,
  reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX income_date ON income(date);
ALTER TABLE business_expenses ADD COLUMN project_id INTEGER;
ALTER TABLE business_expenses ADD COLUMN tax_category TEXT NOT NULL DEFAULT 'uncategorised';
ALTER TABLE invoices ADD COLUMN project_id INTEGER;
ALTER TABLE invoices ADD COLUMN subtotal INTEGER;           -- before tax; NULL on invoices made before SABLE (= total)
ALTER TABLE invoices ADD COLUMN tax_rate REAL NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN tax_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN seller TEXT;                -- the seller's details as they were when it was issued
ALTER TABLE projects ADD COLUMN opportunity_id INTEGER;

-- ---------------------------------------------------------------- Creation Studio (and Game Studio)
CREATE TABLE studio_projects (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  design TEXT NOT NULL DEFAULT '{}',           -- game design document / product brief
  budget INTEGER NOT NULL DEFAULT 0,           -- pence
  preview_token TEXT NOT NULL,
  published_slug TEXT UNIQUE,
  published_commit INTEGER,
  published_at TEXT,
  head INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE studio_blobs (hash TEXT PRIMARY KEY, size INTEGER NOT NULL, content BLOB NOT NULL);
CREATE TABLE studio_commits (
  id INTEGER PRIMARY KEY,
  studio_id INTEGER NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  parent INTEGER,
  message TEXT NOT NULL,
  author TEXT NOT NULL,
  run_id TEXT,
  manifest TEXT NOT NULL,                      -- {path: blob hash}
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX studio_commits_studio ON studio_commits(studio_id, id);
CREATE TABLE studio_checks (
  id INTEGER PRIMARY KEY,
  studio_id INTEGER NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  commit_id INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  results TEXT NOT NULL,
  log TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL,
  run_id TEXT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------- Market Intelligence
CREATE TABLE market_subjects (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('competitor','market','topic')),
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  focus TEXT NOT NULL DEFAULT '',
  profile TEXT NOT NULL DEFAULT '{}',          -- latest structured findings
  last_run_id TEXT,
  last_checked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE market_snapshots (
  id INTEGER PRIMARY KEY,
  subject_id INTEGER NOT NULL REFERENCES market_subjects(id) ON DELETE CASCADE,
  run_id TEXT,
  findings TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------- Trading Lab (research and paper trading only)
CREATE TABLE market_series (
  id INTEGER PRIMARY KEY,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,                        -- coinbase | ecb | csv | synthetic
  interval TEXT NOT NULL DEFAULT '1d',
  currency TEXT NOT NULL DEFAULT 'USD',
  bars TEXT NOT NULL,                          -- [[date, open, high, low, close, volume], …] oldest first
  fetched_at TEXT NOT NULL,
  UNIQUE (symbol, source, interval)
);
CREATE TABLE strategies (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  params TEXT NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE backtests (
  id INTEGER PRIMARY KEY,
  strategy_id INTEGER REFERENCES strategies(id) ON DELETE CASCADE,
  series_id INTEGER REFERENCES market_series(id) ON DELETE CASCADE,
  config TEXT NOT NULL,
  result TEXT NOT NULL,
  run_id TEXT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE paper_accounts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', start_cash REAL NOT NULL, cash REAL NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE paper_trades (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES paper_accounts(id) ON DELETE CASCADE,
  series_id INTEGER NOT NULL REFERENCES market_series(id),
  side TEXT NOT NULL CHECK (side IN ('buy','sell')),
  quantity REAL NOT NULL,
  quote REAL NOT NULL,                         -- the last close used
  quote_date TEXT NOT NULL,
  price REAL NOT NULL,                         -- after spread and slippage
  fee REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE trading_journal (id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', mood TEXT NOT NULL DEFAULT '', backtest_id INTEGER, trade_id INTEGER, author TEXT NOT NULL DEFAULT 'user', at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

-- ---------------------------------------------------------------- Account recovery
CREATE TABLE recovery_codes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, code_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), used_at TEXT);

-- The idea engine's old default was one paid AI call every 30 minutes, all day. It had no setting in the interface, so
-- nobody chose it: move it to once a day. (The switch to turn it off is unchanged.)
UPDATE kv SET v = json_set(v, '$.ideas.everyMinutes', 1440) WHERE k = 'settings' AND json_valid(v) AND json_extract(v, '$.ideas.everyMinutes') = 30;
