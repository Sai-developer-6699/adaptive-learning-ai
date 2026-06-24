#!/bin/bash
set -e

# If DB_HOST is defined, wait for database to accept connections
if [ -n "$DB_HOST" ]; then
  echo "Waiting for database on $DB_HOST:5432..."
  until python -c "import socket; s = socket.socket(); s.settimeout(1); s.connect(('$DB_HOST', 5432))" 2>/dev/null; do
    sleep 1
  done
  echo "Database is up!"
fi

# Run database migrations
echo "Running database migrations..."
python manage.py migrate --noinput

# Collect static files
echo "Collecting static files..."
python manage.py collectstatic --noinput

# Execute the container's main command (e.g. Gunicorn)
echo "Executing command: $@"
exec "$@"
