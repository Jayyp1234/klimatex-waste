"""The demo moment end to end: pickup -> payout -> grade -> score -> sale with loan repayment -> lot -> verify."""
from datetime import datetime
from fastapi.testclient import TestClient
from app.main import app
from data.seed_db import main as seed

with TestClient(app) as c:
    seed()

    def test_full_flow():
        r = c.post("/pickups", json={"household_id": "HH-ADAEZE", "collector_id": "COL-TUNDE", "bag_qr": "QR-0001",
                                     "items": [{"waste_class": "plastic", "kg": 3, "photo_hash": "h1"},
                                               {"waste_class": "paper", "kg": 2, "photo_hash": "h2", "missorted_kg": 0.5}],
                                     "binned": {"organic_food": 6, "residual": 3}}).json()
        assert r["status"] == "paid" and r["paid_naira"] > 0 and r["grade"] in "ABCDEFG"

        assert c.post("/pickups", json={"household_id": "HH-ADAEZE", "collector_id": "COL-TUNDE", "bag_qr": "QR-0001",
                                        "items": [{"waste_class": "plastic", "kg": 1}]}).status_code == 409

        dup = c.post("/pickups", json={"household_id": "HH-ADAEZE", "collector_id": "COL-TUNDE", "bag_qr": "QR-0002",
                                       "items": [{"waste_class": "plastic", "kg": 2, "photo_hash": "h1"}]}).json()
        assert dup["status"] == "flagged" and dup["paid_kobo"] == 0

        assert c.get("/households/HH-ADAEZE/certificate").json()["grade_90d"] in "ABCDEFG"
        assert 0 <= c.get("/collectors/COL-TUNDE/score").json()["score"] <= 100

        loan = c.post("/loans", json={"borrower_id": "COL-TUNDE", "asset": "tricycle", "principal_kobo": 50_000_000,
                                      "repayment_share": 0.2}).json()
        c.post(f"/loans/{loan['loan_id']}/accept")
        sale = c.post("/collectors/sales", json={"collector_id": "COL-TUNDE", "aggregator_id": "AGG-IKORODU",
                                                 "waste_class": "plastic", "kg": 3, "price_kobo": 60000}).json()
        assert sale["repayment_deducted_kobo"] == 12000

        lots = c.post("/lots/build", params={"month": datetime.utcnow().strftime("%Y-%m")}).json()["lots"]
        assert lots
        assert c.post(f"/lots/{lots[0]}/buy", params={"buyer": "DrinksCo"}).json()["locked"]
        assert c.post(f"/lots/{lots[0]}/buy", params={"buyer": "Other"}).status_code == 409
        assert c.get("/verify/ledger").json()["ledger_intact"]
        assert c.get(f"/verify/lot/{lots[0]}").json()["ledger_intact"]
