"""Checks the engine against the worked example in the build spec (Lagos family of five, 60 kg a month)."""
from app.core.grade import grade

MIX = {"organic_food": 27, "plastic": 7, "paper": 6, "metal": 2, "glass": 2, "residual": 16}


def test_one_bag_is_G():
    r = grade(MIX, {})
    assert abs(r.e_baseline - 52.1) < 0.1 and abs(r.e_best - 14.5) < 0.1
    assert r.score == 0 and r.grade == "G"


def test_selling_recyclables_is_E():
    r = grade(MIX, {"plastic": "recycle", "paper": "recycle", "metal": "recycle", "glass": "recycle"})
    assert abs(r.e_actual - 32.3) < 0.1 and round(r.score) == 53 and r.grade == "E"


def test_plus_compost_is_A():
    r = grade(MIX, {"plastic": "recycle", "paper": "recycle", "metal": "recycle", "glass": "recycle",
                    "organic_food": "compost"})
    assert r.score == 100 and r.grade == "A"


def test_missorting_lowers_score():
    routes = {"plastic": "recycle", "paper": "recycle", "metal": "recycle", "glass": "recycle"}
    assert grade(MIX, routes, missorted_kg=3).score < grade(MIX, routes).score
