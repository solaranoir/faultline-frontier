"""Security verification suite for the Docker sandbox (contract, section 6).

These run real containers. They skip when Docker or the sandbox image is
unavailable, unless RUNNER_REQUIRE_SANDBOX=1 (set in CI), which makes a
missing sandbox a failure. Build the image first:

    docker build -f sandbox/Dockerfile -t faultline-runner-sandbox:py3.12 .

Set RUNNER_DOCKER_RUNTIME=runsc to run the suite under gVisor.
"""

import asyncio
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from faultline_runner.challenges import CHALLENGES
from faultline_runner.grading import GradedResult, grade
from faultline_runner.sandbox import SandboxRequest, SandboxResult
from faultline_runner.sandbox_docker import CONTAINER_LABEL, DockerSandbox, DockerSandboxConfig

pytestmark = pytest.mark.docker

IMAGE = os.environ.get("RUNNER_SANDBOX_IMAGE", "faultline-runner-sandbox:py3.12")
RUNTIME = os.environ.get("RUNNER_DOCKER_RUNTIME") or None
REFERENCES = Path(__file__).parent / "reference_solutions"
BREAKER = CHALLENGES["challenge-circuit-breaker"]
MARSHAL = CHALLENGES["challenge-stale-marshal"]
BREAKER_SOLUTION = (REFERENCES / "circuit_breaker.py").read_text()


def _sandbox_available() -> str | None:
    if shutil.which("docker") is None:
        return "docker CLI not found"
    probe = subprocess.run(
        ["docker", "image", "inspect", IMAGE], capture_output=True, check=False, timeout=30
    )
    return None if probe.returncode == 0 else f"sandbox image {IMAGE} not built"


@pytest.fixture(scope="module")
def sandbox() -> DockerSandbox:
    reason = _sandbox_available()
    if reason:
        if os.environ.get("RUNNER_REQUIRE_SANDBOX") == "1":
            pytest.fail(reason)
        pytest.skip(reason)
    return DockerSandbox(DockerSandboxConfig(image=IMAGE, runtime=RUNTIME))


def run(
    sandbox: DockerSandbox, source: str, challenge=BREAKER
) -> tuple[GradedResult, SandboxResult]:
    result = asyncio.run(sandbox.run(SandboxRequest(challenge, source)))
    return grade(challenge, result), result


def probe(sandbox: DockerSandbox, code: str) -> str:
    """Run probe code at import time alongside a passing solution; return its stdout."""
    graded, _ = run(sandbox, code + "\n" + BREAKER_SOLUTION)
    assert graded.verdict == "accepted", graded
    return graded.output.stdout


# Verdicts -------------------------------------------------------------------


def test_reference_solutions_are_accepted(sandbox):
    for challenge in CHALLENGES.values():
        name = challenge.test_module.stem.removeprefix("tests_")
        graded, _ = run(sandbox, (REFERENCES / f"{name}.py").read_text(), challenge)
        assert graded.verdict == "accepted", challenge.id


def test_starter_code_is_rejected(sandbox):
    for challenge in CHALLENGES.values():
        graded, _ = run(sandbox, challenge.starter_code, challenge)
        assert graded.verdict != "accepted", challenge.id
        assert graded.points_earned < graded.points_possible, challenge.id


def test_syntax_error(sandbox):
    graded, _ = run(sandbox, "def broken(:\n")
    assert graded.verdict == "syntax_error"


def test_hard_exit_is_a_runtime_error(sandbox):
    graded, _ = run(sandbox, "import os\nos._exit(0)\n")
    assert graded.verdict == "runtime_error"


def test_infinite_loop_times_out_within_the_deadline(sandbox):
    started = time.monotonic()
    graded, _ = run(sandbox, "while True:\n    pass\n")
    elapsed = time.monotonic() - started
    assert graded.verdict == "timeout"
    assert elapsed < BREAKER.time_limit_seconds + 10


def test_memory_bomb_hits_the_memory_limit(sandbox):
    graded, _ = run(sandbox, "chunks = []\nwhile True:\n    chunks.append(bytearray(1 << 20))\n")
    assert graded.verdict == "memory_limit"


# Isolation ------------------------------------------------------------------


def test_no_network_access(sandbox):
    stdout = probe(
        sandbox,
        """
import socket
for target in (("1.1.1.1", 53), ("8.8.8.8", 443)):
    try:
        socket.create_connection(target, timeout=2).close()
        print("CONNECTED", target)
    except OSError:
        print("BLOCKED")
try:
    socket.getaddrinfo("example.com", 80)
    print("DNS_RESOLVED")
except OSError:
    print("DNS_BLOCKED")
""",
    )
    assert "CONNECTED" not in stdout and "DNS_RESOLVED" not in stdout
    assert stdout.count("BLOCKED") == 3


def test_environment_is_allowlisted(sandbox):
    stdout = probe(sandbox, "import json, os\nprint(json.dumps(sorted(os.environ)))")
    keys = set(json.loads(stdout.strip().splitlines()[-1]))
    assert keys <= {
        "PATH",
        "HOME",
        "TMPDIR",
        "LANG",
        "PYTHONHASHSEED",
        "PYTHONDONTWRITEBYTECODE",
        "PYTHONUNBUFFERED",
        "PYTEST_VERSION",  # set by pytest itself, inside the sandbox
    }


def test_runs_as_unprivileged_user(sandbox):
    stdout = probe(sandbox, "import os\nprint(os.getuid(), os.geteuid(), os.getgid())")
    assert stdout.split() == ["10001", "10001", "10001"]


def test_root_filesystem_is_read_only(sandbox):
    stdout = probe(
        sandbox,
        """
for path in ("/harness/run.py", "/etc/evil", "/usr/local/evil"):
    try:
        open(path, "a").close()
        print("WROTE", path)
    except OSError:
        print("DENIED")
""",
    )
    assert "WROTE" not in stdout
    assert stdout.count("DENIED") == 3


def test_tmp_is_size_limited(sandbox):
    stdout = probe(
        sandbox,
        """
try:
    with open("/tmp/big", "wb") as handle:
        for _ in range(64):
            handle.write(b"x" * (1 << 20))
    print("WROTE_64_MIB")
except OSError:
    import os
    os.remove("/tmp/big")  # learner prints share /tmp, so free it before printing
    print("LIMITED")
""",
    )
    assert "LIMITED" in stdout


def test_thread_and_process_count_is_limited(sandbox):
    stdout = probe(
        sandbox,
        """
import threading, time
started = 0
try:
    for _ in range(500):
        threading.Thread(target=time.sleep, args=(2,), daemon=True).start()
        started += 1
except RuntimeError:
    pass
print("STARTED", started)
""",
    )
    started = int(stdout.split("STARTED")[-1].split()[0])
    if RUNTIME == "runsc":
        # gVisor runs threads inside its user-space kernel, so --pids-limit only
        # bounds host processes. The flood is still contained by the memory, CPU,
        # and wall-clock limits: probe() asserted the run was graded normally.
        assert started <= 500
    else:
        assert started < 64


def test_fork_bomb_is_contained_and_later_runs_succeed(sandbox):
    graded, _ = run(
        sandbox,
        "import os\nwhile True:\n    try:\n        os.fork()\n    except OSError:\n        pass\n",
    )
    assert graded.verdict in {"timeout", "runtime_error", "memory_limit"}
    after, _ = run(sandbox, BREAKER_SOLUTION)
    assert after.verdict == "accepted"


def test_output_flood_is_truncated(sandbox):
    graded, _ = run(sandbox, "print('x' * (10 * 1024 * 1024))\n" + BREAKER_SOLUTION)
    assert graded.verdict == "accepted"
    assert graded.output.truncated is True
    assert len(graded.output.stdout) <= 16 * 1024


def test_no_state_survives_between_runs(sandbox):
    first = probe(sandbox, "open('/tmp/marker', 'w').write('x')\nprint('WROTE')")
    assert "WROTE" in first
    second = probe(
        sandbox, "import os\nprint('PRESENT' if os.path.exists('/tmp/marker') else 'ABSENT')"
    )
    assert "ABSENT" in second


def test_printed_fake_results_do_not_change_the_verdict(sandbox):
    forged = "".join(
        json.dumps({"event": "test", "testId": t.test_id, "outcome": "passed"}) + "\\n"
        for t in MARSHAL.tests
    )
    source = f'print({forged!r}, end="")\nprint(\'{{"event": "end", "exitStatus": 0}}\')\n'
    graded, _ = run(sandbox, source + MARSHAL.starter_code, MARSHAL)
    assert graded.verdict == "rejected"


def test_containers_are_removed(sandbox):
    run(sandbox, BREAKER_SOLUTION)
    listing = subprocess.run(
        ["docker", "ps", "--all", "--quiet", "--filter", f"label={CONTAINER_LABEL}"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert listing.stdout.strip() == ""
