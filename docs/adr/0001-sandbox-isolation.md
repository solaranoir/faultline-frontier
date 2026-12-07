# ADR 0001: Sandbox isolation for learner code

- **Status:** Accepted
- **Date:** 2026-12-03
- **Context:** Phase 2.3, The Proving Grounds. See [`code-runner-contract.md`](../code-runner-contract.md).

## Decision

Run each submission in a **fresh Docker container** with hardened flags, under the
**gVisor (`runsc`) runtime in production**. Local development and CI also run the
same flags under the default `runc` runtime.

The supervisor (`services/runner/src/faultline_runner/sandbox_docker.py`) is the only
code that starts processes, and the only program it starts is the Docker CLI.

## Options considered

| Option | Isolation | Ergonomics | Verdict |
|---|---|---|---|
| Subprocess with `setrlimit` | Shares the host kernel, filesystem and network | Trivial | **Rejected.** Fails the security gate. |
| Docker + runc, hardened | Namespaces, cgroups, seccomp, but shares the host kernel | Works everywhere Docker does, including Docker Desktop | **Dev and CI.** Not enough alone for untrusted code in production. |
| **Docker + gVisor (`runsc`)** | User-space kernel intercepts syscalls; a kernel bug in the guest rarely reaches the host | Same CLI and flags; one runtime switch | **Production.** |
| Firecracker microVMs | Hardware virtualization, strongest boundary | Needs KVM, separate orchestration, more ops | Revisit if gVisor startup or compatibility becomes a problem |
| nsjail | Strong, flexible | Bespoke config, less familiar tooling | Not chosen; gVisor offers more with the same Docker workflow |

## How a run works

1. The API hands `SandboxRequest(challenge, source)` to the supervisor.
2. The supervisor runs `docker run --interactive` with the flags below and writes
   `{"solution", "tests", "testsFilename"}` as JSON to the container's **stdin**.
   Learner source never touches the host filesystem or `argv`.
3. Inside, the harness clears the environment to an allowlist. It saves the original
   stdout as the **results channel**, redirects file descriptors 1 and 2 to files in
   `/tmp`, and only then runs the learner's code under pytest.
4. The harness streams JSON Lines results as each test finishes, then reports the
   learner's captured output as an `output` event (up to 16 KiB each).
5. The supervisor reads the results channel up to 1 MiB (a flood kills the run),
   enforces the wall-clock deadline, checks the container's OOM flag, and always runs
   `docker rm --force`.

**No host mounts.** Inputs arrive on stdin and results leave on stdout, so the design
works the same with Docker Desktop, a remote daemon, and gVisor, and learner code
cannot fill the host's disk.

## Flags

| Flag | Purpose |
|---|---|
| `--network none` | No network (contract section 4) |
| `--read-only`, `--tmpfs /tmp:rw,nosuid,nodev,size=16m` | Read-only root; 16 MiB scratch space that holds learner files and output |
| `--user 10001:10001`, `--cap-drop ALL`, `--security-opt no-new-privileges` | Unprivileged, no capabilities, no setuid escalation |
| Docker's default seccomp profile | Syscall filtering (not disabled) |
| `--memory N --memory-swap N` | Challenge memory limit, no swap |
| `--cpus 1`, `--ulimit cpu=T+1:T+2` | CPU share and CPU-seconds limit (soft limit sends SIGXCPU and maps to `timeout`) |
| `--pids-limit 64` | Fork bombs and thread floods contained |
| `--ulimit nofile=256`, `fsize=16MiB`, `core=0` | File descriptor, file size, and core dump limits |
| `--log-driver none` | Docker stores no copy of learner output |
| `--label faultline.sandbox=1` | Stale containers removed on API startup |
| `--runtime runsc` (production) | gVisor |

The wall-clock deadline is the challenge time limit plus a startup grace period
(default 2 s); the supervisor then sends `docker kill`.

## Exit classification

| Observation | Exit reason, then verdict |
|---|---|
| Deadline reached, or exit 152 (SIGXCPU) | `timeout` |
| Results channel exceeded 1 MiB | `exited` (partial results → usually `runtime_error`) |
| OOMKilled, or exit 137 we did not cause | `oom` → `memory_limit` |
| Docker exit 125–127, or the CLI is missing | `failed_to_start` → `internal_error` |
| Anything else | `exited`; grading decides from the results |

## Consequences

- **Verified, not assumed.** `services/runner/tests/test_sandbox_isolation.py` checks:
  no network or DNS, the environment allowlist, the non-root UID, the read-only root,
  the size-limited `/tmp`, thread and process limits, fork-bomb containment, output
  truncation, no state between runs, forged printed results ignored, and containers
  removed. CI runs it under both `runc` and `runsc`.
- **Thread limit under gVisor:** gVisor runs learner threads inside its user-space
  kernel, so `--pids-limit` caps host processes but not threads inside the sandbox
  (CI measured 500 threads under runsc vs fewer than 64 under runc). Fork bombs are
  still contained, and thread floods remain bounded by the memory, CPU, and
  wall-clock limits. The isolation suite asserts each runtime's actual behavior.
- **Accepted risk, unchanged:** learner code shares the harness process and can tamper
  with its own grading. It cannot affect the platform or other learners.
- **Output on kill:** learner output is reported at the end of a run, so a timeout or
  OOM kill loses it. Tests that finished before the kill are still reported.
- **Latency:** about 0.4–1 s per submission with runc on a laptop. gVisor adds
  startup cost; measure before launch, and consider pre-warmed containers if needed.
- **Operations:** whatever starts sandboxes needs Docker access, which is
  root-equivalent. In a container deployment that is the sandbox broker only (below);
  its host or VM must hold no other secrets.
- **Supply chain:** the image is pinned by digest and contains only Python, pytest
  (pinned to `uv.lock`), and the harness.

## Deployment: the sandbox broker

- **Amended:** 2026-12-06 (#141, containerized deployment). Decided on #141.

When the API runs in a container it can no longer start sandboxes itself, and giving
it the Docker socket would hand a root-equivalent capability to the process that
parses untrusted HTTP. So the supervisor moves into its own service.

- **Sandbox broker** (`faultline_runner/broker.py`, `faultline-sandbox-broker`): the
  only container with the Docker socket. It accepts exactly `{challengeId, source}`
  on `POST /v1/runs`, looks the challenge up in **its own** definitions, and runs the
  unchanged `DockerSandbox` command above. Image, flags, runtime, limits and tests
  come from the broker's configuration, never from the request; unknown fields,
  unknown challenges and oversized source are refused before any container starts.
  No OpenAPI or docs routes.
- **API** (`RUNNER_SANDBOX=broker`, `sandbox_broker.py`): no Docker CLI, no socket.
  It forwards runs and treats the broker's answer as untrusted: anything malformed,
  oversized (over 4 MiB) or unreachable becomes `failed_to_start` →
  `internal_error`, exactly as a Docker failure did before.
- **Network:** the broker sits on an `internal` network with no route out and no
  published port; only the API joins it. An optional shared token
  (`FAULTLINE_BROKER_TOKEN`) is checked in constant time. Sandbox containers are
  siblings on the host's Docker and keep `--network none`.
- **Hardening:** all services run read-only, with every capability dropped,
  `no-new-privileges` and non-root users (the broker gets only the socket's group).

| Option | Why not |
|---|---|
| Socket proxy that allows only container endpoints | It cannot check the *flags* a container is created with, so a compromised API could still start a privileged container: host root. |
| Rootless Docker sidecar | The sidecar itself needs relaxed security settings, and running gVisor inside it is awkward. |
| Socket mounted in the API | The API parses untrusted input; one bug would be host root. |

**Consequences.** A compromised API can make the broker run learner-style code
against known challenges, which it could already do through its public endpoint, and
nothing else. A compromised broker is still root-equivalent on its host, so the host
holds nothing else of value. Verified by `tests/test_broker.py` and by the CI job
"Full stack in containers" (runc and runsc), which grades the `stale-marshal`
reference solution through the whole stack and checks the API has no Docker access
and the broker is unpublished.
