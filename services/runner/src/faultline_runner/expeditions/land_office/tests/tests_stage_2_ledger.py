"""Stage 2, Keep the ledger. Written in 6.5 (#178); until then every test is skipped."""

import pytest

pytestmark = pytest.mark.skip(reason="Written in 6.5 (#178).")


def test_ledger_keeps_claims():
    pass


def test_ledger_one_owner_per_plot():
    pass


def test_ledger_retry_is_idempotent():
    pass


def test_ledger_key_reused_for_another_plot():
    pass
