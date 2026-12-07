"""The sync record contract (#172): the learner log and the browser
(src/sync/records-contract.test.ts) accept and refuse the same records, from
one shared file. A record the browser writes but the log refuses would fail
its whole batch on every sync, so the two must never drift."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from faultline_log.models import Batch
from faultline_log.store import stored_body

FIXTURES = json.loads((Path(__file__).parents[1] / "contract" / "records.json").read_text())


@pytest.mark.parametrize("name", FIXTURES["accepted"])
def test_accepts(name: str) -> None:
    record = FIXTURES["accepted"][name]
    (parsed,) = Batch.model_validate_json(json.dumps({"records": [record]})).records
    # It comes back as it went in: what the changes feed returns.
    body = stored_body(parsed)
    slug = body.pop("slug", None)
    assert {"kind": parsed.kind, **({"slug": slug} if slug else {}), "body": body} == record


@pytest.mark.parametrize("name", FIXTURES["rejected"])
def test_rejects(name: str) -> None:
    with pytest.raises(ValidationError):
        Batch.model_validate_json(json.dumps({"records": [FIXTURES["rejected"][name]]}))
