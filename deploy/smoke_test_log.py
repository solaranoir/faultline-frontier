"""Smoke test for the learner log in compose.yaml (#169). Standard library only.

  python3 deploy/smoke_test_log.py [--log http://localhost:8200]

Registers a throwaway learner, pushes a record, pulls it back, checks a wrong
secret is refused, then deletes the learner.
"""

import argparse
import json
import secrets
import sys
import urllib.error
import urllib.request
import uuid

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"


def call(method: str, url: str, secret: str, body: dict | None = None) -> tuple[int, dict | None]:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method)  # noqa: S310
    req.add_header("Authorization", f"Bearer {secret}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=10) as response:  # noqa: S310
            text = response.read().decode()
            return response.status, json.loads(text) if text else None
    except urllib.error.HTTPError as error:
        return error.code, None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--log", default="http://localhost:8200")
    base = parser.parse_args().log.rstrip("/")
    learner = f"{base}/v1/learners/{uuid.uuid4()}"
    secret = "".join(secrets.choice(ALPHABET) for _ in range(26))
    record = {
        "kind": "completion",
        "slug": "stale-marshal",
        "body": {"which": "lesson", "at": "2027-03-01T00:00:00.000Z"},
    }

    checks = [
        ("register", call("PUT", learner, secret)[0] == 201),
        ("push", call("POST", f"{learner}/records", secret, {"records": [record]})[0] == 200),
        ("pull", call("GET", f"{learner}/changes", secret)[1]["records"] == [record]),
        ("wrong secret refused", call("GET", f"{learner}/changes", "A" * 26)[0] == 401),
        ("delete", call("DELETE", learner, secret)[0] == 204),
        ("gone", call("GET", f"{learner}/changes", secret)[0] == 401),
    ]
    for name, ok in checks:
        print(f"{'ok  ' if ok else 'FAIL'} {name}")
    return 0 if all(ok for _, ok in checks) else 1


if __name__ == "__main__":
    sys.exit(main())
