from faultline_runner.contract import CONTRACT_DIR, build_fixtures, render


def test_committed_contract_fixtures_are_current():
    for name, data in build_fixtures().items():
        committed = (CONTRACT_DIR / name).read_text(encoding="utf-8")
        assert committed == render(data), (
            f"contract/{name} is stale; run: uv run python -m faultline_runner.contract"
        )
