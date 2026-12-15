from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"
_LOCAL_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_ENV), str(_LOCAL_ENV), ".env"),
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://docs:docs@localhost:5432/docs"
    redis_url: str = "redis://localhost:6379/0"
    chandra_base_url: str = "http://10.112.0.246:8080/v1"
    chandra_model: str = ""
    openrouter_api_key: str = ""
    openrouter_model: str = "qwen/qwen4-35b-a3b"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    files_dir: str = "data/files"
    cors_origins: str = "*"
    ocr_max_long_side: int = 1600
    # In-flight Chandra requests shared by every document and page. Match llama-server slots.
    chandra_parallel: int = 4
    admin_username: str = "admin"
    admin_password: str = ""
    session_ttl_seconds: int = 14 * 24 * 3600

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
