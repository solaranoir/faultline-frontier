import logging
import uuid

import pytest

from tests.conftest import OTHER_SECRET, SECRET, auth
from tests.factories import assignment, challenge, completion, expedition_run, lab_run, quiz


def push(client, learner, *records, secret=SECRET):
    return client.post(
        f"/v1/learners/{learner}/records", json={"records": list(records)}, headers=auth(secret)
    )


def pull(client, learner, since=0, secret=SECRET):
    response = client.get(
        f"/v1/learners/{learner}/changes", params={"since": since}, headers=auth(secret)
    )
    assert response.status_code == 200, response.text
    return response.json()


class TestIdentity:
    def test_registration_is_idempotent_for_the_same_secret(self, client, learner):
        response = client.put(f"/v1/learners/{learner}", headers=auth())
        assert (response.status_code, response.json()) == (200, {"status": "exists"})

    def test_a_taken_id_with_another_secret_is_refused(self, client, learner):
        assert client.put(f"/v1/learners/{learner}", headers=auth(OTHER_SECRET)).status_code == 401

    @pytest.mark.parametrize(
        "header",
        [
            None,
            "Bearer",
            "Basic " + SECRET,
            "Bearer short",
            "Bearer " + SECRET.lower(),
            "Bearer " + SECRET + "A",
        ],
    )
    def test_malformed_secrets_are_refused(self, client, header):
        headers = {"Authorization": header} if header else {}
        assert client.put(f"/v1/learners/{uuid.uuid4()}", headers=headers).status_code == 401

    def test_unknown_learners_and_wrong_secrets_look_the_same(self, client, learner):
        unknown = pull_status(client, uuid.uuid4(), SECRET)
        wrong = pull_status(client, learner, OTHER_SECRET)
        assert unknown == wrong == (401, {"detail": "A valid learner secret is required."})

    def test_the_server_stores_only_a_hash_of_the_secret(self, client, learner, pool):
        with pool.connection() as conn:
            (stored,) = conn.execute(
                "SELECT secret_hash FROM learners WHERE id = %s", (learner,)
            ).fetchone()
        assert len(stored) == 32 and SECRET.encode() not in bytes(stored)


def pull_status(client, learner, secret):
    response = client.get(f"/v1/learners/{learner}/changes", headers=auth(secret))
    return response.status_code, response.json()


class TestPushAndPull:
    def test_every_kind_round_trips_exactly(self, client, learner):
        records = [
            quiz(),
            challenge(),
            lab_run(),
            completion("2027-03-01T00:00:00Z"),
            assignment(),
            {"kind": "bounty-seed", "body": {"learnerSeed": 123456}},
            expedition_run(),
        ]
        assert push(client, learner, *records).json() == {
            "created": 7,
            "changed": 0,
            "unchanged": 0,
        }
        page = pull(client, learner)
        assert page["more"] is False
        got = {r["kind"]: r for r in page["records"]}
        assert got["quiz-attempt"]["body"]["answers"] == records[0]["body"]["answers"]
        assert got["quiz-attempt"]["slug"] == "stale-marshal"
        assert got["challenge-attempt"]["body"]["tests"] == records[1]["body"]["tests"]
        assert got["lab-run"]["body"]["goals"] == records[2]["body"]["goals"]
        assert got["bounty-assignment"]["body"]["snapshot"] == records[4]["body"]["snapshot"]
        assert got["bounty-seed"]["body"] == {"learnerSeed": 123456}
        assert got["expedition-run"] == records[6]

    def test_lab_run_assertions_round_trip_and_older_runs_have_none(self, client, learner):
        judged = lab_run(
            assertions={"probes-within-limit": "passed", "no-crashes": "failed"},
            workload="9f8e7d6c",
        )
        older = lab_run()
        assert push(client, learner, judged, older).json()["created"] == 2
        bodies = {r["body"]["id"]: r["body"] for r in pull(client, learner)["records"]}
        assert bodies[judged["body"]["id"]] == judged["body"]
        assert "assertions" not in bodies[older["body"]["id"]]
        assert "workload" not in bodies[older["body"]["id"]]

    def test_expedition_runs_never_carry_files(self, client, learner):
        response = push(client, learner, expedition_run(files={"app/main.py": "print(1)"}))
        assert response.status_code == 422
        assert pull(client, learner)["records"] == []

    def test_outcome_only_attempts_without_detail_are_accepted(self, client, learner):
        old = quiz()
        del old["body"]["answers"]
        assert push(client, learner, old).status_code == 200
        assert "answers" not in pull(client, learner)["records"][0]["body"]

    def test_repeated_records_are_no_ops(self, client, learner):
        record = quiz()
        push(client, learner, record)
        assert push(client, learner, record, record).json() == {
            "created": 0,
            "changed": 0,
            "unchanged": 2,
        }
        assert len(pull(client, learner)["records"]) == 1

    def test_attempts_are_immutable_first_write_wins(self, client, learner):
        record = quiz()
        push(client, learner, record)
        tampered = {**record, "body": {**record["body"], "score": 0, "passed": False}}
        assert push(client, learner, tampered).json()["unchanged"] == 1
        assert pull(client, learner)["records"][0]["body"]["score"] == 83.33

    def test_the_cursor_returns_only_what_changed_since(self, client, learner):
        push(client, learner, quiz())
        first = pull(client, learner)
        assert pull(client, learner, first["cursor"]) == {
            "records": [],
            "cursor": first["cursor"],
            "more": False,
        }
        push(client, learner, challenge())
        assert [r["kind"] for r in pull(client, learner, first["cursor"])["records"]] == [
            "challenge-attempt"
        ]

    def test_changes_are_paged(self, make_client, learner):
        client = make_client(max_changes_per_page=2)
        push(client, learner, quiz(), quiz(), quiz())
        page = pull(client, learner)
        assert (len(page["records"]), page["more"]) == (2, True)
        rest = pull(client, learner, page["cursor"])
        assert (len(rest["records"]), rest["more"]) == (1, False)

    def test_learners_never_see_each_others_records(self, client, learner):
        other = str(uuid.uuid4())
        client.put(f"/v1/learners/{other}", headers=auth(OTHER_SECRET))
        push(client, other, quiz(), secret=OTHER_SECRET)
        assert pull(client, learner)["records"] == []
        assert push(client, other, quiz(), secret=SECRET).status_code == 401


class TestMergeRules:
    def test_the_earliest_completion_wins(self, client, learner):
        push(client, learner, completion("2027-03-02T00:00:00Z"))
        assert push(client, learner, completion("2027-03-01T00:00:00Z")).json()["changed"] == 1
        assert push(client, learner, completion("2027-03-03T00:00:00Z")).json()["unchanged"] == 1
        [record] = pull(client, learner)["records"]
        assert record["body"]["at"] == "2027-03-01T00:00:00Z"

    def test_lesson_and_simulation_completions_are_separate(self, client, learner):
        push(
            client,
            learner,
            completion("2027-03-01T00:00:00Z"),
            completion("2027-03-02T00:00:00Z", which="simulation"),
        )
        assert len(pull(client, learner)["records"]) == 2

    def test_bounty_rows_keep_the_earliest_row_and_the_furthest_status(self, client, learner):
        push(client, learner, assignment(assigned_at="2027-03-01T09:00:00Z", status="claimed"))
        push(client, learner, assignment(assigned_at="2027-03-01T08:00:00Z", status="assigned"))
        [record] = pull(client, learner)["records"]
        assert record["body"]["assignedAt"] == "2027-03-01T08:00:00Z"
        assert record["body"]["status"] == "claimed"
        assert record["body"]["evidenceRef"] == {"completedAt": "2027-03-01T09:00:00.000Z"}

    def test_bounty_status_never_moves_backwards(self, client, learner):
        push(client, learner, assignment(status="expired"))
        assert push(client, learner, assignment(status="assigned")).json()["unchanged"] == 1
        assert pull(client, learner)["records"][0]["body"]["status"] == "expired"

    def test_the_first_seed_wins(self, client, learner):
        push(client, learner, {"kind": "bounty-seed", "body": {"learnerSeed": 1}})
        push(client, learner, {"kind": "bounty-seed", "body": {"learnerSeed": 2}})
        assert pull(client, learner)["records"][0]["body"] == {"learnerSeed": 1}

    def test_a_merge_moves_the_record_past_the_cursor(self, client, learner):
        push(client, learner, completion("2027-03-02T00:00:00Z"))
        cursor = pull(client, learner)["cursor"]
        push(client, learner, completion("2027-03-01T00:00:00Z"))
        assert len(pull(client, learner, cursor)["records"]) == 1


class TestValidation:
    @pytest.mark.parametrize(
        "record",
        [
            {**quiz(), "body": {**quiz()["body"], "source": "print('hi')"}},
            {**challenge(), "body": {**challenge()["body"], "code": "def f(): pass"}},
            {**quiz(), "body": {**quiz()["body"], "id": "not-a-uuid"}},
            {**quiz(), "body": {**quiz()["body"], "score": 101}},
            {**quiz(), "slug": "../etc"},
            {**challenge(), "body": {**challenge()["body"], "tests": {"t": "exploded"}}},
            {**lab_run(), "body": {**lab_run()["body"], "traceHash": "xyz"}},
            {**lab_run(), "body": {**lab_run()["body"], "assertions": {"a": "held"}}},
            {
                **lab_run(),
                "body": {**lab_run()["body"], "assertions": {f"a{n}": "passed" for n in range(21)}},
            },
            {**lab_run(), "body": {**lab_run()["body"], "workload": "not-hex!"}},
            {**assignment(), "body": {**assignment()["body"], "status": "stolen"}},
            {"kind": "bounty-seed", "body": {"learnerSeed": -1}},
            {"kind": "surprise", "body": {}},
        ],
        ids=[
            "source",
            "code",
            "id",
            "score",
            "slug",
            "test",
            "hash",
            "assertion",
            "assertions",
            "workload",
            "status",
            "seed",
            "kind",
        ],
    )
    def test_unknown_fields_and_bad_values_are_refused(self, client, learner, record):
        response = push(client, learner, record)
        assert response.status_code == 422
        assert "print" not in response.text and "def f" not in response.text
        assert pull(client, learner)["records"] == []

    def test_one_bad_record_refuses_the_whole_batch(self, client, learner):
        bad = {**quiz(), "body": {**quiz()["body"], "score": -1}}
        assert push(client, learner, quiz(), bad).status_code == 422
        assert pull(client, learner)["records"] == []

    def test_empty_batches_are_refused(self, client, learner):
        assert push(client, learner).status_code == 422

    def test_oversized_bodies_are_refused(self, make_client, learner):
        client = make_client(max_body_bytes=2048)
        assert push(client, learner, *[quiz() for _ in range(10)]).status_code == 413

    def test_too_many_records_are_refused(self, make_client, learner):
        client = make_client(max_records_per_batch=2)
        assert push(client, learner, quiz(), quiz(), quiz()).status_code == 413


class TestDeleteAndLimits:
    def test_delete_removes_the_learner_and_every_record(self, client, learner, pool):
        push(client, learner, quiz(), assignment())
        assert client.delete(f"/v1/learners/{learner}", headers=auth()).status_code == 204
        with pool.connection() as conn:
            assert conn.execute("SELECT count(*) FROM records").fetchone() == (0,)
            assert conn.execute("SELECT count(*) FROM learners").fetchone() == (0,)
        assert pull_status(client, learner, SECRET)[0] == 401

    def test_delete_needs_the_secret(self, client, learner):
        assert (
            client.delete(f"/v1/learners/{learner}", headers=auth(OTHER_SECRET)).status_code == 401
        )
        assert client.get(f"/v1/learners/{learner}/changes", headers=auth()).status_code == 200

    def test_requests_are_rate_limited_per_learner(self, make_client, learner):
        client = make_client(rate_limit_per_minute=3)
        assert [pull_status(client, learner, SECRET)[0] for _ in range(4)] == [200, 200, 200, 429]
        other = uuid.uuid4()
        assert client.put(f"/v1/learners/{other}", headers=auth(OTHER_SECRET)).status_code == 201

    def test_cors_allows_the_app_and_no_one_else(self, client):
        def preflight(origin):
            return client.options(
                f"/v1/learners/{uuid.uuid4()}/records",
                headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
            ).headers.get("access-control-allow-origin")

        assert preflight("http://localhost:8080") == "http://localhost:8080"
        assert preflight("https://evil.example") is None

    def test_logs_carry_no_secrets_or_learner_content(self, client, learner, caplog):
        caplog.set_level(logging.DEBUG)
        record = quiz(answers={"fencing": {"chosen": ["SENSITIVE-ANSWER"], "correct": False}})
        push(client, learner, record)
        push(client, learner, {**record, "body": {**record["body"], "extra": "SENSITIVE-EXTRA"}})
        pull(client, learner)
        # The test client logs its own requests; only the service's logs count.
        server = "\n".join(r.getMessage() for r in caplog.records if not r.name.startswith("httpx"))
        assert SECRET not in server
        assert "SENSITIVE" not in server
        assert learner not in server

    def test_health(self, client):
        assert client.get("/healthz").json() == {"status": "ok"}


class TestTimestamps:
    def test_timestamps_round_trip_exactly(self, client, learner):
        record = quiz(at="2027-03-01T00:01:00.123Z")
        push(client, learner, record)
        assert (
            pull(client, learner)["records"][0]["body"]["completedAt"] == "2027-03-01T00:01:00.123Z"
        )

    def test_merges_compare_instants_not_strings(self, client, learner):
        # 08:30+02:00 is 06:30Z: earlier, though the string sorts later.
        push(client, learner, completion("2027-03-01T07:00:00.000Z"))
        push(client, learner, completion("2027-03-01T08:30:00+02:00"))
        assert pull(client, learner)["records"][0]["body"]["at"] == "2027-03-01T08:30:00+02:00"

    @pytest.mark.parametrize("value", ["yesterday", "2027-03-01T00:00:00", "2027-13-01T00:00:00Z"])
    def test_bad_timestamps_are_refused(self, client, learner, value):
        assert push(client, learner, quiz(at=value)).status_code == 422
