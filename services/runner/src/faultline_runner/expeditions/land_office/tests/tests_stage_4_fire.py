"""Stage 4, After the fire. Written in 6.5 (#178); until then every test is skipped."""

import pytest

pytestmark = pytest.mark.skip(reason="Written in 6.5 (#178).")


def test_fire_crash_after_fee():
    pass


def test_fire_timeout_after_commit():
    pass


def test_fire_retry_after_crash():
    pass


def test_fire_reconcile_is_idempotent():
    pass
