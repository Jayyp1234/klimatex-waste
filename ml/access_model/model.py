"""The scorer the API runs. A trained model is stored as a plain dict (numbers, strings, lists), not as a
pickled scikit-learn object, so the file loads the same on any machine. Serving needs numpy, and LightGBM only
when the shipped model is a LightGBM one.

spec = {
  "kind": "logistic" | "lightgbm",
  "features": [...],                       raw inputs this outcome uses
  "age": {"mean": m, "std": s},            standardisation for age
  "levels": {feature: [level, ...]},       one indicator column per level, in this order
  "coef": [...], "intercept": b            logistic only (one coefficient per column)
  "booster": "<LightGBM model string>"     lightgbm only
  "col_mean": [...],                       weighted training mean of each column (logistic reasons)
  "calib": {"a": a, "b": b},               calibrated p = sigmoid(a * raw_logit + b)
}
"""
import numpy as np
import pandas as pd


def columns(spec: dict) -> list[tuple[str, str | None]]:
    """(feature, level) for every model column; level is None for age."""
    cols = [("age", None)] if "age" in spec["features"] else []
    return cols + [(f, lvl) for f in spec["features"] if f != "age" for lvl in spec["levels"][f]]


def encode(spec: dict, X: pd.DataFrame) -> np.ndarray:
    """Prepared profiles (features.prepare) -> model matrix. An unseen level becomes all zeros for that input."""
    parts = []
    if "age" in spec["features"]:
        parts.append(((X["age"].to_numpy(float) - spec["age"]["mean"]) / spec["age"]["std"])[:, None])
    for f in spec["features"]:
        if f != "age":
            v = X[f].to_numpy(object)
            parts.append(np.stack([(v == lvl) for lvl in spec["levels"][f]], axis=1).astype(float))
    return np.hstack(parts)


class Scorer:
    def __init__(self, spec: dict):
        self.spec, self.cols = spec, columns(spec)
        self.features = spec["features"]
        self._booster = None
        if spec["kind"] == "lightgbm":
            import lightgbm as lgb
            self._booster = lgb.Booster(model_str=spec["booster"])
        else:
            self._coef = np.asarray(spec["coef"], float)
            self._mean = np.asarray(spec["col_mean"], float)

    def _raw(self, M: np.ndarray) -> np.ndarray:
        if self._booster is not None:
            return self._booster.predict(M, raw_score=True, num_threads=1)
        return M @ self._coef + self.spec["intercept"]

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        """Calibrated probability for each prepared profile."""
        c = self.spec["calib"]
        return 1.0 / (1.0 + np.exp(-(c["a"] * self._raw(encode(self.spec, X)) + c["b"])))

    def contributions(self, X: pd.DataFrame) -> pd.DataFrame:
        """SHAP values in log-odds, summed per raw input. Positive = pushes this person's probability up
        compared with the average adult in the training data. Exact for both model kinds."""
        M = encode(self.spec, X)
        if self._booster is not None:
            sv = self._booster.predict(M, pred_contrib=True, num_threads=1)[:, :-1]
        else:
            sv = (M - self._mean) * self._coef
        sv = sv * self.spec["calib"]["a"]
        out = {}
        for j, (f, _) in enumerate(self.cols):
            out[f] = out.get(f, 0) + sv[:, j]
        return pd.DataFrame(out, index=X.index)
