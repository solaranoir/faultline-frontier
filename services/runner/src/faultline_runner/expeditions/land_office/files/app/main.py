"""The Land Office's HTTP API.

Stage 1: file a claim (POST /claims) and look one up (GET /claims/{plot}).
Answer with honest status codes: 201 for a new claim, 404 for an unclaimed plot,
422 for a filing that doesn't make sense.
"""

from fastapi import FastAPI

app = FastAPI(title="The Land Office")

# TODO: the routes.
