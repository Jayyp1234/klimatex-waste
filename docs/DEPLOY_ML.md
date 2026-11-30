# Deploy the ML service on Railway

The Python app is a small standalone service. The PHP backend calls it for the access models and the lender
decision. It has no database. One container, one port.

What ships: `app/`, `ml/`, `params/`, `models/access_model.joblib` (about 440 KB). Nothing else.

## Live now

Deployed 30 Nov 2026 with the Railway CLI (`railway up --service ml-api`) to project `klimatex-waste-ml`,
service `ml-api`: https://ml-api-production-2e3144f8.up.railway.app (docs at `/docs`).
To redeploy after a change: `railway up --service ml-api` from the repo root. `.railwayignore` keeps the upload small.
No `ML_API_KEY` is set, so the predict routes are open.

The service settings (Dockerfile build, `/ready` health check, 120 second timeout) live in `.railway/railway.py`.
Railway stopped reading `railway.json` on 1 Dec 2026, so that file is gone. To change a setting: edit
`.railway/railway.py`, then `railway config plan` and `railway config apply` (needs `pip install -r .railway/requirements.txt`).

## Before you push

1. The model file and its manifest are in the repo: `ls models/` shows `access_model.joblib`,
   `access_model.manifest.json` and `golden_predictions.json`. `.gitignore` no longer ignores the model.
2. `data/findex/` stays ignored. The World Bank terms forbid sharing the raw survey file.
3. Tests pass: `.venv/bin/python -m pytest -q`.

## Railway steps

1. New Project, Deploy from GitHub repo, pick this repo. Railway finds the root `Dockerfile` and uses it.
   If the PHP backend deploys from the same repo, give this service its own Railway service and leave its
   Root Directory empty (the repo root).
2. Settings, Networking, Generate Domain. Railway sets `PORT`; the container binds `0.0.0.0:$PORT`.
3. Settings, Deploy, Healthcheck Path: `/ready`. It answers 200 only when the model is loaded, so a bad
   model file fails the deploy instead of serving errors.
4. Variables (all optional):

| Variable | What it does | Default |
| --- | --- | --- |
| `ML_API_KEY` | When set, `/v1/access/predict`, `/v1/access/predict-batch` and `/decision` need an `X-API-Key` header with this value | not set: open |
| `CORS_ALLOW_ORIGINS` | Comma-separated origins allowed to call from a browser | none (server-to-server needs no CORS) |
| `ACCESS_BATCH_MAX` | Largest batch for `/v1/access/predict-batch` | 200 |
| `ACCESS_MODEL_PATH` | Model file, relative to the app root | `models/access_model.joblib` |
| `LOG_LEVEL` | `INFO` prints one JSON line per request | `INFO` |

5. In the PHP backend, set the ML service URL to the Railway domain. If you set `ML_API_KEY`, the PHP
   backend must send the same value in `X-API-Key`, or `/decision` returns 401.

## Check it after deploy

```bash
curl https://YOUR-DOMAIN/ready
```

```bash
curl -X POST https://YOUR-DOMAIN/v1/access/predict -H 'content-type: application/json' -d '{"profile":{"country":"NGA","age":34,"female":0,"educ":2,"inc_q":2,"emp_in":1,"urban":1,"mobile":1,"internet":0,"digital_pay":0}}'
```

Expect `borrowed_formal` near 0.026 for that profile. `GET /v1/access/model` shows the version, the data source,
the metrics and the SHA-256 of the model file; `sha256_matches_manifest` should be `true`. Docs are at `/docs`.

## Routes

| Route | Use |
| --- | --- |
| `POST /v1/access/predict` | One profile: probability per outcome, cutoffs, model version, top 3 reasons |
| `POST /v1/access/predict-batch` | Up to 200 profiles |
| `GET /v1/access/model` | Version, training date, source, metrics, library versions, file hash |
| `GET /health` | Process is up |
| `GET /ready` | 200 when the model is loaded, 503 when not |
| `POST /decision` | The lender 2x2. Same request and response as before, plus `access_probs` |
| `GET /access-model` | Short model info, kept for older callers |
| `POST /grade`, `POST /green-score` | Waste Climate Grade and Green Credit Score |

A 422 names the missing or out-of-range field, or the country outside the training data. The model never
guesses a missing answer.

## Run it locally

```bash
make ml
```

Or the container, the way Railway runs it:

```bash
docker build -t kxw-ml .
```

```bash
docker run --rm -e PORT=8000 -p 8000:8000 kxw-ml
```

## What was measured locally (30 Nov 2026, Apple silicon laptop)

In a clean Python 3.12 environment built only from `requirements-ml.txt`:

- Cold start to `/ready`: about 2.2 seconds.
- One prediction over HTTP: p50 5.6 ms, p95 6.4 ms, p99 8.7 ms.
- `/decision` with a profile: p50 3.4 ms.
- A batch of 200: p50 11 ms.

The Docker image built from the root `Dockerfile` is 141 MB, runs as a non-root user, was ready 8 seconds after
`docker run`, and returned the same prediction. The first prediction after a start is slower (about 150 ms in the
container).

Railway's shared CPUs are slower; expect a few times these numbers.

## Retrain

`pip install -r requirements-train.txt`, put the survey CSV at `data/findex/findex2025.csv`, then `make train`.
It rewrites the model, the manifest and `reports/access_model/`. Afterwards run `python -m ml.access_model.golden` to regenerate
`models/golden_predictions.json` (the golden test will fail until you do, which is the point) and commit all
three files in `models/` together.

The pins in `requirements-ml.txt` are the versions the model was trained and tested with. Change them only
together with a retrain and a green test run.
