"""POST /decision with the Findex-trained access model: scores a profile, refuses to guess, works without the file."""
import pytest
from fastapi.testclient import TestClient
from app.config import settings
from app.main import app
from ml.access_model import predict

c = TestClient(app)
RECORD = {"weekly": [], "role": "collector"}
# Tunde: a cash-only collector in Lagos. No digital payments, no internet.
TUNDE = {"country": "NGA", "age": 34, "female": 0, "educ": 2, "inc_q": 2, "emp_in": 1, "urban": 1,
         "mobile": 1, "internet": 0, "digital_pay": 0}

needs_model = pytest.mark.skipif(not settings.access_model_path.exists(),
                                 reason="models/access_model.joblib not trained (make train)")


def decision(**body):
    return c.post("/decision", json={"record": RECORD, **body})


@pytest.fixture
def no_model(monkeypatch, tmp_path):
    """Point the API at a model file that does not exist, then restore the real one."""
    monkeypatch.setattr(settings, "access_model_path", tmp_path / "missing.joblib")
    predict.reset()
    yield
    monkeypatch.undo()
    predict.reset()


@needs_model
def test_profile_is_scored_by_the_trained_model():
    r = decision(profile=TUNDE)
    assert r.status_code == 200
    d = r.json()
    assert 0 < d["access_prob"] < 1
    assert d["access_source"] == predict.version() == "findex2025-v2"
    assert d["access_cutoff"] == pytest.approx(predict.cutoff())
    assert d["segment"] and d["action"] and "green_parts" in d


@needs_model
def test_response_keeps_every_key_the_php_backend_reads():
    """Backwards compatibility: these keys and types must not change. New keys may be added."""
    d = decision(profile=TUNDE).json()
    assert {"access_prob", "green_score", "segment", "action", "green_parts", "access_source", "access_cutoff"} <= set(d)
    assert isinstance(d["access_prob"], float) and isinstance(d["segment"], str) and isinstance(d["green_parts"], dict)
    assert d["access_prob"] == pytest.approx(d["access_probs"]["borrowed_formal"], abs=1e-3)
    assert set(decision(access_prob=0.4).json()) == {"access_prob", "green_score", "segment", "action", "green_parts",
                                                     "access_source", "access_cutoff"}


@needs_model
def test_cash_only_collector_scores_below_the_access_line():
    d = decision(profile=TUNDE).json()
    assert d["access_prob"] < d["access_cutoff"]
    assert d["segment"] in ("Building history", "Green but invisible")


@needs_model
def test_digital_payments_are_associated_with_a_higher_probability():
    cash = decision(profile=TUNDE).json()["access_prob"]
    digital = decision(profile={**TUNDE, "digital_pay": 1}).json()["access_prob"]
    assert digital > cash


@needs_model
def test_same_profile_gives_the_same_answer():
    assert decision(profile=TUNDE).json() == decision(profile=TUNDE).json()


@needs_model
def test_education_and_income_are_optional():
    slim = {k: v for k, v in TUNDE.items() if k not in ("educ", "inc_q")}
    assert decision(profile=slim).status_code == 200


@needs_model
def test_loose_input_types_are_accepted():
    loose = {**TUNDE, "country": "nga", "age": "34", "female": False, "mobile": True, "digital_pay": "0"}
    assert decision(profile=loose).json()["access_prob"] == decision(profile=TUNDE).json()["access_prob"]


@needs_model
@pytest.mark.parametrize("field", predict.REQUIRED)
def test_missing_required_field_is_refused_not_guessed(field):
    r = decision(profile={k: v for k, v in TUNDE.items() if k != field})
    assert r.status_code == 422
    assert f"missing field: {field}" in r.json()["detail"]


@needs_model
def test_empty_profile_is_refused():
    assert decision(profile={}).status_code == 422


@needs_model
def test_country_outside_training_data_is_refused():
    r = decision(profile={**TUNDE, "country": "USA"})
    assert r.status_code == 422
    assert "outside the training data" in r.json()["detail"]


@needs_model
def test_supplied_probability_wins_over_the_profile():
    d = decision(access_prob=0.9, profile=TUNDE).json()
    assert d["access_prob"] == 0.9 and d["access_source"] == "supplied"


@needs_model
def test_access_model_endpoint_names_the_source():
    d = c.get("/access-model").json()
    assert d["available"] and d["version"] == "findex2025-v2"
    assert d["source"]["ref"] == "WLD_2024_FINDEX_v02_M"


def test_without_model_file_a_profile_gets_a_clear_422(no_model):
    r = decision(profile=TUNDE)
    assert r.status_code == 422
    assert "access_prob" in r.json()["detail"]


def test_without_model_file_a_supplied_probability_still_works(no_model):
    d = decision(access_prob=0.7).json()
    assert d["access_prob"] == 0.7 and d["access_source"] == "supplied" and d["access_cutoff"] is None
    assert c.get("/access-model").json() == {"available": False}


def test_neither_probability_nor_profile_is_a_422():
    assert decision().status_code == 422
