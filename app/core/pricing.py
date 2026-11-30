"""Price per kg per class from params/prices_*.json (FR-10). Amounts in kobo, integers only."""
from ..config import prices


def price_items(items: list[dict]) -> dict:
    """items: [{waste_class, kg, missorted_kg}] -> {total_kobo, lines}. Missorted kilos are paid at the residual rate."""
    p = prices()
    rate = p["kobo_per_kg"]
    lines, total = [], 0
    kg_all = sum(i["kg"] for i in items) or 1.0
    mis_all = sum(i.get("missorted_kg", 0.0) for i in items)
    for i in items:
        good = max(0.0, i["kg"] - i.get("missorted_kg", 0.0))
        k = int(round(good * rate.get(i["waste_class"], 0) + i.get("missorted_kg", 0.0) * rate["residual"]))
        lines.append({"waste_class": i["waste_class"], "kobo": k})
        total += k
    if 1 - mis_all / kg_all >= p["well_sorted_threshold"]:
        total = int(round(total * (1 + p["well_sorted_bonus_pct"] / 100)))
    return {"total_kobo": total, "lines": lines, "prices_version": p["version"], "illustrative": True}
