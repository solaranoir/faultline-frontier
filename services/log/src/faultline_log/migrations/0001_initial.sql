-- ADR 0004 §7. One row per learner record, keyed so every write is idempotent.
-- `seq` orders the change feed; it is bumped whenever a merge changes a row.

CREATE TABLE learners (
    id          uuid        PRIMARY KEY,
    secret_hash bytea       NOT NULL CHECK (length(secret_hash) = 32),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE record_seq;

CREATE TABLE records (
    learner_id uuid        NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
    kind       text        NOT NULL CHECK (kind IN (
                   'quiz-attempt', 'challenge-attempt', 'lab-run',
                   'completion', 'bounty-assignment', 'bounty-seed')),
    record_id  text        NOT NULL CHECK (length(record_id) BETWEEN 1 AND 200),
    body       jsonb       NOT NULL,
    seq        bigint      NOT NULL DEFAULT nextval('record_seq'),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (learner_id, kind, record_id)
);

CREATE INDEX records_feed ON records (learner_id, seq);
