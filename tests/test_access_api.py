"""The versioned access API (/v1/access/*), /health and /ready, on the standalone ML service app."""
import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app as full_app
from app.ml_service import app
from app.routers.access import BATCH_MAX
from ml.access_model import predict

TUNDE = {"country": "NGA", "age": 34, "female": 0, "educ": 2, "inc_q": 2, "emp_in": 1, "urban": 1,
         "mobile": 1, "internet": 0, "digital_pay": 0}
ADAEZE = {"country": "NGA", "age": 29, "female": 1, "educ": 3, "inc_q": 4, "emp_in": 1, "urban": 1,
          "mobile": 1, "internet": 1, "digital_pay": 1}
WANJIRU = {"country": "KEN", "age": 45, "female": 1, "educ": 1, "inc_q": 1, "emp_in": 0, "urban": 0,
           "mobile": 1, "internet": 0, "digital_pay": 1}
OUTCOMES = {"account", "borrowed_formal", "saved_formal", "digital_payment"}
# Golden predictions from models/access_model.joblib (findex2025-v2). Retraining on the same data and library
# versions must reproduce these; a change here means the shipped model changed.
GOLDEN = json.loads((settings.access_model_path.parent / "golden_predictions.json").read_text()) \
    if (settings.access_model_path.parent / "golden_predictions.json").exists() else None

needs_model = pytest.mark.skipif(not settings.access_model_path.exists(),
                                 reason="models/access_model.joblib not trained (make train)")


@pytest.fixture(scope="module")
def c():
    with TestClient(app) as client:  # runs the startup hook, which loads the model
        yield client


@pytest.fixture
def no_model(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "access_model_path", tmp_path / "missing.joblib")
    predict.reset()
    yield
    monkeypatch.undo()
    predict.reset()


def predict_one(c, profile=TUNDE, **kw):
    return c.post("/v1/access/predict", json={"profile": profile, **kw})


# ---- predict --------------------------------------------------------------------------------------
@needs_model
def test_predict_returns_a_probability_per_outcome_with_cutoffs_version_and_reasons(c):
    r = predict_one(c)
    assert r.status_code == 200
    d = r.json()
    assert set(d["probabilities"]) == set(d["cutoffs"]) == set(d["above_cutoff"]) == OUTCOMES
    assert all(0 < p < 1 for p in d["probabilities"].values())
    assert d["model_version"] == "findex2025-v2" and d["explain"] == "borrowed_formal"
    assert "not a lending rule" in d["note"]
    assert len(d["reasons"]) == 3
    for reason in d["reasons"]:
        assert reason["direction"] in ("higher", "lower")
        assert "is associated with a" in reason["text"] and "cause" not in reason["text"]
        assert (reason["shap_log_odds"] > 0) == (reason["direction"] == "higher")


@needs_model
def test_golden_predictions(c):
    """Fixed profiles -> fixed probabilities. Catches a changed model file, library drift or a broken encoder."""
    assert GOLDEN, "models/golden_predictions.json is missing"
    for case in GOLDEN["cases"]:
        got = predict_one(c, case["profile"]).json()["probabilities"]
        for outcome, want in case["probabilities"].items():
            assert got[outcome] == pytest.approx(want, abs=2e-3), (case["name"], outcome)


@needs_model
def test_reasons_follow_the_outcome_asked_for(c):
    d = predict_one(c, explain="account").json()
    assert d["explain"] == "account"
    assert all("having an account" in r["text"] for r in d["reasons"])
    assert all(r["feature"] != "digital_pay" for r in d["reasons"])  # not an input to the account model


@needs_model
def test_digital_payment_is_not_an_input_where_it_would_leak(c):
    a, b = predict_one(c).json()["probabilities"], predict_one(c, {**TUNDE, "digital_pay": 1}).json()["probabilities"]
    assert a["account"] == b["account"] and a["digital_payment"] == b["digital_payment"]
    assert b["borrowed_formal"] > a["borrowed_formal"]


@needs_model
def test_education_and_income_are_optional_and_country_case_is_forgiven(c):
    slim = {k: v for k, v in TUNDE.items() if k not in ("educ", "inc_q")}
    assert predict_one(c, {**slim, "country": "nga"}).status_code == 200


# ---- schema validation ----------------------------------------------------------------------------
@needs_model
@pytest.mark.parametrize("field", ["country", "age", "female", "emp_in", "urban", "mobile", "internet", "digital_pay"])
def test_missing_required_field_is_a_422_naming_the_field(c, field):
    r = predict_one(c, {k: v for k, v in TUNDE.items() if k != field})
    assert r.status_code == 422
    assert any(e["loc"][-1] == field and e["type"] == "missing" for e in r.json()["detail"])


@needs_model
@pytest.mark.parametrize("change", [{"age": 14}, {"age": 100}, {"age": "old"}, {"female": 2}, {"educ": 4}, {"inc_q": 0},
                                    {"inc_q": 6}, {"digital_pay": 5}, {"country": "NG"}, {"country": "N1A"},
                                    {"name": "Tunde"}, {"phone": "0803"}])
def test_out_of_range_wrong_type_and_extra_fields_are_refused(c, change):
    assert predict_one(c, {**TUNDE, **change}).status_code == 422


@needs_model
def test_unknown_country_is_a_clear_422(c):
    r = predict_one(c, {**TUNDE, "country": "USA"})
    assert r.status_code == 422
    assert "USA is outside the training data" in r.json()["detail"] and "NGA" in r.json()["detail"]


@needs_model
def test_unknown_outcome_to_explain_is_refused(c):
    assert predict_one(c, explain="credit_score").status_code == 422


# ---- batch ----------------------------------------------------------------------------------------
@needs_model
def test_batch_keeps_order_and_matches_single_predictions(c):
    r = c.post("/v1/access/predict-batch", json={"profiles": [TUNDE, ADAEZE, WANJIRU]})
    assert r.status_code == 200
    d = r.json()
    assert d["count"] == 3 and "reasons" not in d["results"][0]
    for profile, res in zip([TUNDE, ADAEZE, WANJIRU], d["results"]):
        assert res["probabilities"] == predict_one(c, profile).json()["probabilities"]


@needs_model
def test_batch_can_include_reasons(c):
    d = c.post("/v1/access/predict-batch", json={"profiles": [TUNDE], "include_reasons": True}).json()
    assert len(d["results"][0]["reasons"]) == 3


@needs_model
def test_batch_is_capped(c):
    assert c.post("/v1/access/predict-batch", json={"profiles": [TUNDE] * BATCH_MAX}).status_code == 200
    r = c.post("/v1/access/predict-batch", json={"profiles": [TUNDE] * (BATCH_MAX + 1)})
    assert r.status_code == 422 and "too_long" in r.text
    assert c.post("/v1/access/predict-batch", json={"profiles": []}).status_code == 422


@needs_model
def test_one_bad_profile_fails_the_whole_batch(c):
    r = c.post("/v1/access/predict-batch", json={"profiles": [TUNDE, {**TUNDE, "country": "FRA"}]})
    assert r.status_code == 422 and "FRA" in r.json()["detail"]


# ---- model info, health, ready ---------------------------------------------------------------------
@needs_model
def test_model_endpoint_reports_version_source_metrics_versions_and_hash(c):
    d = c.get("/v1/access/model").json()
    assert d["available"] and d["version"] == "findex2025-v2" and d["trained_on"]
    assert d["source"]["ref"] == "WLD_2024_FINDEX_v02_M" and d["source"]["url"].startswith("https://")
    assert set(d["outcomes"]) == OUTCOMES
    m = d["outcomes"]["borrowed_formal"]["metrics"]
    assert 0.5 < m["grouped_cv"]["auc"] <= m["random_split"]["auc"] < 1
    assert len(m["random_split"]["auc_ci95"]) == 2
    assert {"numpy", "pandas", "scikit-learn", "lightgbm", "joblib"} <= set(d["library_versions"])
    assert len(d["sha256"]) == 64 and d["sha256_matches_manifest"] is True
    assert "not a lending rule" in d["intended_use"]


@needs_model
def test_health_and_ready_with_a_model(c):
    assert c.get("/health").json()["ok"] is True
    r = c.get("/ready")
    assert r.status_code == 200 and r.json() == {"ready": True, "model_version": "findex2025-v2"}


@needs_model
def test_model_is_loaded_at_startup_not_on_first_request():
    predict.reset()
    with TestClient(app):
        assert predict._state["loaded"] and predict._state["bundle"] is not None


def test_without_a_model_file_ready_is_503_and_health_still_200(c, no_model):
    r = c.get("/ready")
    assert r.status_code == 503 and r.json()["ready"] is False and "not found" in r.json()["reason"]
    assert c.get("/health").status_code == 200
    assert predict_one(c).status_code == 503
    assert c.post("/v1/access/predict-batch", json={"profiles": [TUNDE]}).status_code == 503
    assert c.get("/v1/access/model").json()["available"] is False


def test_a_corrupt_model_file_does_not_crash_the_service(c, monkeypatch, tmp_path):
    bad = tmp_path / "bad.joblib"
    bad.write_bytes(b"not a model")
    monkeypatch.setattr(settings, "access_model_path", bad)
    predict.reset()
    try:
        assert c.get("/ready").status_code == 503 and c.get("/health").status_code == 200
    finally:
        monkeypatch.undo()
        predict.reset()


# ---- API key ---------------------------------------------------------------------------------------
@needs_model
def test_api_key_is_required_on_predict_routes_only_when_set(c, monkeypatch):
    monkeypatch.setenv("ML_API_KEY", "test-key-for-this-test-only")
    assert predict_one(c).status_code == 401
    assert c.post("/v1/access/predict", json={"profile": TUNDE}, headers={"X-API-Key": "wrong"}).status_code == 401
    ok = {"X-API-Key": "test-key-for-this-test-only"}
    assert c.post("/v1/access/predict", json={"profile": TUNDE}, headers=ok).status_code == 200
    assert c.post("/v1/access/predict-batch", json={"profiles": [TUNDE]}).status_code == 401
    assert c.post("/decision", json={"record": {"weekly": []}, "profile": TUNDE}).status_code == 401
    assert c.post("/decision", json={"record": {"weekly": []}, "profile": TUNDE}, headers=ok).status_code == 200
    for open_route in ("/health", "/ready", "/v1/access/model", "/access-model"):
        assert c.get(open_route).status_code == 200
    monkeypatch.delenv("ML_API_KEY")
    assert predict_one(c).status_code == 200


# ---- logs, docs, wiring ----------------------------------------------------------------------------
@needs_model
def test_request_log_is_one_json_line_without_personal_fields(c, caplog):
    log = logging.getLogger("kxw.access")
    log.propagate = True
    try:
        with caplog.at_level(logging.INFO, logger="kxw.access"):
            r = predict_one(c)
    finally:
        log.propagate = False
    line = json.loads([m for m in caplog.messages if '"event": "request"' in m][-1])
    assert line["path"] == "/v1/access/predict" and line["status"] == 200 and line["ms"] >= 0
    assert line["model_version"] == "findex2025-v2" and line["request_id"] == r.headers["X-Request-ID"]
    assert set(line) == {"ts", "event", "request_id", "method", "path", "status", "ms", "model_version"}


def test_every_route_has_a_summary_and_request_bodies_have_examples(c):
    spec = c.get("/openapi.json").json()
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            assert op.get("summary"), (method, path)
            body = op.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema", {})
            if "$ref" in body:
                assert spec["components"]["schemas"][body["$ref"].split("/")[-1]].get("examples"), (method, path)
            if method == "get":
                assert "example" in op["responses"]["200"]["content"]["application/json"], path


def test_ml_service_needs_no_database():
    import subprocess, sys
    code = "import sys, app.ml_service; sys.exit(1 if 'sqlalchemy' in sys.modules else 0)"
    assert subprocess.run([sys.executable, "-c", code], cwd=settings.access_model_path.parent.parent).returncode == 0


@needs_model
def test_full_demo_api_serves_the_same_routes():
    with TestClient(full_app) as fc:
        assert fc.get("/ready").status_code == 200
        assert fc.post("/v1/access/predict", json={"profile": TUNDE}).status_code == 200
        assert fc.post("/decision", json={"record": {"weekly": []}, "profile": TUNDE}).status_code == 200
