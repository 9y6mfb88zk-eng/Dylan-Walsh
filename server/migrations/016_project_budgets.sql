-- A spending budget for any project, in pence; 0 = none set. A Studio project keeps its own budget (studio_projects.budget),
-- which is used in place of this one, so the two pages always show the same figure.
ALTER TABLE projects ADD COLUMN budget INTEGER NOT NULL DEFAULT 0;
