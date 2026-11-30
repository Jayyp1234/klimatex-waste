"""Green Credit Score for collectors and aggregators (PRD 'AI and analytics' section 5, build spec weights).

0-100, recalculated weekly, transparent weighted score with a plain-language explainer.
Swap for a gradient-boosted model only once real repayment data exists; keep this for explanations.
"""
import numpy as np

WEIGHTS = {"volume": 0.30, "consistency": 0.20, "payment_reliability": 0.15,
           "sorting_quality": 0.15, "climate_impact": 0.10, "repayment": 0.10}
VOLUME_BENCH_KG_WEEK = 500.0     # kg/week that earns full volume marks (tune in pilot)
CLIMATE_BENCH_KG_WEEK = 300.0    # kg CO2e avoided per week for full marks (tune in pilot)


def score(weeks: list[dict], repayment_on_time_share: float | None = None) -> dict:
    """weeks: last 12 weeks, oldest first: {kg, missorted_kg, co2e_avoided_kg, payouts, payouts_late, disputes}."""
    w = weeks[-12:]
    kg = np.array([x.get("kg", 0.0) for x in w], dtype=float)
    active = kg > 0
    if not active.any():
        return {"score": 0.0, "factors": {k: 0.0 for k in WEIGHTS}, "explain": "No verified pickups yet."}

    mean_kg = kg[active].mean()
    cv = kg[active].std() / mean_kg if mean_kg else 1.0
    pay = sum(x.get("payouts", 0) for x in w)
    bad = sum(x.get("payouts_late", 0) + x.get("disputes", 0) for x in w)
    mis = sum(x.get("missorted_kg", 0.0) for x in w)
    co2 = sum(x.get("co2e_avoided_kg", 0.0) for x in w) / len(w)

    f = {
        "volume": 100 * min(1.0, kg.mean() / VOLUME_BENCH_KG_WEEK),
        "consistency": 100 * (0.6 * active.mean() + 0.4 * max(0.0, 1 - cv)),
        "payment_reliability": 100 * (1 - bad / pay) if pay else 50.0,
        "sorting_quality": 100 * max(0.0, 1 - mis / kg.sum()),
        "climate_impact": 100 * min(1.0, co2 / CLIMATE_BENCH_KG_WEEK),
        "repayment": 50.0 if repayment_on_time_share is None else 100 * repayment_on_time_share,  # neutral start
    }
    total = round(sum(WEIGHTS[k] * v for k, v in f.items()), 1)
    best = max(f, key=lambda k: WEIGHTS[k] * f[k])
    weak = min((k for k in f if k != "repayment"), key=lambda k: f[k])
    explain = (f"Strongest: {best.replace('_', ' ')} ({f[best]:.0f}/100). "
               f"To improve: {weak.replace('_', ' ')} ({f[weak]:.0f}/100). "
               f"Active {int(active.sum())} of {len(w)} weeks.")
    return {"score": total, "factors": {k: round(v, 1) for k, v in f.items()}, "explain": explain}
