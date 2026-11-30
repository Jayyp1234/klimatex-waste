#!/bin/sh
# Start command for both Railway services. Railway sets PORT; SERVICE picks the process.
set -e
PORT="${PORT:-8000}"

case "${SERVICE:-api}" in
  api)
    exec uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
    ;;
  dashboard)
    [ -f data/pilot_synthetic.csv ] || python -m data.simulate
    exec streamlit run dashboards/app.py --server.port "$PORT" --server.address 0.0.0.0 \
      --server.headless true --browser.gatherUsageStats false
    ;;
  *)
    echo "Unknown SERVICE='$SERVICE' (use api or dashboard)" >&2
    exit 1
    ;;
esac
