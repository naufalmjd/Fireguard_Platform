root /usr/share/nginx/fireguard;
client_max_body_size 1m;

gzip on;
gzip_min_length 1024;
gzip_types text/css application/javascript text/javascript application/json image/svg+xml;

add_header Strict-Transport-Security "max-age=31536000" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), camera=(), microphone=()" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https://gibs.earthdata.nasa.gov; connect-src 'self' https://*.supabase.co https://gibs.earthdata.nasa.gov; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" always;

proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;

location = /api/v1/auth/login { limit_req zone=signin burst=5 nodelay; limit_req_status 429; proxy_pass http://backend:8000; }
location /api/ { limit_req zone=api burst=60 nodelay; limit_req_status 429; proxy_read_timeout 180s; proxy_pass http://backend:8000; }
location /ws   { proxy_read_timeout 120s; proxy_pass http://backend:8000; }

location ~ ^/assets/.+\.mjs$ { types { } default_type text/javascript; expires 1y; access_log off; try_files $uri =404; }
location /assets/   { expires 1y; access_log off; try_files $uri =404; }
location /textures/ { expires 30d; access_log off; try_files $uri =404; }
location /          { expires -1; try_files $uri /index.html; }
