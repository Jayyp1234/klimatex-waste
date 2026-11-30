from app.core.credit_score import score
from app.core.green import decide
from app.core import fraud
from app.core.grade import grade_entries


def test_credit_score_rewards_steady_volume():
    steady = [{"kg": 400, "missorted_kg": 10, "co2e_avoided_kg": 200, "payouts": 30} for _ in range(12)]
    patchy = [{"kg": 400 if i % 3 == 0 else 0, "missorted_kg": 80, "co2e_avoided_kg": 50, "payouts": 10,
               "disputes": 2} for i in range(12)]
    assert score(steady)["score"] > score(patchy)["score"] + 20


def test_green_but_invisible():
    assert decide(0.2, 75)["segment"] == "Green but invisible"


def test_fraud_checks():
    assert fraud.check_weight_plausibility([{"waste_class": "plastic", "kg": 40}])
    assert fraud.check_spike([5, 6, 5, 6, 5], 60)
    assert not fraud.check_spike([5, 6, 5, 6, 5], 6)
    assert fraud.check_duplicate_photo("abc", {"abc"})


def test_grade_entries_split_class():
    g = grade_entries([("plastic", 7, "recycle"), ("organic_food", 27, "dumped")])
    assert g.plastic_kept_out_kg == 7 and "Compost food waste" in g.tips[0] + "".join(g.tips)
