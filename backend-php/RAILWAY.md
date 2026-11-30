# Deploying the backend on Railway

The same image that runs in the team20 cluster runs on Railway. `docker/start.sh` listens on `$PORT`,
runs the migrations, loads the synthetic demo data once, then starts Apache.

## Steps

1. Push the project to GitHub (the Dockerfile is in `backend-php/`).
2. In Railway: **New Project → Deploy from GitHub repo**, pick the repo.
3. Open the service → **Settings → Root Directory** → `backend-php`. Railway finds `railway.json` and builds the Dockerfile.
4. **Variables** (service → Variables):

   | Variable | Value | Why |
   |---|---|---|
   | `DEMO_PASSWORD` | a password you choose | Seeding creates the demo logins with it. Without it there are no logins. |
   | `JWT_SECRET` | 32 or more random characters | Signs sessions. |
   | `ALLOWED_ORIGINS` | the website's URL, e.g. `https://your-web.up.railway.app` | CORS for the Next.js site. Comma-separated. |
   | `ML_API_BASE` | URL of the Python ML service, e.g. `https://your-ml.up.railway.app` | Lender screen asks it for access probabilities. Optional. |
   | `ML_API_KEY` | the ML service's key, if it has one | Sent as `X-API-Key`. Optional. |
   | `MODE` | `mock` | Uses the offline bank stand-in. Leave it as `mock` outside the Xtradot cluster. |

   Do not set `PORT`. Railway sets it and the container follows it.
5. **Settings → Networking → Generate Domain.** Railway sets `RAILWAY_PUBLIC_DOMAIN`, and the start script uses it for redirects.
6. Deploy. The health check is `GET /healthz`. Then open `https://<domain>/api/waste/impact`.

## Database

Pick one.

- **SQLite (simplest, and what the tests run on).** Set nothing. The file is `/tmp/klimatex.db` inside the container.
  It is rebuilt and reseeded on every deploy or restart, so anything done in the demo is lost then.
  To keep it, add a Volume mounted at `/data` and set `DB_DSN=sqlite:/data/klimatex.db`.
- **Postgres.** Add the Railway Postgres plugin, then on this service add the variable
  `DATABASE_URL=${{Postgres.DATABASE_URL}}`. The app reads it directly. `DB_DSN`, if set, wins over it.
  The KlimateX solar tables run on Postgres in the cluster. The new waste tables have only been run on SQLite so far,
  so check `/api/waste/impact` after the first deploy.

## Seeding

On Railway the demo data loads on the first start: 20 solar homes plus the recycling pilot (41 households,
6 collectors, an aggregator, about 450 pickups, 10 lots). All of it is synthetic and flagged as such.
Seeding again does nothing, so restarts are safe. Set `SEED_ON_START=0` to switch it off.
Anywhere else, set `SEED_ON_START=1` to get the same behaviour.

Waste dates are relative to the day of seeding, so the last 30 days always have pickups. If the demo has been
clicked through and you want it fresh: on SQLite without a volume, redeploy; otherwise drop the database and redeploy.

Demo logins, all with `DEMO_PASSWORD`: `adaeze@demo.klimatex.test` (household), `collector@demo.klimatex.test`
(Tunde, collector), `lender@`, `buyer@` (producer), `admin@`, `auditor@`, `installer@`, same domain.

## The website and the ML service

- The image serves whatever static site is in `backend-php/public/`. To ship the current `web/` with it, run
  `npm ci && npm run publish:site` in `web/` before building. Or deploy `web/` as its own Railway service with
  `NEXT_PUBLIC_API_BASE=https://<this service's domain>` and list its URL in `ALLOWED_ORIGINS` here.
- The Python app (`uvicorn app.main:app`) is a separate service. When `ML_API_BASE` is unset or the service is down,
  the lender screen still works and says `model.source = "fallback"`: a rough stand-in, not the trained model.

## Try the image locally

```bash
docker build -t klimatex-waste-php .
```

```bash
docker run --rm -p 8080:8080 -e SEED_ON_START=1 -e DEMO_PASSWORD=choose-one klimatex-waste-php
```
