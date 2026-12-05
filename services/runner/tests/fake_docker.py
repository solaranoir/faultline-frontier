#!/usr/bin/env python3
"""Stand-in for the Docker CLI in supervisor unit tests. Never runs containers.

Behavior comes from FAKE_DOCKER_DIR (where calls are recorded) and
FAKE_DOCKER_MODE: ok | hang | flood | partial-then-hang | docker-error | oom.
"""

import contextlib
import json
import os
import signal
import sys
import time
from pathlib import Path

state = Path(os.environ["FAKE_DOCKER_DIR"])
mode = os.environ.get("FAKE_DOCKER_MODE", "ok")
command = sys.argv[1]

with (state / "calls.jsonl").open("a") as log:
    log.write(json.dumps(sys.argv[1:]) + "\n")

START = '{"event": "start"}\n'


def emit(text: str) -> None:
    sys.stdout.write(text)
    sys.stdout.flush()


if command == "run":
    (state / "run.pid").write_text(str(os.getpid()))
    (state / "stdin.json").write_bytes(sys.stdin.buffer.read())
    if mode == "docker-error":
        sys.stderr.write("Unable to find image\n")
        sys.exit(125)
    if mode == "oom":
        emit(START)
        sys.exit(137)
    if mode == "hang":
        time.sleep(60)
    if mode == "partial-then-hang":
        emit(
            START + '{"event": "test", "testId": "fenced_store_initial_write", '
            '"outcome": "passed", "durationMs": 1}\n'
        )
        time.sleep(60)
    if mode == "flood":
        try:
            while True:
                emit("x" * 65536)
        except BrokenPipeError:
            sys.exit(1)
    emit(
        START + '{"event": "output", "stdout": "hi", "stderr": "", "truncated": false}\n'
        '{"event": "end", "exitStatus": 0}\n'
    )
    sys.exit(0)

if command == "kill":
    pid_file = state / "run.pid"
    if pid_file.exists():
        with contextlib.suppress(ProcessLookupError):
            os.kill(int(pid_file.read_text()), signal.SIGKILL)
    sys.exit(0)

if command == "inspect":
    print("true" if mode == "oom-flag" else "false")
    sys.exit(0)

if command == "image":
    sys.exit(0 if mode != "no-image" else 1)

sys.exit(0)  # rm, ps
