# Deploy on Railway

> **Superseded for the Python side.** The Python app is now a standalone ML service with its own `Dockerfile`.
> Follow `docs/DEPLOY_ML.md`. The steps below describe the older two-service setup (API plus dashboard).

Two services from one repo: the API and the dashboard. Both build from the same `Dockerfile`.
`start.sh` reads the `SERVICE` variable and starts the right one on `0.0.0.0:$PORT`.

Time needed: about 15 minutes. Most of it is waiting for the first build.

## Before you push

1. Check the trained model is there: `ls models/access_model.joblib`. It ships with the repo.
   If it is missing the API still starts, but `/decision` only works when you send `access_prob`.
2. Run the tests: `.venv/bin/python -m pytest -q`. Expect 9 passed.

## 1. Push to GitHub

Create an empty repo on GitHub (no README, no .gitignore). Then:

```bash
git init -b main
```

```bash
git add .
```

```bash
git status
```

Look at the list. `.env`, `*.db` and `.venv/` must not be in it. `models/access_model.joblib` should be.

```bash
git commit -m "KlimateX Waste: API, dashboard, deploy files"
```

```bash
git remote add origin https://github.com/<you>/<repo>.git
```

```bash
git push -u origin main
```

## 2. API service

1. On railway.com: **New Project → Deploy from GitHub repo →** pick the repo.
2. Railway finds the `Dockerfile` and builds. No start command needed.
3. Open the service → **Variables** and add:

   | Variable | Value |
   | --- | --- |
   | `PORT` | `8000` |

   `SERVICE` defaults to `api` and `ACCESS_MODE` defaults to `mock`, so nothing else is required.
4. **Settings → Networking → Generate Domain.** If it asks for a port, enter `8000`.
5. Copy the URL. You need it for the dashboard.

## 3. Dashboard service

1. In the same project: **+ Create → GitHub Repo →** the same repo again.
2. **Variables:**

   | Variable | Value |
   | --- | --- |
   | `SERVICE` | `dashboard` |
   | `PORT` | `8000` |
   | `API_URL` | the API URL from step 2, with `https://` and no trailing slash |

3. **Settings → Networking → Generate Domain**, port `8000`.

This URL is the app link for the submission form.

## 4. Check it worked

Replace the URLs with yours.

```bash
curl https://<api-url>/health
```

Expect `{"ok":true,"households":51,"synthetic":true}`. 51 households means the seed ran.

Then open in a browser:

- `https://<api-url>/docs` shows the API docs.
- `https://<api-url>/households/HH-ADAEZE/certificate` returns JSON for Adaeze.
- `https://<dashboard-url>` shows the Impact tab with numbers. The Producer lots tab shows a table
  (empty until a lot is built). If it says "Start the API", `API_URL` is wrong.

If a service fails, read **Deployments → View logs**. The usual causes are a typo in `SERVICE` or a missing `PORT`.

## What happens to the data

The API uses SQLite on the container's own disk. On every start it checks the database. If it has no
households it seeds the synthetic demo actors (Adaeze, Tunde, the Ikorodu aggregator and 50 households).
If it already has data it leaves it alone.

Railway's disk is wiped on every redeploy and restart. So pickups, loans and lots you create while
demoing disappear then, and the API comes back with the clean seed. For a hackathon demo that is the
simple and safe choice. Do not redeploy in the middle of recording the video.

To keep data across restarts, pick one:

- **Volume.** Add a volume to the API service mounted at `/data`, then set
  `DATABASE_URL=sqlite:////data/kxw.db` (four slashes).
- **Postgres.** Add the Postgres plugin and set `DATABASE_URL=${{Postgres.DATABASE_URL}}` on the API
  service. The app rewrites the URL for the psycopg driver. This path was not tested before the deadline.

## Variables, in full

| Variable | Service | Default | Meaning |
| --- | --- | --- | --- |
| `SERVICE` | both | `api` | `api` or `dashboard` |
| `PORT` | both | `8000` | Port to listen on. Railway can also set it for you. |
| `API_URL` | dashboard | `http://localhost:8000` | Where the dashboard finds the API |
| `DATABASE_URL` | api | SQLite file in the container | See above |
| `SEED_ON_STARTUP` | api | `1` | Set `0` to skip the demo seed |
| `ACCESS_MODE` | api | `mock` | Mock Access Bank payouts, no network calls |
| `PUBLIC_BASE_URL` | api | the Railway domain | Base for verify links on certificates |

## What is in the image

`requirements.txt` is the runtime set. It leaves out torch and open_clip (the photo check answers
"model unavailable" without them), and shap, pyreadstat and pytest, which are only for training and tests
(`requirements-dev.txt`). LightGBM and scikit-learn stay because the saved access model needs them to load.
Their versions are pinned to the ones used for training.

## Run the same thing locally

```bash
PORT=8000 SERVICE=api ./start.sh
```

```bash
PORT=8501 SERVICE=dashboard API_URL=http://localhost:8000 ./start.sh
```
