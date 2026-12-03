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


def api_modules() -> list[Path]:
    return [
        path
        for path in PACKAGE.rglob("*.py")
        if not SANDBOX_SIDE.intersection(path.relative_to(PACKAGE).parts)
    ]


def test_api_modules_exist():
    assert {p.name for p in api_modules()} >= {"main.py", "grading.py", "jobs.py"}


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
