#!/usr/bin/env bash
# Starts a local single-node Garage (S3-compatible object storage) for development.
#
# Requires the `garage` binary on PATH: https://garagehq.deuxfleurs.fr/download/
#
# First run:
#   - generates .garage/garage.toml with random secrets
#   - starts the server, assigns the single-node layout
#   - creates the bucket and an access key, and appends S3_* vars to .env
# Later runs just start the server if it isn't already running (and are safe to repeat).
#
# Pass a different env file to set up another bucket + key on the same Garage node,
# e.g. `./start-storage.sh .env.test` for the test bucket.
#
# Data lives in .garage/ (gitignored). Delete that folder to reset storage;
# the access key in .env is re-imported on the next run.

set -euo pipefail

cd "$(dirname "$0")"

ENV_FILE="${1:-.env}"
if [ "$ENV_FILE" != ".env" ] && [ ! -f "$ENV_FILE" ]; then
    echo "Env file '$ENV_FILE' not found."
    exit 1
fi

GARAGE_DIR="$PWD/.garage"
export GARAGE_CONFIG_FILE="$GARAGE_DIR/garage.toml"
LOG_FILE="$GARAGE_DIR/garage.log"
PID_FILE="$GARAGE_DIR/garage.pid"
DEFAULT_BUCKET="research-platform"

if ! command -v garage >/dev/null 2>&1; then
    echo "garage is not installed or not on PATH. See https://garagehq.deuxfleurs.fr/download/"
    exit 1
fi

# ---------- config ----------
if [ ! -f "$GARAGE_CONFIG_FILE" ]; then
    echo "Generating $GARAGE_CONFIG_FILE"
    mkdir -p "$GARAGE_DIR/meta" "$GARAGE_DIR/data"
    cat > "$GARAGE_CONFIG_FILE" <<EOF
metadata_dir = "$GARAGE_DIR/meta"
data_dir = "$GARAGE_DIR/data"
db_engine = "sqlite"

replication_factor = 1

rpc_bind_addr = "127.0.0.1:3901"
rpc_public_addr = "127.0.0.1:3901"
rpc_secret = "$(openssl rand -hex 32)"

[s3_api]
s3_region = "garage"
api_bind_addr = "127.0.0.1:3900"
root_domain = ".s3.garage.localhost"

[admin]
api_bind_addr = "127.0.0.1:3903"
admin_token = "$(openssl rand -base64 32)"
EOF
    chmod 600 "$GARAGE_CONFIG_FILE"
fi

# ---------- server ----------
# the pid file survives reboots, so its pid may now belong to an unrelated process
if [ -f "$PID_FILE" ] && ps -p "$(cat "$PID_FILE")" -o comm= 2>/dev/null | grep -q garage; then
    echo "Garage already running (pid $(cat "$PID_FILE"))"
else
    echo "Starting Garage (log: $LOG_FILE)"
    nohup garage server >"$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
fi

# wait until the node answers admin commands
for _ in $(seq 1 30); do
    if garage status >/dev/null 2>&1; then
        break
    fi
    sleep 0.5
done
if ! garage status >/dev/null 2>&1; then
    echo "Garage did not start. Check $LOG_FILE"
    exit 1
fi

# ---------- layout (first run only) ----------
if garage status 2>/dev/null | grep -q "NO ROLE ASSIGNED"; then
    NODE_ID=$(garage node id -q 2>/dev/null | cut -d@ -f1)
    echo "Assigning layout to node ${NODE_ID:0:16}..."
    garage layout assign -z dc1 -c 10G "$NODE_ID" >/dev/null
    garage layout apply --version 1 >/dev/null
fi

# ---------- bucket + key ----------
touch "$ENV_FILE"
set -a
source "$ENV_FILE"
set +a

S3_BUCKET="${S3_BUCKET:-$DEFAULT_BUCKET}"

if [ -z "${S3_ACCESS_KEY_ID:-}" ] || [ -z "${S3_SECRET_ACCESS_KEY:-}" ]; then
    # Garage key format: GK + 24 hex chars, secret is 64 hex chars
    S3_ACCESS_KEY_ID="GK$(openssl rand -hex 12)"
    S3_SECRET_ACCESS_KEY="$(openssl rand -hex 32)"
    {
        echo ""
        echo "# Object storage (Garage locally, any S3-compatible service in prod)"
        echo "S3_ENDPOINT=\"http://localhost:3900\""
        echo "S3_REGION=\"garage\""
        echo "S3_BUCKET=\"$S3_BUCKET\""
        echo "S3_ACCESS_KEY_ID=\"$S3_ACCESS_KEY_ID\""
        echo "S3_SECRET_ACCESS_KEY=\"$S3_SECRET_ACCESS_KEY\""
    } >> "$ENV_FILE"
    echo "Added S3_* variables to $ENV_FILE"
fi

if ! garage key info "$S3_ACCESS_KEY_ID" >/dev/null 2>&1; then
    garage key import --yes -n "$S3_BUCKET-key" "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY" >/dev/null
    echo "Imported access key $S3_ACCESS_KEY_ID"
fi

if ! garage bucket info "$S3_BUCKET" >/dev/null 2>&1; then
    garage bucket create "$S3_BUCKET" >/dev/null
    echo "Created bucket $S3_BUCKET"
fi

garage bucket allow --read --write --owner "$S3_BUCKET" --key "$S3_ACCESS_KEY_ID" >/dev/null

# ---------- CORS ----------
# required for presigned uploads, which are sent from the browser directly to Garage
APP_ORIGIN="${BETTER_AUTH_URL:-http://localhost:3000}"
APP_ORIGIN="${APP_ORIGIN%/}"
BUCKET_ID=$(garage json-api GetBucketInfo "{\"globalAlias\":\"$S3_BUCKET\"}" 2>/dev/null | sed -nE 's/^  "id": "([0-9a-f]+)".*/\1/p')
garage json-api UpdateBucket "$(cat <<EOF
{
    "id": "$BUCKET_ID",
    "body": {
        "corsRules": [{
            "AllowedOrigin": ["$APP_ORIGIN"],
            "AllowedMethod": ["PUT", "GET"],
            "AllowedHeader": ["*"],
            "ExposeHeader": ["ETag"],
            "MaxAgeSeconds": 3600
        }]
    }
}
EOF
)" >/dev/null
echo "Browser uploads allowed from $APP_ORIGIN"

echo "Garage ready: S3 API at http://localhost:3900, bucket '$S3_BUCKET'"
echo "Stop with: kill \$(cat $PID_FILE)"
