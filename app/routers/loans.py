from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Loan
from ..schemas import LoanOfferIn
from ..core import ledger

router = APIRouter(prefix="/loans", tags=["loans"])


@router.post("")
def offer(body: LoanOfferIn, db: Session = Depends(get_db)):
    loan = Loan(**body.model_dump(), outstanding_kobo=body.principal_kobo, status="offered")
    db.add(loan)
    db.flush()
    ledger.append(db, "loan_offered", {"loan": loan.id, **body.model_dump()})
    db.commit()
    return {"loan_id": loan.id, "status": loan.status, "illustrative_terms": True}


@router.post("/{loan_id}/accept")
def accept(loan_id: int, db: Session = Depends(get_db)):
    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(404)
    loan.status = "active"
    ledger.append(db, "loan_active", {"loan": loan.id})
    db.commit()
    return {"loan_id": loan.id, "status": loan.status}
