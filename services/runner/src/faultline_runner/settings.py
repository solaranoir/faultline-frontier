from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runner configuration, read from RUNNER_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="RUNNER_")

    # Only the fake sandbox exists until the isolated sandbox lands (Phase 2.3).
    # The fake sandbox never executes code.
    sandbox: Literal["fake"] = "fake"

    workers: int = 2
    queue_depth: int = 100

    rate_limit_per_minute: int = 6
    max_in_flight_per_client: int = 1

    max_stored_submissions: int = 10_000

    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]
