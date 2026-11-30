"""Synthetic borrower profiles for the synthetic pilot, so the real access model has something to score.

The pilot participants are simulated and carry no age, sex or payment habits. We draw those from the real
weighted shares of urban adults in the Global Findex 2025 survey (reports/access_model/profile_shares_urban.json,
aggregates only). The profiles are SYNTHETIC; the model that scores them is trained on real data. Label both.
"""
import json
import zlib
from pathlib import Path
import numpy as np
import pandas as pd

SHARES = Path(__file__).resolve().parents[2] / "reports" / "access_model" / "profile_shares_urban.json"


def available() -> bool:
    return SHARES.exists()


def synthetic_profiles(ids, country: str = "NGA") -> pd.DataFrame:
    """One profile per id. The same id always gets the same profile."""
    s = json.loads(SHARES.read_text())[country]
    rows = []
    for pid in ids:
        rng = np.random.default_rng(zlib.crc32(f"{country}:{pid}".encode()))
        pick = lambda d: rng.choice(list(d), p=np.array(list(d.values())) / sum(d.values()))
        combo = pick(s["digital_pay_internet_mobile"])
        rows.append({"country": country, "age": float(rng.choice(s["age_deciles"])), "female": int(pick(s["female"])),
                     "educ": int(pick(s["educ"])), "inc_q": int(pick(s["inc_q"])), "emp_in": int(pick(s["emp_in"])),
                     "urban": 1, "digital_pay": int(combo[0]), "internet": int(combo[1]), "mobile": int(combo[2])})
    return pd.DataFrame(rows, index=list(ids))
