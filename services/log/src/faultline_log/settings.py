from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration, read from LOG_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="LOG_")

    database_url: SecretStr = SecretStr("postgresql://postgres:dev@127.0.0.1:55432/postgres")
    pool_min: int = 1
    pool_max: int = 10

    # Per learner: requests a minute.
    rate_limit_per_minute: int = 120
    max_body_bytes: int = 256 * 1024
    max_records_per_batch: int = 500
    max_changes_per_page: int = 500

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:4173",
        "http://localhost:8080",
    ]
