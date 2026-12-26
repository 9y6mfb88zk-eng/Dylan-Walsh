-- Local AI is the everyday assistant; every paid Claude request needs permission.
CREATE TABLE ai_permits (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  purpose TEXT NOT NULL,
  what TEXT NOT NULL,                          -- what the user was asked about, in plain words
  reason TEXT,                                 -- why it needs Claude
  model TEXT NOT NULL,
  estimate_micros INTEGER,                     -- typical cost, when there is something to base it on
  max_micros INTEGER NOT NULL,                 -- the most it may spend; enforced
  fingerprint TEXT NOT NULL,                   -- the exact request it is for
  device_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','used','expired')),
  granted_by TEXT,                             -- 'person', or 'rule' when it was under the amount the user set
  decided_at TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX ai_permits_at ON ai_permits(created_at);
ALTER TABLE ai_usage ADD COLUMN permit_id TEXT;
CREATE INDEX ai_usage_permit ON ai_usage(permit_id);
-- 1 = a person has agreed to this task spending up to its limit on Claude. Steps look at their parent.
ALTER TABLE agent_runs ADD COLUMN paid_ok INTEGER NOT NULL DEFAULT 0;
-- Work that was already under way was started by the user on the old terms; finished work doesn't matter.
UPDATE agent_runs SET paid_ok = 1 WHERE origin = 'user' AND steps > 0 AND parent_id IS NULL;
