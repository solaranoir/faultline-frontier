"""Server-side challenge definitions: the authoritative tests, points, and limits.

The frontend's copy of each challenge (src/content/challenges) is display-only.
contract/challenges.json is generated from here and checked against the frontend.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Literal

CHALLENGES_DIR = Path(__file__).parent


@dataclass(frozen=True)
class ChallengeTest:
    test_id: str
    visibility: Literal["public", "hidden"]
    points: int


@dataclass(frozen=True)
class ChallengeDefinition:
    id: str
    python_version: str
    time_limit_seconds: int
    memory_limit_mb: int
    tests: tuple[ChallengeTest, ...]
    test_module: Path
    starter_code: str

    @property
    def points_possible(self) -> int:
        return sum(test.points for test in self.tests)


def _module(name: str) -> Path:
    return CHALLENGES_DIR / f"tests_{name}.py"


def _starter(name: str) -> str:
    return (CHALLENGES_DIR / f"starter_{name}.py").read_text(encoding="utf-8")


CHALLENGES: dict[str, ChallengeDefinition] = {
    challenge.id: challenge
    for challenge in (
        ChallengeDefinition(
            id="challenge-circuit-breaker",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("circuit_breaker_threshold", "public", 10),
                ChallengeTest("circuit_breaker_stays_closed", "public", 10),
                ChallengeTest("circuit_breaker_success_resets", "public", 10),
                ChallengeTest("circuit_breaker_custom_threshold", "hidden", 10),
            ),
            test_module=_module("circuit_breaker"),
            starter_code=_starter("circuit_breaker"),
        ),
        ChallengeDefinition(
            id="challenge-stale-marshal",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("fenced_store_initial_write", "public", 10),
                ChallengeTest("fenced_store_reject_stale", "public", 20),
                ChallengeTest("fenced_store_equal_token", "public", 10),
                ChallengeTest("fenced_store_independent_keys", "public", 10),
                ChallengeTest("fenced_store_concurrent_writes", "hidden", 30),
                ChallengeTest("fenced_store_missing_key", "public", 10),
            ),
            test_module=_module("stale_marshal"),
            starter_code=_starter("stale_marshal"),
        ),
    )
}


def get_challenge(challenge_id: str) -> ChallengeDefinition | None:
    return CHALLENGES.get(challenge_id)
