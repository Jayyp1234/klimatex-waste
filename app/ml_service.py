"""KlimateX Waste ML service: the small standalone API the PHP backend calls. No database.
Run: uvicorn app.ml_service:app --host 0.0.0.0 --port 8000   (docs at /docs)

Env: ML_API_KEY (optional; when set, predict routes need X-API-Key), CORS_ALLOW_ORIGINS (comma-separated,
default none: server-to-server calls need no CORS), ACCESS_MODEL_PATH, ACCESS_BATCH_MAX, LOG_LEVEL.
"""
import json
import logging
import os
import sys
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from ml.access_model import predict as access
from .routers import access as access_api
from .routers import scoring

log = logging.getLogger("kxw.access")


def setup_logging():
    if not log.handlers:
        h = logging.StreamHandler(sys.stdout)
        h.setFormatter(logging.Formatter("%(message)s"))
        log.addHandler(h)
        log.propagate = False
    log.setLevel(os.getenv("LOG_LEVEL", "INFO"))


async def log_requests(request: Request, call_next):
    """One JSON line per request: path, status, latency, model version. Never the body or query, so no personal fields."""
    t0, rid = time.perf_counter(), request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        response.headers["X-Request-ID"] = rid
        return response
    finally:
        log.info(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "event": "request",
                             "request_id": rid, "method": request.method, "path": request.url.path, "status": status,
                             "ms": round(1000 * (time.perf_counter() - t0), 1), "model_version": access.version()}))


def install(app: FastAPI):
    """Shared by this service and the full demo API (app.main): request logs and the versioned access routes."""
    setup_logging()
    app.middleware("http")(log_requests)
    app.include_router(access_api.router)
    app.include_router(access_api.ops)


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    ok = access.load()  # once, at startup, not on the first request
    log.info(json.dumps({"event": "startup", "model_loaded": ok, "model_version": access.version(),
                         "error": access.error()}))
    yield


app = FastAPI(
    title="KlimateX Waste ML service", version="1.0.0", lifespan=lifespan,
    description="Access models trained on real World Bank Global Findex 2025 data, plus the stateless grade and "
                "Green Credit Score endpoints. A screening signal, not a lending rule. Associations, not causes.")
origins = [o.strip() for o in os.getenv("CORS_ALLOW_ORIGINS", "").split(",") if o.strip()]
if origins:
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                       allow_headers=["Content-Type", "X-API-Key", "X-Request-ID"])
install(app)
app.include_router(scoring.router)


@app.get("/health", tags=["ops"], summary="Process is up",
         responses={200: {"content": {"application/json": {"example": {"ok": True, "service": "klimatex-waste-ml"}}}}})
def health():
    """Liveness only. Says nothing about the model; use /ready for that."""
    return {"ok": True, "service": "klimatex-waste-ml"}
