import json

from faultline_runner.challenges import get_challenge
from faultline_runner.grading import clean_text, grade, sanitize_message
from faultline_runner.limits import MAX_OUTPUT_CHARS
from faultline_runner.sandbox import SandboxResult

CHALLENGE = get_challenge("challenge-stale-marshal")
assert CHALLENGE is not None
IDS = [t.test_id for t in CHALLENGE.tests]


def results(*events: dict) -> bytes:
    return "".join(json.dumps(e) + "\n" for e in events).encode()


def event_for(test_id: str, outcome: str = "passed", message: str | None = None) -> dict:
    return {
        "event": "test",
        "testId": test_id,
        "outcome": outcome,
        "durationMs": 1,
        "message": message,
    }


def exited(*events: dict, stdout: bytes = b"") -> SandboxResult:
    return SandboxResult("exited", 0, results(*events), stdout, b"")


START = {"event": "start"}
END = {"event": "end", "exitStatus": 0}


def test_all_passing_is_accepted():
    graded = grade(CHALLENGE, exited(START, *(event_for(i) for i in IDS), END))
    assert graded.verdict == "accepted"
    assert graded.score == 100
    assert graded.points_earned == CHALLENGE.points_possible


def test_missing_tests_fail_and_unknown_tests_are_ignored():
    graded = grade(
        CHALLENGE,
        exited(START, event_for(IDS[0]), event_for("injected_bonus_test"), END),
    )
    assert graded.verdict == "rejected"
    assert [t.test_id for t in graded.tests] == IDS
    assert graded.points_earned == 10


def test_first_report_for_a_test_wins():
    graded = grade(
        CHALLENGE,
        exited(START, event_for(IDS[0], "failed", "x"), event_for(IDS[0], "passed"), END),
    )
    assert graded.tests[0].outcome == "failed"


def test_a_failing_parametrized_case_fails_the_test():
    # Parametrized cases share one test ID; the worst outcome counts.
    graded = grade(
        CHALLENGE,
        exited(
            START,
            event_for(IDS[0], "passed"),
            event_for(IDS[0], "failed", "case 2 failed"),
            event_for(IDS[0], "passed"),
            *(event_for(i) for i in IDS[1:]),
            END,
        ),
    )
    assert graded.tests[0].outcome == "failed"
    assert graded.verdict == "rejected"


def test_a_teardown_error_after_a_pass_is_an_error():
    graded = grade(
        CHALLENGE,
        exited(START, event_for(IDS[0]), event_for(IDS[0], "error", "teardown"), END),
    )
    assert graded.tests[0].outcome == "error"


def test_durations_of_repeated_reports_are_summed():
    graded = grade(CHALLENGE, exited(START, event_for(IDS[0]), event_for(IDS[0]), END))
    assert graded.tests[0].duration_ms == 2


def test_hidden_failures_drop_their_message():
    hidden = next(t.test_id for t in CHALLENGE.tests if t.visibility == "hidden")
    graded = grade(CHALLENGE, exited(START, event_for(hidden, "failed", "expected token 8"), END))
    result = next(t for t in graded.tests if t.test_id == hidden)
    assert not hasattr(result, "message")


def test_syntax_error():
    graded = grade(
        CHALLENGE,
        exited(START, {"event": "syntax_error", "message": "SyntaxError: bad", "line": 2}),
    )
    assert graded.verdict == "syntax_error"
    assert graded.tests == []
    assert graded.message == "SyntaxError: bad"


def test_collection_error_is_a_runtime_error():
    graded = grade(
        CHALLENGE, exited(START, {"event": "collection_error", "message": "ImportError"}, END)
    )
    assert graded.verdict == "runtime_error"
    assert graded.message == "ImportError"


def test_missing_end_is_a_runtime_error_with_partial_results():
    graded = grade(CHALLENGE, exited(START, event_for(IDS[0])))
    assert graded.verdict == "runtime_error"
    assert [t.test_id for t in graded.tests] == [IDS[0]]


def test_timeout_reports_finished_tests_only():
    result = SandboxResult("timeout", None, results(START, event_for(IDS[0])), b"", b"")
    graded = grade(CHALLENGE, result)
    assert graded.verdict == "timeout"
    assert len(graded.tests) == 1
    assert "5s" in (graded.message or "")


def test_oom_is_memory_limit():
    graded = grade(CHALLENGE, SandboxResult("oom", None, results(START), b"", b""))
    assert graded.verdict == "memory_limit"


def test_harness_never_started_is_internal_error():
    assert grade(CHALLENGE, exited()).verdict == "internal_error"
    assert (
        grade(CHALLENGE, SandboxResult("failed_to_start", None, None, b"", b"")).verdict
        == "internal_error"
    )


def test_results_printed_to_stdout_are_ignored():
    forged = results(START, *(event_for(i) for i in IDS), END)
    graded = grade(CHALLENGE, SandboxResult("exited", 0, results(START), forged, b""))
    assert graded.verdict == "runtime_error"
    assert graded.points_earned == 0


def test_malformed_result_lines_are_skipped():
    raw = results(START) + b"{not json\n[1,2]\n" + results(*(event_for(i) for i in IDS), END)
    assert grade(CHALLENGE, SandboxResult("exited", 0, raw, b"", b"")).verdict == "accepted"


def test_unknown_outcomes_become_errors():
    graded = grade(CHALLENGE, exited(START, event_for(IDS[0], "totally-passed"), END))
    assert graded.tests[0].outcome == "error"
    assert graded.tests[0].points_earned == 0


def test_output_is_cleaned_and_truncated():
    noisy = b"\x1b[31mred\x1b[0m\x07 ok\n" + b"x" * (MAX_OUTPUT_CHARS * 2)
    graded = grade(CHALLENGE, exited(START, END, stdout=noisy))
    assert graded.output.stdout.startswith("red ok\n")
    assert len(graded.output.stdout) == MAX_OUTPUT_CHARS
    assert graded.output.truncated is True


def test_clean_text_keeps_newlines_and_tabs():
    assert clean_text("a\tb\nc")[0] == "a\tb\nc"


def test_sanitize_hides_sandbox_paths_and_harness_frames():
    traceback = "\n".join(
        [
            'File "/harness/run.py", line 90, in run',
            "    exit_status = pytest.main(",
            'File "/work/solution.py", line 12, in write',
            "    return self._records[key]",
            "KeyError: 'record'",
        ]
    )
    cleaned = sanitize_message(traceback)
    assert "/harness/" not in cleaned
    assert "/work/" not in cleaned
    assert 'File "solution.py", line 12, in write' in cleaned
    assert "KeyError: 'record'" in cleaned


def test_output_event_replaces_raw_streams():
    graded = grade(
        CHALLENGE,
        exited(
            START,
            {"event": "output", "stdout": "learner\x1b[0m", "stderr": "", "truncated": True},
            END,
            stdout=b"ignored",
        ),
    )
    assert graded.output.stdout == "learner"
    assert graded.output.truncated is True


def test_malformed_output_event_is_treated_as_empty():
    graded = grade(CHALLENGE, exited(START, {"event": "output", "stdout": 42}, END))
    assert graded.output.stdout == ""
