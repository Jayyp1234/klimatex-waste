"""How the dashboard talks to the platform.

It calls the API at API_BASE_URL when that answers. When it does not, it runs the same FastAPI app
in this process, so every number still comes from the platform code and no page uses stand-in values.
"""
import os
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

API_BASE_URL = (os.getenv("API_BASE_URL") or os.getenv("API_URL") or "http://localhost:8000").rstrip("/")


class Platform:
    """Thin wrapper: get/post return (status_code, json_or_None). Never raises on a failed call."""

    def __init__(self):
        self.mode, self.client, self.error = "none", None, None
        try:
            c = httpx.Client(base_url=API_BASE_URL, timeout=20)
            if c.get("/health", timeout=2).status_code == 200:
                self.mode, self.client = "api", c
                return
        except Exception:
            pass
        try:
            from fastapi.testclient import TestClient
            from app.db import init_db
            from app.main import app
            init_db()
            self.mode, self.client = "local", TestClient(app)
        except Exception as e:  # the app itself could not be imported
            self.error = f"{type(e).__name__}: {e}"

    @property
    def ok(self) -> bool:
        return self.client is not None

    @property
    def label(self) -> str:
        return {"api": f"API at {API_BASE_URL}", "local": "platform code running inside the dashboard",
                "none": "platform not reachable"}[self.mode]

    def _call(self, method: str, path: str, **kw):
        if not self.ok:
            return 0, None
        try:
            r = self.client.request(method, path, **kw)
        except Exception as e:
            return 0, {"detail": f"{type(e).__name__}: {e}"}
        try:
            return r.status_code, r.json()
        except Exception:
            return r.status_code, None

    def get(self, path: str, **params):
        return self._call("GET", path, params=params or None)

    def post(self, path: str, json=None, **params):
        return self._call("POST", path, json=json, params=params or None)
