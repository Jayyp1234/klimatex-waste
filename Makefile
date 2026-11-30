.PHONY: install api ml test seed dash train schema
install: ; pip install -r requirements-dev.txt
api: ; uvicorn app.main:app --reload
ml: ; uvicorn app.ml_service:app --reload --port 8000
test: ; pytest -q
seed: ; python -m data.simulate && python -m data.seed_db
dash: ; streamlit run dashboards/app.py
train: ; python -m ml.access_model.train --data data/findex/findex2025.csv
schema: ; python -m db.dump_schema > db/schema.sql
