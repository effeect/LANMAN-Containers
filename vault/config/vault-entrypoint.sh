#!/bin/ash
set -e

export VAULT_ADDR='http://127.0.0.1:8200'
INIT_FILE='/vault/file/init.json'

echo "Starting Vault server..."
vault server -config=/vault/config/config.hcl > /vault/logs/vault.log 2>&1 &
sleep 3

until nc -z 127.0.0.1 8200; do
  echo "Waiting for Vault port..."
  sleep 2
done

echo "Checking Vault status..."
IS_INITIALIZED=$(vault status 2>/dev/null | awk '/Initialized/{print $2}')

if [ "$IS_INITIALIZED" != "true" ]; then
  echo "Initializing Vault..."
  vault operator init -format=json > "$INIT_FILE"
fi

if [ ! -f "$INIT_FILE" ]; then
  echo "ERROR: init.json not found"
  exit 1
fi

apk add --no-cache jq >/dev/null 2>&1 || true
UNSEAL_KEYS=$(jq -r '.unseal_keys_b64[]' "$INIT_FILE")
ROOT_TOKEN=$(jq -r '.root_token' "$INIT_FILE")

IS_SEALED=$(vault status | awk '/Sealed/{print $2}')
if [ "$IS_SEALED" = "true" ]; then
  echo "Unsealing Vault..."
  i=0
  for key in $UNSEAL_KEYS; do
    vault operator unseal "$key"
    i=$((i+1))
    [ "$i" -ge 3 ] && break
  done
fi

export VAULT_TOKEN="$ROOT_TOKEN"
vault kv put secret/ansible username="admin" password="s3cr3t"

echo "Vault bootstrap complete."
wait