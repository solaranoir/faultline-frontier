"""Full-stack smoke test for compose.yaml (#141). Standard library only.

  python3 deploy/smoke_test.py [--api http://localhost:8000] [--web http://localhost:8080]

Checks the web app is served with its runtime settings, then grades the
stale-marshal reference solution through web -> API -> broker -> sandbox and
expects it accepted, and the unchanged starter rejected.
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHALLENGES = ROOT / "services/runner/src/faultline_runner/challenges"
REFERENCE = ROOT / "services/runner/tests/reference_solutions/stale_marshal.py"


def request(method: str, url: str, body: dict | None = None) -> tuple[int, dict | str]:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method)  # noqa: S310
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as response:  # noqa: S310
            text = response.read().decode()
            status = response.status
    except urllib.error.HTTPError as error:
        text, status = error.read().decode(), error.code
    try:
        return status, json.loads(text)
    except ValueError:
        return status, text


def grade(api: str, source: str) -> dict:
    status, body = request(
        "POST", f"{api}/v1/submissions", {"challengeId": "challenge-stale-marshal", "source": source}
    )
    assert status == 202, (status, body)
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        _, current = request("GET", f"{api}/v1/submissions/{body['submissionId']}")
        if current["status"] == "completed":
            return current
        time.sleep(0.5)
    raise AssertionError("submission did not complete in 90 s")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--web", default="http://localhost:8080")
    args = parser.parse_args()

    status, page = request("GET", f"{args.web}/lessons/stale-marshal")
    assert status == 200 and '<div id="root">' in page, "web app not served for a client route"
    status, config = request("GET", f"{args.web}/runtime-config.js")
    assert status == 200 and '"runner": "http"' in config, config
    print("web: ok")

    status, ready = request("GET", f"{args.api}/readyz")
    assert status == 200, f"api not ready: {ready}"
    print("api: ready (sandbox via broker)")

    accepted = grade(args.api, REFERENCE.read_text())
    assert accepted["verdict"] == "accepted", accepted
    print(f"reference solution: {accepted['verdict']} ({accepted['score']})")

    starter = (CHALLENGES / "starter_stale_marshal.py").read_text()
    rejected = grade(args.api, starter)
    assert rejected["verdict"] != "accepted", rejected
    print(f"unchanged starter: {rejected['verdict']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
