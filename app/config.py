import json
import os
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _database_url() -> str:
    url = os.getenv("DATABASE_URL") or f"sqlite:///{ROOT / 'kxw.db'}"
    # Railway's Postgres plugin gives postgres:// or postgresql://; we ship the psycopg 3 driver.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def _public_base_url() -> str:
    if os.getenv("PUBLIC_BASE_URL"):
        return os.environ["PUBLIC_BASE_URL"].rstrip("/")
    domain = os.getenv("RAILWAY_PUBLIC_DOMAIN")  # set by Railway once a public domain exists
    return f"https://{domain}" if domain else "http://localhost:8000"


class Settings:
    database_url = _database_url()
    params_version = os.getenv("PARAMS_VERSION", "v1")
    prices_version = os.getenv("PRICES_VERSION", "v1")
    access_mode = os.getenv("ACCESS_MODE", "mock")
    access_base_url = os.getenv("ACCESS_BASE_URL", "")
    access_api_key = os.getenv("ACCESS_API_KEY", "")
    access_model_path = ROOT / os.getenv("ACCESS_MODEL_PATH", "models/access_model.joblib")
    sorting_threshold = float(os.getenv("SORTING_CONFIDENCE_THRESHOLD", "0.6"))
    public_base_url = _public_base_url()


settings = Settings()


@lru_cache
def prices() -> dict:
    return json.loads((ROOT / "params" / f"prices_{settings.prices_version}.json").read_text())


@lru_cache
def emission_params() -> dict:
    return json.loads((ROOT / "params" / f"emission_params_{settings.params_version}.json").read_text())
