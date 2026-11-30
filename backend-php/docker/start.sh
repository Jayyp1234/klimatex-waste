#!/bin/sh
# Container start: listen on $PORT (Railway sets it; the cluster uses 8080), migrate, seed the demo once if asked.
set -e
PORT="${PORT:-8080}"
sed -i "s/^Listen .*/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:[0-9]*>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Off the team20 cluster, Apache's own redirects must use this deployment's public name, not team20's.
if [ -z "$PUBLIC_BASE_URL" ] && [ -n "$RAILWAY_PUBLIC_DOMAIN" ]; then
  export PUBLIC_BASE_URL="https://${RAILWAY_PUBLIC_DOMAIN}"
fi
if [ -n "$PUBLIC_BASE_URL" ]; then
  sed -i "s#^\( *ServerName\) .*#\1 ${PUBLIC_BASE_URL}:443#" /etc/apache2/sites-available/000-default.conf
fi

# No database configured: a SQLite file. It lives as long as the container (or put it on a volume).
if [ -z "$DB_DSN" ] && [ -z "$DATABASE_URL" ]; then
  export DB_DSN="sqlite:/tmp/klimatex.db"
fi
case "$DB_DSN" in
  sqlite:*)
    file="${DB_DSN#sqlite:}"
    mkdir -p "$(dirname "$file")"
    touch "$file"
    chown www-data:www-data "$file"
    [ "$(dirname "$file")" = "/tmp" ] || chown www-data:www-data "$(dirname "$file")"
    ;;
esac

php scripts/migrate.php
# Seeding is safe to repeat: it does nothing when the data is already there.
if [ "${SEED_ON_START:-}" = "1" ] || { [ -n "$RAILWAY_ENVIRONMENT" ] && [ "${SEED_ON_START:-}" != "0" ]; }; then
  php scripts/seed.php > /dev/null && echo "demo data ready (synthetic)"
fi
exec apache2-foreground
