# KlimateX Waste

KlimateX Waste pays a Lagos household for every kilo of sorted waste, grades the household A to G on the climate harm it avoided, and turns the collector's verified record into a credit score a bank can lend against.

10Alytics Global Hackathon 2026 · Finance track · SDG 12

- **App:** https://app-production-82767687.up.railway.app
- **ML service:** https://ml-api-production-2e3144f8.up.railway.app (interactive docs at `/docs`)
- **Model findings:** https://app-production-82767687.up.railway.app/insights/

All households, collectors, pickups and payouts in the app are synthetic. Prices and loan terms are illustrative. The access model is trained on real survey data.

## The problem

Lagos generates about 15,000 tonnes of solid waste a day. About 40% of it is recyclable and at most 12% is recovered, so roughly 6,000 tonnes of recyclables are thrown away daily. The people who could recover it are collectors and small aggregators who run cash businesses with no records, and about 80% of Nigerian MSMEs have no formal credit. From 2026, producers must also prove that their packaging is collected and recycled. Sources are listed at the end.

Other recycling apps pay for waste. The payment is where their record ends. Here the record is the product: each weighed, photographed and checked pickup is written to a ledger, and that ledger is what the household's grade, the collector's score and the producer's proof are all read from.

## How one bag moves through it

1. A household sorts its waste into seven classes and requests a pickup.
2. A collector weighs each class on a scale and photographs the bag. The scale sets the weight. The photo check never does.
3. Fraud checks run before any money moves: a duplicate photo, an implausible weight, a sudden spike, a GPS mismatch and a mass-balance check against what the collector later sells.
4. The household is paid per kilo into its wallet. Every payout carries its own idempotency key, so a retried request pays once.
5. The household's Waste Climate Grade is recomputed from the CO2e its sorting avoided, using IPCC 2006 emission factors and AR5 warming potentials.
6. The collector's Green Credit Score rises with verified kilos, sorting quality and consistency.
7. A lender sees the collector on a 2x2: green score against the probability of formal borrowing. Collectors who score well on the first and poorly on the second are "green but invisible", and they get a loan offer.
8. A producer buys the collected plastic as a recovery lot. A bought lot is locked, and anyone can check it on the public verify page.

## What to open

| Who | Where | Sign in |
| --- | --- | --- |
| Family (Adaeze) | `/app/` → Home, Pickups, Earnings | Phone `0700 001 0012`. The sign-in code is shown on screen. |
| Collector (Tunde) | `/app/collector/` | `collector@demo.klimatex.test` |
| Producer | `/app/marketplace/` | `buyer@demo.klimatex.test` |
| Lender | `/app/lender/` | `lender@demo.klimatex.test` |
| Operations | `/app/admin/` | `admin@demo.klimatex.test` |
| Anyone | `/lots/`, `/insights/` | No sign-in |

The staff logins share one demo password, which is given in the submission form and not kept in this repository.

The hosted database is rebuilt with fresh demo data whenever the service restarts, so anything clicked during a demo does not last.

## The access model

The brief asks for a model that predicts who is likely to qualify for, access or use formal financial services. We trained one model for each of those words on the World Bank Global Findex 2025 microdata: 35,093 adults in 35 Sub-Saharan African economies, survey-weighted.

| Outcome | Brief's word | AUC, random split | AUC, whole countries held out | AUC, Nigeria held out |
| --- | --- | --- | --- | --- |
| Has an account | access | 0.83 | 0.79 | 0.88 |
| Borrowed formally | qualify | 0.81 | 0.75 | 0.70 |
| Saved formally | use | 0.85 | 0.83 | 0.87 |
| Made or received a digital payment | use | 0.84 | 0.79 | 0.85 |

The middle column is the one to trust for a new market, because every country is scored by a model that never saw it. The borrowing model is the weakest of the four and it is the one the lender screen uses, so read that screen as a screening signal and not a lending rule.

Account ownership is never an input. Almost every formal borrower has an account, so with it in, the model restates the rule and the AUC flatters it.

What the model finds is association, not cause. Having made a digital payment is the feature most strongly associated with formal borrowing, followed by country and internet use. That is the behaviour a wallet payout creates, which is why the product pays into a wallet. The full method, intervals, fairness table by sex and income, and limits are in [reports/access_model/MODEL_CARD.md](reports/access_model/MODEL_CARD.md).

The service loads the model at start, validates every field, refuses a country outside the training data, and returns the three strongest reasons behind each prediction. It never guesses a missing answer.

## What is real and what is simulated

| Part | Status |
| --- | --- |
| Access models, drivers, country comparison | Real data: Global Findex 2025 |
| Emission factors and grade maths | IPCC 2006 Vol. 5 and AR5 GWPs, versioned in `params/emission_params_v1.json` |
| Households, collectors, pickups, scores, lots | Synthetic, flagged in the API and on screen |
| Prices per kilo and loan terms | Illustrative |
| Payouts | Mock bank on the hosted app. The code also has a live client for the Access sandbox. |
| Photo sorting check | Written but not running on the hosted app, so the screen shows it as unavailable and the collector confirms by hand |

A household's grade is "CO2e avoided". It is not a carbon credit. The ledger is built so that a registered project could use it later, for plastic credits under Verra's Plastic Waste Reduction Standard or composting under CDM AMS-III.F, but credits exist only after registration and an independent audit.

## What is in the repository

| Folder | What | Stack |
| --- | --- | --- |
| `backend-php/` | The API, bank clients, ledger, payouts. The recycling module is in `src/Services/Waste/`. | PHP 8.3, SQLite or Postgres |
| `web/` | Landing page and the household, collector, producer, lender and operations workspaces | Next.js 16, React 19, Tailwind 4 |
| `app/`, `ml/` | The ML service: access models, grade and score endpoints | Python 3.12, FastAPI, LightGBM |
| `models/` | The trained model, its manifest and fixed test predictions | |
| `reports/access_model/` | Metrics, drivers, per-country tables, model card | |
| `params/` | Emission factors and illustrative prices, versioned | |
| `docs/` | PRD, deploy notes, and the KlimateX technical documentation | |

This project builds on KlimateX, our earlier platform that pays households for switching from a generator to solar. The sign-in, wallet, ledger, payout and marketplace code comes from there. The recycling stream, the Waste Climate Grade, the Green Credit Score, recovery lots and the access models were built for this hackathon.

The website is recycling only. The backend still carries the solar API and seeds its 20 demo homes, because the two share the ledger and payout code, but no screen reaches them.

## Run it

The API and website, on http://localhost:8080 and http://localhost:3000:

```bash
cd backend-php
composer install
cp .env.example .env        # set DEMO_PASSWORD to anything
php scripts/seed.php
php -S 0.0.0.0:8080 -t public public/index.php
```

```bash
cd web
npm install
npm run dev
```

The ML service, on http://localhost:8000:

```bash
pip install -r requirements-dev.txt
make ml
```

Set `ML_API_BASE=http://127.0.0.1:8000` in `backend-php/.env` so the lender screen uses the trained model. Without it the screen still works and says it is using a stand-in.

Tests: `composer test` in `backend-php/` (143 tests) and `pytest -q` at the root (72 tests). They cover the grade's worked example from the spec, the fraud checks, paying once for a repeated request, lot locking, and the whole flow from pickup to verify.

Retraining needs the Findex microdata, which the World Bank's terms do not allow us to share. Download it from the link below, put it at `data/findex/findex2025.csv`, and run `make train`.

## Limits

- The recycling tables have only been run on SQLite.
- No pilot has been run. Every figure in the app comes from seeded data.
- Prices are placeholders until an aggregator's offtake prices replace them.
- The ML service's predict routes are open unless `ML_API_KEY` is set.

## Sources

- World Bank, Global Findex Database 2025, individual microdata, ref `WLD_2024_FINDEX_v02_M`. https://microdata.worldbank.org/index.php/catalog/7860
- IPCC, 2006 Guidelines for National Greenhouse Gas Inventories, Volume 5: Waste. Global warming potentials from the Fifth Assessment Report.
- Lagos waste volumes, recovery rate and unmanaged share: Lagos waste authority and World Bank 2024 figures, as reported by Mongabay, February 2026.
- Organic share of Lagos waste: LAWMA, September 2025.
- MSMEs without formal credit: NCGC, as reported by Nairametrics, July 2025.
- NESREA Plastic Waste Control Regulations 2026, including 25% recycled PET in PET packaging by January 2028: as reported by ThisDay, September 2026.
