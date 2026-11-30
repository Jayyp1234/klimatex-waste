"""Rewrite models/golden_predictions.json from the current model file. Run after a deliberate retrain:
  python -m ml.access_model.golden
The golden test (tests/test_access_api.py) then pins the new model's answers for these fixed profiles."""
import json
from app.config import settings
from . import predict

CASES = [
    ("Tunde, cash-only collector, Lagos", {"country": "NGA", "age": 34, "female": 0, "educ": 2, "inc_q": 2, "emp_in": 1, "urban": 1, "mobile": 1, "internet": 0, "digital_pay": 0}),
    ("Adaeze, digital household, Lagos", {"country": "NGA", "age": 29, "female": 1, "educ": 3, "inc_q": 4, "emp_in": 1, "urban": 1, "mobile": 1, "internet": 1, "digital_pay": 1}),
    ("Rural Kenya, mobile money user", {"country": "KEN", "age": 45, "female": 1, "educ": 1, "inc_q": 1, "emp_in": 0, "urban": 0, "mobile": 1, "internet": 0, "digital_pay": 1}),
    ("Ghana, optional fields missing", {"country": "GHA", "age": 22, "female": 0, "educ": None, "inc_q": None, "emp_in": 1, "urban": 0, "mobile": 0, "internet": 0, "digital_pay": 0}),
]

if __name__ == "__main__":
    out = {"model_version": predict.version(), "sha256": predict.info()["sha256"], "tolerance": 0.002,
           "cases": [{"name": n, "profile": p, "probabilities": {k: round(v, 4) for k, v in predict.score([p])[0].items()}}
                     for n, p in CASES]}
    path = settings.access_model_path.parent / "golden_predictions.json"
    path.write_text(json.dumps(out, indent=1))
    print("wrote", path)
