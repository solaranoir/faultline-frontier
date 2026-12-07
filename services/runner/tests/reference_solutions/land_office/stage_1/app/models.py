"""Reference for stage 1 of The Land Office Rush (tests only; 6.5 writes the full one)."""

from datetime import datetime

from pydantic import BaseModel, Field


class Filing(BaseModel):
    prospector: str = Field(min_length=1)
    plot: int = Field(gt=0)


class Claim(BaseModel):
    prospector: str
    plot: int
    filed_at: datetime
