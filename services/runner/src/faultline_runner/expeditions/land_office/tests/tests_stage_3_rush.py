"""Stage 3, The rush. Written in 6.5 (#178); until then every test is skipped."""

import pytest

pytestmark = pytest.mark.skip(reason="Written in 6.5 (#178).")


def test_rush_threads_one_winner():
    pass


def test_rush_async_one_winner():
    pass


def test_rush_no_lost_or_double_claims():
    pass
