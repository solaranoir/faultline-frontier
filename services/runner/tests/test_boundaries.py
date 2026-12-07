"""Static guard for the security gate: the API never executes learner code.

Only the harness (which runs inside the sandbox) and challenge test modules may
compile or import learner code. ruff's flake8-bandit rules back this up.
"""

import ast
from pathlib import Path

PACKAGE = Path(__file__).parents[1] / "src" / "faultline_runner"
SANDBOX_SIDE = {"harness", "challenges"}

FORBIDDEN_CALLS = {"exec", "eval", "compile", "__import__"}
FORBIDDEN_MODULES = {"subprocess", "importlib", "pickle", "marshal", "runpy", "code", "ctypes"}


# An expedition's starter files, fixtures and tests run in the project sandbox; its
# definition module (expeditions/<name>/__init__.py) is API side like any other.
EXPEDITION_SANDBOX_SIDE = {"files", "tests"}


def _sandbox_side(parts: tuple[str, ...]) -> bool:
    if SANDBOX_SIDE.intersection(parts):
        return True
    return parts[0] == "expeditions" and bool(EXPEDITION_SANDBOX_SIDE.intersection(parts[2:-1]))


def api_modules() -> list[Path]:
    return [
        path for path in PACKAGE.rglob("*.py") if not _sandbox_side(path.relative_to(PACKAGE).parts)
    ]


def test_api_modules_exist():
    assert {p.name for p in api_modules()} >= {"main.py", "grading.py", "jobs.py"}
    paths = {p.relative_to(PACKAGE).as_posix() for p in api_modules()}
    assert {"expeditions/__init__.py", "expeditions/land_office/__init__.py"} <= paths
    assert not any("/files/" in p or "/tests/" in p for p in paths)


def test_api_never_calls_exec_eval_or_compile():
    offenders = []
    for path in api_modules():
        for node in ast.walk(ast.parse(path.read_text())):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Name)
                and node.func.id in FORBIDDEN_CALLS
            ):
                offenders.append(f"{path.name}:{node.lineno} {node.func.id}()")
    assert offenders == []


PROCESS_CALLS = {
    "create_subprocess_exec",
    "create_subprocess_shell",
    "system",
    "popen",
    "execv",
    "execve",
    "execvp",
    "spawnv",
    "posix_spawn",
    "fork",
}


def _called_names(path: Path) -> list[tuple[int, str]]:
    found = []
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Call):
            func = node.func
            name = func.attr if isinstance(func, ast.Attribute) else getattr(func, "id", "")
            if name in PROCESS_CALLS:
                found.append((node.lineno, name))
    return found


def test_only_the_docker_supervisor_starts_processes():
    offenders = [
        f"{path.name}:{line} {name}"
        for path in api_modules()
        if path.name != "sandbox_docker.py"
        for line, name in _called_names(path)
    ]
    assert offenders == []


def test_docker_supervisor_never_uses_a_shell():
    names = {name for _, name in _called_names(PACKAGE / "sandbox_docker.py")}
    assert names == {"create_subprocess_exec"}


def test_api_never_imports_execution_modules():
    offenders = []
    for path in api_modules():
        for node in ast.walk(ast.parse(path.read_text())):
            names: list[str] = []
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            offenders += [
                f"{path.name}:{node.lineno} {name}"
                for name in names
                if name.split(".")[0] in FORBIDDEN_MODULES
            ]
    assert offenders == []
