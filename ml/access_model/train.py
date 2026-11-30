"""Access models on Global Findex 2025 microdata: one calibrated model per outcome in the brief
("qualify for, access or use" formal finance). See reports/access_model/MODEL_CARD.md for the write-up.

Usage:
  python -m ml.access_model.train --data data/findex/findex2025.csv [--countries SSA | ALL | NGA,GHA,KEN]

Data: World Bank, Global Findex Database 2025 individual microdata, ref WLD_2024_FINDEX_v02_M
      https://microdata.worldbank.org/index.php/catalog/7860  (survey fieldwork 2024)
Variable names were checked against the 2025 codebook (metadata export of catalog 7860).

Validation: a random 75/25 split AND 5-fold cross-validation grouped by country (every country is scored by a
model that never saw it). Logistic regression and a tuned LightGBM run under the same scheme; the winner on
grouped CV ships. Everything is survey-weighted. Findings are associations in survey data, not causal effects.
"""
import argparse
import hashlib
import json
import platform
from datetime import date
from pathlib import Path

import joblib
import lightgbm
import numpy as np
import pandas as pd
import sklearn
from lightgbm import LGBMClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupKFold, StratifiedKFold, train_test_split

from .features import BASE, FEATURES, HEADLINE, LABELS, OUTCOMES, prepare
from .model import Scorer, columns, encode

# ---- Global Findex 2025 column names (confirmed against the codebook) ---------------------------
VAR = {
    "country": "economycode",
    "weight": "wgt",
    "female": "female",            # 1 female, 2 male
    "age": "age",
    "educ": "educ",                # 1 primary or less, 2 secondary, 3 tertiary or more
    "inc_q": "inc_q",              # within-economy household income quintile 1-5
    "emp_in": "emp_in",            # 1 in workforce, 2 out
    "urban": "urbanicity",         # 1 rural, 2 urban
    "mobile": "con1",              # has a mobile phone: 1 yes, 2 no, 3 DK, 4 refused
    "internet": "internet_use",    # 0/1
    "digital_pay": "anydigpayment",  # made or received a digital payment: 0/1
    "borrow_fi": "fin22a",         # borrowed from a bank or similar FI: 1 yes, 2 no, 3 DK, 4 refused
    "borrow_mm": "fin22a_1",       # borrowed from a mobile money provider (asked of mobile money users)
    "save_fi": "fin17a",           # saved at a bank or similar FI
    "save_mm": "fin17b",           # saved using a mobile money account (asked of mobile money users)
}
SOURCE = {
    "name": "World Bank, Global Findex Database 2025 (individual microdata)",
    "ref": "WLD_2024_FINDEX_v02_M",
    "url": "https://microdata.worldbank.org/index.php/catalog/7860",
    "doi": "https://doi.org/10.48529/bk9n-8r43",
    "fieldwork_year": 2024,
}
# -------------------------------------------------------------------------------------------------

OUT = Path("reports/access_model")
MODEL_PATH = Path("models/access_model.joblib")
VERSION = "findex2025-v2"
SEED = 7
N_BOOT = 200
INTENDED_USE = "A screening signal, not a lending rule."


def yes12(s: pd.Series) -> pd.Series:
    """Findex question coding: 1 yes, 2 no, 3 don't know, 4 refused. Yes -> 1, everything else answered -> 0."""
    return s.map({1: 1.0, 2: 0.0, 3: 0.0, 4: 0.0})


def read(path: str) -> pd.DataFrame:
    return pd.read_stata(path, convert_categoricals=False) if path.endswith(".dta") else pd.read_csv(path, low_memory=False)


def tidy(df: pd.DataFrame) -> pd.DataFrame:
    """Raw Findex columns -> profile-shaped columns (see features.py) + one y_<outcome> per outcome."""
    v = VAR
    out = pd.DataFrame({
        "country": df[v["country"]], "economy": df["economy"], "region": df["regionwb"], "weight": df[v["weight"]],
        "age": df[v["age"]],
        "female": df[v["female"]].map({1: 1.0, 2: 0.0}),
        "educ": df[v["educ"]], "inc_q": df[v["inc_q"]],
        "emp_in": df[v["emp_in"]].map({1: 1.0, 2: 0.0}),
        "urban": df[v["urban"]].map({2: 1.0, 1: 0.0}),
        "mobile": yes12(df[v["mobile"]]),
        "internet": df[v["internet"]].astype("float"),
        "digital_pay": df[v["digital_pay"]].astype("float"),
        "account": df["account"].astype("float"),
        "borrowed_any": df["borrowed"].astype("float"),
    })
    # The mobile money questions are only asked of mobile money users: no answer there means "did not".
    fi, mm = yes12(df[v["borrow_fi"]]), yes12(df[v["borrow_mm"]]).fillna(0.0)
    out["y_borrowed_formal"] = np.fmax(fi, mm).where(fi.notna())
    sfi, smm = yes12(df[v["save_fi"]]), yes12(df[v["save_mm"]]).fillna(0.0)
    out["y_saved_formal"] = np.fmax(sfi, smm).where(sfi.notna())
    out["y_account"] = out["account"]
    out["y_digital_payment"] = out["digital_pay"]
    out["target"] = out["y_borrowed_formal"]
    return out.dropna(subset=["target", "weight"])


def wmean(x, w) -> float:
    return float(np.average(x, weights=w))


def wmedian(x, w) -> float:
    o = np.argsort(x)
    c = np.cumsum(np.asarray(w)[o])
    return float(np.asarray(x)[o][np.searchsorted(c, c[-1] / 2)])


def country_comparison(t: pd.DataFrame) -> pd.DataFrame:
    """Descriptive, weighted, every economy in the file that was asked the borrowing questions. No model."""
    rows = []
    for (code, eco, reg), g in t.groupby(["country", "economy", "region"]):
        f, m = g[g.female == 1], g[g.female == 0]
        r = {"country": code, "economy": eco, "region": reg, "n": len(g),
             "formal_borrowing": wmean(g.target, g.weight), "any_borrowing": wmean(g.borrowed_any.fillna(0), g.weight),
             "account": wmean(g.account, g.weight), "digital_payment": wmean(g.digital_pay.fillna(0), g.weight),
             "formal_saving": wmean(g.y_saved_formal.fillna(0), g.weight),
             "mobile_phone": wmean(g.mobile.fillna(0), g.weight), "internet": wmean(g.internet.fillna(0), g.weight),
             "formal_borrowing_women": wmean(f.target, f.weight) if len(f) else np.nan,
             "formal_borrowing_men": wmean(m.target, m.weight) if len(m) else np.nan}
        r["gender_gap_pp"] = 100 * (r["formal_borrowing_men"] - r["formal_borrowing_women"])
        rows.append(r)
    return pd.DataFrame(rows).round(4).sort_values("formal_borrowing", ascending=False)


def profile_shares(df: pd.DataFrame) -> dict:
    """Weighted shares of each input among urban adults, per country. Aggregates only, no respondent rows.
    Used to draw synthetic pilot profiles that look like the real population (ml/access_model/profiles.py)."""
    out = {}
    for c, g in df[df.urban == 1].groupby("country"):
        w = g.weight
        share = lambda col: {str(int(k)): round(float(w[g[col] == k].sum() / w[g[col].notna()].sum()), 4)
                             for k in sorted(g[col].dropna().unique())}
        combo = g.digital_pay.fillna(0).astype(int).astype(str) + g.internet.fillna(0).astype(int).astype(str) \
            + g.mobile.fillna(0).astype(int).astype(str)
        srt = g.sort_values("age")
        cum = srt.weight.cumsum() / srt.weight.sum()
        out[c] = {"n_urban": int(len(g)), "female": share("female"), "educ": share("educ"), "inc_q": share("inc_q"),
                  "emp_in": share("emp_in"),
                  "digital_pay_internet_mobile": {k: round(float(w[combo == k].sum() / w.sum()), 4)
                                                  for k in sorted(combo.unique())},
                  "age_deciles": [float(srt.age[cum >= q].iloc[0]) for q in np.arange(0.05, 1, 0.1)]}
    return out


# ---- fitting ------------------------------------------------------------------------------------
LGBM_DEFAULT = {"n_estimators": 300, "learning_rate": 0.05, "num_leaves": 8, "min_child_samples": 50,
                "subsample": 0.8, "subsample_freq": 1, "colsample_bytree": 0.8, "reg_lambda": 1.0}


def _fit_raw(kind: str, M, y, w, params: dict):
    """Fit on a model matrix; return (fitted estimator, function M -> raw log-odds)."""
    if kind == "logistic":
        m = LogisticRegression(max_iter=3000).fit(M, y, sample_weight=w)
        return m, m.decision_function
    m = LGBMClassifier(**params, random_state=SEED, deterministic=True, force_row_wise=True, n_jobs=4, verbose=-1)
    m.fit(M, y, sample_weight=w)
    return m, lambda A: m.predict(A, raw_score=True)


def fit_spec(kind: str, X: pd.DataFrame, y, w, features: list, params: dict) -> dict:
    """Train one calibrated model and return it as a plain spec (see model.py)."""
    y, w = np.asarray(y), np.asarray(w)
    spec = {"kind": kind, "features": list(features),
            "age": {"mean": float(np.average(X.age, weights=w)), "std": float(X.age.std())},
            "levels": {f: sorted(X[f].unique().tolist()) for f in features if f != "age"}}
    M = encode(spec, X)
    # Platt scaling on out-of-fold scores: the calibration never sees a score the model made on its own training rows
    oof = np.zeros(len(y))
    for tr, va in StratifiedKFold(3, shuffle=True, random_state=SEED).split(M, y):
        oof[va] = _fit_raw(kind, M[tr], y[tr], w[tr], params)[1](M[va])
    cal = LogisticRegression(C=1e6, max_iter=1000).fit(oof[:, None], y, sample_weight=w)
    spec["calib"] = {"a": float(cal.coef_[0, 0]), "b": float(cal.intercept_[0])}
    m, _ = _fit_raw(kind, M, y, w, params)
    spec["col_mean"] = np.average(M, axis=0, weights=w).tolist()
    if kind == "logistic":
        spec["coef"], spec["intercept"] = m.coef_[0].tolist(), float(m.intercept_[0])
    else:
        spec["booster"] = m.booster_.model_to_string()
    return spec


def tune_lightgbm(X, y, w, groups, features) -> tuple[dict, list]:
    """Small random search, scored by grouped-CV AUC (countries held out). Returns the best params and the log."""
    rng = np.random.default_rng(SEED)
    grid = {"num_leaves": [4, 8, 15, 31], "learning_rate": [0.03, 0.05, 0.1], "n_estimators": [150, 300, 600],
            "min_child_samples": [20, 50, 100], "reg_lambda": [0.0, 1.0, 5.0], "colsample_bytree": [0.6, 0.8, 1.0]}
    trials = [dict(LGBM_DEFAULT)] + [{**LGBM_DEFAULT, **{k: v[rng.integers(len(v))] for k, v in grid.items()}}
                                     for _ in range(9)]
    spec = {"features": list(features), "age": {"mean": float(X.age.mean()), "std": float(X.age.std())},
            "levels": {f: sorted(X[f].unique().tolist()) for f in features if f != "age"}}
    M, y, w = encode(spec, X), np.asarray(y), np.asarray(w)
    log = []
    for p in trials:
        oof = np.zeros(len(y))
        for tr, va in GroupKFold(5).split(M, y, groups):
            oof[va] = _fit_raw("lightgbm", M[tr], y[tr], w[tr], p)[1](M[va])
        log.append({**p, "grouped_cv_auc": round(roc_auc_score(y, oof, sample_weight=w), 4)})
    best = max(log, key=lambda r: r["grouped_cv_auc"])
    return {k: best[k] for k in LGBM_DEFAULT}, log


# ---- metrics ------------------------------------------------------------------------------------
def deciles(y, p, w) -> pd.DataFrame:
    d = pd.DataFrame({"p": p, "y": y, "w": w})
    d["bin"] = pd.qcut(d.p, 10, labels=False, duplicates="drop")
    return d.groupby("bin").apply(lambda g: pd.Series({
        "predicted": wmean(g.p, g.w), "actual": wmean(g.y, g.w), "n": len(g)}), include_groups=False).reset_index()


def point(y, p, w) -> dict:
    c = deciles(y, p, w)
    return {"auc": roc_auc_score(y, p, sample_weight=w), "pr_auc": average_precision_score(y, p, sample_weight=w),
            "brier": brier_score_loss(y, p, sample_weight=w),
            "calibration_gap": float((c.predicted - c.actual).abs().mean())}


def with_intervals(y, p, w, clusters=None) -> dict:
    """Point estimates plus bootstrap 95% intervals. With `clusters`, whole countries are resampled."""
    y, p, w = np.asarray(y), np.asarray(p), np.asarray(w)
    rng = np.random.default_rng(SEED)
    est, draws = point(y, p, w), {"auc": [], "pr_auc": [], "brier": []}
    by = None if clusters is None else {c: np.flatnonzero(np.asarray(clusters) == c) for c in np.unique(clusters)}
    for _ in range(N_BOOT):
        if by is None:
            i = rng.integers(0, len(y), len(y))
        else:
            i = np.concatenate([by[c] for c in rng.choice(list(by), len(by))])
        if y[i].min() == y[i].max():
            continue
        draws["auc"].append(roc_auc_score(y[i], p[i], sample_weight=w[i]))
        draws["pr_auc"].append(average_precision_score(y[i], p[i], sample_weight=w[i]))
        draws["brier"].append(brier_score_loss(y[i], p[i], sample_weight=w[i]))
    out = {k: round(float(v), 4) for k, v in est.items()}
    for k, d in draws.items():
        out[k + "_ci95"] = [round(float(np.percentile(d, 2.5)), 4), round(float(np.percentile(d, 97.5)), 4)]
    out["base_rate"] = round(wmean(y, w), 4)
    return out


# ---- model card ---------------------------------------------------------------------------------
def fmt(m: dict, k: str) -> str:
    lo, hi = m[k + "_ci95"]
    return f"{m[k]:.3f} ({lo:.3f} to {hi:.3f})"


def model_card(s: dict) -> str:
    L = [f"# Model card: KlimateX Waste access models ({s['version']})", "",
         f"Trained {s['trained_on']}. {INTENDED_USE}", "",
         "## What it does", "",
         "Four models, one for each part of the brief's question: who is likely to *access*, *qualify for* or *use* "
         "formal financial services. Each returns a probability for an adult with a given profile.", "",
         "| Outcome | Brief | Definition | Share of adults |", "| --- | --- | --- | --- |"]
    for k, o in OUTCOMES.items():
        L.append(f"| `{k}` | {o['brief']} | {o['definition']} | {100 * s['outcomes'][k]['base_rate']:.1f}% |")
    L += ["", "## Data", "",
          f"{SOURCE['name']}, ref `{SOURCE['ref']}`, fieldwork {SOURCE['fieldwork_year']}. {SOURCE['url']} "
          f"(DOI {SOURCE['doi']}).",
          f"The file has {s['rows_in_file_total']:,} respondents. {s['rows_in_file']:,} in {s['economies_in_file']} "
          f"economies were asked the formal borrowing questions. The models use the {s['rows_modelled']:,} "
          f"respondents in {s['economies_modelled']} economies of {s['scope']}. All figures use the survey weights.",
          "The terms of use forbid sharing the raw file, so only the trained model and aggregate tables ship.", "",
          "## Inputs", "",
          "Country, age, sex, education, household income quintile, in the workforce, urban or rural, has a mobile "
          "phone, uses the internet. The borrowing and saving models also use \"made or received a digital payment\".",
          "",
          "What we left out, and why:", "",
          "- **Account ownership is never an input.** A mobile money loan needs a mobile money account, and almost "
          "all formal savers and borrowers have an account. With it in, the model mostly restates the rule.",
          "- **Digital payments are not an input to the account or digital-payment models.** In the survey every "
          "adult who made a digital payment has an account, so it would be the answer, not a predictor.",
          "- **Digital payments stay in the borrowing and saving models.** It is the behaviour our wallet creates, "
          "and a lender can observe it. But it is close to \"has an account\", so part of its link is built in. "
          "The table below shows both models without it.", "",
          "## Validation", "",
          "Two tests, both survey-weighted. 95% intervals come from 200 bootstrap resamples.", "",
          "- **Random split:** 75% train, 25% test, stratified by country and outcome. Intervals resample people.",
          "- **Grouped by country:** 5-fold cross-validation where every country is scored by a model that never "
          "saw it. This is the harder and more honest test for a new market. Intervals resample whole countries.", "",
          f"Shipped model: **{s['shipped_model']}**. {s['selection']} The margin is small and sits inside the intervals "
          "below, so the other model would be an equally defensible choice; both are in the tables.", ""]
    for scheme, title in (("random_split", "Random split"), ("grouped_cv", "Grouped by country")):
        L += [f"### {title}", "", "| Outcome | Model | AUC | PR-AUC | Brier | Calibration gap |",
              "| --- | --- | --- | --- | --- | --- |"]
        for k in OUTCOMES:
            for kind in ("logistic", "lightgbm"):
                m = s["outcomes"][k]["validation"][kind][scheme]
                star = " (shipped)" if kind == s["shipped_model"] else ""
                L.append(f"| `{k}` | {kind}{star} | {fmt(m, 'auc')} | {fmt(m, 'pr_auc')} | {fmt(m, 'brier')} | "
                         f"{100 * m['calibration_gap']:.1f} pts |")
        L.append("")
    L += ["PR-AUC should be read against the share of adults with the outcome (first table). "
          "Calibration gap is the mean absolute difference between predicted and actual rates across ten "
          "equal-sized groups.", "",
          "### Harder checks on the shipped model", "",
          "| Outcome | Nigeria held out (AUC) | Median AUC inside one country | Without digital payments, random split (AUC) |",
          "| --- | --- | --- | --- |"]
    for k in OUTCOMES:
        o = s["outcomes"][k]
        nd = o.get("without_digital_pay")
        L.append(f"| `{k}` | {o['nigeria_held_out']['auc']:.3f} (n={o['nigeria_held_out']['n']}) | "
                 f"{o['within_country_auc_median']:.3f} | {nd['random_split']['auc']:.3f}" if nd else
                 f"| `{k}` | {o['nigeria_held_out']['auc']:.3f} (n={o['nigeria_held_out']['n']}) | "
                 f"{o['within_country_auc_median']:.3f} | not an input")
        L[-1] += " |"
    L += ["", "## What is associated with each outcome", "",
          "Mean absolute SHAP value per input on the test set, top three. These are associations in survey data. "
          "They do not show that changing an input would change the outcome.", ""]
    for k in OUTCOMES:
        L.append(f"- `{k}`: " + ", ".join(d["label"] for d in s["outcomes"][k]["top_drivers"][:3]) + ".")
    L += ["", "## Fairness", "",
          "`fairness_by_sex_income.csv` compares predicted and actual rates for each sex and income quintile, with "
          "the calibration gap in percentage points. Largest gaps on the test set:", ""]
    for k in OUTCOMES:
        f = s["outcomes"][k]["fairness_worst"]
        L.append(f"- `{k}`: {f['gap_pp']:+.1f} points for {f['group']} (n={f['n']}).")
    L += ["", "Sex is a model input so that these gaps can be measured and reported. A lender must not use the score "
          "to treat women and men differently.", "",
          "## Intended use", "",
          f"{INTENDED_USE} It places a person on the access axis of the lender 2x2 next to the Green Credit Score, "
          "which comes from verified waste records. The line between \"high\" and \"low\" is the median prediction "
          "for each outcome, a relative line.", "",
          "Not for: approving or refusing a loan on its own, setting a price, or scoring people outside "
          f"{s['scope']}.", "",
          "## Limits", "",
          "- Associations, not causes.",
          "- The survey records who borrowed, not who applied and was refused. Past use stands in for access.",
          "- Accuracy drops in a country the model has not seen (grouped table). The country input carries a lot.",
          "- About 1,000 people per economy, weighted within each economy. Each economy counts about equally, "
          "not by population.",
          "- Per-country results rest on about 250 test rows each and are noisy.",
          "- Fieldwork was in 2024. Mobile money moves fast.",
          "- The LightGBM settings were chosen on the same grouped folds they are reported on (ten candidates), "
          "so its grouped figures are slightly kind to it.",
          "- Pilot participants in the dashboard are synthetic. Only the model is trained on real data.", "",
          "## Reproduce", "",
          "`python -m ml.access_model.train --data data/findex/findex2025.csv`", "",
          "Library versions: " + ", ".join(f"{k} {v}" for k, v in s["versions"].items()) + ".",
          f"Model file SHA-256: `{s['sha256']}`.", ""]
    return "\n".join(L)


# ---- main ---------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--countries", default="SSA", help="SSA (default), ALL, or comma-separated ISO3 codes")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)

    raw = read(a.data)
    full = tidy(raw)
    cc = country_comparison(full)
    cc.to_csv(OUT / "country_comparison.csv", index=False)
    (OUT / "country_comparison.json").write_text(cc.to_json(orient="records", indent=1))

    if a.countries == "SSA":
        df, scope = full[full.region.str.contains("Sub-Saharan")], "Sub-Saharan Africa"
    elif a.countries == "ALL":
        df, scope = full, "all economies"
    else:
        df, scope = full[full.country.isin(a.countries.split(","))], a.countries
    df = df.dropna(subset=["y_" + k for k in OUTCOMES]).reset_index(drop=True)
    (OUT / "profile_shares_urban.json").write_text(json.dumps(profile_shares(df), indent=1))
    economies = dict(sorted(zip(df.country, df.economy)))
    age_fill = float(df.age.median())
    X, w, groups = prepare(df, age_fill), df.weight.to_numpy(), df.country.to_numpy()

    params, tune_log = tune_lightgbm(X, df["y_" + HEADLINE], w, groups, OUTCOMES[HEADLINE]["features"])
    pd.DataFrame(tune_log).sort_values("grouped_cv_auc", ascending=False).to_csv(OUT / "lightgbm_tuning.csv", index=False)

    idx_tr, idx_te = train_test_split(np.arange(len(df)), test_size=0.25, random_state=SEED,
                                      stratify=df.country.astype(str) + "_" + df["y_" + HEADLINE].astype(int).astype(str))
    res, keep = {}, {}
    for k, o in OUTCOMES.items():
        y, feats = df["y_" + k].astype(int).to_numpy(), o["features"]
        res[k] = {"base_rate": round(wmean(y, w), 4), "features": feats, "validation": {}}
        for kind in ("logistic", "lightgbm"):
            p_te = Scorer(fit_spec(kind, X.iloc[idx_tr], y[idx_tr], w[idx_tr], feats, params)).predict(X.iloc[idx_te])
            p_cv = np.zeros(len(y))
            for tr, va in GroupKFold(5).split(X, y, groups):
                p_cv[va] = Scorer(fit_spec(kind, X.iloc[tr], y[tr], w[tr], feats, params)).predict(X.iloc[va])
            res[k]["validation"][kind] = {"random_split": with_intervals(y[idx_te], p_te, w[idx_te]),
                                          "grouped_cv": with_intervals(y, p_cv, w, clusters=groups)}
            keep[k, kind] = (p_te, p_cv)
        print(k, {kind: (v["random_split"]["auc"], v["grouped_cv"]["auc"]) for kind, v in res[k]["validation"].items()})

    # Which model ships: LightGBM must be clearly better where it is hardest (unseen countries) and no worse calibrated
    mean = lambda kind, metric: float(np.mean([res[k]["validation"][kind]["grouped_cv"][metric] for k in OUTCOMES]))
    d_auc, d_brier = mean("lightgbm", "auc") - mean("logistic", "auc"), mean("lightgbm", "brier") - mean("logistic", "brier")
    shipped = "lightgbm" if d_auc > 0.003 and d_brier <= 0 else "logistic"
    selection = (f"Rule set before looking: LightGBM ships only if its grouped-CV AUC, averaged over the four outcomes, "
                 f"beats logistic regression by more than 0.003 and its grouped-CV Brier score is no worse. "
                 f"Result: AUC difference {d_auc:+.4f}, Brier difference {d_brier:+.4f}.")

    specs, cutoffs, cal_rows, fair_rows, shap_rows, val_rows = {}, {}, [], [], [], []
    te = df.iloc[idx_te]
    for k, o in OUTCOMES.items():
        y, feats = df["y_" + k].astype(int).to_numpy(), o["features"]
        p_te, p_cv = keep[k, shipped]
        for kind, v in res[k]["validation"].items():
            for scheme, m in v.items():
                val_rows.append({"outcome": k, "model": kind, "scheme": scheme, "shipped": kind == shipped,
                                 **{a_: b_ for a_, b_ in m.items() if not a_.endswith("ci95")},
                                 **{f"{a_[:-5]}_{s_}": b_[i] for a_, b_ in m.items() if a_.endswith("ci95")
                                    for i, s_ in enumerate(("lo", "hi"))}})
        for scheme, (yy, pp, ww) in {"random_split": (y[idx_te], p_te, w[idx_te]), "grouped_cv": (y, p_cv, w)}.items():
            cal_rows.append(deciles(yy, pp, ww).assign(outcome=k, scheme=scheme))

        # a country the model never saw: train without Nigeria, test on all of Nigeria
        ng = groups == "NGA"
        p_ng = Scorer(fit_spec(shipped, X[~ng], y[~ng], w[~ng], feats, params)).predict(X[ng])
        res[k]["nigeria_held_out"] = {"auc": round(roc_auc_score(y[ng], p_ng, sample_weight=w[ng]), 3), "n": int(ng.sum()),
                                      "brier": round(brier_score_loss(y[ng], p_ng, sample_weight=w[ng]), 4)}
        # inside one country (random-split test rows)
        per = []
        for c in np.unique(groups[idx_te]):
            i = groups[idx_te] == c
            yy = y[idx_te][i]
            per.append({"country": c, "economy": economies[c], "n_test": int(i.sum()),
                        "auc": round(roc_auc_score(yy, p_te[i], sample_weight=w[idx_te][i]), 3) if yy.min() != yy.max() else None,
                        "actual": round(wmean(yy, w[idx_te][i]), 3), "predicted": round(wmean(p_te[i], w[idx_te][i]), 3)})
        per = pd.DataFrame(per).sort_values("actual", ascending=False)
        res[k]["within_country_auc_median"] = round(float(per.auc.median()), 3)
        if k == HEADLINE:
            per.rename(columns={"actual": "formal_borrowing_actual", "predicted": "formal_borrowing_predicted"}) \
                .to_csv(OUT / "per_country.csv", index=False)
        per.assign(outcome=k).to_csv(OUT / f"per_country_{k}.csv", index=False)
        # the same model without the digital-payments input
        if "digital_pay" in feats:
            p1 = Scorer(fit_spec(shipped, X.iloc[idx_tr], y[idx_tr], w[idx_tr], BASE, params)).predict(X.iloc[idx_te])
            res[k]["without_digital_pay"] = {"random_split": {a_: round(b_, 4) for a_, b_ in point(y[idx_te], p1, w[idx_te]).items()}}

        # fairness: predicted vs actual by sex and income quintile, with the calibration gap
        f = (pd.DataFrame({"female": X.female.iloc[idx_te].to_numpy(), "inc_q": X.inc_q.iloc[idx_te].to_numpy(),
                           "pred": p_te, "actual": y[idx_te], "w": w[idx_te]})
             .groupby(["female", "inc_q"]).apply(lambda g: pd.Series({
                 "pred": wmean(g.pred, g.w), "actual": wmean(g.actual, g.w), "n": len(g)}), include_groups=False)
             .reset_index())
        f["calibration_gap_pp"] = 100 * (f.pred - f.actual)
        f.insert(0, "outcome", k)
        fair_rows.append(f)
        big = f[f.n >= 200].assign(a=lambda d: d.calibration_gap_pp.abs()).sort_values("a").iloc[-1]
        res[k]["fairness_worst"] = {"group": f"{'women' if big.female == '1' else 'men'}, income quintile {big.inc_q}",
                                    "gap_pp": round(float(big.calibration_gap_pp), 1), "n": int(big.n)}

        # the shipped model: refit on every row
        specs[k] = fit_spec(shipped, X, y, w, feats, params)
        sc = Scorer(specs[k])
        cutoffs[k] = round(wmedian(sc.predict(X), w), 4)
        sv = sc.contributions(X.iloc[idx_te]).abs().mean().sort_values(ascending=False)
        res[k]["top_drivers"] = [{"feature": f_, "label": LABELS[f_], "mean_abs_shap": round(float(v_), 4)} for f_, v_ in sv.items()]
        shap_rows += [{"outcome": k, **d} for d in res[k]["top_drivers"]]
        res[k]["cutoff"] = cutoffs[k]

    pd.DataFrame(val_rows).to_csv(OUT / "validation.csv", index=False)
    pd.concat(cal_rows)[["outcome", "scheme", "bin", "predicted", "actual", "n"]].round(4).to_csv(OUT / "calibration.csv", index=False)
    pd.concat(fair_rows).round(4).to_csv(OUT / "fairness_by_sex_income.csv", index=False)
    sh = pd.DataFrame(shap_rows)
    sh.to_csv(OUT / "drivers_shap_all.csv", index=False)
    sh[sh.outcome == HEADLINE].rename(columns={"feature": "key", "label": "feature"})[["feature", "mean_abs_shap", "key"]] \
        .to_csv(OUT / "drivers_shap.csv", index=False)

    # Headline extras: permutation importance, odds ratios, the digital-payments association
    yh, sc = df["y_" + HEADLINE].astype(int).to_numpy(), Scorer(specs[HEADLINE])
    Xte, yte, wte = X.iloc[idx_te], yh[idx_te], w[idx_te]
    rng, auc0, perm = np.random.default_rng(SEED), roc_auc_score(yte, sc.predict(Xte), sample_weight=wte), []
    for f_ in OUTCOMES[HEADLINE]["features"]:
        drops = []
        for _ in range(5):
            Xp = Xte.copy()
            Xp[f_] = rng.permutation(Xp[f_].to_numpy())
            drops.append(auc0 - roc_auc_score(yte, sc.predict(Xp), sample_weight=wte))
        perm.append({"feature": f_, "label": LABELS[f_], "auc_drop": round(float(np.mean(drops)), 4)})
    pd.DataFrame(perm).sort_values("auc_drop", ascending=False).to_csv(OUT / "drivers_permutation.csv", index=False)
    lift = wmean(sc.predict(Xte.assign(digital_pay="1")) - sc.predict(Xte.assign(digital_pay="0")), wte)

    lg = specs[HEADLINE] if shipped == "logistic" else fit_spec("logistic", X, yh, w, OUTCOMES[HEADLINE]["features"], params)
    coef = {f"{f_}_{l_}" if l_ else f_: c for (f_, l_), c in zip(columns(lg), lg["coef"])}
    refs = {"female": "0", "educ": "1", "inc_q": "1", "emp_in": "0", "urban": "0", "mobile": "0", "internet": "0",
            "digital_pay": "0", "country": "NGA"}  # each level is compared with this one
    odds = [{"feature": "age", "level": "per +1 SD (%.0f years)" % df.age.std(), "vs": "", "odds_ratio": np.exp(coef["age"])}]
    for f_, ref in refs.items():
        for term, b in coef.items():
            lvl = term[len(f_) + 1:]
            if term.startswith(f_ + "_") and lvl not in (ref, "missing") and f"{f_}_{ref}" in coef:
                odds.append({"feature": f_, "level": lvl, "vs": ref, "odds_ratio": np.exp(b - coef[f"{f_}_{ref}"])})
    pd.DataFrame(odds).round(3).to_csv(OUT / "odds_ratios.csv", index=False)

    versions = {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__,
                "scikit-learn": sklearn.__version__, "lightgbm": lightgbm.__version__, "joblib": joblib.__version__}
    head = res[HEADLINE]["validation"][shipped]
    bundle = {
        "version": VERSION, "trained_on": str(date.today()), "source": SOURCE, "scope": scope, "countries": economies,
        "age_fill": age_fill, "headline": HEADLINE, "model_name": shipped, "specs": specs, "cutoffs": cutoffs,
        "cutoff": cutoffs[HEADLINE], "versions": versions, "intended_use": INTENDED_USE,
        "outcomes": {k: {"label": o["label"], "brief": o["brief"], "definition": o["definition"], "features": o["features"],
                         "base_rate": res[k]["base_rate"], "cutoff": cutoffs[k],
                         "metrics": res[k]["validation"][shipped], "nigeria_held_out": res[k]["nigeria_held_out"]}
                     for k, o in OUTCOMES.items()},
    }
    MODEL_PATH.parent.mkdir(exist_ok=True)
    joblib.dump(bundle, MODEL_PATH, compress=3)
    sha = hashlib.sha256(MODEL_PATH.read_bytes()).hexdigest()
    # A file cannot hold its own hash, so the hash lives next to it; the API recomputes and compares at load.
    MODEL_PATH.with_suffix(".manifest.json").write_text(json.dumps(
        {"file": MODEL_PATH.name, "sha256": sha, "version": VERSION, "trained_on": bundle["trained_on"],
         "model_name": shipped, "versions": versions}, indent=2))

    summary = {
        "version": VERSION, "source": SOURCE, "trained_on": bundle["trained_on"], "scope": scope,
        "rows_in_file_total": int(len(raw)), "rows_in_file": int(len(full)), "economies_in_file": int(full.country.nunique()),
        "rows_modelled": int(len(df)), "economies_modelled": int(df.country.nunique()),
        "rows_train": int(len(idx_tr)), "rows_test": int(len(idx_te)),
        "target": OUTCOMES[HEADLINE]["definition"], "target_rate_weighted": res[HEADLINE]["base_rate"],
        "shipped_model": shipped, "selection": selection, "lightgbm_params": params,
        "metrics": {"random_split": head["random_split"], "grouped_cv_by_country": head["grouped_cv"],
                    "nigeria_held_out_country": res[HEADLINE]["nigeria_held_out"],
                    "within_country_auc_median": res[HEADLINE]["within_country_auc_median"],
                    "without_digital_pay": res[HEADLINE]["without_digital_pay"]},
        "digital_pay_lift_pp": round(100 * lift, 1), "cutoff": cutoffs[HEADLINE], "cutoffs": cutoffs,
        "top_drivers": res[HEADLINE]["top_drivers"][:5], "outcomes": res,
        "versions": versions, "sha256": sha, "model_file_kb": round(MODEL_PATH.stat().st_size / 1024, 1),
        "intended_use": INTENDED_USE,
        "notes": [
            "Associations in survey data, not causal effects.",
            "Grouped CV scores every country with a model that never saw it; it is the harder test.",
            "Survey weights are scaled within each economy, so each economy counts about equally, not by population.",
            "Mobile money loans are only possible for mobile money users, so the digital-payments link is partly built in.",
            "Each cutoff is the median predicted probability, a relative line, not a lending rule.",
            "The formal borrowing questions were not asked in 42 mostly high-income economies, so they are left out.",
        ],
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2))
    (OUT / "MODEL_CARD.md").write_text(model_card(summary))
    print(json.dumps({k: summary[k] for k in ("shipped_model", "selection", "metrics", "cutoffs", "model_file_kb")}, indent=2))


if __name__ == "__main__":
    main()
