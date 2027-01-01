-- SABLE 7.2: project continuity. Each project keeps its own conversation with SABLE (in the existing conversations and
-- messages tables) and its current stage (e.g. "Prototype" for a game, "Script" for a video).
ALTER TABLE projects ADD COLUMN conversation_id TEXT;
ALTER TABLE projects ADD COLUMN stage TEXT;
