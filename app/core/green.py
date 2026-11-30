"""Green Potential Score (Layer B) and the lender decision (Layer C).

The score is deliberately transparent: five parts a loan officer can read, each 0-100,
built only from verified pickups (weighed, photographed, checked).
"""
from dataclasses import dataclass, asdict
import numpy as np

WEIGHTS = {"grade": 0.40, "sorting": 0.20, "consistency": 0.20, "trend": 0.10, "volume": 0.10}
VOLUME_BENCH_KG = {"household": 60.0, "collector": 2000.0}   # verified kg in 90 days that earns full volume marks
GREEN_HIGH = 60.0      # green potential threshold for the 2x2
ACCESS_HIGH = 0.50     # replaced by the calibrated cut-off once the Findex access model is trained


@dataclass
class GreenScore:
    score: float
    parts: dict
    weeks_active: int
    verified_kg: float


def green_score(weekly: list, role: str = "household", window_weeks: int = 13) -> GreenScore:
    """weekly: list of dicts for the last `window_weeks`, oldest first:
    {"kg": verified kg, "missorted_kg": kg, "grade_score": 0-100 or None if no pickup}."""
    w = weekly[-window_weeks:]
    active = [x for x in w if x.get("kg", 0) > 0]
    if not active:
        return GreenScore(0.0, {k: 0.0 for k in WEIGHTS}, 0, 0.0)

    kg = sum(x["kg"] for x in active)
    mis = sum(x.get("missorted_kg", 0) for x in active)
    scores = np.array([x["grade_score"] for x in active], dtype=float)

    parts = {
        "grade": float(np.average(scores, weights=[x["kg"] for x in active])),
        "sorting": 100 * max(0.0, 1 - mis / kg),
        "consistency": 100 * len(active) / window_weeks,
        # slope of grade score per week, mapped so +3 pts/week or better = 100, flat = 50, falling = lower
        "trend": float(np.clip(50 + 50 * (np.polyfit(range(len(scores)), scores, 1)[0] / 3), 0, 100))
                 if len(scores) >= 3 else 50.0,
        "volume": 100 * min(1.0, kg / VOLUME_BENCH_KG[role]),
    }
    total = sum(WEIGHTS[k] * v for k, v in parts.items())
    return GreenScore(round(total, 1), {k: round(v, 1) for k, v in parts.items()}, len(active), round(kg, 1))


QUADRANTS = {
    (True, True): ("Bankable and green", "Fast-track a green loan at a better rate"),
    (True, False): ("Bankable, not yet green", "Lend, with a rate step-down tied to reaching grade C"),
    (False, True): ("Green but invisible", "Offer a starter asset loan backed by the verified waste record"),
    (False, False): ("Building history", "Wallet only; revisit after 8 more verified weeks"),
}


def decide(access_prob: float, green: float, access_cutoff: float | None = None) -> dict:
    hi_a, hi_g = access_prob >= (access_cutoff or ACCESS_HIGH), green >= GREEN_HIGH
    label, action = QUADRANTS[(hi_a, hi_g)]
    return {"access_prob": round(access_prob, 3), "green_score": green, "segment": label, "action": action}
