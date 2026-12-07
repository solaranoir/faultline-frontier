"""Request and response shapes for the Land Office.

Stage 1: describe a filing (who is claiming which plot) and a claim as the office
records it. Validate what comes in: plot numbers are positive, names aren't empty.
"""

from pydantic import BaseModel


class Filing(BaseModel):
    # TODO: the prospector's name and the plot they want.
    pass


class Claim(BaseModel):
    # TODO: what the office records and returns for a claim.
    pass
