"""Traceable recovery lots for producers (Journey 4, FR-24..26)."""
import hashlib
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import RecoveryLot, PickupItem, Pickup, Household
from ..core import ledger

router = APIRouter(prefix="/lots", tags=["lots"])


@router.post("/build")
def build_lots(month: str, db: Session = Depends(get_db)):
    """Group paid, unassigned items by class and area into lots for the month (YYYY-MM)."""
    groups = {}
    q = (select(PickupItem, Pickup, Household).join(Pickup, PickupItem.pickup_id == Pickup.id)
         .join(Household, Pickup.household_id == Household.id)
         .where(Pickup.status == "paid", PickupItem.lot_id.is_(None)))
    for item, pk, hh in db.execute(q):
        if pk.time.strftime("%Y-%m") != month or item.waste_class in ("residual", "ewaste"):
            continue
        groups.setdefault((item.waste_class, hh.area), []).append(item)
    made = []
    for (cls, area), items in groups.items():
        evidence = hashlib.sha256("|".join(f"{i.id}:{i.kg}:{i.photo_hash}" for i in items).encode()).hexdigest()
        lot = RecoveryLot(waste_class=cls, area=area, month=month, kg=round(sum(i.kg - i.missorted_kg for i in items), 2),
                          evidence_hash=evidence)
        db.add(lot)
        db.flush()
        for i in items:
            i.lot_id = lot.id  # an item joins exactly one lot
        ledger.append(db, "lot_built", {"lot": lot.id, "class": cls, "area": area, "kg": lot.kg, "evidence": evidence})
        made.append(lot.id)
    db.commit()
    return {"lots": made}


@router.get("")
def list_lots(waste_class: str | None = None, area: str | None = None, month: str | None = None,
              db: Session = Depends(get_db)):
    q = select(RecoveryLot)
    if waste_class: q = q.where(RecoveryLot.waste_class == waste_class)
    if area: q = q.where(RecoveryLot.area == area)
    if month: q = q.where(RecoveryLot.month == month)
    return [{"id": l.id, "class": l.waste_class, "kg": l.kg, "area": l.area, "month": l.month,
             "locked": l.locked, "buyer": l.buyer, "credit_status": l.credit_status} for l in db.scalars(q)]


@router.post("/{lot_id}/buy")
def buy(lot_id: int, buyer: str, db: Session = Depends(get_db)):
    lot = db.get(RecoveryLot, lot_id)
    if not lot:
        raise HTTPException(404)
    if lot.locked:
        raise HTTPException(409, "Lot already sold")  # no kilo sold twice
    lot.locked, lot.buyer = True, buyer
    ledger.append(db, "lot_sold", {"lot": lot.id, "buyer": buyer, "kg": lot.kg})
    db.commit()
    return {"lot_id": lot.id, "buyer": buyer, "locked": True, "credit_status": lot.credit_status}
