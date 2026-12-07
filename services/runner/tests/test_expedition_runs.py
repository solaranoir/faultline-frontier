"""Expedition runs (ADR 0005, #176): workspace validation, the harness's project
mode, the API endpoints and the broker route. No containers; see
test_sandbox_isolation.py for those."""

import json
import subprocess
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from faultline_runner.broker import BrokerSettings, create_broker_app
from faultline_runner.expeditions import (
    MAX_FILE_BYTES,
    get_expedition,
    validate_workspace,
    workspace_files,
)
from faultline_runner.grading import grade, sanitize_message
from faultline_runner.sandbox import ProjectRequest, SandboxResult
from faultline_runner.sandbox_docker import DockerSandbox, DockerSandboxConfig

HARNESS = Path(__file__).parents[1] / "src" / "faultline_runner" / "harness" / "run.py"
REFERENCE = Path(__file__).parent / "reference_solutions" / "land_office"
LAND = get_expedition("expedition-land-office")
assert LAND is not None
STAGE_1 = "stage-1-office"


def reference(stage: str = "stage_1") -> dict[str, str]:
    root = REFERENCE / stage
    return {p.relative_to(root).as_posix(): p.read_text() for p in root.rglob("*.py")}


# Workspace validation: everything a crafted request could try ------------------


def test_the_reference_workspace_is_valid():
    assert validate_workspace(LAND, STAGE_1, reference()) == []
    assert validate_workspace(LAND, STAGE_1, {}) == []  # untouched files keep their starters


@pytest.mark.parametrize(
    ("stage", "files", "problem"),
    [
        ("stage-9", {}, "unknown stage"),
        (None, {}, "unknown stage"),
        (STAGE_1, [], "must be an object"),
        (STAGE_1, {"../app/main.py": "x"}, "not an editable file"),
        (STAGE_1, {"/tmp/work/app/main.py": "x"}, "not an editable file"),
        (STAGE_1, {"app/../app/main.py": "x"}, "not an editable file"),
        (STAGE_1, {"app/main.py/": "x"}, "not an editable file"),
        (STAGE_1, {"conftest.py": "x"}, "not an editable file"),
        (STAGE_1, {"tests_stage_1_office.py": "x"}, "not an editable file"),
        (STAGE_1, {"app/__init__.py": "x"}, "not an editable file"),  # read-only
        (STAGE_1, {"app/store.py": "x"}, "not an editable file"),  # a later stage's file
        (STAGE_1, {"app/evil.py": "x"}, "not an editable file"),  # a new file
        ("stage-2-ledger", {"app/db.py": "x"}, "not an editable file"),
        ("stage-4-fire", {"app/faults.py": "x"}, "not an editable file"),
        (STAGE_1, {"app/main.py": 3}, "must be text"),
        (STAGE_1, {"app/main.py": "\ud800"}, "not valid UTF-8"),
        (STAGE_1, {"app/main.py": "x" * (MAX_FILE_BYTES + 1)}, "is over"),
        (STAGE_1, {f"app/m{i}.py": "" for i in range(13)}, "at most 12 files"),
    ],
)
def test_crafted_workspaces_are_refused(stage, files, problem):
    assert any(problem in p for p in validate_workspace(LAND, stage, files))


def test_the_workspace_total_is_capped():
    big = "x" * MAX_FILE_BYTES
    files = {p: big for p in LAND.editable_paths("stage-4-fire")}  # 4 x 64 KiB > 200 KiB
    assert any("workspace is over" in p for p in validate_workspace(LAND, "stage-4-fire", files))


def test_read_only_files_always_come_from_the_definition():
    files = workspace_files(LAND, "stage-4-fire", {"app/main.py": "# mine"})
    definition = LAND.files_through("stage-4-fire")
    assert files["app/main.py"] == "# mine"
    assert files["app/faults.py"] == definition["app/faults.py"].content
    assert files["app/store.py"] == definition["app/store.py"].content
    assert set(files) == set(definition)


def test_tests_come_from_the_server_and_accumulate():
    tests = LAND.test_files_through("stage-2-ledger")
    assert list(tests) == [
        "conftest.py",
        "support_frontier.py",
        "tests_stage_1_office.py",
        "tests_stage_2_ledger.py",
    ]
    payload = ProjectRequest(LAND, "stage-2-ledger", {}).payload()
    assert payload["tests"] == tests


# The harness's project mode, on our own reference code ----------------------------


def run_harness(root: Path, request: ProjectRequest) -> SandboxResult:
    payload, results = root / "payload.json", root / "results.jsonl"
    payload.write_text(json.dumps(request.payload()))
    subprocess.run(
        [
            sys.executable,
            str(HARNESS),
            "--project",
            str(payload),
            "--root",
            str(root / "run"),
            "--results",
            str(results),
        ],
        capture_output=True,
        timeout=60,
        check=True,
    )
    return SandboxResult("exited", 0, results.read_bytes(), b"", b"")


def test_the_stage_1_reference_is_accepted(tmp_path):
    request = ProjectRequest(LAND, STAGE_1, reference())
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    assert graded.verdict == "accepted", graded
    assert [t.test_id for t in graded.tests] == [t.test_id for _, t in LAND.tests_through(STAGE_1)]


def test_the_starter_is_rejected(tmp_path):
    request = ProjectRequest(LAND, STAGE_1, {})
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    assert graded.verdict == "rejected"
    assert all(t.outcome != "passed" for t in graded.tests)


def test_later_stages_run_earlier_stages_tests(tmp_path):
    request = ProjectRequest(LAND, "stage-2-ledger", reference())
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    outcomes = {t.test_id: t.outcome for t in graded.tests}
    assert outcomes["office_files_a_claim"] == "passed"
    assert outcomes["ledger_keeps_claims"] == "failed"  # stage 1's work has no ledger yet


@pytest.mark.parametrize("stage", [s.id for s in LAND.stages])
def test_each_reference_passes_its_stage_on_the_host(tmp_path, stage):
    """A quick check outside the sandbox; the Docker gate runs it for real, 25 times."""
    request = ProjectRequest(LAND, stage, reference(f"stage_{LAND.stage_index(stage) + 1}"))
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    failing = {t.test_id: t.outcome for t in graded.tests if t.outcome != "passed"}
    assert graded.verdict == "accepted", failing


def test_a_syntax_error_names_the_file(tmp_path):
    files = {**reference(), "app/models.py": "class Filing(:\n"}
    request = ProjectRequest(LAND, STAGE_1, files)
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    assert graded.verdict == "syntax_error"
    assert graded.message and 'File "app/models.py", line 1' in graded.message


def test_failures_explain_themselves(tmp_path):
    files = {**reference(), "app/main.py": reference()["app/main.py"].replace("201", "200")}
    request = ProjectRequest(LAND, STAGE_1, files)
    graded = grade(request.as_challenge(), run_harness(tmp_path, request))
    message = next(t for t in graded.tests if t.test_id == "office_files_a_claim").message
    assert message and "a new claim answers 201" in message


def test_tracebacks_hide_the_sandbox_paths():
    raw = 'File "/tmp/work/app/main.py", line 3\nFile "/tmp/tests/tests_stage_1_office.py", line 9'
    assert sanitize_message(raw) == (
        'File "app/main.py", line 3\nFile "tests_stage_1_office.py", line 9'
    )


@pytest.mark.parametrize(
    "files",
    [
        {"../escape.py": "x = 1"},
        {"app/../../escape.py": "x = 1"},
        {"/etc/escape.py": "x = 1"},
        {"App.py": "x = 1"},
    ],
)
def test_the_harness_refuses_unsafe_paths_itself(tmp_path, files):
    """Defence in depth: even a payload that skipped the API's checks can't escape."""
    payload = {"files": files, "tests": {"tests_x.py": "def test_x(): pass\n"}}
    (tmp_path / "payload.json").write_text(json.dumps(payload))
    completed = subprocess.run(
        [
            sys.executable,
            str(HARNESS),
            "--project",
            str(tmp_path / "payload.json"),
            "--root",
            str(tmp_path / "run"),
            "--results",
            str(tmp_path / "results.jsonl"),
        ],
        capture_output=True,
        timeout=60,
        check=False,
    )
    assert completed.returncode != 0 and b"refused file" in completed.stderr
    assert not (tmp_path / "escape.py").exists()


def test_the_harness_refuses_unexpected_test_files(tmp_path):
    payload = {"files": {}, "tests": {"../tests_x.py": "def test_x(): pass\n"}}
    (tmp_path / "payload.json").write_text(json.dumps(payload))
    completed = subprocess.run(
        [
            sys.executable,
            str(HARNESS),
            "--project",
            str(tmp_path / "payload.json"),
            "--root",
            str(tmp_path / "run"),
            "--results",
            str(tmp_path / "results.jsonl"),
        ],
        capture_output=True,
        timeout=60,
        check=False,
    )
    assert completed.returncode != 0 and b"refused file" in completed.stderr


# The supervisor picks the image from the definition --------------------------------


def test_the_supervisor_uses_the_project_image_and_limits():
    sandbox = DockerSandbox(DockerSandboxConfig(image="py-img", project_image="proj-img"))
    args = sandbox.build_run_args("n", ProjectRequest(LAND, STAGE_1, {"app/main.py": "x"}))
    assert args[-1] == "proj-img"
    assert "256m" in args and "/tmp:rw,nosuid,nodev,size=32m" in args
    assert "cpu=21:22" in args
    assert "x" not in args  # learner files travel over stdin, never in argv
    assert "--network" in args and args[args.index("--network") + 1] == "none"


# The API ---------------------------------------------------------------------------


def wait_for_run(client: TestClient, run_id: str, timeout: float = 5.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        body = client.get(f"/v1/expedition-runs/{run_id}").json()
        if body["status"] == "completed":
            return body
        time.sleep(0.01)
    raise AssertionError("run did not complete")


def post_run(client: TestClient, **overrides):
    body = {"expeditionId": LAND.id, "stageId": "stage-2-ledger", "files": reference()}
    return client.post("/v1/expedition-runs", json={**body, **overrides})


def test_run_and_poll_to_completion(client):
    response = post_run(client)
    assert response.status_code == 202, response.text
    body = response.json()
    assert body["status"] == "queued" and body["expeditionVersion"] == LAND.version
    assert response.headers["location"] == f"/v1/expedition-runs/{body['runId']}"

    completed = wait_for_run(client, body["runId"])
    assert completed["verdict"] == "accepted"
    assert completed["limits"] == {"timeLimitSeconds": 20.0, "memoryLimitMb": 256}
    stages = {t["testId"]: t["stageId"] for t in completed["tests"]}
    assert stages["office_files_a_claim"] == STAGE_1
    assert stages["ledger_one_owner_per_plot"] == "stage-2-ledger"
    assert all("pointsEarned" not in t for t in completed["tests"])
    hidden = [t for t in completed["tests"] if t["visibility"] == "hidden"]
    assert hidden and all("message" not in t for t in hidden)


def test_an_untouched_workspace_is_rejected(client):
    completed = wait_for_run(client, post_run(client, files={}).json()["runId"])
    assert completed["verdict"] == "rejected"


@pytest.mark.parametrize(
    "overrides",
    [
        {"expeditionId": "expedition-nope"},
        {"stageId": "stage-9"},
        {"files": {"../app/main.py": "x"}},
        {"files": {"app/db.py": "x"}},
        {"files": {"app/main.py": "x" * (MAX_FILE_BYTES + 1)}},
    ],
)
def test_crafted_requests_are_refused_before_anything_runs(make_client, overrides):
    ran = []

    class Recording:
        async def run(self, request):
            ran.append(request)
            raise AssertionError("must not run")

    client = make_client(sandbox=Recording())
    response = post_run(client, **overrides)
    assert response.status_code == 422, response.text
    assert response.json()["type"] == "invalid-workspace"
    assert ran == []


def test_unknown_fields_and_bad_json_are_refused(client):
    assert post_run(client, image="python:latest").status_code == 400
    response = client.post(
        "/v1/expedition-runs", content=b"{", headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 400


def test_one_run_in_flight_per_learner(make_client):
    gate = []

    class Slow:
        async def run(self, request):
            import asyncio

            while not gate:
                await asyncio.sleep(0.01)
            return SandboxResult("failed_to_start", None, None, b"", b"")

    client = make_client(sandbox=Slow(), max_in_flight_per_client=1)
    first = post_run(client)
    assert first.status_code == 202
    second = post_run(client)
    assert second.status_code == 429 and second.headers["retry-after"]
    # Challenge submissions have their own budget.
    other = client.post(
        "/v1/submissions", json={"challengeId": "challenge-stale-marshal", "source": "x"}
    )
    assert other.status_code == 202
    gate.append(True)
    wait_for_run(client, first.json()["runId"])
    assert post_run(client).status_code == 202


def test_files_are_dropped_after_grading(client):
    run_id = post_run(client).json()["runId"]
    wait_for_run(client, run_id)
    assert client.app.state.runs.get(run_id).files == {}


def test_unknown_run_is_404(client):
    assert client.get("/v1/expedition-runs/nope").status_code == 404


# The broker ------------------------------------------------------------------------


class RecordingSandbox:
    def __init__(self) -> None:
        self.requests: list[object] = []

    async def run(self, request):
        self.requests.append(request)
        return SandboxResult("exited", 0, b'{"event": "start"}\n', b"", b"")


def broker(sandbox) -> TestClient:
    return TestClient(create_broker_app(BrokerSettings(token=None), sandbox=sandbox))


def test_the_broker_runs_a_valid_workspace_with_its_own_definition():
    sandbox = RecordingSandbox()
    response = broker(sandbox).post(
        "/v1/project-runs",
        json={"expeditionId": LAND.id, "stageId": STAGE_1, "files": reference()},
    )
    assert response.status_code == 200
    (request,) = sandbox.requests
    assert isinstance(request, ProjectRequest) and request.expedition is LAND


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"expeditionId": LAND.id, "stageId": STAGE_1}, 400),
        ({"expeditionId": LAND.id, "stageId": STAGE_1, "files": {}, "image": "x"}, 400),
        ({"expeditionId": "nope", "stageId": STAGE_1, "files": {}}, 404),
        ({"expeditionId": LAND.id, "stageId": "stage-9", "files": {}}, 422),
        ({"expeditionId": LAND.id, "stageId": STAGE_1, "files": {"app/db.py": "x"}}, 422),
        ({"expeditionId": LAND.id, "stageId": STAGE_1, "files": {"../x.py": "x"}}, 422),
    ],
)
def test_the_broker_refuses_crafted_project_runs(body, status):
    sandbox = RecordingSandbox()
    assert broker(sandbox).post("/v1/project-runs", json=body).status_code == status
    assert sandbox.requests == []


def test_the_broker_caps_project_bodies():
    sandbox = RecordingSandbox()
    huge = b'{"files": "' + b"x" * (2 * 1024 * 1024) + b'"}'
    response = broker(sandbox).post(
        "/v1/project-runs", content=huge, headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 413


def test_the_api_client_sends_only_ids_and_files_to_the_project_route():
    import asyncio

    import httpx2

    from faultline_runner.sandbox_broker import BrokerSandbox, BrokerSandboxConfig, encode_result

    TOKEN = "test-token"
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json=encode_result(SandboxResult("exited", 0, b"", b"", b"")))

    client = BrokerSandbox(
        BrokerSandboxConfig(url="http://broker", token=TOKEN),
        transport=httpx2.MockTransport(handler),
    )
    files = {"app/main.py": "# mine"}
    result = asyncio.run(client.run(ProjectRequest(LAND, STAGE_1, files)))
    assert result.exit_reason == "exited"
    (request,) = seen
    assert request.url.path == "/v1/project-runs"
    assert json.loads(request.content) == {
        "expeditionId": LAND.id,
        "stageId": STAGE_1,
        "files": files,
    }
    assert request.headers["authorization"] == f"Bearer {TOKEN}"
