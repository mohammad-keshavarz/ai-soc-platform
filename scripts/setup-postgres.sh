#!/usr/bin/env bash
# Prepare PostgreSQL for the AI SOC Platform.
# Requires sudo. Run this yourself from a terminal:
#
#   bash ~/AI-Projects/ai-soc-platform/scripts/setup-postgres.sh
#
# It is idempotent and will NOT drop or overwrite anything.
set -euo pipefail

DB_NAME="${DB_NAME:-ai_soc_platform}"
DB_USER="${DB_USER:-ai_soc_app}"
DB_PASS="${DB_PASS:-}"

if [ -z "$DB_PASS" ]; then
  read -r -s -p "Choose a password for PostgreSQL role '$DB_USER': " DB_PASS
  echo
fi

echo ">> Installing PostgreSQL server and client (if missing)..."
sudo apt-get update -qq
sudo apt-get install -y postgresql postgresql-contrib

echo ">> Ensuring the cluster is running..."
sudo systemctl enable --now postgresql

echo ">> Checking whether role/database already exist..."
ROLE_EXISTS=$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'")
DB_EXISTS=$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'")

if [ "$ROLE_EXISTS" = "1" ]; then
  echo "   role '$DB_USER' already exists - leaving it untouched."
else
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -c "CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASS}';"
  echo "   created role '$DB_USER'."
fi

if [ "$DB_EXISTS" = "1" ]; then
  echo "   database '$DB_NAME' already exists - leaving it untouched."
else
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"
  echo "   created database '$DB_NAME'."
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" \
  -c "GRANT ALL ON SCHEMA public TO ${DB_USER};"

echo
echo "Done. Add this line to ~/AI-Projects/ai-soc-platform/.env:"
echo
echo "DATABASE_URL=postgresql+psycopg://${DB_USER}:<your-password>@localhost:5432/${DB_NAME}"
echo
echo "Then run: cd ~/AI-Projects/ai-soc-platform && bash scripts/dev.sh migrate"
