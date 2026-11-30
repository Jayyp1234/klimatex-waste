# KlimateX Waste ML service (Railway). Serves the Findex-trained access models and the stateless scoring
# endpoints. No database, no dashboard. Build context: the repo root.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /srv

# libgomp1: LightGBM's runtime library. The shipped model is a LightGBM one.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*

COPY requirements-ml.txt .
RUN pip install -r requirements-ml.txt

# Only what the service imports: the API, the model code, the model file and the versioned parameters.
COPY app/ app/
COPY ml/ ml/
COPY params/ params/
COPY models/ models/

RUN useradd --create-home --uid 10001 svc && test -f models/access_model.joblib
USER svc

# Railway sets PORT. /ready answers 200 only once the model is loaded.
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.ml_service:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
