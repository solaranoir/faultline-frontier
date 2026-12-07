"""Reference for stage 1 of The Land Office Rush (tests only; 6.5 writes the full one)."""

from datetime import UTC, datetime

from fastapi import FastAPI, HTTPException

from .models import Claim, Filing

app = FastAPI(title="The Land Office")
claims: dict[int, Claim] = {}


@app.post("/claims", status_code=201)
def file_claim(filing: Filing) -> Claim:
    claim = Claim(prospector=filing.prospector, plot=filing.plot, filed_at=datetime.now(UTC))
    claims[filing.plot] = claim
    return claim


@app.get("/claims/{plot}")
def get_claim(plot: int) -> Claim:
    if plot not in claims:
        raise HTTPException(status_code=404, detail=f"Plot {plot} is unclaimed.")
    return claims[plot]
