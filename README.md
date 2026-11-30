# KlimateX Waste

Turns every sorted bag of Lagos waste into cash, a climate grade and a credit history, so informal recyclers can finally borrow to grow.

10Alytics Global Hackathon 2026 · Finance track · SDG 12

## Quick start
```bash
pip install -r requirements-dev.txt   # requirements.txt alone is the slim deploy set
make test      # 9 tests, incl. the end-to-end demo flow
make seed      # synthetic pilot + demo actors (all labelled synthetic)
make api       # http://localhost:8000/docs
make dash      # Streamlit dashboards
```
Copy `.env.example` to `.env`. SQLite by default; `docker compose up -d` for Postgres.

## What is real and what is simulated
| Part | Status |
| --- | --- |
| Access model, drivers, country comparison | Real data: Global Findex 2025 (train with `make train`) |
| Emission factors and grade maths | IPCC 2006 Vol. 5, AR5 GWPs (`params/emission_params_v1.json`) |
| Pilot households, pickups, scores | Synthetic, labelled |
| Prices and loan terms | Illustrative |
| Payouts | Access Bank sandbox (mock mode by default) |

Credits: the ledger is credit-ready. Plastic credits (Verra) or composting carbon credits (CDM AMS-III.F) only after project registration and an independent audit.

## API
`/grade` `/green-score` `/decision` `/pickups` `/classify` `/households/{id}/certificate` `/collectors/{id}/score`
`/collectors/sales` `/loans` `/lots` `/lots/build` `/lots/{id}/buy` `/verify/ledger` `/verify/lot/{id}`

See `docs/DEPLOY.md` to deploy on Railway, `docs/PRD.md` for requirements, `CLAUDE.md` for build rules, `TASKS.md` for what is next.
