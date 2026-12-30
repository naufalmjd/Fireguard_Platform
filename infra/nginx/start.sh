#!/bin/sh
# Without a certificate only the ACME challenge is served. With one, the full site starts on 443.
set -eu
: "${DOMAIN:?Set DOMAIN in infra/.env}"
CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
configure() {
  if [ -f "$CERT" ]; then SRC=https.conf; else SRC=http.conf; fi
  sed "s/__DOMAIN__/$DOMAIN/g" "/etc/fireguard/$SRC" > /etc/nginx/conf.d/fireguard.conf
}
configure
# Pick up a new or renewed certificate without a restart.
( LAST=$(cksum "$CERT" 2>/dev/null || true)
  while sleep 60; do
    NOW=$(cksum "$CERT" 2>/dev/null || true)
    if [ "$NOW" != "$LAST" ]; then LAST=$NOW; configure; nginx -t && nginx -s reload; fi
  done ) &
exec nginx -g 'daemon off;'
