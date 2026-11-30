"""The demo moment: weigh + photo -> fraud checks -> payout -> grade -> ledger (Journey 1)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Pickup, PickupItem, Household, Collector, Payout, GradeSnapshot, FraudFlag
from ..schemas import PickupIn, WASTE_CLASSES
from ..core import fraud, ledger
from ..core.grade import grade_entries, Params
from ..core.pricing import price_items
from ..config import settings, emission_params
from ..integrations.access_bank import client as bank

router = APIRouter(prefix="/pickups", tags=["pickups"])


@router.post("")
def create_pickup(body: PickupIn, db: Session = Depends(get_db)):
    hh, col = db.get(Household, body.household_id), db.get(Collector, body.collector_id)
    if not hh or not col:
        raise HTTPException(404, "Unknown household or collector")
    if db.scalar(select(Pickup).where(Pickup.bag_qr == body.bag_qr)):
        raise HTTPException(409, "This bag QR was already scanned")  # FR-6
    for i in body.items:
        if i.waste_class not in WASTE_CLASSES:
            raise HTTPException(422, f"Unknown class {i.waste_class}")

    items = [i.model_dump() for i in body.items]
    for i in items:  # FR-8: the collector's confirmed class wins over the model's guess
        if i.get("confirmed_class"):
            i["waste_class"] = i["confirmed_class"]

    # Fraud checks before any money moves (FR-27..32)
    known = set(db.scalars(select(PickupItem.photo_hash).where(PickupItem.photo_hash.is_not(None))))
    history = [sum(it.kg for it in p.items) for p in db.scalars(select(Pickup).where(Pickup.household_id == hh.id))]
    flags = []
    for i in items:
        flags += fraud.check_duplicate_photo(i.get("photo_hash"), known)
    flags += fraud.check_weight_plausibility(items)
    flags += fraud.check_spike(history, sum(i["kg"] for i in items))
    flags += fraud.check_gps((body.lat, body.lon), (hh.lat, hh.lon))

    pk = Pickup(household_id=hh.id, collector_id=col.id, lat=body.lat, lon=body.lon, bag_qr=body.bag_qr,
                status="flagged" if flags else "pending",
                items=[PickupItem(**{k: v for k, v in i.items() if k != "confirmed_class"},
                                  confirmed_class=i.get("confirmed_class")) for i in items])
    db.add(pk)
    db.flush()

    if flags:
        for f in flags:
            db.add(FraudFlag(object_type="pickup", object_id=str(pk.id), check=f["check"], evidence=f["evidence"]))
        ledger.append(db, "pickup_flagged", {"pickup": pk.id, "flags": [f["check"] for f in flags]})
        db.commit()
        return {"pickup_id": pk.id, "status": "flagged", "flags": flags, "paid_kobo": 0,
                "message": "Held for review. No payout until an admin clears it."}

    # Pay (FR-10..12): integer kobo, idempotency key = one payout per pickup forever
    priced = price_items(items)
    key = f"pickup-{pk.id}-household"
    res = bank.transfer(to_wallet=hh.wallet_id or hh.id, amount_kobo=priced["total_kobo"],
                        idempotency_key=key, narration=f"KlimateX Waste pickup {pk.id}")
    db.add(Payout(pickup_id=pk.id, recipient=hh.id, amount_kobo=priced["total_kobo"], idempotency_key=key,
                  access_txn_id=res.get("txn_id"), status=res.get("status", "initiated")))
    col.float_kobo -= priced["total_kobo"]
    pk.status = "paid"

    # Grade this pickup: what was handed over, plus what still went in the bin (FR-13)
    entries = []
    for i in items:
        good = i["kg"] - i.get("missorted_kg", 0.0)
        entries.append((i["waste_class"], good, i.get("route", "recycle")))
        if i.get("missorted_kg"):
            entries.append(("residual", i["missorted_kg"], "dumped"))  # FR-9
    entries += [(c, kg, "dumped") for c, kg in body.binned.items()]
    g = grade_entries(entries, Params(burn_share=emission_params()["burn_share"]))
    db.add(GradeSnapshot(household_id=hh.id, pickup_id=pk.id, period="pickup", e_baseline=g.e_baseline,
                         e_actual=g.e_actual, e_best=g.e_best, score=g.score, grade=g.grade,
                         footprint=round(g.e_actual / max(hh.people_count, 1), 2),
                         params_version=settings.params_version))
    ledger.append(db, "pickup_paid", {"pickup": pk.id, "household": hh.id, "collector": col.id,
                                      "kg": {i["waste_class"]: i["kg"] for i in items},
                                      "kobo": priced["total_kobo"], "txn": res.get("txn_id"),
                                      "grade": g.grade, "params": settings.params_version})
    db.commit()
    return {"pickup_id": pk.id, "status": "paid", "paid_naira": priced["total_kobo"] / 100,
            "prices_illustrative": True, "grade": g.grade, "score": g.score,
            "co2e_avoided_kg": g.co2e_avoided_kg, "plastic_kept_out_kg": g.plastic_kept_out_kg,
            "tip": g.tips[0] if g.tips else "Keep it up", "txn_id": res.get("txn_id")}


@router.post("/{pickup_id}/clear")
def clear_flags(pickup_id: int, db: Session = Depends(get_db)):
    """Admin clears a flagged pickup. Payout then runs via a fresh POST in this MVP; wire auto-pay later."""
    for f in db.scalars(select(FraudFlag).where(FraudFlag.object_id == str(pickup_id))):
        f.status = "cleared"
    ledger.append(db, "flags_cleared", {"pickup": pickup_id})
    db.commit()
    return {"pickup_id": pickup_id, "status": "cleared"}
