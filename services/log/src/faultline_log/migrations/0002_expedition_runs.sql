-- ADR 0005 §9, #180: graded expedition stages become a record kind. Outcomes
-- only; the model (models.py ExpeditionRun) refuses the learner's files.

ALTER TABLE records DROP CONSTRAINT records_kind_check;
ALTER TABLE records ADD CONSTRAINT records_kind_check CHECK (kind IN (
    'quiz-attempt', 'challenge-attempt', 'lab-run', 'expedition-run',
    'completion', 'bounty-assignment', 'bounty-seed'));
