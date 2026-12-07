from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runner configuration, read from RUNNER_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="RUNNER_")

    # "docker" runs submissions in isolated containers (docs/adr/0001-sandbox-isolation.md).
    # "broker" sends runs to the sandbox broker, the only process with Docker access
    # in a container deployment (ADR 0001, "Deployment: the sandbox broker").
    # "fake" never executes code; it is for development and tests only.
    sandbox: Literal["docker", "broker", "fake"] = "docker"
    broker_url: str = "http://sandbox-broker:8100"
    broker_token: SecretStr | None = None
    sandbox_image: str = "faultline-runner-sandbox:py3.12"
    # Expeditions' image (ADR 0005 §5). Chosen per definition, never by a request.
    sandbox_project_image: str = "faultline-runner-sandbox-project:py3.12"
    # Set to "runsc" in production to run containers under gVisor.
    docker_runtime: str | None = None
    docker_binary: str = "docker"
    sandbox_cpus: float = 1.0

    workers: int = 2
    queue_depth: int = 100

    rate_limit_per_minute: int = 6
    max_in_flight_per_client: int = 1

    max_stored_submissions: int = 10_000

    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]
