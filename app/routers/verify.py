"""Public verify pages (FR-18). Anyone with the QR link can check a lot or the ledger."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import RecoveryLot, LedgerEntry
from ..core.ledger import verify_chain

router = APIRouter(prefix="/verify", tags=["verify"])


@router.get("/ledger")
def ledger_ok(db: Session = Depends(get_db)):
    ok, bad = verify_chain(db)
    return {"ledger_intact": ok, "first_bad_entry": bad}


@router.get("/lot/{lot_id}")
def verify_lot(lot_id: int, db: Session = Depends(get_db)):
    lot = db.get(RecoveryLot, lot_id)
    if not lot:
        raise HTTPException(404)
    entries = [e for e in db.scalars(select(LedgerEntry).where(LedgerEntry.event.in_(["lot_built", "lot_sold"])))
               if f'"lot":{lot_id},' in e.payload or e.payload.endswith(f'"lot":{lot_id}}}')]
    ok, _ = verify_chain(db)
    return {"lot": lot_id, "class": lot.waste_class, "kg": lot.kg, "evidence_hash": lot.evidence_hash,
            "ledger_entries": [e.hash for e in entries], "ledger_intact": ok,
            "credit_status": lot.credit_status,
            "note": "Recovered tonnes. Plastic or carbon credits only after project registration and an independent audit."}
