"""Insert-only, hash-chained ledger (same pattern as KlimateX). Never update or delete rows."""
import hashlib
import json
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..models import LedgerEntry

GENESIS = "0" * 64


def canonical(payload: dict) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def append(db: Session, event: str, payload: dict) -> LedgerEntry:
    last = db.scalars(select(LedgerEntry).order_by(LedgerEntry.id.desc()).limit(1)).first()
    prev = last.hash if last else GENESIS
    body = canonical(payload)
    h = hashlib.sha256(f"{prev}|{event}|{body}".encode()).hexdigest()
    entry = LedgerEntry(prev_hash=prev, event=event, payload=body, hash=h)
    db.add(entry)
    db.flush()
    return entry


def verify_chain(db: Session) -> tuple[bool, int | None]:
    """Returns (ok, first_bad_id)."""
    prev = GENESIS
    for e in db.scalars(select(LedgerEntry).order_by(LedgerEntry.id)):
        expect = hashlib.sha256(f"{prev}|{e.event}|{e.payload}".encode()).hexdigest()
        if e.prev_hash != prev or e.hash != expect:
            return False, e.id
        prev = e.hash
    return True, None
