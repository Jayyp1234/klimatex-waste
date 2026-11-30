"""Versioned access-model API: /v1/access/predict, /v1/access/predict-batch, /v1/access/model.
Plus /ready. The models are trained on real Global Findex 2025 data; see reports/access_model/MODEL_CARD.md."""
import hmac
import os
from enum import IntEnum
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from ml.access_model import predict as access
from ml.access_model.features import HEADLINE, OUTCOMES

BATCH_MAX = int(os.getenv("ACCESS_BATCH_MAX", "200"))
NOTE = "A screening signal, not a lending rule. Associations in survey data, not causes."
Outcome = Literal["account", "borrowed_formal", "saved_formal", "digital_payment"]


class Education(IntEnum):
    primary_or_less = 1
    secondary = 2
    tertiary_or_more = 3


TUNDE = {"country": "NGA", "age": 34, "female": 0, "educ": 2, "inc_q": 2, "emp_in": 1, "urban": 1, "mobile": 1,
         "internet": 0, "digital_pay": 0}
ADAEZE = {"country": "NGA", "age": 29, "female": 1, "educ": 3, "inc_q": 4, "emp_in": 1, "urban": 1, "mobile": 1,
          "internet": 1, "digital_pay": 1}


class Profile(BaseModel):
    """One adult. No names, phone numbers or IDs: extra fields are rejected."""
    model_config = ConfigDict(extra="forbid", json_schema_extra={"examples": [TUNDE]})

    country: str = Field(min_length=3, max_length=3, pattern="^[A-Za-z]{3}$",
                         description="ISO3 code of a Sub-Saharan African economy in the training data, e.g. NGA")
    age: int = Field(ge=15, le=99, description="Age in years (the survey covers adults 15 and over)")
    female: Literal[0, 1] = Field(description="1 = female, 0 = male")
    educ: Education | None = Field(None, description="1 primary or less, 2 secondary, 3 tertiary or more. Optional")
    inc_q: Literal[1, 2, 3, 4, 5] | None = Field(None, description="Household income fifth within the country, "
                                                                   "1 poorest to 5 richest. Optional")
    emp_in: Literal[0, 1] = Field(description="1 = in the workforce")
    urban: Literal[0, 1] = Field(description="1 = urban, 0 = rural")
    mobile: Literal[0, 1] = Field(description="1 = has a mobile phone")
    internet: Literal[0, 1] = Field(description="1 = used the internet in the past three months")
    digital_pay: Literal[0, 1] = Field(description="1 = made or received a digital payment in the past 12 months")

    @field_validator("country")
    @classmethod
    def _upper(cls, v: str) -> str:
        return v.upper()

    def as_dict(self) -> dict:
        d = self.model_dump()
        d["educ"] = int(d["educ"]) if d["educ"] is not None else None
        return d


class Reason(BaseModel):
    feature: str
    label: str
    direction: Literal["higher", "lower"]
    shap_log_odds: float = Field(description="SHAP value in log-odds; positive pushes the probability up")
    text: str = Field(description="Plain-language association, never a cause")


class Prediction(BaseModel):
    probabilities: dict[str, float] = Field(description="Calibrated probability for each outcome")
    above_cutoff: dict[str, bool] = Field(description="Whether each probability is at or above that outcome's cutoff")
    reasons: list[Reason] | None = Field(None, description="Top inputs for `explain`, from SHAP, as associations")


class PredictOut(Prediction):
    model_config = ConfigDict(protected_namespaces=(), json_schema_extra={"examples": [{
        "model_version": "findex2025-v2",
        "probabilities": {"account": 0.61, "borrowed_formal": 0.03, "saved_formal": 0.08, "digital_payment": 0.45},
        "above_cutoff": {"account": False, "borrowed_formal": False, "saved_formal": False, "digital_payment": False},
        "cutoffs": {"account": 0.66, "borrowed_formal": 0.1, "saved_formal": 0.3, "digital_payment": 0.6},
        "explain": "borrowed_formal",
        "reasons": [{"feature": "digital_pay", "label": "Made or received a digital payment", "direction": "lower",
                     "shap_log_odds": -0.85, "text": "Not having made or received a digital payment is associated "
                                                     "with a lower chance of formal borrowing."}],
        "note": NOTE}]})
    model_version: str
    cutoffs: dict[str, float] = Field(description="Median predicted probability per outcome: a relative line")
    explain: str
    note: str = NOTE


class PredictIn(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_extra={"examples": [{"profile": TUNDE, "explain": "borrowed_formal"}]})
    profile: Profile
    explain: Outcome = Field(HEADLINE, description="Which outcome the reasons are for")


class BatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_extra={"examples": [{"profiles": [TUNDE, ADAEZE], "include_reasons": False}]})
    profiles: list[Profile] = Field(min_length=1, max_length=BATCH_MAX, description=f"1 to {BATCH_MAX} profiles")
    include_reasons: bool = Field(False, description="Add the top 3 reasons to each result (slower)")
    explain: Outcome = HEADLINE


class BatchOut(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    model_version: str
    count: int
    cutoffs: dict[str, float]
    explain: str
    results: list[Prediction]
    note: str = NOTE


def require_key(x_api_key: str | None = Header(None, description="Needed only when the service sets ML_API_KEY")):
    """Optional API key: when ML_API_KEY is set, predict routes need a matching X-API-Key header."""
    key = os.getenv("ML_API_KEY")
    if key and not (x_api_key and hmac.compare_digest(x_api_key.encode(), key.encode())):
        raise HTTPException(401, "Missing or wrong X-API-Key header")


def require_model():
    if not access.available():
        raise HTTPException(503, f"Access model not loaded ({access.error()})")


def check_countries(profiles: list[Profile]):
    known = access.countries()
    bad = sorted({p.country for p in profiles if p.country not in known})
    if bad:
        raise HTTPException(422, f"country {', '.join(bad)} is outside the training data "
                                 f"(Sub-Saharan Africa): {', '.join(known)}")


def _one(profile: dict, probs: dict, cuts: dict, explain: str | None) -> dict:
    return {"probabilities": {k: round(v, 4) for k, v in probs.items()},
            "above_cutoff": {k: v >= cuts[k] for k, v in probs.items()},
            "reasons": access.reasons(profile, explain) if explain else None}


router = APIRouter(prefix="/v1/access", tags=["access model v1"])
ERRORS = {401: {"description": "ML_API_KEY is set and the X-API-Key header is missing or wrong"},
          422: {"description": "A field is missing, out of range or not allowed, or the country is outside the training data"},
          503: {"description": "The model file is not loaded"}}


@router.post("/predict", response_model=PredictOut, responses=ERRORS, dependencies=[Depends(require_key), Depends(require_model)],
             summary="Score one profile")
def predict(body: PredictIn):
    """Probability of each outcome (has an account, borrowed formally, saved formally, used digital payments) for
    one adult, with the three inputs most associated with the result. Missing answers are never guessed."""
    check_countries([body.profile])
    p, cuts = body.profile.as_dict(), access.cutoffs()
    return {"model_version": access.version(), "cutoffs": cuts, "explain": body.explain,
            **_one(p, access.score([p])[0], cuts, body.explain)}


@router.post("/predict-batch", response_model=BatchOut, responses=ERRORS, response_model_exclude_none=True,
             dependencies=[Depends(require_key), Depends(require_model)], summary="Score many profiles")
def predict_batch(body: BatchIn):
    """Same as /predict for up to ACCESS_BATCH_MAX profiles (default 200). Results keep the order sent."""
    check_countries(body.profiles)
    ps, cuts = [p.as_dict() for p in body.profiles], access.cutoffs()
    explain = body.explain if body.include_reasons else None
    return {"model_version": access.version(), "count": len(ps), "cutoffs": cuts, "explain": body.explain,
            "results": [_one(p, s, cuts, explain) for p, s in zip(ps, access.score(ps))]}


MODEL_EXAMPLE = {"available": True, "version": "findex2025-v2", "model_name": "logistic", "trained_on": "2026-11-30",
                 "scope": "Sub-Saharan Africa", "headline_outcome": "borrowed_formal",
                 "source": {"name": "World Bank, Global Findex Database 2025 (individual microdata)",
                            "ref": "WLD_2024_FINDEX_v02_M", "url": "https://microdata.worldbank.org/index.php/catalog/7860"},
                 "sha256": "<64 hex characters>", "sha256_matches_manifest": True,
                 "library_versions": {"numpy": "2.5.5", "scikit-learn": "1.9.1"},
                 "intended_use": "A screening signal, not a lending rule."}


@router.get("/model", summary="Which model is loaded",
            responses={200: {"content": {"application/json": {"example": MODEL_EXAMPLE}}}})
def model():
    """Version, training date, data source, outcome definitions, validation metrics with 95% intervals, cutoffs,
    library versions and the SHA-256 of the model file."""
    return {"available": access.available(), **(access.info() or {"error": access.error()}),
            "batch_max": BATCH_MAX, "outcome_keys": list(OUTCOMES)}


ops = APIRouter(tags=["ops"])


@ops.get("/ready", summary="Ready to score",
         responses={200: {"content": {"application/json": {"example": {"ready": True, "model_version": "findex2025-v2"}}}},
                    503: {"content": {"application/json": {"example": {"ready": False, "reason": "model file not found"}}}}})
def ready(response: Response):
    """200 only when the access model is loaded. Use this as the Railway health check."""
    if access.available():
        return {"ready": True, "model_version": access.version()}
    response.status_code = 503
    return {"ready": False, "reason": access.error()}
