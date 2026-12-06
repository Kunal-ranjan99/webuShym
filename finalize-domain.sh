#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
[[ $EUID -eq 0 ]] || { echo 'Run: sudo bash finalize-domain.sh'; exit 1; }
echo 'Configuring webuenterprise.com and www.webuenterprise.com with automatic HTTPS.'
echo 'Both names must point to this EC2 server. Allow inbound TCP ports 80 and 443.'
bash install.sh webuenterprise.com
echo 'Checking the certificate and HTTPS response (this may take several minutes)...'
for attempt in {1..24}; do
    if docker exec webu-app node --input-type=module -e "const r=await fetch('https://webuenterprise.com/health',{signal:AbortSignal.timeout(4000)});if(!r.ok||await r.text()!=='ok')process.exit(1);const w=await fetch('https://www.webuenterprise.com/health',{redirect:'manual',signal:AbortSignal.timeout(4000)});if(w.status!==301||w.headers.get('location')!=='https://webuenterprise.com/health')process.exit(1)" >/dev/null 2>&1; then
        echo 'HTTPS verified: https://webuenterprise.com'
        echo 'Admin: https://webuenterprise.com/login'
        echo 'Use your existing email and password. Your database has been retained.'
        exit 0
    fi
    sleep 5
done
echo 'Application started, but HTTPS verification is still pending.'
echo 'Check EC2 inbound TCP 80/443, DNS and certificate logs:'
echo 'sudo docker logs --tail 100 webu-proxy'
exit 1
