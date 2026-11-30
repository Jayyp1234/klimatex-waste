# KlimateX Waste: Product Requirements (10Alytics Finance Track)

Nov 30, 2026 · @Johnpaul Okeke

## Summary

KlimateX Waste is a recycling wallet with a climate grade and a credit score. A household or shop sorts its waste into seven classes, a collector weighs and photographs each bag, AI checks the sorting, and the household is paid per kilo into an Access Bank wallet. Every bag gets an A to G Waste Climate Grade showing the CO₂e it avoided.

The verified record then becomes finance. Collectors and small recyclers get a Green Credit Score that lets them borrow for tricycles, scales and balers. Producers buy traceable recovery lots to meet NESREA's 2026 plastic rules, and the ledger is ready for plastic and carbon credits once registered and audited.

**One-liner for the submission form:** KlimateX Waste turns every sorted bag of Lagos waste into cash, a climate grade and a credit history, so informal recyclers can finally borrow to grow.

**Positioning line:** Every other recycling app pays for waste. We turn waste into a credit history.

**Track:** 10Alytics Global Hackathon 2026, Finance track, under SDG 12.

**Product first, AI inside.** The story leads with the product: drop off, get paid, get graded, get credit. The AI makes each step trustworthy. It is not the headline, but it must be real, because the Finance brief's core objective is a machine learning model.

**What ships for the submission:**

1. A working end-to-end demo: photo and weight in, AI sorting check, payout to wallet, grade change, credit score change, loan offer.
2. A machine learning access model trained on real Global Findex 2025 data, with drivers, country comparison and a fairness check.
3. The grade engine and Green Credit Score, with every assumption in one parameter table.
4. A lender dashboard, a producer view of traceable lots, and an impact view.
5. Slides, a two-minute demo video under 10 MB, the project page text and a public repository.

**Naming:** write it as KlimateX Waste in slides and text, KlimateXWaste in URLs and handles. It is our own product; CyclexAfrica, Pakam and Ecobarter are named competitors, never our brand.

## Competition rules

Submit by **11:59 p.m. WAT on 30 November 2026**; no late submissions are accepted. Sources: the 27 November kickoff call and the participants' WhatsApp group, both supplied by the team. Where the two disagree, the stricter reading is noted.

### Deadline and dates

| Item | Detail | Source |
| --- | --- | --- |
| Submission deadline | 11:59 p.m. WAT, 30 Nov 2026 (10:59 p.m. GMT) | Admin Judith in the group, 29 Nov 10:02 and 10:05 a.m. |
| Earlier stated deadline | 10 p.m. WAT, 29 Nov (48-hour window) | Kickoff slides; superseded |
| Dashboard countdown | Showed 30 Nov 22:59 GMT | Participant report; check your own dashboard |
| Top 10 announced | 5 Dec 2026 | Kickoff call |
| Grand finale and pitches | 6 Dec 2026 | Kickoff call |
| Late submissions | Not accepted, the window closes with the countdown | Kickoff call |

### Who submits

- Teams of one to three. A solo active member may continue alone.
- **Only the team lead can submit**, to avoid duplicates. If the lead is inactive, DM an admin to be made lead.
- **The submit button stays disabled until the lead selects a track.** Select Finance first.
- Submission link: 10alytics.io/dashboard/hackathon/global/submission/create

### What to submit

| Deliverable | Rule |
| --- | --- |
| Project name | A real product name, not the auto team name |
| One-line problem statement | Required field |
| Project description and brief | Required fields |
| Team members | Photo and LinkedIn profile for each |
| Presentation slides | Required; used again if you reach the top 10. No official slide limit (a participant said 12, unconfirmed) |
| Demo video | Required; participants report a 10 MB size limit and about 2 minutes. Pitch and demo in one recording |
| Accessible solution | Dashboard, prototype or app must be openable by reviewers |
| Data sources | External data allowed if every source is cited |
| Documentation | What was built and how |

The portal makes a public project page with a share link once you submit.

### How it is judged

Stage 1, the internal review, picks the top 10:

| Criterion | Weight | What judges ask |
| --- | --- | --- |
| Problem relevance and understanding | 20% | Clear problem, tied to SDG 12, strong grasp of users |
| Innovation and creativity | 20% | New or much improved approach, creative use of technology |
| Technical implementation | 20% | Prototype works, AI and data applied properly, realistic |
| Impact and scalability | 20% | How many benefit, can it scale, measurable impact |
| User experience and product design | 10% | Easy to understand, logical journey |
| Presentation and pitch | 10% | Clear problem and solution, effective demo |

Stage 2, the 6 Dec finale, uses different criteria (not published) to pick first to third.

### Public voting

- One verified vote = 1,000 leaderboard points. Bots and unverified voters are filtered out (voters verify by email OTP).
- Votes raise visibility but **do not guarantee** a top-10 place. There is no minimum vote count.

### Conduct

- No plagiarism, misrepresentation or claiming another person's work. This is why the product must not carry CyclexAfrica's name or branding.
- Collaboration is valued. Don't share hackathon resources outside the platform.
- Theme: SDG 12, responsible consumption and production. Solutions should be practical, measurable and scalable, AI-powered and data-driven.

### Prizes

First $1,500 plus a feature; second $900 plus an AI automation course; third $600 plus CV-platform access; fourth two internship slots plus the course; fifth three course slots.

### Judges on the panel

An angel investor in circular manufacturing and resource efficiency; an OpenAI engineer; a robotics CEO and veteran hackathon judge; a senior identity and access analyst at Experian; the founder of Scale Without Borders; and the CEO of People of Data. Expect questions on resource efficiency, AI in production, security and whether it works.

## Finance track brief

The brief's core objective is a machine learning model, so the model must be real and visible, even though the product leads the story.

**Problem statement (from the brief):** How can financial technology providers expand access to financial services and support business growth while encouraging responsible consumption, resource-efficient production, and environmentally sustainable investment?

**Core objective (from the brief):** Build a machine learning model that predicts which businesses or individuals are most likely to qualify for, access or use formal financial services, while also identifying those whose practices show resource efficiency and sustainable potential. The models should indicate the state of financial inclusion and sustainable finance across the countries studied, and the key factors driving access, responsible consumption and sustainable investment.

**Suggested data:** World Bank Global Findex, IMF data, Kaggle finance datasets.

### How KlimateX Waste answers each part

| The brief asks for | Our answer | Data |
| --- | --- | --- |
| Predict who is likely to access formal finance | Access model: probability of formal borrowing | Global Findex 2025 microdata, real |
| Identify resource-efficient, sustainable practice | Waste Climate Grade and Green Credit Score from verified pickups | Platform ledger; pilot data synthetic and labelled |
| State of inclusion across countries | Country comparison panel from the access model | Findex 2025, Nigeria plus Sub-Saharan peers |
| Key drivers of access | SHAP drivers, plus the digital-payments finding | Findex 2025 |
| Encourage responsible consumption | Grade with tips; Green Savings bonus at grade C or better | Platform |
| Resource-efficient production | Traceable recovery lots for producers under NESREA EPR | Platform ledger |
| Direct capital to sustainable businesses | Lender decision: the 2×2 of access against green potential, with loan offers | Both models |
| Make environmental performance transparent | Public verify page for every certificate and lot | Hash-chained ledger |

### The argument

Banks can see who has money. Nobody can see who is careful with resources. The data that would let a lender price environmental performance at the bottom of the market has never been collected. KlimateX Waste collects it, verifies it and turns it into credit.

### What most teams will do, and our edge

Most teams will train a classifier on Findex or a Kaggle inclusion set, show feature importance and build a dashboard. That answers the access half. Few will have any real measure of sustainable practice, so they will fake it with a proxy or skip it. Our second layer is that missing measure, produced by a working product.

## Problem and evidence

Lagos throws away value and climate harm in the same bag, and the people who could recover it can't get finance to grow.

| Fact | Figure | Source (from the build spec) |
| --- | --- | --- |
| Solid waste generated in Lagos | About 15,000 t a day (5.5 m t a year) | Lagos waste authority, via Mongabay, Feb 2026 |
| Organic share | Nearly half, about 6,500 t a day | LAWMA, Sep 2025 |
| Recyclable share | About 40% | World Bank 2024, via Mongabay |
| Actually recovered for recycling | At most 12%; about 6,000 t of recyclables thrown away daily | Mongabay, Feb 2026 |
| Unmanaged (dumped or burned) | More than 60% | Mongabay, Feb 2026 |
| MSMEs without formal credit | About 80% | NCGC, via Nairametrics, Jul 2025 |
| Producer obligation | NESREA Plastic Waste Control Regulations 2026; at least 25% recycled PET in PET packaging by Jan 2028 | ThisDay, Sep 2026 |

### Three gaps we close

1. **Awareness.** People don't know which waste does the most climate harm. Rotting food in a dumpsite releases methane; burned plastic releases fossil CO₂ and black carbon.
2. **Finance.** Collectors, aggregators and small recyclers run cash businesses with no records, so banks can't lend to them.
3. **Trust.** Producers must prove collection and recycling under the 2026 rules. The informal chain can't provide traceable proof.

### Competitors

CyclexAfrica, Pakam and Ecobarter connect households with collectors and pay for recyclables; CyclexAfrica also tracks environmental impact. None grades each bag by climate effect class by class, teaches the household why, and turns the verified record into credit.

### Open data tasks

- [ ] Open each source page above and confirm the figure before it goes on a slide.
- [ ] Pick one cited price per kilo for mixed recyclables to compute the "naira dumped every day" opening number. Don't estimate it.

## Users and journeys

Five users share one verified record. Build one app with role-based views, plus a web dashboard for institutions.

| User | Example | What they do | What they get |
| --- | --- | --- | --- |
| Household or shop | Adaeze's family in Surulere; a restaurant | Sorts waste into seven classes, books a pickup | Cash per kilo, an A–G grade, one tip to improve |
| Collector | Tunde, tricycle operator | Weighs and photographs each bag, pays the household instantly | Pay per pickup, a Green Credit Score, asset loans |
| Aggregator or recycler | A PET flake processor in Ikorodu | Receives, weighs and logs loads, records sales | Verified supply records, a credit score, equipment loans |
| Lender | Access Bank | Reviews scores, cash-flow history and the 2×2 segment | A data-backed green loan book |
| Producer or credit buyer | A drinks brand meeting EPR targets | Buys traceable recovery lots | Proof of collection by class, area and month |
| Admin (internal) | KlimateX ops | Sets prices and parameters, reviews fraud flags | Control and audit trail |

### Personas for the pitch

- **Adaeze** puts everything in one bag today: grade G. Selling plastics, cans and cartons takes her to E; composting food waste takes her to A.
- **Tunde** moves about two tonnes a month, all in cash, with no account history. Any lender's model, including our access model, scores him as invisible. Six verified weeks give him a payment history and a green record, and a tricycle loan offer.

### Journey 1: drop-off and payout (household and collector)

1. Household books a pickup or brings bags to a collector.
2. Collector scans the bag's QR code, weighs it on a digital scale and takes one photo per class.
3. The sorting model returns class probabilities and a contamination flag. Low-confidence predictions ask the collector to confirm.
4. Fraud checks run. If they pass, the household is paid per kilo per class from the collector's pre-funded wallet.
5. The household screen shows the new grade, the naira received and one tip. A certificate with a QR verify link updates.

### Journey 2: collector sells to an aggregator

1. Aggregator weighs the load and records the sale on the platform.
2. The collector's float is reimbursed; any loan repayment share is deducted automatically.
3. Mass balance check: kg sold is compared with kg collected.

### Journey 3: lender decision

1. Lender opens a collector's profile: Green Credit Score with factor breakdown, access probability from the access model, and the 2×2 segment.
2. The system recommends an action (for example, a starter asset loan for "green but invisible").
3. Lender approves; repayments come as a share of each future sale.

### Journey 4: producer buys a recovery lot

1. Producer filters lots by class, area and month.
2. Each lot shows linked pickups, weights, photo evidence and ledger hashes.
3. Producer buys; the lot is locked so no kilo can be sold twice. A public verify page confirms it.

## Scope

Build only what the demo moment needs; everything else is a slide. The demo moment: a collector weighs and photographs a bag, the AI checks the sorting, the household is paid and its grade jumps, the collector's credit score rises, a loan offer appears, and a producer buys the plastic as a traceable lot.

| Feature | For the submission | Later |
| --- | --- | --- |
| Collector pickup flow (QR, weight, photo, payout) | Must ship | Offline queue, Bluetooth scale |
| Sorting check from photo | Must ship, a pretrained or quickly fine-tuned model | Fine-tuned on 200–500 Lagos photos, on-device |
| Waste wallet payouts (Access sandbox) | Must ship, reuse KlimateX code | Live rails |
| A–G grade and certificate with verify QR | Must ship (engine built) | PDF export |
| Green Credit Score with explanations | Must ship | Gradient-boosted model once repayment data exists |
| Access model on Findex 2025 | Must ship, real data | Retrain on platform outcomes |
| Lender dashboard with 2×2 and loan offer | Must ship | Full loan origination |
| Fraud checks | Ship duplicate photo, weight vs photo, spike checks | GPS geofence, mass balance at scale |
| Producer lots and verify page | Ship one lot end to end | Marketplace, EPR reporting export |
| Impact view | Must ship, numbers from the ledger | Live city map |
| Green Savings auto-save | Slide only | Build |
| Asset loans with automatic repayment | Show one loan in the demo | Full servicing |
| Plastic and carbon credits | "Credit-ready" ledger, slide only | Verra registration, AMS-III.F audit |
| Assistant messages in local languages | Slide or one message | Build |

**Out of scope:** issuing or selling actual credits, real money movement, KYC beyond sandbox, and any claim of pilot results.

## Functional requirements

Each requirement has an ID so tasks and tests can point to it. "Must" items are needed for the demo.

### Accounts and roles

- **FR-1 (Must):** Sign-in with role: household, collector, aggregator, lender, producer, admin. Role-based access per record.
- **FR-2 (Must):** Household profile holds people count, area, GPS, wallet ID and a consent date.
- **FR-3 (Should):** Collector and aggregator profile with KYC status (sandbox only).

### Pickup and weighing

- **FR-4 (Must):** Create a pickup with household, collector, time, GPS and bag QR.
- **FR-5 (Must):** Add items per class (1–7) with kg from the scale and one photo each. The model never sets the weight.
- **FR-6 (Must):** Each bag QR can be scanned once; a second scan is rejected.

### Sorting check (AI)

- **FR-7 (Must):** Send a photo, get class probabilities and a contamination flag.
- **FR-8 (Must):** Below the confidence threshold, the collector confirms the class. Store both the model's guess and the confirmed class.
- **FR-9 (Must):** Kilos flagged as wrongly sorted move to residual before pricing and grading.

### Pricing and payouts

- **FR-10 (Must):** Price per kg per class in a config table, never hard-coded. Bonus for well-sorted bags; contaminated kilos paid at the residual rate.
- **FR-11 (Must):** Payout only after fraud checks pass. Amounts in kobo as integers. Every transfer has an idempotency key so it can never pay twice.
- **FR-12 (Must):** Collector pays from a pre-funded float and is reimbursed on sale to an aggregator.

### Grade and certificate

- **FR-13 (Must):** Compute the grade per pickup and as a rolling 90-day grade, using the versioned parameter table.
- **FR-14 (Must):** Household screen: one big grade letter, one naira figure, one tip. Current grade and potential grade with the steps to reach it.
- **FR-15 (Must):** Show "kg of plastic kept out of drains and fires" as its own line, separate from the grade.
- **FR-16 (Should):** Waste Footprint: kg CO₂e per person per month.
- **FR-17 (Should):** Upstream recycling savings shown as a separate bonus line (EPA WARM v16), never inside the grade.
- **FR-18 (Must):** Certificate page with a QR code linking to a public verify page.

### Finance

- **FR-19 (Must):** Green Credit Score for collectors and aggregators, 0–100, recalculated weekly, with factor breakdown and a plain-language explainer.
- **FR-20 (Must):** Access probability from the Findex-trained model for any profile with the required fields.
- **FR-21 (Must):** Lender view places each borrower in the 2×2 (access against green potential) and recommends an action.
- **FR-22 (Should):** One asset loan with repayment as a share of each sale, deducted automatically.
- **FR-23 (Could):** Green Savings: auto-save a share of each payout; bonus at grade C or better.

### Producer and credits

- **FR-24 (Must):** Recovery lots by class, area and month, linking pickup items, weights, photos and evidence hashes.
- **FR-25 (Must):** A pickup item belongs to at most one lot. A bought lot is locked.
- **FR-26 (Must):** Credit status shown honestly: "credit-ready" until registered and audited.

### Fraud and integrity

- **FR-27 (Must):** Duplicate or near-duplicate photo hash check.
- **FR-28 (Must):** Weight against photo plausibility check (water or stones in bags).
- **FR-29 (Must):** Spike check per household and collector.
- **FR-30 (Should):** GPS and time of pickup against the household's address.
- **FR-31 (Should):** Mass balance: kg collected against kg sold.
- **FR-32 (Must):** Flags go to an admin review queue; flagged pickups are not paid until cleared.

### Dashboards

- **FR-33 (Must):** Impact view: kg diverted by class, CO₂e avoided, plastic kept out of fires, naira paid, scored collectors, households improving a band.
- **FR-34 (Must):** Lender view: scores, segments, loan offers.
- **FR-35 (Must):** Producer view: lots and verify links.
- **FR-36 (Must):** Insights view: access model drivers, country comparison, fairness check.
- **FR-37 (Must):** Every synthetic number is labelled synthetic on screen.

## AI and analytics

Five pieces form one pipeline: the numbers in the slides come from the same models that run in the app. Three are AI; two are transparent calculations a judge can check by hand.

| Piece | Type | Answers | Status |
| --- | --- | --- | --- |
| Access model | Machine learning, real Findex data | Who is likely to access formal finance, and why | To build once Findex is uploaded |
| Sorting check | Computer vision | Is this bag correctly sorted? | To build |
| Fraud checks | Rules plus anomaly scores | Is this pickup real? | To build |
| Waste Climate Grade | Deterministic IPCC engine | How much CO₂e did this bag avoid? | Built, tests pass |
| Green Credit Score | Weighted score with explainer | How green and steady is this business? | Built as Green Potential; reweight to spec |

### 1. Access model (the brief's core objective)

- **Data:** Global Findex 2025 individual microdata, Nigeria plus Ghana, Kenya, South Africa and Côte d'Ivoire. Download from microdata.worldbank.org (free account). Confirm variable names once the file is in.
- **Target:** borrowed from a formal financial institution or mobile money in the past 12 months. Not "has an account": a digital payment needs an account, so that target would make the strongest feature circular.
- **Features:** age, sex, education, income quintile, employment, rural or urban, owns a mobile phone, receives digital payments, country.
- **Weights:** use the survey weight in training and in every reported percentage.
- **Models:** logistic regression baseline, then LightGBM. Probabilities calibrated.
- **Validation:** stratified split; report AUC and Brier score overall and per country; leave-one-country-out as a robustness check.
- **Explanations:** SHAP drivers overall and per country.
- **Headline finding:** how much receiving digital payments is associated with a higher chance of formal borrowing, holding the rest equal. Say "associated with", never "causes". Every KlimateX Waste payout builds that history.
- **Fairness check:** at equal income and education, does the model score women and rural adults lower? Report it; reweight or remove features if it does.
- **Output to the app:** an access probability per profile, and the calibrated cut-off used in the 2×2 (replaces the placeholder 0.50).

### 2. Sorting check from a photo

- **Task:** class probabilities across the seven classes and a contamination flag (for example, food in the plastics bag). Household sees "94% correctly sorted".
- **Fast path for the submission:** a pretrained image model used zero-shot or lightly fine-tuned, mapped to our classes.
- **Full path:** fine-tune MobileNetV3 or EfficientNet-B0 on TrashNet (about 2,500 images, MIT licence), TACO (1,500 images, MIT) and Garbage Dataset V2 (about 19,800 images, check licence), then on 200–500 Lagos photos the team takes. Sachets and nylon bags are rare in foreign datasets.
- **Reporting:** accuracy and a confusion matrix on the Lagos test set, not only public data.
- **Guardrail:** low confidence goes to the collector to confirm. The model assists; it doesn't decide alone and never sets the weight.
- **Export:** TFLite or ONNX so it can run on the phone later.

### 3. Fraud checks

| Check | Catches | Demo |
| --- | --- | --- |
| Duplicate or near-duplicate photo hash | Reused photos | Must |
| Weight against photo plausibility | Water or stones in bags | Must |
| Unusual spikes per household or collector | Gaming payouts | Must |
| Bag QR scanned twice | Double counting | Must |
| GPS and time against household address | Fake pickups | Should |
| Mass balance: collected against sold | Inflated collection | Should |

Plant a few fraud cases in the synthetic data so the demo can show a flag being caught.

### 4. Waste Climate Grade (built)

- Formula: score = 100 × (E\_baseline − E\_actual) ÷ (E\_baseline − E\_best). Bands A 92–100, B 81–91, C 69–80, D 55–68, E 39–54, F 21–38, G below 21.
- Factors from IPCC 2006 Vol. 5 with AR5 GWPs: food dumped 0.84, garden dumped 1.12, paper dumped 2.24, plastic burned 1.82, compost 0.18 kg CO₂e per kg; metal and glass 0; residual 0.60 (assumption).
- Plastic baseline uses burn\_share (default 0.5), stated as an assumption in the pitch.
- Every grade stores the parameter version it used, so it can be reproduced.
- Tests reproduce the spec's worked example: one bag G (52.1 kg CO₂e), selling recyclables E (32.3 kg, score 53), plus composting A.
- Also delivered as a notebook.

### 5. Green Credit Score

For collectors and aggregators, 0–100, recalculated weekly. Weights from the build spec:

| Factor | Weight |
| --- | --- |
| Verified volume, kg per week over the last 12 weeks | 30% |
| Consistency: weeks active and variance | 20% |
| Payment reliability: households paid on time, no disputes | 15% |
| Sorting quality of loads delivered | 15% |
| Climate impact delivered, kg CO₂e avoided | 10% |
| Repayment history on KlimateX loans (starts neutral) | 10% |

Households get the Green Potential Score already built (grade 40%, sorting 20%, consistency 20%, trend 10%, volume 10%). A gradient-boosted model replaces the weighted score only once real repayment data exists; the weighted score stays for explanations.

### 6. Decision layer

|  | Green: low | Green: high (60 or more) |
| --- | --- | --- |
| **Access: high** | Lend, with a rate step-down tied to reaching grade C | Fast-track a green loan |
| **Access: low** | Wallet only; revisit after 8 more verified weeks | **Green but invisible:** starter asset loan backed by the verified record |

### 7. Synthetic pilot data

- Built: 200 households over 13 weeks, four behaviour types, every row marked synthetic.
- To do: scale to about 2,000 households and 50 collectors using the IPCC Western Africa composition default, add aggregator sales, payouts and planted fraud cases.

## Data model, API and architecture

Reuse the KlimateX pattern: one backend, one database, a mobile app for the field and web dashboards for institutions. The KlimateX ledger, certificate generator and Access payout code carry over almost unchanged.

&#91;embedded content: System architecture · 3 clients, 6 backend modules, 4 services\]

Every screen reads from the same verified pickup record, so the payout, the grade, the score and the lot can never disagree.

### Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Mobile app | React Native (Expo) or Flutter | Camera, GPS, offline queue |
| On-device AI (later) | TFLite or ONNX export | Sorting check without data |
| Backend | Python FastAPI | Same language as the models; scoring API already built |
| Database | Postgres | Records plus ledger |
| Dashboards | Streamlit or the KlimateX web app | Fast to build |
| Payments | Access Bank wallet sandbox | Wallets, transfers, webhooks |
| Certificates | HTML to PDF with a QR verify link | Household certificate |
| Hosting | KlimateX deployment (team20.xtradot.co) or similar | Already live |

### Core entities

| Entity | Key fields |
| --- | --- |
| Household | id, people\_count, area, GPS, wallet\_id, consent\_date |
| Collector / Aggregator | id, type, area, wallet\_id, KYC status |
| Pickup | id, household\_id, collector\_id, time, GPS, bag\_qr |
| PickupItem | pickup\_id, class (1–7), kg, photo\_url, photo\_hash, ai\_class\_probs, contamination\_flag, confirmed\_class |
| EmissionParams | version, factors per class and route, MCF, burn\_share, GWP values |
| GradeSnapshot | household\_id, period, E\_baseline, E\_actual, E\_best, score, grade, footprint, params\_version |
| Payout | pickup\_id, recipient, amount\_kobo, idempotency\_key, Access txn id, status |
| Sale | collector\_id, aggregator\_id, class, kg, price, date |
| CreditScore | entity\_id, week, score, factor breakdown |
| AccessScore | entity\_id, model\_version, probability, top drivers |
| Loan / Repayment | borrower, asset, principal, repayment\_share, deductions per sale |
| RecoveryLot | class, kg, area, month, linked PickupItems, evidence hashes, buyer |
| FraudFlag | object, check, evidence, status |
| LedgerEntry | prev\_hash, event, payload, hash |

### API endpoints

| Method and path | Does | Status |
| --- | --- | --- |
| POST /grade | Kilos and routes in; grade, CO₂e avoided, tips out | Built |
| POST /green-score | Weekly record in; score and five parts out | Built |
| POST /decision | Record plus access probability or profile; segment and action | Built; access model pending |
| POST /pickups | Create a pickup with items, photos, weights, GPS | To build |
| POST /classify | Photo in; class probabilities and contamination flag | To build |
| GET /households/{id}/certificate | Current and potential grade, footprint, tips | To build |
| GET /collectors/{id}/score | Green Credit Score with factor breakdown | To build |
| POST /loans/{id}/repayments | Automatic deduction on each sale | To build |
| GET /lots?class=&area=&month= | Traceable recovery lots for producers | To build |
| GET /verify/{id} | Public check of a certificate or lot against the ledger | To build |

The built scoring engine is in kxw\_scoring\_engine.zip, sent in chat, with seven passing tests.

## Security, integrity and honesty

The money must reconcile to the kobo, the ledger must be tamper-evident, and nothing on screen may claim more than the data shows.

### Security

- Role-based access per record; a household sees only its own data.
- Rotating tokens and signed webhooks, as in KlimateX.
- No BVN or card numbers stored. KYC stays in the Access sandbox.
- Photos stored with a content hash; personal location shown only to the assigned collector.
- Consent recorded with a date before any data is used for scoring.

### Integrity rules enforced in the database

- Amounts in kobo as integers. Every payout has an idempotency key and can never pay twice.
- Payout only after a pickup passes fraud checks.
- A pickup item belongs to at most one recovery lot; a bought lot is locked.
- Ledger rows are insert-only and hash-chained (prev\_hash, event, payload, hash).
- Every grade snapshot stores its parameter version.
- Money in equals money out on every order, proven by automated tests (KlimateX has 115).

### Honesty rules for screens, slides and the pitch

| Never say | Say instead |
| --- | --- |
| "Carbon credits earned" for a household's grade | "CO₂e avoided"; credits only after registration and audit |
| Gold Standard credits | Verra plastic credits; CDM AMS-III.F for composting, once registered |
| "Digital payments cause access to credit" | "Associated with" |
| Pilot results or market prices | Illustrative, to be tested in a pilot |
| Real users | Synthetic data, labelled, apart from the team's own photos |
| CyclexAfrica's name or branding | KlimateX Waste; CyclexAfrica is a competitor |

## UX rules and screens

The household screen must make sense in 10 seconds: one big grade letter, one naira amount, one tip. Everything else is one tap deeper.

### Design rules

- Grade letters use energy-certificate colours and bands, so the meaning is instant.
- Plain words, no jargon: "CO₂e avoided", "kept out of drains and fires".
- Naira first on every money screen; kobo never shown.
- Works on a low-end Android phone and on weak networks; field screens queue offline.
- Large tap targets for collectors working outdoors.
- Every synthetic figure carries a small "synthetic" label.

### Screens

| # | Screen | User | Must show |
| --- | --- | --- | --- |
| 1 | Home and grade | Household | Grade letter, naira this month, one tip, potential grade |
| 2 | Certificate | Household | Current G to potential A, steps, QR verify link, plastic kept out of fires |
| 3 | Wallet | Household, collector | Balance, payouts per pickup, savings toggle |
| 4 | New pickup | Collector | Scan QR, weight per class, photo, AI result, confirm, pay |
| 5 | My score | Collector | Green Credit Score, factor bars, explainer, loan offer |
| 6 | Sale to aggregator | Collector, aggregator | Kg by class, price, repayment deducted |
| 7 | Lender dashboard | Lender | Borrowers in the 2×2, scores, access probability, recommended action |
| 8 | Producer lots | Producer | Lots by class, area, month; evidence; buy; verify link |
| 9 | Impact | Everyone | Kg diverted, CO₂e avoided, naira paid, collectors scored |
| 10 | Insights | Judges, lenders | Access model drivers, country comparison, fairness check |
| 11 | Fraud queue | Admin | Flags with evidence; approve or reject |
| 12 | Verify page | Public | Certificate or lot checked against the ledger |

## Demo, slides and submission

The video carries the public vote and the first impression, so build it around one moment: bin to bank in 10 seconds.

### Demo video: two minutes, under 10 MB

| Time | Scene | On screen |
| --- | --- | --- |
| 0:00–0:15 | Hook | Lagos dumpsite; the "naira dumped every day" number; Tunde, invisible to banks |
| 0:15–0:45 | Drop-off | Collector scans QR, weighs, photographs; AI reads 3 kg plastic, 2 kg cartons, 1 kg wrongly sorted |
| 0:45–1:00 | Payout and grade | Naira lands in the wallet; grade flips G to E; "35 kg CO₂e avoided" |
| 1:00–1:25 | Credit | Tunde's score rises over six weeks; lender sees "green but invisible"; tricycle loan offer |
| 1:25–1:40 | Producer | A drinks brand buys the plastic as a traceable lot; verify page |
| 1:40–2:00 | Close | The access model finding from real Findex data; the positioning line; team |

- Record the screen with a voice-over, pitching while using the product.
- Export at 720p, H.264, low bitrate. Check the file is under 10 MB before upload.

### Slides: about 10

1. Hook: the number and the photo.
2. Problem: Adaeze and Tunde, three gaps.
3. Solution: drop off, get paid, get graded, get credit.
4. Live demo screenshots.
5. The grade: how one bag is scored (IPCC maths, worked example).
6. The AI: access model on Findex, sorting check, fraud checks, with accuracy.
7. Finance: Green Credit Score, the 2×2, the loan.
8. Business model: margin on material, traceability fee, lending fee, credit commission later.
9. Impact at scale, labelled illustrative: 10,000 households moving G to A avoid about 4,500 t CO₂e a year (spec calculation).
10. Team, partners and the ask.

### Submission form text

- **Project name:** KlimateX Waste
- **One-line problem statement:** the one-liner from the Summary.
- **Description and brief:** problem, solution, AI, data sources, what is real and what is synthetic.
- **Members:** photo and LinkedIn profile for each.
- **Links:** live app, dashboard, repository, video.

### Submission checklist

- [ ] Team lead confirmed on the dashboard
- [ ] Finance track selected, submit button active
- [ ] Live app link opens without login, or with demo credentials in the description
- [ ] Repository public, with README, architecture, parameter table and data sources
- [ ] Notebooks: data generation, grade engine, access model, credit score
- [ ] Slides uploaded
- [ ] Demo video under 10 MB uploaded
- [ ] Every external source cited
- [ ] Synthetic data labelled everywhere
- [ ] Submitted well before 11:59 p.m. WAT; screenshot of the confirmation saved
- [ ] Project page link shared for votes on LinkedIn and WhatsApp

### Finale prep for 6 December

Q&A defence sheet covering: credit types and registration, the burn-share assumption, how fraud is stopped, why a bank would trust the score, the fairness check, and what the pilot will test.

## Build order, risks and open questions

Build backwards from the demo moment: the engine and data first, the screens last, and submit before polishing.

### Build order

- [x] Grade engine with IPCC parameters; reproduces the spec's worked example (7 tests pass)
- [x] Green Potential Score, 2×2 decision and scoring API (/grade, /green-score, /decision)
- [x] Synthetic pilot, 200 households, labelled
- [ ] Download Findex 2025 microdata and upload it
- [ ] Train, validate and explain the access model; fairness check; digital-payments finding
- [ ] Wire the access model into /decision; set the calibrated cut-off
- [ ] Reweight the collector Green Credit Score to the spec's six factors
- [ ] Scale the synthetic data: 2,000 households, 50 collectors, sales, payouts, planted fraud
- [ ] Sorting check: zero-shot or quick fine-tune, mapped to seven classes; accuracy and confusion matrix
- [ ] Fraud checks: photo hash, weight plausibility, spikes, QR reuse
- [ ] Backend: pickups, items, payouts via the Access sandbox, ledger, lots (reuse KlimateX)
- [ ] Collector pickup screen and household grade screen
- [ ] Lender, producer, impact and insights dashboards
- [ ] End-to-end run of the demo moment with no errors; reconciliation tests
- [ ] Deploy; README; notebooks
- [ ] Slides, video, form text
- [ ] Submit; share for votes

### Risks

| Risk | Effect | Fallback |
| --- | --- | --- |
| Deadline is tonight, not in 24 hours | Unfinished build | Check the dashboard countdown now; submit a working core early, update the repo after |
| Findex download delayed | No real-data model | Kaggle "Financial Inclusion in Africa" set, said plainly in the pitch |
| Sorting model weak on Lagos sachets | Wrong flags in the demo | Collector confirmation step; show honest accuracy |
| Access sandbox down | No live payout | Recorded payout from KlimateX; ledger still reconciles |
| Portal submit button disabled | Can't submit | Select the track first; DM an admin with team name |
| Video over 10 MB | Upload refused | Export 720p, low bitrate; trim to two minutes |
| A judge challenges the credit claim | Credibility | "Credit-ready"; Verra and AMS-III.F named; nothing issued |

### Open questions

- Exact deadline on your dashboard: tonight 11:59 p.m. WAT or later?
- Who on the team owns the app build, the slides and the video?
- Is the Access sandbox from KlimateX still live under team20?
- Which price per kilo source will anchor the opening number?
- Does the portal take a GitHub link and a live link separately?
