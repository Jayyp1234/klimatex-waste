# Build tasks (in order). PRD requirement IDs in brackets.

## Done
- [x] Grade engine, IPCC params, spec worked example reproduced [FR-13..15]
- [x] Green Potential Score (households) + 2x2 decision [FR-21]
- [x] Green Credit Score, spec weights (collectors) [FR-19]
- [x] Fraud checks: duplicate photo, weight plausibility, spike, GPS, mass balance [FR-27..31]
- [x] Hash-chained ledger + verify endpoints [FR-18]
- [x] Pickup → fraud → payout (mock Access) → grade → ledger [FR-4..12]
- [x] Sales with automatic loan repayment [FR-22]; recovery lots, lock on purchase [FR-24..26]
- [x] Streamlit dashboards scaffold [FR-33..36]; synthetic pilot; Postgres schema
- [x] End-to-end demo flow test (9 tests pass)

## Next
- [ ] Confirm deadline on the dashboard; select Finance track; confirm team lead
- [ ] Download Findex 2025 microdata → fix VAR map → `make train` → check reports/access_model [core objective]
- [ ] Replace dashboard placeholder access probabilities with real /decision calls
- [ ] Sorting: install torch + open_clip_torch; test /classify on 20 Lagos photos; record accuracy honestly [FR-7]
- [ ] Swap AccessClient mock for the KlimateX sandbox code (ACCESS_MODE=sandbox) [FR-11]
- [ ] Scale synthetic data: ~2,000 households, 50 collectors, sales, planted fraud cases
- [ ] Mobile/web screens: collector pickup, household grade (10-second rule), lender, producer, verify [screens 1-12]
- [ ] Certificate page with QR to /verify [FR-18]
- [ ] Opening number: one cited price per kg × ~6,000 t/day recyclables dumped (cite source)
- [ ] Deploy API + dashboard; public repo with README
- [ ] Slides (~10), 2-min video ≤10 MB, form text — see docs/PRD.md "Demo, slides and submission"
- [ ] Submit early; screenshot confirmation; share link for votes
