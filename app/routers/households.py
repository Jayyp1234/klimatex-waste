from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Household, GradeSnapshot, Payout
from ..core.grade import band
from ..config import settings

router = APIRouter(prefix="/households", tags=["households"])


@router.get("/{hid}/certificate")
def certificate(hid: str, db: Session = Depends(get_db)):
    hh = db.get(Household, hid)
    if not hh:
        raise HTTPException(404)
    since = datetime.utcnow() - timedelta(days=90)
    snaps = list(db.scalars(select(GradeSnapshot).where(GradeSnapshot.household_id == hid,
                                                         GradeSnapshot.created_at >= since)))
    if not snaps:
        return {"household": hid, "grade": None, "message": "No verified pickups in the last 90 days"}
    b, a, best = (sum(s.e_baseline for s in snaps), sum(s.e_actual for s in snaps), sum(s.e_best for s in snaps))
    score = 100.0 if b - best <= 0 else max(0.0, min(100.0, 100 * (b - a) / (b - best)))
    paid = sum(p.amount_kobo for p in db.scalars(select(Payout).where(Payout.recipient == hid)))
    return {"household": hid, "grade_90d": band(round(score)), "score_90d": round(score, 1), "potential_grade": "A",
            "co2e_avoided_kg": round(b - a, 1), "paid_naira_total": paid / 100,
            "footprint_kgco2e_per_person": round(a / max(hh.people_count, 1), 1),
            "params_version": settings.params_version, "synthetic": hh.synthetic,
            "verify_url": f"{settings.public_base_url}/verify/household/{hid}"}
