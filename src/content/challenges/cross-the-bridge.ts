import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility (issue 343). */
export const crossTheBridgeChallenge = CodingChallengeSchema.parse({
  "id": "challenge-cross-the-bridge",
  "title": "Cross the Bridge: A Gated Column Rename",
  "description": "Rename signal_db to signal_strength_db with four application versions running across six phases: compatible deploys only, a comparing backfill, gates that refuse unsafe steps, and rollbacks only where the data allows.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Cross the Bridge: rename signal_db to signal_strength_db while old and new code both run.\n\nContract:\n\nPHASES, in order: original, expanded, reconciled, reads-cut-over, writes-cut-over, contracted.\nCOMPATIBLE[phase] is the set of application versions that may run in it, and\nAUTHORITATIVE[phase] the column that holds the truth (both are given below).\n\nV1..V4 each have save(db, id, value), update(db, id, value) and load(db, id), which\nreturns None when there is no such row.\n    V1 reads and writes signal_db only.\n    V2 writes both columns and reads signal_db.\n    V3 writes both columns and reads signal_strength_db.\n    V4 reads and writes signal_strength_db only.\n\nexpand(db) adds signal_strength_db REAL if it isn't there yet.\nbackfill(db) copies signal_db into every row where the new column differs (NULL, or\n    left behind by a V1 update) and returns how many rows changed.\nmismatches(db) lists, in id order, the ids whose two columns differ.\n\nBridge(db): ValueError unless observations has exactly (id, signal_db). Starts in\n\"original\" with live == {\"v1\"}.\n    deploy(version): ValueError for an unknown version; IncompatibleError if it isn't\n        in COMPATIBLE[phase].\n    retire(version): ValueError if it isn't live; MigrationError if it is the last one.\n    app(version): the class for a live version (ValueError otherwise).\n    advance(): move to the next phase, or raise MigrationError and change nothing.\n        Refuse if any live version isn't compatible with the next phase.\n        expanded: expand. reconciled and reads-cut-over: refuse if anything\n        mismatches (advance checks; running backfill is the operator's job).\n        contracted: drop signal_db. Refuse to go past contracted.\n    rollback(): move to the previous phase, or raise MigrationError and change nothing.\n        Refuse from contracted (the column is gone) and from original, and if a live\n        version isn't compatible with the previous phase. Leaving writes-cut-over\n        copies signal_strength_db back into signal_db where they differ; leaving\n        expanded drops signal_strength_db.\nEach phase change runs in one transaction.\n\"\"\"\n\n\nimport sqlite3\n\nPHASES = (\"original\", \"expanded\", \"reconciled\", \"reads-cut-over\", \"writes-cut-over\", \"contracted\")\n\n# Which application versions may run against each phase, and which column is authoritative.\nCOMPATIBLE = {\n    \"original\": {\"v1\"},\n    \"expanded\": {\"v1\", \"v2\"},\n    \"reconciled\": {\"v2\", \"v3\"},\n    \"reads-cut-over\": {\"v2\", \"v3\"},\n    \"writes-cut-over\": {\"v3\", \"v4\"},\n    \"contracted\": {\"v4\"},\n}\nAUTHORITATIVE = {\n    \"original\": \"signal_db\",\n    \"expanded\": \"signal_db\",\n    \"reconciled\": \"signal_db\",\n    \"reads-cut-over\": \"signal_strength_db\",\n    \"writes-cut-over\": \"signal_strength_db\",\n    \"contracted\": \"signal_strength_db\",\n}\n\n\nclass MigrationError(Exception):\n    \"\"\"A phase change was refused; nothing changed.\"\"\"\n\n\nclass IncompatibleError(Exception):\n    \"\"\"This application version can't run against the current phase.\"\"\"\n\n\n\nclass V1:\n    @staticmethod\n    def save(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def update(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def load(db, obs_id):\n        raise NotImplementedError\n\n\nclass V2:\n    @staticmethod\n    def save(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def update(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def load(db, obs_id):\n        raise NotImplementedError\n\n\nclass V3:\n    @staticmethod\n    def save(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def update(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def load(db, obs_id):\n        raise NotImplementedError\n\n\nclass V4:\n    @staticmethod\n    def save(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def update(db, obs_id, value):\n        raise NotImplementedError\n\n    @staticmethod\n    def load(db, obs_id):\n        raise NotImplementedError\n\n\nVERSIONS = {\"v1\": V1, \"v2\": V2, \"v3\": V3, \"v4\": V4}\n\n\ndef expand(db):\n    raise NotImplementedError\n\n\ndef backfill(db):\n    raise NotImplementedError\n\n\ndef mismatches(db):\n    raise NotImplementedError\n\n\nclass Bridge:\n    def __init__(self, db: sqlite3.Connection) -> None:\n        raise NotImplementedError\n\n    def app(self, version):\n        raise NotImplementedError\n\n    def deploy(self, version):\n        raise NotImplementedError\n\n    def retire(self, version):\n        raise NotImplementedError\n\n    def advance(self):\n        raise NotImplementedError\n\n    def rollback(self):\n        raise NotImplementedError\n",
  "instructions": "Implement V1 to V4 (save, update, load), expand, backfill, mismatches and Bridge to the contract in the starter's docstring, using the given PHASES, COMPATIBLE and AUTHORITATIVE tables. V1 uses only signal_db, V2 writes both and reads signal_db, V3 writes both and reads signal_strength_db, V4 uses only signal_strength_db; load returns None for a missing row. backfill copies signal_db wherever the new column differs (IS NOT, not only IS NULL) and returns the count; mismatches lists differing ids. Bridge(db) starts in original with v1 live; deploy refuses versions incompatible with the phase (IncompatibleError) and unknown ones (ValueError); retire refuses a version that isn't live (ValueError) or the last one (MigrationError). advance moves one phase forward and rollback one back, refusing (MigrationError, nothing changed) when a live version isn't compatible with the target phase, when the columns disagree before reconciled or reads-cut-over, past contracted, before original, or out of contracted. Leaving writes-cut-over copies the new column back; leaving expanded drops it.",
  "expectedFunction": "Bridge",
  "hints": [
    "Check every gate before you start a transaction: a failed check must not roll back anything else.",
    "backfill's WHERE clause is the whole lesson: IS NOT catches rows a legacy writer changed after the first copy.",
    "rollback from writes-cut-over has to restore signal_db, because V4 never wrote it."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "versions",
      "name": "Application versions",
      "description": "Each version reads and writes the right columns.",
      "visibility": "public",
      "testId": "cb_versions",
      "points": 10
    },
    {
      "id": "backfill",
      "name": "Backfill and mismatches",
      "description": "The backfill catches rows a legacy writer changed and is repeatable.",
      "visibility": "public",
      "testId": "cb_backfill",
      "points": 15
    },
    {
      "id": "legacy",
      "name": "The legacy-update defect",
      "description": "Reconciliation waits for v1 to retire and for the columns to agree.",
      "visibility": "public",
      "testId": "cb_legacy_update_defect",
      "points": 15
    },
    {
      "id": "matrix",
      "name": "Compatibility matrix",
      "description": "Every phase accepts exactly its compatible versions.",
      "visibility": "public",
      "testId": "cb_matrix",
      "points": 15
    },
    {
      "id": "full",
      "name": "The full migration",
      "description": "Six phases with writes along the way end with the right values and one column.",
      "visibility": "hidden",
      "testId": "cb_full_migration",
      "points": 15
    },
    {
      "id": "gates",
      "name": "Gates",
      "description": "Unsafe advances and retirements are refused and change nothing.",
      "visibility": "hidden",
      "testId": "cb_gates",
      "points": 10
    },
    {
      "id": "rollback",
      "name": "Rollback",
      "description": "Rollbacks copy data back where needed and are refused out of contracted.",
      "visibility": "hidden",
      "testId": "cb_rollback",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Validation",
      "description": "Only the original schema is accepted, and refused rollbacks keep the schema.",
      "visibility": "hidden",
      "testId": "cb_validation",
      "points": 10
    }
  ],
  "tags": [
    "migrations",
    "expand-contract",
    "sqlite",
    "rolling-deploys",
    "distributed-systems"
  ]
});
