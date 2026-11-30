"""KlimateX Waste API. Run: uvicorn app.main:app --reload  (docs at /docs)"""
import logging
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import ROOT
from .db import init_db, SessionLocal
from .routers import scoring, pickups, classify, households, collectors, loans, lots, verify

app = FastAPI(title="KlimateX Waste API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
for r in (scoring, pickups, classify, households, collectors, loans, lots, verify):
    app.include_router(r.router)
from .ml_service import install as install_access  # noqa: E402  /v1/access/*, /ready and JSON request logs
from ml.access_model import predict as access_model  # noqa: E402
install_access(app)


log = logging.getLogger("uvicorn.error")


def seed_if_empty() -> bool:
    """Seed SYNTHETIC demo actors when the database has no households. Safe to call on every start."""
    from .models import Household
    with SessionLocal() as db:
        if db.query(Household).first() is not None:
            return False
    from data.seed_db import main as seed_actors
    seed_actors()
    pilot = ROOT / "data" / "pilot_synthetic.csv"
    if not pilot.exists():
        from data.simulate import build
        build().to_csv(pilot, index=False)
    return True


@app.on_event("startup")
def _startup():
    access_model.load()  # once, at startup, not on the first request
    init_db()
    if os.getenv("SEED_ON_STARTUP", "1") != "0":
        try:
            if seed_if_empty():
                log.info("Empty database: seeded synthetic demo actors")
        except Exception:  # a seeding problem must not stop the API from starting
            log.exception("Demo seeding failed")


@app.get("/health")
def health():
    from .models import Household
    with SessionLocal() as db:
        n = db.query(Household).count()
    return {"ok": True, "households": n, "synthetic": True}
