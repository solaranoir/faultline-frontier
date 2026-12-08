"""Docker-backed sandbox supervisor. See docs/adr/0001-sandbox-isolation.md.

This is the only module that starts processes, and the only program it starts
is the Docker CLI. Learner source travels to the container over stdin; it is
never written to the host filesystem, placed in argv, or executed here.

Each submission gets a fresh container with:
  - no network, read-only root filesystem, size-limited tmpfs at /tmp
  - non-root user, all capabilities dropped, no-new-privileges, default seccomp
  - memory (no swap), CPU, PID, open-file, and file-size limits
  - optional gVisor runtime (runsc) for a user-space kernel
The supervisor enforces the wall-clock limit and always removes the container.
"""

import asyncio
import contextlib
import json
import logging
import uuid
from collections.abc import Callable
from dataclasses import dataclass

from .limits import MAX_RESULTS_BYTES
from .sandbox import AnyRequest, ExitReason, ProjectRequest, SandboxResult

log = logging.getLogger(__name__)

CONTAINER_LABEL = "faultline.sandbox=1"
SANDBOX_UID = "10001:10001"

# docker run exits with these when Docker itself fails, not the container.
_DOCKER_FAILURE_CODES = {125, 126, 127}
_SIGKILL_EXIT = 137
_SIGXCPU_EXIT = 152


@dataclass(frozen=True)
class RunSpec:
    """Everything a run's `docker run` depends on. Derived from the definition alone."""

    image: str
    time_limit_seconds: int
    memory_limit_mb: int
    tmpfs_mb: int


@dataclass(frozen=True)
class DockerSandboxConfig:
    # The two images a run may use (ADR 0005 §5), chosen by the definition's image
    # kind: challenges use `image`, expeditions with image="project" `project_image`.
    image: str = "faultline-runner-sandbox:py3.12"
    project_image: str = "faultline-runner-sandbox-project:py3.12"
    docker: str = "docker"
    runtime: str | None = None  # "runsc" for gVisor
    cpus: float = 1.0
    pids_limit: int = 64
    tmpfs_mb: int = 16
    project_tmpfs_mb: int = 32
    nofile: int = 256
    startup_grace_seconds: float = 2.0
    stderr_cap_bytes: int = 64 * 1024


class DockerSandbox:
    def __init__(self, config: DockerSandboxConfig | None = None) -> None:
        self.config = config or DockerSandboxConfig()

    def spec(self, request: AnyRequest) -> RunSpec:
        c = self.config
        if isinstance(request, ProjectRequest):
            e = request.expedition
            # An allowlist of two: the image kind maps to a configured image, never a name.
            images = {
                "python": (c.image, c.tmpfs_mb),
                "project": (c.project_image, c.project_tmpfs_mb),
            }
            image, tmpfs = images[e.image]
            return RunSpec(image, e.time_limit_seconds, e.memory_limit_mb, tmpfs)
        ch = request.challenge
        return RunSpec(c.image, ch.time_limit_seconds, ch.memory_limit_mb, c.tmpfs_mb)

    def build_run_args(self, name: str, request: AnyRequest) -> list[str]:
        """The full `docker run` command. Contains no learner input."""
        c = self.config
        spec = self.spec(request)
        memory = f"{spec.memory_limit_mb}m"
        # Soft limit sends SIGXCPU (exit 152, a timeout); the hard limit's SIGKILL is
        # only a backstop. Equal limits would SIGKILL first and look like an OOM kill.
        cpu_soft = spec.time_limit_seconds + 1
        cpu_hard = cpu_soft + 1
        file_bytes = spec.tmpfs_mb * 1024 * 1024

        args = [
            c.docker,
            "run",
            "--interactive",
            "--name",
            name,
            "--label",
            CONTAINER_LABEL,
            "--log-driver",
            "none",
            "--network",
            "none",
            "--read-only",
            "--tmpfs",
            f"/tmp:rw,nosuid,nodev,size={spec.tmpfs_mb}m",  # noqa: S108 (path inside the container)
            "--user",
            SANDBOX_UID,
            "--cap-drop",
            "ALL",
            "--security-opt",
            "no-new-privileges",
            "--pids-limit",
            str(c.pids_limit),
            "--memory",
            memory,
            "--memory-swap",
            memory,
            "--cpus",
            str(c.cpus),
            "--ulimit",
            f"cpu={cpu_soft}:{cpu_hard}",
            "--ulimit",
            f"nofile={c.nofile}:{c.nofile}",
            "--ulimit",
            f"fsize={file_bytes}:{file_bytes}",
            "--ulimit",
            "core=0:0",
        ]
        if c.runtime:
            args += ["--runtime", c.runtime]
        args.append(spec.image)
        return args

    async def run(self, request: AnyRequest) -> SandboxResult:
        name = f"faultline-sbx-{uuid.uuid4().hex}"
        if isinstance(request, ProjectRequest):
            document: dict[str, object] = request.payload()
        else:
            document = {
                "solution": request.source,
                "tests": request.challenge.test_module.read_text(encoding="utf-8"),
                "testsFilename": request.challenge.test_module.name,
            }
        payload = json.dumps(document).encode("utf-8")

        try:
            return await self._run(name, request, payload)
        finally:
            await self._docker("rm", "--force", name)

    async def _run(self, name: str, request: AnyRequest, payload: bytes) -> SandboxResult:
        try:
            process = await asyncio.create_subprocess_exec(
                *self.build_run_args(name, request),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except OSError:
            log.exception("could not start the docker CLI")
            return _failed()

        if process.stdin is None or process.stdout is None or process.stderr is None:
            raise RuntimeError("docker process pipes were not created")
        deadline = self.spec(request).time_limit_seconds + self.config.startup_grace_seconds

        kill_tasks: list[asyncio.Task[tuple[int | None, bytes]]] = []

        def kill_once() -> None:
            if not kill_tasks:
                kill_tasks.append(asyncio.create_task(self._docker("kill", name)))

        # Readers drain to EOF so the CLI never blocks on a full pipe; bytes past
        # the cap are discarded. Overflowing the results channel kills the run.
        results_task = asyncio.create_task(
            _read_capped(process.stdout, MAX_RESULTS_BYTES, on_overflow=kill_once)
        )
        stderr_task = asyncio.create_task(
            _read_capped(process.stderr, self.config.stderr_cap_bytes)
        )

        with contextlib.suppress(BrokenPipeError, ConnectionResetError):
            process.stdin.write(payload)
            await process.stdin.drain()
            process.stdin.close()

        timed_out = False
        try:
            async with asyncio.timeout(deadline):
                await process.wait()
        except TimeoutError:
            timed_out = True
            kill_once()
            await process.wait()

        await asyncio.gather(*kill_tasks)

        # Partial results (tests that finished before a kill) are kept.
        results, overflowed = await results_task
        docker_stderr, _ = await stderr_task

        oom_killed = await self._oom_killed(name)
        exit_code = process.returncode
        reason = _exit_reason(
            exit_code, timed_out=timed_out, overflowed=overflowed, oom_killed=oom_killed
        )

        if reason == "failed_to_start":
            log.error(
                "sandbox %s failed to start (exit %s): %s",
                name,
                exit_code,
                docker_stderr.decode("utf-8", errors="replace")[:2000],
            )

        # Learner output arrives inside the results as an "output" event.
        return SandboxResult(reason, exit_code, results or None, b"", b"")

    async def _oom_killed(self, name: str) -> bool:
        code, stdout = await self._docker("inspect", "--format", "{{.State.OOMKilled}}", name)
        return code == 0 and stdout.strip() == b"true"

    async def _docker(self, *args: str) -> tuple[int | None, bytes]:
        try:
            process = await asyncio.create_subprocess_exec(
                self.config.docker,
                *args,
                stdin=asyncio.subprocess.DEVNULL,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
            stdout, _ = await asyncio.wait_for(process.communicate(), timeout=30)
            return process.returncode, stdout
        except (OSError, TimeoutError):
            log.exception("docker %s failed", args[0])
            return None, b""

    async def remove_stale_containers(self) -> None:
        """Remove sandbox containers left behind by a previous crash."""
        code, stdout = await self._docker(
            "ps", "--all", "--quiet", "--filter", f"label={CONTAINER_LABEL}"
        )
        ids = stdout.decode().split()
        if code == 0 and ids:
            log.warning("removing %d stale sandbox containers", len(ids))
            await self._docker("rm", "--force", *ids)

    async def is_ready(self) -> bool:
        """Ready when both images exist."""
        code, _ = await self._docker(
            "image", "inspect", self.config.image, self.config.project_image
        )
        return code == 0


def _exit_reason(
    exit_code: int | None, *, timed_out: bool, overflowed: bool, oom_killed: bool
) -> ExitReason:
    if timed_out or exit_code == _SIGXCPU_EXIT:
        return "timeout"
    if overflowed:
        # We killed it for flooding the results channel; grading sees partial results.
        return "exited"
    if oom_killed or exit_code == _SIGKILL_EXIT:
        # We only send SIGKILL on timeout or overflow (handled above), so this is the
        # OOM killer. gVisor does not always report OOMKilled.
        return "oom"
    if exit_code in _DOCKER_FAILURE_CODES:
        return "failed_to_start"
    return "exited"


def _failed() -> SandboxResult:
    return SandboxResult("failed_to_start", None, None, b"", b"")


async def _read_capped(
    stream: asyncio.StreamReader,
    cap: int,
    on_overflow: Callable[[], None] | None = None,
) -> tuple[bytes, bool]:
    """Read to EOF, keeping at most `cap` bytes. Returns (data, overflowed)."""
    data = bytearray()
    overflowed = False
    while chunk := await stream.read(64 * 1024):
        room = cap - len(data)
        if len(chunk) > room:
            data.extend(chunk[: max(room, 0)])
            if not overflowed:
                overflowed = True
                if on_overflow:
                    on_overflow()
        else:
            data.extend(chunk)
    return bytes(data), overflowed
