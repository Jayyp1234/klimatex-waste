"""Seed the database with SYNTHETIC demo actors (all marked synthetic=True), incl. Adaeze and Tunde."""
from datetime import date
from app.db import init_db, SessionLocal
from app.models import Household, Collector


def main():
    init_db()
    db = SessionLocal()
    if not db.get(Household, "HH-ADAEZE"):
        db.add(Household(id="HH-ADAEZE", people_count=5, area="Surulere", lat=6.4969, lon=3.3580,
                         wallet_id="W-ADAEZE", consent_date=date.today(), synthetic=True))
        db.add(Collector(id="COL-TUNDE", name="Tunde", area="Surulere", wallet_id="W-TUNDE",
                         float_kobo=5_000_000, synthetic=True))
        db.add(Collector(id="AGG-IKORODU", type="aggregator", name="Ikorodu PET flakes", area="Ikorodu",
                         wallet_id="W-AGG", synthetic=True))
        for i in range(1, 51):
            db.add(Household(id=f"HH{i:04d}", people_count=4, area="Surulere", wallet_id=f"W-HH{i:04d}",
                             consent_date=date.today(), synthetic=True))
        db.commit()
    print("Seeded synthetic demo actors")


if __name__ == "__main__":
    main()
