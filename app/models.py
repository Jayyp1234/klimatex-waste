"""Core entities from the PRD (section: Data model, API and architecture).

Integrity rules:
- money in kobo as integers; every payout has a unique idempotency key
- a PickupItem belongs to at most one RecoveryLot (unique lot_id per item is enforced in code + nullable FK)
- every GradeSnapshot stores params_version
- LedgerEntry rows are insert-only and hash-chained (see app/core/ledger.py)
"""
from datetime import datetime, date
from sqlalchemy import String, Integer, Float, DateTime, Date, ForeignKey, JSON, Boolean, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .db import Base


def now():
    return datetime.utcnow()


class Household(Base):
    __tablename__ = "households"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    people_count: Mapped[int] = mapped_column(Integer, default=1)
    area: Mapped[str] = mapped_column(String(80), default="")
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    wallet_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    consent_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=False)


class Collector(Base):
    __tablename__ = "collectors"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    type: Mapped[str] = mapped_column(String(16), default="collector")  # collector | aggregator
    name: Mapped[str] = mapped_column(String(80), default="")
    area: Mapped[str] = mapped_column(String(80), default="")
    wallet_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    kyc_status: Mapped[str] = mapped_column(String(16), default="sandbox")
    float_kobo: Mapped[int] = mapped_column(Integer, default=0)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=False)


class Pickup(Base):
    __tablename__ = "pickups"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"))
    collector_id: Mapped[str] = mapped_column(ForeignKey("collectors.id"))
    time: Mapped[datetime] = mapped_column(DateTime, default=now)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    bag_qr: Mapped[str] = mapped_column(String(64), unique=True)  # FR-6: a bag QR is scanned once
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending | paid | flagged | rejected
    items: Mapped[list["PickupItem"]] = relationship(back_populates="pickup", cascade="all, delete-orphan")


class PickupItem(Base):
    __tablename__ = "pickup_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pickup_id: Mapped[int] = mapped_column(ForeignKey("pickups.id"))
    waste_class: Mapped[str] = mapped_column(String(24))
    kg: Mapped[float] = mapped_column(Float)  # from the scale, never from the model
    route: Mapped[str] = mapped_column(String(16), default="recycle")
    photo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    photo_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    ai_class_probs: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    contamination_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    missorted_kg: Mapped[float] = mapped_column(Float, default=0.0)
    confirmed_class: Mapped[str | None] = mapped_column(String(24), nullable=True)
    lot_id: Mapped[int | None] = mapped_column(ForeignKey("recovery_lots.id"), nullable=True)
    pickup: Mapped[Pickup] = relationship(back_populates="items")


class GradeSnapshot(Base):
    __tablename__ = "grade_snapshots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"))
    pickup_id: Mapped[int | None] = mapped_column(ForeignKey("pickups.id"), nullable=True)
    period: Mapped[str] = mapped_column(String(16))  # 'pickup' | '90d' | 'YYYY-MM'
    e_baseline: Mapped[float] = mapped_column(Float)
    e_actual: Mapped[float] = mapped_column(Float)
    e_best: Mapped[float] = mapped_column(Float)
    score: Mapped[float] = mapped_column(Float)
    grade: Mapped[str] = mapped_column(String(1))
    footprint: Mapped[float | None] = mapped_column(Float, nullable=True)
    params_version: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Payout(Base):
    __tablename__ = "payouts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pickup_id: Mapped[int] = mapped_column(ForeignKey("pickups.id"))
    recipient: Mapped[str] = mapped_column(String(32))
    amount_kobo: Mapped[int] = mapped_column(Integer)
    idempotency_key: Mapped[str] = mapped_column(String(80), unique=True)  # FR-11: can never pay twice
    access_txn_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="initiated")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Sale(Base):
    __tablename__ = "sales"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    collector_id: Mapped[str] = mapped_column(ForeignKey("collectors.id"))
    aggregator_id: Mapped[str] = mapped_column(ForeignKey("collectors.id"))
    waste_class: Mapped[str] = mapped_column(String(24))
    kg: Mapped[float] = mapped_column(Float)
    price_kobo: Mapped[int] = mapped_column(Integer)
    date: Mapped[datetime] = mapped_column(DateTime, default=now)


class CreditScore(Base):
    __tablename__ = "credit_scores"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_id: Mapped[str] = mapped_column(String(32), index=True)
    week: Mapped[str] = mapped_column(String(10))
    score: Mapped[float] = mapped_column(Float)
    factors: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (UniqueConstraint("entity_id", "week"),)


class AccessScore(Base):
    __tablename__ = "access_scores"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_id: Mapped[str] = mapped_column(String(32), index=True)
    model_version: Mapped[str] = mapped_column(String(32))
    probability: Mapped[float] = mapped_column(Float)
    top_drivers: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class Loan(Base):
    __tablename__ = "loans"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    borrower_id: Mapped[str] = mapped_column(String(32), index=True)
    asset: Mapped[str] = mapped_column(String(60))
    principal_kobo: Mapped[int] = mapped_column(Integer)
    repayment_share: Mapped[float] = mapped_column(Float)  # share of each sale deducted
    outstanding_kobo: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(16), default="offered")  # offered | active | repaid


class Repayment(Base):
    __tablename__ = "repayments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    loan_id: Mapped[int] = mapped_column(ForeignKey("loans.id"))
    sale_id: Mapped[int | None] = mapped_column(ForeignKey("sales.id"), nullable=True)
    amount_kobo: Mapped[int] = mapped_column(Integer)
    date: Mapped[datetime] = mapped_column(DateTime, default=now)


class RecoveryLot(Base):
    __tablename__ = "recovery_lots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    waste_class: Mapped[str] = mapped_column(String(24))
    kg: Mapped[float] = mapped_column(Float, default=0.0)
    area: Mapped[str] = mapped_column(String(80), default="")
    month: Mapped[str] = mapped_column(String(7))
    evidence_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    buyer: Mapped[str | None] = mapped_column(String(80), nullable=True)
    locked: Mapped[bool] = mapped_column(Boolean, default=False)  # FR-25: a bought lot is locked
    credit_status: Mapped[str] = mapped_column(String(24), default="credit-ready")  # never 'issued' until audited


class FraudFlag(Base):
    __tablename__ = "fraud_flags"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    object_type: Mapped[str] = mapped_column(String(24))
    object_id: Mapped[str] = mapped_column(String(32))
    check: Mapped[str] = mapped_column(String(40))
    evidence: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(16), default="open")  # open | cleared | confirmed


class LedgerEntry(Base):
    __tablename__ = "ledger"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    prev_hash: Mapped[str] = mapped_column(String(64))
    event: Mapped[str] = mapped_column(String(40))
    payload: Mapped[str] = mapped_column(Text)  # canonical JSON
    hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
