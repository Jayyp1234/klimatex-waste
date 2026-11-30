# Access models (Global Findex 2025, real data)

Four calibrated models, one per part of the brief's question: who is likely to **access** (has an account),
**qualify for** (borrowed formally) or **use** (saved formally, used digital payments) formal finance. Trained on
35,093 real survey respondents in 35 Sub-Saharan African economies. A screening signal, not a lending rule.

The full write-up, with every metric and its interval, is `reports/access_model/MODEL_CARD.md`.

## Data

World Bank, Global Findex Database 2025, individual microdata, ref `WLD_2024_FINDEX_v02_M` (fieldwork 2024).
https://microdata.worldbank.org/index.php/catalog/7860 · DOI https://doi.org/10.48529/bk9n-8r43

The file is free and needs no login, but the terms say: research use only, cite the source, **do not redistribute
the raw file**. So `data/findex/` stays out of git. Only the trained model and the aggregate reports ship.

To get it again: open the link, "Get Microdata", accept the terms, download "Data in CSV Format", unzip, and save the
CSV as `data/findex/findex2025.csv`.

## Files

| File | Job |
| --- | --- |
| `features.py` | The profile shape, the four outcomes and which inputs each one may use |
| `train.py` | Fits, validates, picks the model, writes the model file and the reports |
| `model.py` | The scorer the API runs. Plain numbers in, no scikit-learn needed to serve |
| `predict.py` | Loads the model once and scores profiles; returns reasons from SHAP |
| `profiles.py` | Synthetic profiles for the synthetic pilot (dashboard only) |
| `golden.py` | Rewrites the golden predictions after a deliberate retrain |

## Train

`pip install -r requirements-train.txt`, then `make train`. About three minutes.

- Validation: a random 75/25 split and 5-fold cross-validation grouped by country, both survey-weighted, with
  bootstrap 95% intervals.
- Logistic regression and a tuned LightGBM run under the same scheme. LightGBM ships only if it wins on the
  grouped test by a set margin and is no worse calibrated. It did, narrowly.
- No leakage: account ownership is never an input, and digital payments are not an input to the account or
  digital-payment models. The model card explains each choice.

## Outputs

`models/access_model.joblib` (about 440 KB), `models/access_model.manifest.json` (SHA-256 and library versions),
and in `reports/access_model/`:

| File | What it holds |
| --- | --- |
| `MODEL_CARD.md` | Data, targets, inputs, validation, metrics with intervals, fairness, limits, intended use |
| `summary.json` | Everything above as data; `summary_v1.json` is the first model, kept for comparison |
| `validation.csv` | AUC, PR-AUC, Brier, calibration gap for each outcome, model and test, with intervals |
| `calibration.csv` | Predicted vs actual by decile, per outcome and test |
| `fairness_by_sex_income.csv` | Predicted vs actual and the calibration gap by sex and income quintile |
| `per_country.csv`, `per_country_<outcome>.csv` | Held-out AUC and actual vs predicted rate per economy |
| `drivers_shap.csv`, `drivers_shap_all.csv` | Mean absolute SHAP per input (formal borrowing; all outcomes) |
| `drivers_permutation.csv`, `odds_ratios.csv` | Two more views of the same associations, formal borrowing |
| `country_comparison.csv` / `.json` | 98 economies, descriptive and weighted: borrowing, saving, accounts, payments, gender gap |
| `lightgbm_tuning.csv` | The ten settings tried and their grouped scores |

## API

`POST /v1/access/predict`, `POST /v1/access/predict-batch`, `GET /v1/access/model`, `GET /ready`, and the older
`POST /decision`. See `docs/DEPLOY_ML.md`.

## Read the numbers honestly

- These are associations in survey data, not causes.
- For formal borrowing the AUC is 0.81 on a random split and 0.75 when the country is new to the model.
  Trained without Nigeria and tested on Nigeria it is 0.70.
- Mobile money loans need a mobile money account, so the digital-payments link is partly built in. Without that
  input the borrowing AUC is 0.77.
- Only about 12% of adults borrowed formally, so those probabilities are low. Each "high" line is the median
  prediction, a relative line, not a lending rule.
- Past borrowing is a stand-in for access. The survey does not record who applied and was refused.
