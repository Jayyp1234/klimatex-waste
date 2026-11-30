"""Synthetic pilot data for the demo. Every row is marked synthetic=True.

Four behaviour types, so the demo shows real movement: improvers, steady sorters,
non-sorters and sporadic users. Waste mixes follow the spec's Lagos assumptions.
"""
import json
import numpy as np
import pandas as pd
from app.core.grade import grade
from app.core.green import green_score

RNG = np.random.default_rng(42)
TYPES = {"improver": 0.35, "steady": 0.25, "non_sorter": 0.25, "sporadic": 0.15}
WEEKS = 13
MIX = {"organic_food": 0.45, "plastic": 0.12, "paper": 0.10, "metal": 0.03, "glass": 0.03, "residual": 0.27}


def _routes(stage: int) -> dict:
    r = {}
    if stage >= 1:
        r.update({"plastic": "recycle", "metal": "recycle", "glass": "recycle"})
    if stage >= 2:
        r["paper"] = "recycle"
    if stage >= 3:
        r["organic_food"] = "compost"
    return r


def household_weeks(kind: str) -> list:
    rows, stage = [], {"improver": 0, "steady": 2, "non_sorter": 0, "sporadic": 1}[kind]
    for wk in range(WEEKS):
        if kind == "improver" and wk in (3, 7, 10):
            stage += 1
        active = RNG.random() < {"sporadic": 0.4}.get(kind, 0.92)
        if kind == "non_sorter":
            active = RNG.random() < 0.3
        if not active:
            rows.append({"week": wk, "kg": 0, "missorted_kg": 0, "grade_score": None})
            continue
        total = RNG.normal(14, 3)
        kilos = {c: max(0, total * s * RNG.normal(1, 0.1)) for c, s in MIX.items()}
        mis = max(0, RNG.normal({"non_sorter": 1.5, "sporadic": 0.8}.get(kind, 0.3), 0.2))
        g = grade(kilos, _routes(stage), missorted_kg=mis)
        sold = sum(v for c, v in kilos.items() if _routes(stage).get(c, "dumped") != "dumped")
        rows.append({"week": wk, "kg": round(sold, 2), "missorted_kg": round(min(mis, sold), 2),
                     "grade_score": g.score, "grade": g.grade, "co2e_avoided_kg": g.co2e_avoided_kg})
    return rows


def build(n_households: int = 200) -> pd.DataFrame:
    out = []
    kinds = RNG.choice(list(TYPES), size=n_households, p=list(TYPES.values()))
    for i, kind in enumerate(kinds):
        weeks = household_weeks(kind)
        gs = green_score(weeks, role="household")
        out.append({"participant_id": f"HH{i:04d}", "role": "household", "behaviour": kind,
                    "green_score": gs.score, **{f"part_{k}": v for k, v in gs.parts.items()},
                    "weeks_active": gs.weeks_active, "verified_kg": gs.verified_kg,
                    "weekly": json.dumps(weeks), "synthetic": True})
    return pd.DataFrame(out)


if __name__ == "__main__":
    df = build()
    df.to_csv("data/pilot_synthetic.csv", index=False)
    print(df.groupby("behaviour")[["green_score", "part_grade", "part_sorting", "part_consistency",
                                   "part_trend", "verified_kg"]].mean().round(1))
