"""Loads the trained access models (models/access_model.joblib) once and scores profiles for the API.
Safe when no model file exists: available() is False and the API says so instead of guessing."""
import hashlib
import json
import logging

import joblib
import pandas as pd

from app.config import settings
from .features import DEFAULT_AGE, HEADLINE, LABELS, OUTCOMES, describe, prepare
from .model import Scorer

log = logging.getLogger("kxw.access")
REQUIRED = ["country", "age", "female", "emp_in", "urban", "mobile", "internet", "digital_pay"]  # educ, inc_q optional
_state: dict = {"loaded": False, "bundle": None, "scorers": {}, "sha256": None, "sha256_matches_manifest": None,
                "error": None}


def load(force: bool = False) -> bool:
    """Read the model file once. Called at API startup; later calls are free. Returns True when a model is ready."""
    if _state["loaded"] and not force:
        return _state["bundle"] is not None
    _state.update(loaded=True, bundle=None, scorers={}, sha256=None, sha256_matches_manifest=None, error=None)
    path = settings.access_model_path
    if not path.exists():
        _state["error"] = f"model file not found: {path.name}"
        return False
    try:
        b = joblib.load(path)
        if "specs" not in b:
            raise ValueError("model file is an older format; retrain with `make train`")
        _state["scorers"] = {k: Scorer(s) for k, s in b["specs"].items()}
        _state["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        manifest = path.with_suffix(".manifest.json")
        if manifest.exists():
            _state["sha256_matches_manifest"] = json.loads(manifest.read_text()).get("sha256") == _state["sha256"]
            if not _state["sha256_matches_manifest"]:
                log.warning("access model file does not match its manifest hash")
        _state["bundle"] = b
        return True
    except Exception as e:  # a model file that will not load must not take the API down
        _state["error"] = f"{type(e).__name__}: {e}"
        log.error("access model not loaded: %s", _state["error"])
        return False


def reset():
    """Forget the loaded model (tests, or after replacing the file)."""
    _state.update(loaded=False, bundle=None, scorers={})


def _bundle():
    load()
    return _state["bundle"]


def available() -> bool:
    return _bundle() is not None


def error() -> str | None:
    load()
    return _state["error"]


def version() -> str | None:
    b = _bundle()
    return b["version"] if b else None


def countries() -> dict:
    b = _bundle()
    return b["countries"] if b else {}


def cutoff() -> float | None:
    """The line between 'high' and 'low' access for the headline outcome (formal borrowing)."""
    b = _bundle()
    return b["cutoff"] if b else None


def cutoffs() -> dict:
    b = _bundle()
    return dict(b["cutoffs"]) if b else {}


def problems(profile: dict) -> list[str]:
    """Why this profile cannot be scored honestly. Empty list = fine. The model never guesses a missing answer."""
    out = [f"missing field: {k}" for k in REQUIRED if profile.get(k) in (None, "")]
    known = countries()
    c = str(profile.get("country") or "").strip().upper()
    if c and c not in known:
        out.append(f"country {c} is outside the training data ({_bundle().get('scope')}): {', '.join(known)}")
    return out


def score(profiles: list[dict]) -> list[dict]:
    """Calibrated probability of every outcome for each profile: [{outcome: probability}, ...]."""
    X = prepare(pd.DataFrame(profiles), _bundle().get("age_fill", DEFAULT_AGE))
    cols = {k: s.predict(X) for k, s in _state["scorers"].items()}
    return [{k: float(v[i]) for k, v in cols.items()} for i in range(len(profiles))]


def reasons(profile: dict, outcome: str = HEADLINE, top: int = 3) -> list[dict]:
    """The inputs that move this person's probability most, from SHAP values, worded as associations."""
    b = _bundle()
    X = prepare(pd.DataFrame([profile]), b.get("age_fill", DEFAULT_AGE))
    c = _state["scorers"][outcome].contributions(X).iloc[0]
    out = []
    for f in c.abs().sort_values(ascending=False).index[:top]:
        direction = "higher" if c[f] > 0 else "lower"
        out.append({"feature": f, "label": LABELS[f], "direction": direction, "shap_log_odds": round(float(c[f]), 3),
                    "text": f"{describe(f, X[f].iloc[0], b['countries'])} is associated with a {direction} chance of "
                            f"{OUTCOMES[outcome]['phrase']}."})
    return out


def probability(profile: dict) -> float:
    """Probability of formal borrowing for one profile dict (the number POST /decision uses)."""
    return score([profile])[0][HEADLINE]


def probabilities(profiles: pd.DataFrame) -> list[float]:
    """Formal-borrowing probability for many profiles at once (one row each). Used by the dashboard."""
    X = prepare(profiles, _bundle().get("age_fill", DEFAULT_AGE))
    return _state["scorers"][HEADLINE].predict(X).tolist()


def info() -> dict | None:
    """Everything a caller needs to know about the loaded model. No model -> None."""
    b = _bundle()
    if not b:
        return None
    return {"version": b["version"], "model_name": b["model_name"], "trained_on": b["trained_on"], "scope": b["scope"],
            "source": b["source"], "headline_outcome": b["headline"], "cutoff": b["cutoff"], "cutoffs": b["cutoffs"],
            "countries": b["countries"], "outcomes": b["outcomes"], "library_versions": b["versions"],
            "sha256": _state["sha256"], "sha256_matches_manifest": _state["sha256_matches_manifest"],
            "intended_use": b["intended_use"]}
