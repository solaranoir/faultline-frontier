"""Records shaped exactly as the browser saves them."""

import uuid


def quiz(slug="stale-marshal", at="2027-03-01T00:01:00.000Z", **body):
    return {
        "kind": "quiz-attempt",
        "slug": slug,
        "body": {
            "id": str(uuid.uuid4()),
            "score": 83.33,
            "passed": True,
            "completedAt": at,
            "answers": {"fencing": {"chosen": ["a"], "correct": True}},
            **body,
        },
    }


def challenge(slug="stale-marshal", **body):
    return {
        "kind": "challenge-attempt",
        "slug": slug,
        "body": {
            "id": str(uuid.uuid4()),
            "score": 100,
            "passed": True,
            "verdict": "accepted",
            "completedAt": "2027-03-01T00:02:00.000Z",
            "tests": {"fenced_store_reject_stale": "passed"},
            **body,
        },
    }


def lab_run(slug="breaker-ridge", **body):
    return {
        "kind": "lab-run",
        "slug": slug,
        "body": {
            "id": str(uuid.uuid4()),
            "labId": "breaker-ridge",
            "model": {"id": "breaker", "version": 1},
            "seed": 42,
            "controls": {"threshold": 5, "mode": "fast"},
            "status": "completed",
            "goals": {"trips": "met", "recovers": "not-met"},
            "traceHash": "0a1b2c3d",
            "completedAt": "2027-03-01T00:03:00.000Z",
            **body,
        },
    }


def expedition_run(slug="land-office", **body):
    return {
        "kind": "expedition-run",
        "slug": slug,
        "body": {
            "id": str(uuid.uuid4()),
            "stageId": "stage-2-ledger",
            "version": "a" * 64,
            "passed": False,
            "verdict": "rejected",
            "completedAt": "2027-03-01T00:04:00.000Z",
            "tests": {"office_files_a_claim": "passed", "ledger_keeps_claims": "failed"},
            **body,
        },
    }


def completion(at, slug="stale-marshal", which="lesson"):
    return {"kind": "completion", "slug": slug, "body": {"which": which, "at": at}}


def assignment(local_date="2027-03-01", assigned_at="2027-03-01T08:00:00.000Z", status="assigned"):
    body = {
        "localDate": local_date,
        "timeZone": "Europe/London",
        "catalogVersion": 1,
        "assignedAt": assigned_at,
        "snapshot": {
            "title": "Stop the stale marshal",
            "kind": "challenge",
            "ref": "stale-marshal",
            "rank": "greenhorn",
            "reward": {"title": "Fencing token", "points": 25},
        },
        "status": status,
    }
    if status.startswith("claimed"):
        body["evidenceRef"] = {"completedAt": "2027-03-01T09:00:00.000Z"}
    return {"kind": "bounty-assignment", "body": body}
