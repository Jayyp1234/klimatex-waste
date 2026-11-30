"""Shared feature preparation for the access models. Used by train.py and by predict.py (the API).

A profile is a plain dict (or DataFrame row) with these keys.
  country      ISO3 code, e.g. "NGA"
  age          years
  female       1 = female, 0 = male
  educ         1 primary or less, 2 secondary, 3 tertiary or more
  inc_q        within-country household income quintile, 1 (poorest) to 5 (richest)
  emp_in       1 = in the workforce, 0 = out
  urban        1 = urban, 0 = rural
  mobile       1 = has a mobile phone
  internet     1 = used the internet in the past three months
  digital_pay  1 = made or received a digital payment in the past 12 months
"""
import pandas as pd

NUM = ["age"]
CAT = ["female", "educ", "inc_q", "emp_in", "urban", "mobile", "internet", "digital_pay", "country"]
FEATURES = NUM + CAT
BASE = ["age", "female", "educ", "inc_q", "emp_in", "urban", "mobile", "internet", "country"]
DEFAULT_AGE = 30.0  # median adult age in the Sub-Saharan Africa sample

# One model per outcome. `features` leaves out anything that is the target or stands in for it.
# In the survey every adult who made a digital payment has an account, so `digital_pay` is close to
# "has an account". It is therefore not a feature for the account or digital-payment models.
OUTCOMES = {
    "account": {
        "brief": "access", "label": "Has an account", "phrase": "having an account",
        "definition": "Has an account at a bank, similar financial institution or mobile money provider (Findex `account`).",
        "features": BASE},
    "borrowed_formal": {
        "brief": "qualify", "label": "Borrowed formally", "phrase": "formal borrowing",
        "definition": "Borrowed from a bank or similar financial institution (`fin22a`) or from a mobile money "
                      "provider (`fin22a_1`) in the past 12 months.",
        "features": BASE + ["digital_pay"]},
    "saved_formal": {
        "brief": "use", "label": "Saved formally", "phrase": "saving formally",
        "definition": "Saved using an account at a bank or similar financial institution (`fin17a`) or a mobile "
                      "money account (`fin17b`) in the past 12 months.",
        "features": BASE + ["digital_pay"]},
    "digital_payment": {
        "brief": "use", "label": "Used digital payments", "phrase": "using digital payments",
        "definition": "Made or received a digital payment in the past 12 months (Findex `anydigpayment`).",
        "features": BASE},
}
HEADLINE = "borrowed_formal"

LABELS = {
    "age": "Age", "female": "Sex", "educ": "Education level", "inc_q": "Household income quintile",
    "emp_in": "In the workforce", "urban": "Urban or rural", "mobile": "Has a mobile phone",
    "internet": "Uses the internet", "digital_pay": "Made or received a digital payment", "country": "Country",
}
_YES_NO = {
    "digital_pay": ("Having made or received a digital payment", "Not having made or received a digital payment"),
    "internet": ("Using the internet", "Not using the internet"),
    "mobile": ("Having a mobile phone", "Not having a mobile phone"),
    "emp_in": ("Being in the workforce", "Being out of the workforce"),
    "urban": ("Living in an urban area", "Living in a rural area"),
    "female": ("Being a woman", "Being a man"),
}
_EDUC = {"1": "Primary education or less", "2": "Secondary education", "3": "Tertiary education"}
_INC = {"1": "Household income in the poorest fifth", "2": "Household income in the second fifth",
        "3": "Household income in the middle fifth", "4": "Household income in the fourth fifth",
        "5": "Household income in the richest fifth"}


def describe(feature: str, value, economies: dict | None = None) -> str:
    """Plain words for one answer, e.g. ('digital_pay', '0') -> 'Not having made or received a digital payment'."""
    v = _code(value) if feature != "age" else value
    if feature == "age":
        return f"Being {int(float(value))} years old"
    if feature in _YES_NO:
        return _YES_NO[feature][0 if v == "1" else 1]
    if feature == "educ":
        return _EDUC.get(v, "Education level not given")
    if feature == "inc_q":
        return _INC.get(v, "Household income not given")
    if feature == "country":
        return f"Living in {(economies or {}).get(v, v)}"
    return f"{LABELS.get(feature, feature)} = {v}"


def _code(v) -> str:
    """1 / 1.0 / True / "1" -> "1"; None / NaN / "" -> "missing"; country codes pass through upper-cased."""
    if v is None or (isinstance(v, float) and v != v) or v is pd.NA or v == "":
        return "missing"
    if isinstance(v, bool):
        return "1" if v else "0"
    try:
        return str(int(float(v)))
    except (TypeError, ValueError):
        return str(v).strip().upper()


def prepare(df: pd.DataFrame, age_fill: float = DEFAULT_AGE) -> pd.DataFrame:
    out = pd.DataFrame(index=df.index)
    age = pd.to_numeric(df["age"], errors="coerce") if "age" in df else pd.Series(float("nan"), index=df.index)
    out["age"] = age.astype("float").fillna(age_fill).clip(15, 99)
    for c in CAT:
        out[c] = df[c].map(_code).astype(object) if c in df else "missing"
    return out[FEATURES]
