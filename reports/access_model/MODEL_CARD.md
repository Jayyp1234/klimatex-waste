# Model card: KlimateX Waste access models (findex2025-v2)

Trained 2026-11-30. A screening signal, not a lending rule.

## What it does

Four models, one for each part of the brief's question: who is likely to *access*, *qualify for* or *use* formal financial services. Each returns a probability for an adult with a given profile.

| Outcome | Brief | Definition | Share of adults |
| --- | --- | --- | --- |
| `account` | access | Has an account at a bank, similar financial institution or mobile money provider (Findex `account`). | 55.6% |
| `borrowed_formal` | qualify | Borrowed from a bank or similar financial institution (`fin22a`) or from a mobile money provider (`fin22a_1`) in the past 12 months. | 12.4% |
| `saved_formal` | use | Saved using an account at a bank or similar financial institution (`fin17a`) or a mobile money account (`fin17b`) in the past 12 months. | 31.6% |
| `digital_payment` | use | Made or received a digital payment in the past 12 months (Findex `anydigpayment`). | 50.4% |

## Data

World Bank, Global Findex Database 2025 (individual microdata), ref `WLD_2024_FINDEX_v02_M`, fieldwork 2024. https://microdata.worldbank.org/index.php/catalog/7860 (DOI https://doi.org/10.48529/bk9n-8r43).
The file has 144,090 respondents. 102,954 in 98 economies were asked the formal borrowing questions. The models use the 35,093 respondents in 35 economies of Sub-Saharan Africa. All figures use the survey weights.
The terms of use forbid sharing the raw file, so only the trained model and aggregate tables ship.

## Inputs

Country, age, sex, education, household income quintile, in the workforce, urban or rural, has a mobile phone, uses the internet. The borrowing and saving models also use "made or received a digital payment".

What we left out, and why:

- **Account ownership is never an input.** A mobile money loan needs a mobile money account, and almost all formal savers and borrowers have an account. With it in, the model mostly restates the rule.
- **Digital payments are not an input to the account or digital-payment models.** In the survey every adult who made a digital payment has an account, so it would be the answer, not a predictor.
- **Digital payments stay in the borrowing and saving models.** It is the behaviour our wallet creates, and a lender can observe it. But it is close to "has an account", so part of its link is built in. The table below shows both models without it.

## Validation

Two tests, both survey-weighted. 95% intervals come from 200 bootstrap resamples.

- **Random split:** 75% train, 25% test, stratified by country and outcome. Intervals resample people.
- **Grouped by country:** 5-fold cross-validation where every country is scored by a model that never saw it. This is the harder and more honest test for a new market. Intervals resample whole countries.

Shipped model: **lightgbm**. Rule set before looking: LightGBM ships only if its grouped-CV AUC, averaged over the four outcomes, beats logistic regression by more than 0.003 and its grouped-CV Brier score is no worse. Result: AUC difference +0.0037, Brier difference -0.0013. The margin is small and sits inside the intervals below, so the other model would be an equally defensible choice; both are in the tables.

### Random split

| Outcome | Model | AUC | PR-AUC | Brier | Calibration gap |
| --- | --- | --- | --- | --- | --- |
| `account` | logistic | 0.828 (0.817 to 0.838) | 0.851 (0.838 to 0.863) | 0.169 (0.163 to 0.174) | 1.7 pts |
| `account` | lightgbm (shipped) | 0.835 (0.826 to 0.844) | 0.857 (0.846 to 0.869) | 0.165 (0.160 to 0.170) | 1.0 pts |
| `borrowed_formal` | logistic | 0.806 (0.790 to 0.825) | 0.362 (0.336 to 0.397) | 0.091 (0.086 to 0.097) | 1.8 pts |
| `borrowed_formal` | lightgbm (shipped) | 0.812 (0.797 to 0.831) | 0.381 (0.349 to 0.417) | 0.090 (0.085 to 0.096) | 1.4 pts |
| `saved_formal` | logistic | 0.842 (0.834 to 0.852) | 0.686 (0.667 to 0.707) | 0.146 (0.141 to 0.150) | 1.5 pts |
| `saved_formal` | lightgbm (shipped) | 0.845 (0.836 to 0.854) | 0.688 (0.670 to 0.709) | 0.145 (0.140 to 0.150) | 2.4 pts |
| `digital_payment` | logistic | 0.830 (0.821 to 0.839) | 0.829 (0.815 to 0.840) | 0.169 (0.164 to 0.173) | 1.9 pts |
| `digital_payment` | lightgbm (shipped) | 0.838 (0.829 to 0.847) | 0.836 (0.824 to 0.848) | 0.165 (0.160 to 0.169) | 1.7 pts |

### Grouped by country

| Outcome | Model | AUC | PR-AUC | Brier | Calibration gap |
| --- | --- | --- | --- | --- | --- |
| `account` | logistic | 0.779 (0.762 to 0.802) | 0.807 (0.751 to 0.854) | 0.189 (0.176 to 0.200) | 1.4 pts |
| `account` | lightgbm (shipped) | 0.786 (0.769 to 0.809) | 0.814 (0.758 to 0.859) | 0.186 (0.174 to 0.197) | 1.5 pts |
| `borrowed_formal` | logistic | 0.752 (0.733 to 0.773) | 0.267 (0.225 to 0.317) | 0.099 (0.086 to 0.116) | 1.0 pts |
| `borrowed_formal` | lightgbm (shipped) | 0.754 (0.736 to 0.773) | 0.265 (0.225 to 0.315) | 0.099 (0.086 to 0.115) | 1.0 pts |
| `saved_formal` | logistic | 0.827 (0.811 to 0.845) | 0.644 (0.594 to 0.689) | 0.152 (0.138 to 0.165) | 0.8 pts |
| `saved_formal` | lightgbm (shipped) | 0.827 (0.810 to 0.845) | 0.643 (0.594 to 0.691) | 0.153 (0.138 to 0.165) | 1.0 pts |
| `digital_payment` | logistic | 0.784 (0.767 to 0.806) | 0.777 (0.724 to 0.827) | 0.189 (0.179 to 0.197) | 1.7 pts |
| `digital_payment` | lightgbm (shipped) | 0.791 (0.773 to 0.812) | 0.786 (0.732 to 0.834) | 0.186 (0.176 to 0.193) | 1.8 pts |

PR-AUC should be read against the share of adults with the outcome (first table). Calibration gap is the mean absolute difference between predicted and actual rates across ten equal-sized groups.

### Harder checks on the shipped model

| Outcome | Nigeria held out (AUC) | Median AUC inside one country | Without digital payments, random split (AUC) |
| --- | --- | --- | --- |
| `account` | 0.880 (n=1000) | 0.790 | not an input |
| `borrowed_formal` | 0.695 (n=1000) | 0.766 | 0.773 |
| `saved_formal` | 0.871 (n=1000) | 0.818 | 0.791 |
| `digital_payment` | 0.847 (n=1000) | 0.797 | not an input |

## What is associated with each outcome

Mean absolute SHAP value per input on the test set, top three. These are associations in survey data. They do not show that changing an input would change the outcome.

- `account`: Country, Uses the internet, Has a mobile phone.
- `borrowed_formal`: Made or received a digital payment, Country, Uses the internet.
- `saved_formal`: Made or received a digital payment, Country, Uses the internet.
- `digital_payment`: Uses the internet, Country, Has a mobile phone.

## Fairness

`fairness_by_sex_income.csv` compares predicted and actual rates for each sex and income quintile, with the calibration gap in percentage points. Largest gaps on the test set:

- `account`: +3.6 points for men, income quintile 2 (n=635).
- `borrowed_formal`: -1.6 points for men, income quintile 4 (n=879).
- `saved_formal`: +3.9 points for men, income quintile 5 (n=1317).
- `digital_payment`: +3.2 points for women, income quintile 2 (n=820).

Sex is a model input so that these gaps can be measured and reported. A lender must not use the score to treat women and men differently.

## Intended use

A screening signal, not a lending rule. It places a person on the access axis of the lender 2x2 next to the Green Credit Score, which comes from verified waste records. The line between "high" and "low" is the median prediction for each outcome, a relative line.

Not for: approving or refusing a loan on its own, setting a price, or scoring people outside Sub-Saharan Africa.

## Limits

- Associations, not causes.
- The survey records who borrowed, not who applied and was refused. Past use stands in for access.
- Accuracy drops in a country the model has not seen (grouped table). The country input carries a lot.
- About 1,000 people per economy, weighted within each economy. Each economy counts about equally, not by population.
- Per-country results rest on about 250 test rows each and are noisy.
- Fieldwork was in 2024. Mobile money moves fast.
- The LightGBM settings were chosen on the same grouped folds they are reported on (ten candidates), so its grouped figures are slightly kind to it.
- Pilot participants in the dashboard are synthetic. Only the model is trained on real data.

## Reproduce

`python -m ml.access_model.train --data data/findex/findex2025.csv`

Library versions: python 3.12.13, numpy 2.5.5, pandas 3.1.2, scikit-learn 1.9.1, lightgbm 4.7.0, joblib 1.6.0.
Model file SHA-256: `d1acf2d8ae990f680fdd3fa993720a0d6837f0b57b94374bbd1451de9bf69647`.
