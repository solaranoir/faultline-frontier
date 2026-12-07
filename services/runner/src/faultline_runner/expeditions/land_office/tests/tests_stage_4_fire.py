"""Stage 4, After the fire: a crash between the fee and the claim, a reply lost
after commit, and recovery that is safe to run again."""

import asyncio
from collections import Counter

from app import bank, faults
from app.faults import InjectedFault
from support_frontier import FaultPlan, app_client, scenario


def attempt(file_claim, prospector, plot, key):
    """File a claim that may crash part way. Returns the status code, or "crashed"."""
    try:
        response = file_claim(prospector, plot, key=key)
    except InjectedFault:
        return "crashed"
    return "crashed" if response.status_code >= 500 else response.status_code


def must_fire(state) -> None:
    assert state.fired, (
        'The filing never reached faults.point("after_fee"). Call it after charging the '
        "fee at the bank and before recording the claim."
    )


def books(client, filings) -> tuple[Counter, Counter]:
    """What each prospector paid (net of refunds) and what their claims are worth."""
    paid: Counter = Counter()
    for charge in bank.charges():
        if not charge.refunded:
            paid[charge.prospector] += charge.amount
    owed: Counter = Counter()
    for plot in {plot for _, plot in filings}:
        response = client.get(f"/claims/{plot}")
        if response.status_code == 200:
            owed[response.json()["prospector"]] += bank.FILING_FEE
    return +paid, +owed


def assert_books_balance(client, filings, when: str) -> None:
    paid, owed = books(client, filings)
    for prospector in sorted(set(paid) | set(owed)):
        assert paid[prospector] == owed[prospector], (
            f"{when}, {prospector} has paid ${paid[prospector]} and holds claims worth "
            f"${owed[prospector]}: "
            + (
                "charged without a claim."
                if paid[prospector] > owed[prospector]
                else "holding a claim they didn't pay for."
            )
        )


def test_fire_crash_after_fee(client, file_claim):
    from app.recovery import reconcile
    from app.store import ClaimStore

    with scenario("the office fails between the fee and the claim"):
        with faults.armed("after_fee") as state:
            outcome = attempt(file_claim, "Ada Byrne", 7, key="filing-ada-7")
        must_fire(state)
        assert outcome == "crashed"
        assert bank.charges(), "The fee should be charged at the bank before after_fee."
        reconcile(ClaimStore())
        assert_books_balance(client, [("Ada Byrne", 7)], "After the crash and reconcile()")


def test_fire_timeout_after_commit(land_office):
    async def go():
        plan = FaultPlan(["timeout_after", None])
        async with app_client(land_office.app, plan) as client:
            body = {"prospector": "Ada Byrne", "plot": 7}
            headers = {"Idempotency-Key": "filing-ada-7"}
            try:
                await client.post("/claims", json=body, headers=headers)
                first = "answered"
            except Exception as error:  # the reply was lost on the way back
                first = type(error).__name__
            retry = await client.post("/claims", json=body, headers=headers)
            held = await client.get("/claims/7")
            return first, retry, held

    with scenario("the filing commits, but its reply is lost; the client retries"):
        first, retry, held = asyncio.run(go())
        assert first == "ReadTimeout"
        assert retry.status_code == 201, (
            f"The filing had succeeded, but its retry answered {retry.status_code}: "
            "the retry should find the filing by its key and answer 201 as if nothing went wrong."
        )
        assert held.json().get("prospector") == "Ada Byrne"
        paid = sum(c.amount for c in bank.charges() if not c.refunded)
        assert paid == bank.FILING_FEE, (
            f"Ada Byrne filed once and retried after a lost reply, and paid ${paid}, "
            f"not ${bank.FILING_FEE}."
        )


def test_fire_retry_after_crash(client, file_claim):
    with scenario("the office fails between the fee and the claim; the client retries"):
        with faults.armed("after_fee") as state:
            attempt(file_claim, "Ada Byrne", 7, key="filing-ada-7")
        must_fire(state)
        retry = file_claim("Ada Byrne", 7, key="filing-ada-7")
        assert retry.status_code == 201, (
            f"Retrying a filing that crashed answered {retry.status_code}; it should "
            "finish the filing and answer 201."
        )
        assert client.get("/claims/7").json().get("prospector") == "Ada Byrne"
        paid = sum(c.amount for c in bank.charges() if not c.refunded)
        assert paid == bank.FILING_FEE, (
            f"Ada Byrne paid ${paid} for one claim: the retry charged the fee again. "
            "Charge with a reference the retry repeats, such as the idempotency key."
        )


def test_fire_reconcile_is_idempotent(client, file_claim):
    from app.recovery import reconcile
    from app.store import ClaimStore

    filings = [("Ada Byrne", 7), ("Bill Dunn", 8), ("Cora Vance", 9), ("Dell Marsh", 10)]
    with scenario("three filings crash after the fee; recovery runs twice"):
        assert file_claim("Dell Marsh", 10, key="filing-dell").status_code == 201
        with faults.armed("after_fee", times=3) as state:
            for prospector, plot in filings[:3]:
                attempt(file_claim, prospector, plot, key=f"filing-{plot}")
        assert state.fired == 3, (
            f'Three filings should each have reached faults.point("after_fee"); {state.fired} did.'
        )
        store = ClaimStore()
        reconcile(store)
        assert_books_balance(client, filings, "After reconcile()")
        before = (bank.charges(), [client.get(f"/claims/{p}").json() for _, p in filings])
        again = reconcile(store)
        after = (bank.charges(), [client.get(f"/claims/{p}").json() for _, p in filings])
        assert again == 0, f"Running reconcile() a second time repaired {again} more filings."
        assert after == before, "Running reconcile() a second time changed the books or the claims."
