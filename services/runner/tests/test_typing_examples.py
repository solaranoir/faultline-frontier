"""The ParamSpec and TypedDict lessons' static examples, checked by mypy (issue 337).

Each line the lessons call invalid carries a '# mypy error: [code]' marker. mypy
--strict must report exactly those errors, and no others, so the lessons'
claims about what a type checker catches stay true as mypy changes. Runtime
behavior is tested separately: these files are only type-checked, never run.
"""

import re
from pathlib import Path

import pytest

api = pytest.importorskip("mypy.api", reason="mypy is a dev dependency (uv sync)")

EXAMPLES = Path(__file__).parent / "typing_examples"
MARKER = re.compile(r"#\s*mypy error: \[([a-z-]+)\]")
REPORTED = re.compile(r"^(?P<file>[^:]+):(?P<line>\d+): error: .*\[(?P<code>[a-z-]+)\]$")


def expected_errors(files):
    found = set()
    for path in files:
        for number, line in enumerate(path.read_text().splitlines(), 1):
            for code in MARKER.findall(line):
                found.add((path.name, number, code))
    return found


def test_mypy_reports_exactly_the_marked_errors(tmp_path):
    files = sorted(EXAMPLES.glob("*.py"))
    assert len(files) == 3
    stdout, stderr, _ = api.run(
        [
            "--config-file",
            "",
            "--strict",
            "--python-version",
            "3.12",
            "--cache-dir",
            str(tmp_path / "cache"),
            "--no-error-summary",
            "--hide-error-context",
            "--show-error-codes",
            *map(str, files),
        ]
    )
    assert not stderr, stderr
    reported = set()
    for line in stdout.splitlines():
        match = REPORTED.match(line)
        assert match, f"unexpected mypy output: {line}"
        reported.add((Path(match["file"]).name, int(match["line"]), match["code"]))
    expected = expected_errors(files)
    assert reported - expected == set(), "errors on lines the lessons call valid"
    assert expected - reported == set(), "lines the lessons call invalid passed mypy"
    assert len(expected) == 9


def test_paramspec_lost_example_has_no_errors_by_design():
    # Callable[..., Any] hides the mistakes: the lesson's point is that mypy is silent.
    assert expected_errors([EXAMPLES / "paramspec_lost.py"]) == set()
