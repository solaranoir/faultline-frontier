"""Server-side Frontier Expedition definitions (ADR 0005).

The runner is authoritative for an expedition's stages, files, tests and limits.
`python -m faultline_runner.contract` exports them (without test code) to
contract/expeditions.json and src/content/expeditions/generated/, where the
frontend's display content is checked against them.
"""

import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

EXPEDITIONS_DIR = Path(__file__).parent

# ADR 0005 §7. Keep in sync with src/schemas/expedition.ts.
MAX_EDITABLE_FILES = 12
MAX_FILE_BYTES = 64 * 1024
MAX_WORKSPACE_BYTES = 200 * 1024

# Lower-case, relative, no dot segments: "app/store.py". Never "..", "/x" or "a//b".
SAFE_PATH = re.compile(r"^[a-z_][a-z0-9_]*(/[a-z_][a-z0-9_]*)*\.(py|sql|md)$")
SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
SAFE_TEST_ID = re.compile(r"^[a-z][a-z0-9_]{0,99}$")

Image = Literal["python", "project"]


@dataclass(frozen=True)
class ExpeditionFile:
    path: str
    editable: bool
    content: str


@dataclass(frozen=True)
class ExpeditionTest:
    test_id: str
    visibility: Literal["public", "hidden"]


@dataclass(frozen=True)
class Stage:
    id: str
    files: tuple[ExpeditionFile, ...]
    tests: tuple[ExpeditionTest, ...]


@dataclass(frozen=True)
class ExpeditionDefinition:
    id: str
    version: int
    image: Image
    time_limit_seconds: int
    memory_limit_mb: int
    stages: tuple[Stage, ...]

    def stage_index(self, stage_id: str) -> int | None:
        for index, stage in enumerate(self.stages):
            if stage.id == stage_id:
                return index
        return None

    def files_through(self, stage_id: str) -> dict[str, ExpeditionFile]:
        """Every file in the workspace at a stage: those introduced by it and by earlier stages."""
        index = self.stage_index(stage_id)
        if index is None:
            raise KeyError(stage_id)
        return {f.path: f for stage in self.stages[: index + 1] for f in stage.files}

    def editable_paths(self, stage_id: str) -> frozenset[str]:
        return frozenset(p for p, f in self.files_through(stage_id).items() if f.editable)

    def tests_through(self, stage_id: str) -> tuple[tuple[str, ExpeditionTest], ...]:
        """(stage id, test) for stages 1 to N: verifying a stage runs all of them (ADR 0005 §6)."""
        index = self.stage_index(stage_id)
        if index is None:
            raise KeyError(stage_id)
        return tuple((stage.id, t) for stage in self.stages[: index + 1] for t in stage.tests)

    def manifest(self) -> dict:
        """What the browser may know: no test code. Its fingerprint versions drafts and results."""
        body = {
            "version": self.version,
            "image": self.image,
            "timeLimitSeconds": self.time_limit_seconds,
            "memoryLimitMb": self.memory_limit_mb,
            "stages": [
                {
                    "id": stage.id,
                    "files": [
                        {"path": f.path, "editable": f.editable, "content": f.content}
                        for f in stage.files
                    ],
                    "tests": [
                        {"testId": t.test_id, "visibility": t.visibility} for t in stage.tests
                    ],
                }
                for stage in self.stages
            ],
        }
        canonical = json.dumps(body, sort_keys=True, separators=(",", ":")).encode()
        return {**body, "fingerprint": hashlib.sha256(canonical).hexdigest()}


def validate(expedition: ExpeditionDefinition) -> list[str]:
    """Every problem with a definition; empty if sound. Mirrored in src/schemas/expedition.ts."""
    problems: list[str] = []
    if not SAFE_ID.match(expedition.id):
        problems.append(f"expedition id {expedition.id!r} is not a safe id")
    if expedition.version < 1:
        problems.append("version must be at least 1")
    if not expedition.stages:
        problems.append("an expedition needs at least one stage")

    stage_ids: set[str] = set()
    test_ids: set[str] = set()
    paths: set[str] = set()
    editable = 0
    total = 0
    for stage in expedition.stages:
        if not SAFE_ID.match(stage.id):
            problems.append(f"stage id {stage.id!r} is not a safe id")
        if stage.id in stage_ids:
            problems.append(f"stage {stage.id} appears twice")
        stage_ids.add(stage.id)

        for f in stage.files:
            if not SAFE_PATH.match(f.path):
                problems.append(f"{stage.id}: path {f.path!r} is not a safe relative path")
            if f.path in paths:
                problems.append(f"{stage.id}: {f.path} was already introduced")
            paths.add(f.path)
            size = len(f.content.encode("utf-8"))
            if size > MAX_FILE_BYTES:
                problems.append(f"{stage.id}: {f.path} is over {MAX_FILE_BYTES} bytes")
            total += size
            editable += f.editable

        if not stage.tests:
            problems.append(f"{stage.id} has no tests")
        elif not any(t.visibility == "public" for t in stage.tests):
            problems.append(f"{stage.id} has no public test")
        for t in stage.tests:
            if not SAFE_TEST_ID.match(t.test_id):
                problems.append(f"{stage.id}: test id {t.test_id!r} is not a safe id")
            if t.test_id in test_ids:
                problems.append(f"test {t.test_id} appears twice")
            test_ids.add(t.test_id)

    if editable > MAX_EDITABLE_FILES:
        problems.append(f"{editable} editable files; at most {MAX_EDITABLE_FILES}")
    if total > MAX_WORKSPACE_BYTES:
        problems.append(f"the workspace starts at {total} bytes; at most {MAX_WORKSPACE_BYTES}")
    return problems


def _load() -> dict[str, ExpeditionDefinition]:
    from .land_office import LAND_OFFICE

    found = {}
    for expedition in (LAND_OFFICE,):
        problems = validate(expedition)
        if problems:
            raise ValueError(f"invalid expedition {expedition.id}: " + "; ".join(problems))
        found[expedition.id] = expedition
    return found


EXPEDITIONS: dict[str, ExpeditionDefinition] = _load()


def get_expedition(expedition_id: str) -> ExpeditionDefinition | None:
    return EXPEDITIONS.get(expedition_id)
