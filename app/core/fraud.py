"""Fraud checks that run before any payout (FR-27 to FR-32). Each returns a list of flags; empty = pass."""
import hashlib
from statistics import mean, pstdev

# Max plausible kg for one bag photo, per class (rough; tune with Lagos data). Catches water or stones.
MAX_KG_PER_BAG = {"plastic": 8, "paper": 15, "metal": 25, "glass": 25, "organic_food": 30,
                  "organic_garden": 30, "ewaste": 20, "residual": 30}


def photo_hash(data: bytes) -> str:
    """Exact hash. Swap for a perceptual hash (imagehash.phash) to catch near-duplicates."""
    return hashlib.sha256(data).hexdigest()


def check_duplicate_photo(h: str | None, known_hashes: set[str]) -> list[dict]:
    return [{"check": "duplicate_photo", "evidence": {"photo_hash": h}}] if h and h in known_hashes else []


def check_weight_plausibility(items: list[dict]) -> list[dict]:
    out = []
    for i in items:
        cap = MAX_KG_PER_BAG.get(i["waste_class"], 30)
        if i["kg"] > cap:
            out.append({"check": "weight_vs_photo", "evidence": {"class": i["waste_class"], "kg": i["kg"], "max": cap}})
    return out


def check_spike(history_kg: list[float], new_kg: float, z: float = 3.0, min_history: int = 4) -> list[dict]:
    if len(history_kg) < min_history:
        return []
    m, s = mean(history_kg), pstdev(history_kg) or 1.0
    return [{"check": "spike", "evidence": {"new_kg": new_kg, "mean": round(m, 1), "z": round((new_kg - m) / s, 1)}}] \
        if (new_kg - m) / s > z else []


def check_gps(pickup_latlon, home_latlon, max_km: float = 1.0) -> list[dict]:
    if not pickup_latlon or not home_latlon or None in (*pickup_latlon, *home_latlon):
        return []
    from math import radians, sin, cos, asin, sqrt
    (a, b), (c, d) = map(lambda p: (radians(p[0]), radians(p[1])), (pickup_latlon, home_latlon))
    km = 2 * 6371 * asin(sqrt(sin((c - a) / 2) ** 2 + cos(a) * cos(c) * sin((d - b) / 2) ** 2))
    return [{"check": "gps_mismatch", "evidence": {"km": round(km, 2)}}] if km > max_km else []


def check_mass_balance(collected_kg: float, sold_kg: float, tolerance: float = 0.15) -> list[dict]:
    """Flag when a collector sells much less than they collected (inflated collection)."""
    if collected_kg <= 0:
        return []
    gap = (collected_kg - sold_kg) / collected_kg
    return [{"check": "mass_balance", "evidence": {"collected": collected_kg, "sold": sold_kg}}] if gap > tolerance else []
