import psycopg
import pytest

from faultline_log import db
from tests.conftest import URL


def test_migrations_are_numbered_and_apply_once(pool):
    versions = [v for v, _ in db.migrations()]
    assert versions == sorted(set(versions)) and versions[0] == 1
    with pool.connection() as conn:
        db.migrate(conn)  # the app applied them already
        assert db.migrate(conn) == []
        applied = [r[0] for r in conn.execute("SELECT version FROM schema_migrations ORDER BY 1")]
    assert applied == versions


def test_records_need_a_learner():
    with psycopg.connect(URL, autocommit=True) as conn:
        try:
            conn.execute(
                "INSERT INTO records (learner_id, kind, record_id, body)"
                " VALUES (gen_random_uuid(), 'quiz-attempt', 'x', '{}')"
            )
        except psycopg.errors.ForeignKeyViolation:
            return
    raise AssertionError("a record without a learner was stored")


def test_expedition_runs_are_a_kind_only_after_migration_2():
    """A database made by 0001 alone refuses expedition runs; 0002 lets them in."""
    sql = dict(db.migrations())
    with psycopg.connect(URL, autocommit=True) as conn:
        conn.execute("DROP SCHEMA IF EXISTS mig2 CASCADE")
        conn.execute("CREATE SCHEMA mig2")
        try:
            conn.execute("SET search_path TO mig2")
            conn.execute(sql[1])
            learner = conn.execute(
                "INSERT INTO learners (id, secret_hash)"
                " VALUES (gen_random_uuid(), %s) RETURNING id",
                (b"x" * 32,),
            ).fetchone()[0]
            insert = (
                "INSERT INTO records (learner_id, kind, record_id, body)"
                " VALUES (%s, 'expedition-run', 'land-office|x', '{}')"
            )
            with pytest.raises(psycopg.errors.CheckViolation):
                conn.execute(insert, (learner,))
            conn.execute(sql[2])
            conn.execute(insert, (learner,))
            with pytest.raises(psycopg.errors.CheckViolation):
                conn.execute(insert.replace("expedition-run", "source-file"), (learner,))
        finally:
            conn.execute("DROP SCHEMA mig2 CASCADE")
