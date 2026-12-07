from faultline_runner.contract import (
    CONTRACT_DIR,
    WEB_EXPEDITIONS,
    build_fixtures,
    expedition_manifest,
    render,
)


def test_committed_contract_fixtures_are_current():
    for name, data in build_fixtures().items():
        committed = (CONTRACT_DIR / name).read_text(encoding="utf-8")
        assert committed == render(data), (
            f"contract/{name} is stale; run: uv run python -m faultline_runner.contract"
        )


def test_the_web_apps_expedition_manifest_is_current():
    committed = WEB_EXPEDITIONS.read_text(encoding="utf-8")
    assert committed == render(expedition_manifest()), (
        "src/content/expeditions/generated/expeditions.json is stale; "
        "run: uv run python -m faultline_runner.contract"
    )
