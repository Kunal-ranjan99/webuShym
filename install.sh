#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
[[ $EUID -eq 0 ]] || { echo 'Run: sudo bash install.sh'; exit 1; }
source /etc/os-release
[[ "${ID:-}" == ubuntu ]] || { echo 'This installer requires Ubuntu.'; exit 1; }
echo "Detected ${PRETTY_NAME:-Ubuntu}. Checking deployment requirements."
for required_command in apt-get systemctl; do
    command -v "$required_command" >/dev/null 2>&1 || { echo "Required tool missing: $required_command"; exit 1; }
done
DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
    read -r -p 'EC2 public IPv4 address or domain (without http:// or a path): ' DOMAIN
fi
if [[ "$DOMAIN" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    IFS=. read -r -a octets <<< "$DOMAIN"
    for octet in "${octets[@]}"; do
        [[ ${#octet} -le 3 && "$octet" == "$((10#$octet))" ]] && ((10#$octet <= 255)) || { echo 'Invalid IPv4 address.'; exit 1; }
    done
    APP_ORIGIN="http://$DOMAIN"
    echo 'IP mode uses HTTP on port 80. Login traffic is unencrypted until HTTPS is enabled.'
else
    [[ "$DOMAIN" =~ ^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$ ]] || { echo 'Enter a public IPv4 address or domain only.'; exit 1; }
    APP_ORIGIN="https://$DOMAIN"
    echo 'Domain mode: point DNS here and allow ports 80/443 for HTTPS.'
fi
apt-get update
apt-get install -y docker.io ca-certificates
systemctl enable --now docker
docker info >/dev/null || { echo 'Docker could not start. Check: sudo systemctl status docker'; exit 1; }
docker build -t webu-enterprise:latest .
docker network inspect webu-network >/dev/null 2>&1 || docker network create webu-network
docker volume create webu-data >/dev/null
docker volume create webu-caddy-data >/dev/null
docker volume create webu-caddy-config >/dev/null
install -d -m 755 /etc/webu
cat > /etc/webu/Caddyfile <<EOF
$APP_ORIGIN {
    encode zstd gzip
    reverse_proxy webu-app:3000 {
        header_up X-WebU-Client-IP {remote_host}
    }
}
EOF
if [[ "$DOMAIN" == webuenterprise.com ]]; then
    cat >> /etc/webu/Caddyfile <<'EOF'

https://www.webuenterprise.com {
    redir https://webuenterprise.com{uri} permanent
}
EOF
fi
# Build first, then stop the app before migrating the durable database.
docker pull caddy:2
docker run --rm -v /etc/webu/Caddyfile:/etc/caddy/Caddyfile:ro caddy:2 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker stop webu-app >/dev/null 2>&1 || true
docker run --rm --user root -v webu-data:/data --entrypoint chown webu-enterprise:latest node:node /data
docker run --rm -e "APP_ORIGIN=$APP_ORIGIN" -v webu-data:/data webu-enterprise:latest node deploy/setup.mjs
docker rm webu-app >/dev/null 2>&1 || true
docker run -d --name webu-app --restart unless-stopped --network webu-network --security-opt no-new-privileges:true -e "APP_ORIGIN=$APP_ORIGIN" -v webu-data:/data webu-enterprise:latest
docker rm -f webu-proxy >/dev/null 2>&1 || true
docker run -d --name webu-proxy --restart unless-stopped --network webu-network -p 80:80 -p 443:443 -v /etc/webu/Caddyfile:/etc/caddy/Caddyfile:ro -v webu-caddy-data:/data -v webu-caddy-config:/config caddy:2
for attempt in {1..30}; do
 if docker exec webu-app node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
  echo "WebU is running: $APP_ORIGIN  Admin: $APP_ORIGIN/login"
  echo 'In domain mode, HTTPS certificate provisioning may take a minute. Keep your private activation link above.'
  exit 0
 fi
 sleep 2
done
echo 'Startup failed. Check: sudo docker logs webu-app'; exit 1
