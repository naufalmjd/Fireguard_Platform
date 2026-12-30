# Serves the built frontend and forwards /api and /ws to the backend.
# Run "npm ci && npm run build" in frontend/ after changing the interface.
FROM nginx:1.28-alpine
RUN apk add --no-cache openssl && rm -f /etc/nginx/conf.d/*
COPY infra/nginx/http.conf infra/nginx/https.conf infra/nginx/app.inc /etc/fireguard/
COPY infra/nginx/start.sh /start.sh
COPY frontend/dist /usr/share/nginx/fireguard
RUN chmod +x /start.sh
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/nginx-health || exit 1
CMD ["/start.sh"]
