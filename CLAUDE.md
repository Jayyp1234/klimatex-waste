# KlimateX Waste — context for Claude Code

## What this is
10Alytics Global Hackathon 2026, **Finance track**, SDG 12. Product: a recycling wallet with a climate grade and a credit score.
Household sorts waste (7 classes) → collector weighs + photographs → AI checks sorting → household paid per kg into an
Access Bank wallet → A–G Waste Climate Grade (IPCC maths) → verified record becomes a Green Credit Score (loans for
collectors) and traceable recovery lots for producers (NESREA EPR). Ledger is "credit-ready" for plastic/carbon credits.

Positioning: "Every other recycling app pays for waste. We turn waste into a credit history."
Full PRD: `docs/PRD.md` (also live: https://claude.ai/artifact/Fx99MxZFrMt9TNVoXqBnfx). Original spec: `docs/build_spec.txt`.

## Deadline and rules (read before planning work)
- Submit by **11:59 p.m. WAT, 30 Nov 2026** (admin-confirmed). Verify the dashboard countdown. No late submissions.
- Only the team lead submits; select the Finance track first or the submit button stays disabled.
- Deliverables: project name, one-line problem, description/brief, members (photo + LinkedIn), slides, demo video
  (~2 min, reportedly ≤10 MB), accessible app link, cited data sources, documentation.
- Judging (top 10): relevance 20, innovation 20, technical 20, impact/scale 20, UX 10, pitch 10. Votes help visibility only.
- No plagiarism. Never use CyclexAfrica's name or branding; it is a competitor.

## The brief's core objective (do not lose this)
"Build a machine learning model that predicts which businesses or individuals are most likely to qualify for, access or
use formal financial services, while also identifying those whose practices show resource efficiency and sustainable
potential" + insights on inclusion across countries and its drivers.
→ `ml/access_model/train.py` (Findex 2025, real data) + Green scores (platform data) + the 2x2 lender decision.

## Architecture
- `app/` FastAPI. `app/core/` pure logic (grade, green, credit_score, fraud, ledger, pricing). `app/routers/` endpoints.
- `ml/access_model/` Findex model; `ml/sorting/` photo classifier (zero-shot CLIP fast path).
- `data/simulate.py` synthetic pilot; `data/seed_db.py` demo actors (Adaeze, Tunde, Ikorodu aggregator).
- `dashboards/app.py` Streamlit: Impact, Lender 2x2, Producer lots, Insights.
- `params/` versioned emission factors and ILLUSTRATIVE prices. `db/schema.sql` Postgres DDL.
- Reuse the KlimateX codebase (team20.xtradot.co) for Access sandbox payouts, ledger and certificate where it is better.

## Commands
`make install` · `make test` · `make seed` · `make api` (docs at /docs) · `make dash` · `make train` (needs Findex file)

## Non-negotiable rules
- Money in **kobo integers**; every payout has a unique idempotency key; payout only after fraud checks pass.
- Ledger is insert-only and hash-chained; never update/delete rows.
- A pickup item joins at most one recovery lot; a bought lot is locked.
- Every GradeSnapshot stores `params_version`. Keep `app/core/grade.py` FACTORS in sync with `params/emission_params_v1.json`.
- The scale sets weight, never the model. Low-confidence classifications require collector confirmation.
- Keep `tests/test_grade.py` passing: it reproduces the spec's worked example (G 52.1 → E 32.3/53 → A).

## Honesty rules (screens, slides, pitch, README)
- Household grade = "CO2e avoided", never "credits". Credits only after registration + audit
  (Verra Plastic Waste Reduction Standard; CDM AMS-III.F for composting). Not Gold Standard.
- Findex findings are associations, not causes. Say "associated with".
- Pilot data is synthetic and labelled everywhere. Prices and loan terms are illustrative.
- Cite every external source (see docs/PRD.md "Problem and evidence").

## The demo moment (build backwards from this)
Collector weighs + photographs a bag → AI checks sorting → household paid, grade G→E → collector's score rises →
lender sees "green but invisible" → tricycle loan offer → producer buys the plastic as a traceable lot → verify page.
`tests/test_demo_flow.py` already runs this flow through the API.

## Writing voice
All prose the user puts his name on: plain, specific, human; no AI-sounding phrasing; short sentences.
