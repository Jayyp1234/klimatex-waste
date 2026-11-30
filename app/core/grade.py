"""Waste Climate Grade engine.

Emission factors are kg CO2e per kg of waste, from IPCC 2006 Vol. 5
(Ch. 3 dumpsites, Ch. 4 composting, Ch. 5 open burning) with AR5 GWPs
(CH4 = 28, N2O = 265). See the build spec for the derivations.
"""
from dataclasses import dataclass, field

CLASSES = ["organic_food", "organic_garden", "plastic", "paper", "metal", "glass", "ewaste", "residual"]

# Route -> factor, per class. "dumped" / "burned" are what happens to unsorted waste in Lagos.
FACTORS = {
    "organic_food":   {"dumped": 0.84, "compost": 0.18, "biogas": 0.02},
    "organic_garden": {"dumped": 1.12, "compost": 0.18},
    "plastic":        {"dumped": 0.0,  "burned": 1.82, "recycle": 0.0},
    "paper":          {"dumped": 2.24, "burned": 0.23, "recycle": 0.0},
    "metal":          {"dumped": 0.0,  "recycle": 0.0},
    "glass":          {"dumped": 0.0,  "recycle": 0.0},
    "ewaste":         {"dumped": 0.0,  "certified": 0.0},   # flagged for toxicity, not graded on carbon
    "residual":       {"dumped": 0.60},                       # assumption; refine with Lagos composition data
}

# The route counted as "best achievable" today. Biogas is lower but rarely available, so compost is the benchmark.
BEST_ROUTE = {"organic_food": "compost", "organic_garden": "compost", "plastic": "recycle", "paper": "recycle",
              "metal": "recycle", "glass": "recycle", "ewaste": "certified", "residual": "dumped"}

BANDS = [(92, "A"), (81, "B"), (69, "C"), (55, "D"), (39, "E"), (21, "F"), (0, "G")]


@dataclass
class Params:
    burn_share: float = 0.5   # share of unsorted plastic burned in the open in Lagos; not published, so a parameter


def baseline_factor(cls: str, p: Params) -> float:
    """What a kilo of this class emits if it all goes in one bag."""
    if cls == "plastic":
        return p.burn_share * FACTORS["plastic"]["burned"] + (1 - p.burn_share) * FACTORS["plastic"]["dumped"]
    return FACTORS[cls]["dumped"]


def band(score: float) -> str:
    for cut, letter in BANDS:
        if score >= cut:
            return letter
    return "G"


@dataclass
class GradeResult:
    e_baseline: float
    e_actual: float
    e_best: float
    score: float
    grade: str
    potential_grade: str = "A"
    plastic_kept_out_kg: float = 0.0
    co2e_avoided_kg: float = 0.0
    tips: list = field(default_factory=list)


def grade(kilos: dict, routes: dict, missorted_kg: float = 0.0, p: Params = Params()) -> GradeResult:
    """kilos: {class: kg}. routes: {class: route actually taken}. Classes without a route are treated as dumped.
    Kilos the AI or collector marks as wrongly sorted move to residual before scoring."""
    kilos = {c: float(kilos.get(c, 0.0)) for c in CLASSES}
    if missorted_kg:
        sorted_total = sum(v for c, v in kilos.items() if c != "residual" and routes.get(c, "dumped") != "dumped")
        if sorted_total > 0:
            for c in CLASSES:
                if c != "residual" and routes.get(c, "dumped") != "dumped":
                    kilos[c] -= missorted_kg * kilos[c] / sorted_total
            kilos["residual"] += missorted_kg

    e_base = sum(kilos[c] * baseline_factor(c, p) for c in CLASSES)
    e_best = sum(kilos[c] * FACTORS[c][BEST_ROUTE[c]] for c in CLASSES)
    e_act = 0.0
    for c in CLASSES:
        r = routes.get(c, "dumped")
        e_act += kilos[c] * (baseline_factor(c, p) if r == "dumped" else FACTORS[c][r])

    span = e_base - e_best
    score = 100.0 if span <= 0 else max(0.0, min(100.0, 100 * (e_base - e_act) / span))

    tips = []
    if routes.get("plastic", "dumped") == "dumped" or routes.get("paper", "dumped") == "dumped":
        tips.append("Sort plastics, cans and cartons for pickup")
    if routes.get("organic_food", "dumped") == "dumped" and kilos["organic_food"] > 0:
        tips.append("Compost food waste: the biggest climate win in Lagos")

    recycled_plastic = kilos["plastic"] if routes.get("plastic") == "recycle" else 0.0
    return GradeResult(round(e_base, 2), round(e_act, 2), round(e_best, 2), round(score, 1), band(round(score)),
                       "A", round(recycled_plastic, 2), round(e_base - e_act, 2), tips)


def grade_entries(entries: list[tuple], p: Params = Params()) -> GradeResult:
    """General form: entries = [(class, kg, route)], so one class can be part sorted, part binned.
    route 'dumped' = went in the household bin (baseline treatment)."""
    e_base = e_act = e_best = 0.0
    plastic_kept = 0.0
    for cls, kg, route in entries:
        kg = float(kg)
        e_base += kg * baseline_factor(cls, p)
        e_best += kg * FACTORS[cls][BEST_ROUTE[cls]]
        e_act += kg * (baseline_factor(cls, p) if route == "dumped" else FACTORS[cls][route])
        if cls == "plastic" and route == "recycle":
            plastic_kept += kg
    span = e_base - e_best
    score = 100.0 if span <= 0 else max(0.0, min(100.0, 100 * (e_base - e_act) / span))
    binned = {c for c, kg, r in entries if r == "dumped" and kg > 0}
    tips = []
    if binned & {"plastic", "paper", "metal", "glass"}:
        tips.append("Sort plastics, cans and cartons for pickup")
    if "organic_food" in binned:
        tips.append("Compost food waste: the biggest climate win in Lagos")
    return GradeResult(round(e_base, 2), round(e_act, 2), round(e_best, 2), round(score, 1), band(round(score)),
                       "A", round(plastic_kept, 2), round(e_base - e_act, 2), tips)
