-- Background work: how long a task has really worked, and permission to start outside the owner's working hours.
-- Kept on the task the owner started; its steps add to it. Time the computer was asleep or off is never added.
ALTER TABLE agent_runs ADD COLUMN worked_ms INTEGER NOT NULL DEFAULT 0;
-- The part of it since the task was last started or resumed, held against the longest time the owner allows.
ALTER TABLE agent_runs ADD COLUMN since_ms INTEGER NOT NULL DEFAULT 0;
-- 1 = the owner pressed Run now, so working hours don't hold this task back.
ALTER TABLE agent_runs ADD COLUMN start_now INTEGER NOT NULL DEFAULT 0;
