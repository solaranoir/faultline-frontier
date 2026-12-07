"""Reference for The Land Office Rush, stages 2 to 4 (tests only; never sent to a browser)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException

from .models import Claim, Filing
from .store import ClaimStore, KeyReused, PlotTaken, StoredClaim

store = ClaimStore()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    store.create_schema()
    yield


app = FastAPI(title="The Land Office", lifespan=lifespan)


def _claim(stored: StoredClaim) -> Claim:
    return Claim(prospector=stored.prospector, plot=stored.plot, filed_at=stored.filed_at)


@app.post("/claims", status_code=201)
def file_claim(filing: Filing, idempotency_key: str = Header(min_length=1)) -> Claim:
    try:
        return _claim(store.file_claim(filing.prospector, filing.plot, idempotency_key))
    except PlotTaken:
        raise HTTPException(409, f"Plot {filing.plot} is already claimed.") from None
    except KeyReused:
        raise HTTPException(409, "That Idempotency-Key belongs to a different filing.") from None


@app.get("/claims/{plot}")
def get_claim(plot: int) -> Claim:
    stored = store.get_claim(plot)
    if stored is None:
        raise HTTPException(404, f"Plot {plot} is unclaimed.")
    return _claim(stored)
