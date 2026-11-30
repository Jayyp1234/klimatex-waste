from collections import defaultdict
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Collector, Pickup, GradeSnapshot, CreditScore, FraudFlag, Sale, Repayment, Loan
from ..schemas import SaleIn
from ..core import credit_score, ledger, fraud

router = APIRouter(prefix="/collectors", tags=["collectors"])


def weekly_record(db: Session, cid: str, weeks: int = 12) -> list[dict]:
    start = datetime.utcnow() - timedelta(weeks=weeks)
    buckets = defaultdict(lambda: {"kg": 0.0, "missorted_kg": 0.0, "co2e_avoided_kg": 0.0,
                                   "payouts": 0, "payouts_late": 0, "disputes": 0})
    for p in db.scalars(select(Pickup).where(Pickup.collector_id == cid, Pickup.time >= start)):
        wk = (p.time - start).days // 7
        b = buckets[wk]
        if p.status == "paid":
            b["kg"] += sum(i.kg for i in p.items)
            b["missorted_kg"] += sum(i.missorted_kg for i in p.items)
            b["payouts"] += 1
            snap = db.scalar(select(GradeSnapshot).where(GradeSnapshot.pickup_id == p.id))
            b["co2e_avoided_kg"] += (snap.e_baseline - snap.e_actual) if snap else 0.0
        elif p.status == "flagged":
            b["disputes"] += 1
    return [buckets[i] for i in range(weeks)]


@router.get("/{cid}/score")
def get_score(cid: str, db: Session = Depends(get_db)):
    if not db.get(Collector, cid):
        raise HTTPException(404)
    loans = list(db.scalars(select(Loan).where(Loan.borrower_id == cid)))
    rep = None  # neutral until there is repayment history; replace with on-time share when tracked
    s = credit_score.score(weekly_record(db, cid), rep)
    week = datetime.utcnow().strftime("%G-W%V")
    row = db.scalar(select(CreditScore).where(CreditScore.entity_id == cid, CreditScore.week == week))
    if row:
        row.score, row.factors = s["score"], s["factors"]
    else:
        db.add(CreditScore(entity_id=cid, week=week, score=s["score"], factors=s["factors"]))
    db.commit()
    return {"collector": cid, "week": week, **s, "active_loans": len([l for l in loans if l.status == "active"])}


@router.post("/sales")
def record_sale(body: SaleIn, db: Session = Depends(get_db)):
    """Journey 2: sale to an aggregator. Reimburses float; deducts loan repayment share automatically (FR-22)."""
    sale = Sale(**body.model_dump())
    db.add(sale)
    db.flush()
    col = db.get(Collector, body.collector_id)
    deducted = 0
    for loan in db.scalars(select(Loan).where(Loan.borrower_id == body.collector_id, Loan.status == "active")):
        amt = min(loan.outstanding_kobo, int(round(body.price_kobo * loan.repayment_share)))
        if amt > 0:
            loan.outstanding_kobo -= amt
            deducted += amt
            db.add(Repayment(loan_id=loan.id, sale_id=sale.id, amount_kobo=amt))
            if loan.outstanding_kobo == 0:
                loan.status = "repaid"
    col.float_kobo += body.price_kobo - deducted
    collected = sum(sum(i.kg for i in p.items) for p in db.scalars(
        select(Pickup).where(Pickup.collector_id == body.collector_id, Pickup.status == "paid")))
    sold = sum(s.kg for s in db.scalars(select(Sale).where(Sale.collector_id == body.collector_id)))
    for f in fraud.check_mass_balance(collected, sold, tolerance=0.9):  # loose until real volumes exist
        db.add(FraudFlag(object_type="collector", object_id=body.collector_id, check=f["check"], evidence=f["evidence"]))
    ledger.append(db, "sale", {"sale": sale.id, **body.model_dump(), "repayment_kobo": deducted})
    db.commit()
    return {"sale_id": sale.id, "repayment_deducted_kobo": deducted, "float_kobo": col.float_kobo}
