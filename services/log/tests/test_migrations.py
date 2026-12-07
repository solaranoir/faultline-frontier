import psycopg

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
