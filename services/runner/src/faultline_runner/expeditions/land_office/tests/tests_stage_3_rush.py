"""Stage 3, The rush: many filings at once, exactly one winner per plot.

Every filer is made to read the ledger before any of them writes (support_frontier),
so a check-then-write race happens on every run, not just on unlucky ones.
"""

import asyncio
from collections import Counter

from support_frontier import (
    app_client,
    describe,
    everyone_reads_first,
    is_answer,
    rush,
    rush_async,
    scenario,
    stream,
)

FILERS = 20


def test_rush_threads_one_winner(db_path):
    from app.store import ClaimStore, PlotTaken

    store = ClaimStore()
    store.create_schema()
    with scenario(f"{FILERS} threads file for plot 7 at once"), everyone_reads_first(FILERS):
        results = rush(FILERS, lambda i: store.file_claim(f"Prospector {i}", 7, f"key-{i}"))
        errors = [
            r for r in results if isinstance(r, BaseException) and not isinstance(r, PlotTaken)
        ]
        assert not errors, (
            f"{len(errors)} of {FILERS} filings for plot 7 failed with an error instead of "
            f"winning or hearing the plot was taken, for example {describe(errors[0])}."
        )
        winners = [r for r in results if is_answer(r)]
        assert len(winners) == 1, (
            f"{len(winners)} filings for plot 7 all succeeded; exactly one may."
            if winners
            else "No filing for plot 7 succeeded; exactly one should."
        )
        held = store.get_claim(7)
        assert held is not None and held.prospector == winners[0].prospector, (
            f"{winners[0].prospector} won plot 7, but the ledger says {held}."
        )


def test_rush_async_one_winner(land_office):
    async def go():
        async with app_client(land_office.app) as client:
            return await rush_async(
                [
                    lambda i=i: client.post(
                        "/claims",
                        json={"prospector": f"Prospector {i}", "plot": 7},
                        headers={"Idempotency-Key": f"key-{i}"},
                    )
                    for i in range(FILERS)
                ]
            )

    with scenario(f"{FILERS} requests file for plot 7 at once"), everyone_reads_first(FILERS):
        results = asyncio.run(go())
    with scenario(f"{FILERS} requests file for plot 7 at once"):
        statuses = Counter(r.status_code if is_answer(r) else describe(r) for r in results)
        assert statuses == {201: 1, 409: FILERS - 1}, (
            f"{FILERS} requests for plot 7 got {dict(statuses)}; "
            f"exactly one 201 and {FILERS - 1} answers of 409 are right."
        )


def test_rush_no_lost_or_double_claims(land_office):
    rng = stream("rush-filings")
    # Fourteen filers contest six plots; three more filers each want a plot of their
    # own and, losing patience, send their filing twice at the same moment.
    contested = [(f"Prospector {i}", rng.randint(1, 6), f"key-{i}") for i in range(14)]
    eager = [(f"Prospector {i}", 10 + i, f"key-{i}") for i in range(14, 17)]
    sends = contested + eager + eager
    order = list(range(len(sends)))
    rng.shuffle(order)
    sends = [sends[i] for i in order]
    plots = sorted({plot for _, plot, _ in sends})

    async def go():
        async with app_client(land_office.app) as client:
            results = await rush_async(
                [
                    lambda f=f: client.post(
                        "/claims",
                        json={"prospector": f[0], "plot": f[1]},
                        headers={"Idempotency-Key": f[2]},
                    )
                    for f in sends
                ]
            )
            owners = {}
            for plot in plots:
                looked = await client.get(f"/claims/{plot}")
                found = looked.status_code == 200
                owners[plot] = looked.json().get("prospector") if found else None
            return results, owners

    # More patience than the other rushes: every send must read before any writes.
    with everyone_reads_first(len(sends), patience=1.0):
        results, owners = asyncio.run(go())
    with scenario(f"{len(sends)} filings at once: 14 contest 6 plots, 3 are sent twice"):
        errors = [describe(r) if not is_answer(r) else r.status_code for r in results]
        errors = [e for e in errors if not (isinstance(e, int) and e in (201, 409))]
        assert not errors, f"Some filings failed instead of getting 201 or 409: {errors[:3]}."
        lost = [p for p, owner in owners.items() if owner is None]
        assert not lost, f"Plots {lost} had filings, but nobody holds them: a claim was lost."
        for (prospector, plot, key), result in zip(sends, results, strict=True):
            if result.status_code == 201:
                assert owners[plot] == prospector, (
                    f"{prospector} was told plot {plot} was theirs, but {owners[plot]} holds it."
                )
            elif owners[plot] == prospector:
                raise AssertionError(
                    f"{prospector} holds plot {plot}, yet one of their sends of filing {key} "
                    "answered 409: a filing sent twice should get the same answer twice."
                )
        by_key: dict[str, set[str]] = {}
        for (_, _, key), result in zip(sends, results, strict=True):
            by_key.setdefault(key, set()).add(f"{result.status_code} {result.text}")
        twice = {key: answers for key, answers in by_key.items() if len(answers) > 1}
        assert not twice, (
            f"A filing sent twice got two different answers: {next(iter(twice.values()))}."
        )
