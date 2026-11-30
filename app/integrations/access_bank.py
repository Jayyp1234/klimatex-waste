"""Access Bank wallet sandbox adapter. ACCESS_MODE=mock needs no network.

Reuse the KlimateX implementation (checkout, wallets, NIP, signed webhooks) here: keep the interface below.
"""
import hashlib
import httpx
from ..config import settings


class AccessClient:
    def transfer(self, *, to_wallet: str, amount_kobo: int, idempotency_key: str, narration: str) -> dict:
        assert isinstance(amount_kobo, int) and amount_kobo >= 0, "kobo must be a non-negative int"
        if settings.access_mode == "mock":
            return {"status": "success", "txn_id": "MOCK-" + hashlib.sha1(idempotency_key.encode()).hexdigest()[:16]}
        r = httpx.post(f"{settings.access_base_url}/transfers",
                       headers={"Authorization": f"Bearer {settings.access_api_key}",
                                "Idempotency-Key": idempotency_key},
                       json={"to": to_wallet, "amount_kobo": amount_kobo, "narration": narration}, timeout=20)
        r.raise_for_status()
        return r.json()


client = AccessClient()
