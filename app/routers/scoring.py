"""Stateless scoring endpoints: /grade, /green-score, /decision, /access-model.
/decision is the route the PHP backend calls; its request and response shape is kept stable."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from ..core.grade import grade, Params
from ..core.green import green_score, decide
from ml.access_model import predict as access
from .access import TUNDE, require_key

router = APIRouter(tags=["scoring"])
WEEKS = [{"week": 0, "kg": 4.1, "missorted_kg": 0.2, "grade_score": 54.0},
         {"week": 1, "kg": 4.3, "missorted_kg": 0.1, "grade_score": 58.0}]


class Bag(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [{
        "kilos": {"plastic": 3, "paper": 2, "organic_food": 6, "residual": 3}, "routes": {}, "missorted_kg": 0.5,
        "burn_share": 0.5}]})
    kilos: dict
    routes: dict = {}
    missorted_kg: float = 0.0
    burn_share: float = 0.5


class Record(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [{"weekly": WEEKS, "role": "collector"}]})
    weekly: list
    role: str = "household"


class DecisionIn(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [
        {"record": {"weekly": WEEKS, "role": "collector"}, "profile": TUNDE},
        {"record": {"weekly": WEEKS, "role": "collector"}, "access_prob": 0.7}]})
    record: Record
    access_prob: float | None = None
    profile: dict | None = None


@router.post("/grade", summary="Waste Climate Grade for one bag")
def post_grade(b: Bag):
    """A to G grade and kg CO2e avoided for a bag, from the versioned emission factors. CO2e avoided, not credits."""
    return grade(b.kilos, b.routes, b.missorted_kg, Params(burn_share=b.burn_share)).__dict__


@router.post("/green-score", summary="Green Credit Score from weekly records")
def post_green(r: Record):
    """0 to 100 score with its parts, from a participant's verified weekly records."""
    return green_score(r.weekly, r.role).__dict__


DECISION_EXAMPLE = {"access_prob": 0.03, "green_score": 71.2, "segment": "Green but invisible",
                    "action": "Offer a starter asset loan backed by the verified waste record",
                    "green_parts": {}, "access_source": "findex2025-v2", "access_cutoff": 0.1,
                    "access_probs": {"account": 0.61, "borrowed_formal": 0.03, "saved_formal": 0.08,
                                     "digital_payment": 0.45}}


@router.post("/decision", summary="Lender 2x2: access against green potential", dependencies=[Depends(require_key)],
             responses={200: {"content": {"application/json": {"example": DECISION_EXAMPLE}}},
                        422: {"description": "No access_prob and no usable profile: a field is missing, the country "
                                             "is outside the training data, or the model is not loaded"}})
def post_decision(d: DecisionIn):
    """Places a participant in the 2x2. Send a `profile` to have the Findex-trained model work out the access
    probability (formal borrowing), or send `access_prob` yourself. The model never guesses a missing answer."""
    g = green_score(d.record.weekly, d.record.role)
    p, source, probs = d.access_prob, "supplied", None
    if p is None:
        if d.profile is None or not access.available():
            raise HTTPException(422, "Send access_prob, or a profile once the access model is trained")
        if bad := access.problems(d.profile):
            raise HTTPException(422, "; ".join(bad))
        probs = {k: round(v, 4) for k, v in access.score([d.profile])[0].items()}
        p, source = probs["borrowed_formal"], access.version()
    out = {**decide(p, g.score, access.cutoff()), "green_parts": g.parts, "access_source": source,
           "access_cutoff": access.cutoff()}
    return {**out, "access_probs": probs} if probs else out


@router.get("/access-model", summary="Which access model is loaded (short form)",
            responses={200: {"content": {"application/json": {"example": {
                "available": True, "version": "findex2025-v2", "model_name": "logistic", "scope": "Sub-Saharan Africa",
                "cutoff": 0.1}}}}})
def get_access_model():
    """Kept for older callers. GET /v1/access/model has the full detail."""
    i = access.info() or {}
    return {"available": access.available(), **{k: i[k] for k in ("version", "model_name", "scope", "source", "cutoff") if k in i}}
