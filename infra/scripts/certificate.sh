#!/usr/bin/env bash
# Requests the first Let's Encrypt certificate. Renewal is automatic afterwards.
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . infra/.env; set +a
docker compose --env-file infra/.env run --rm --entrypoint certbot certbot certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email --non-interactive
echo "Certificate issued. Nginx switches to HTTPS within a minute: https://$DOMAIN"
