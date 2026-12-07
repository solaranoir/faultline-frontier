"""The Land Office Rush (ADR 0005 §6): prospectors file claims on plots through a
small FastAPI service. Four stages: the office, the ledger, the rush, the fire.

Starter and read-only files live in files/, tests in tests/ (never sent to the
browser). Reference solutions and deliberately buggy variants live with the
runner's tests (tests/reference_solutions/land_office), never here.
"""

from pathlib import Path

from .. import ExpeditionDefinition, ExpeditionFile, ExpeditionTest, Stage

FILES = Path(__file__).parent / "files"
TESTS = Path(__file__).parent / "tests"


def _file(path: str, *, editable: bool) -> ExpeditionFile:
    return ExpeditionFile(path, editable, (FILES / path).read_text(encoding="utf-8"))


def _public(test_id: str) -> ExpeditionTest:
    return ExpeditionTest(test_id, "public")


def _hidden(test_id: str) -> ExpeditionTest:
    return ExpeditionTest(test_id, "hidden")


LAND_OFFICE = ExpeditionDefinition(
    id="expedition-land-office",
    version=1,
    image="project",
    time_limit_seconds=20,
    memory_limit_mb=256,
    tests_dir=TESTS,
    support_files=("conftest.py", "support_frontier.py"),
    stages=(
        Stage(
            id="stage-1-office",
            test_module="tests_stage_1_office.py",
            files=(
                _file("app/__init__.py", editable=False),
                _file("app/models.py", editable=True),
                _file("app/main.py", editable=True),
            ),
            tests=(
                _public("office_files_a_claim"),
                _public("office_looks_up_a_claim"),
                _public("office_rejects_a_bad_filing"),
                _hidden("office_unknown_plot_is_404"),
            ),
        ),
        Stage(
            id="stage-2-ledger",
            test_module="tests_stage_2_ledger.py",
            files=(
                _file("app/db.py", editable=False),
                # db.py reports each statement to faults, so both arrive together.
                _file("app/faults.py", editable=False),
                _file("app/store.py", editable=True),
            ),
            tests=(
                _public("ledger_keeps_claims"),
                _public("ledger_one_owner_per_plot"),
                _public("ledger_retry_is_idempotent"),
                _hidden("ledger_key_reused_for_another_plot"),
            ),
        ),
        Stage(
            id="stage-3-rush",
            test_module="tests_stage_3_rush.py",
            files=(),
            tests=(
                _public("rush_threads_one_winner"),
                _public("rush_async_one_winner"),
                _hidden("rush_no_lost_or_double_claims"),
            ),
        ),
        Stage(
            id="stage-4-fire",
            test_module="tests_stage_4_fire.py",
            files=(
                # The bank keeps its own books: a charge can't share the claim's transaction.
                _file("app/bank.py", editable=False),
                _file("app/recovery.py", editable=True),
            ),
            tests=(
                _public("fire_crash_after_fee"),
                _public("fire_timeout_after_commit"),
                _public("fire_retry_after_crash"),
                _hidden("fire_reconcile_is_idempotent"),
            ),
        ),
    ),
)
