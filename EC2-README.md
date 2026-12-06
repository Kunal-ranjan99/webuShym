# Run WebU on Ubuntu EC2

This standalone deployment runs the website and CRM independently of ChatGPT or Cloudflare. Node 24 serves the application, SQLite stores data in a persistent Docker volume, and Caddy provides HTTPS. Use one Ubuntu EC2 instance with at least 2 GB RAM (4 GB recommended for building). The installer checks for apt, systemd and a working Docker daemon instead of restricting Ubuntu version numbers. Your configured Ubuntu repositories must provide docker.io and ca-certificates; Node runs inside the container.

## Final WebU domain setup

Point both `webuenterprise.com` and `www.webuenterprise.com` to your EC2 public IP and allow inbound TCP 80/443. In the repository run `git pull --ff-only`, then `sudo bash finalize-domain.sh`. This configures HTTPS with automatic certificate renewal, redirects www to the main domain, and preserves the existing database and accounts. Caddy redirects HTTP to HTTPS automatically. The script validates the proxy configuration before replacing the app and checks the live certificate and www redirect afterwards. If verification fails, it prints the log command; do not consider SSL complete until verification passes. Users must sign in again on the domain with their existing credentials.

## Temporary public IP installation

Run the installer and enter the EC2 **public IPv4 address** when prompted. It uses HTTP on port 80 and provides the website, admin login and CRM on that address. Allow inbound TCP 80 in the security group. Do not enter the private 172.31.x.x address from the SSH prompt. Login traffic is unencrypted in this temporary mode.

Later, point your domain to the instance, open ports 80/443 and rerun the installer with the domain. HTTPS cookies are enabled automatically. The same database and admin credentials are retained; sign in again at the new address. Use an Elastic IP if you need the IP address to remain stable.

## Domain installation

1. Attach an Elastic IP and point your domain's DNS A record to it. Remove any incorrect AAAA record.
2. Allow inbound TCP 80 and 443 in the EC2 security group. Restrict SSH port 22 to your own IP. Do not expose port 3000.
3. Clone and run:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/Kunal-ranjan99/webuShym.git
cd webuShym
sudo bash install.sh
```

Enter the domain when prompted. The installer prints a private admin activation link valid for 48 hours. Open it and choose a password (12+ characters). Initial admin email: `kunalrr33@gmail.com`. No default password is shipped. Normal login is `https://YOUR-DOMAIN/login`.

The installer installs Docker from Ubuntu packages, builds the app, applies migrations once, configures HTTPS and enables restart after reboot. It creates containers named `webu-app` and `webu-proxy`; reruns replace these containers. Use a dedicated server with ports 80/443 available. DNS and security-group changes must be made in your AWS/DNS account; the installer cannot make them.

## Updates

Back up first, then run `git pull --ff-only` and `sudo bash install.sh` again. Enter the same domain. Existing database records and admin passwords are preserved. An unactivated account receives a fresh activation link; an activated account is never reset. The site has brief downtime while containers are replaced. An interrupted update can be retried.

## Backup and restore

Keep backups outside EC2 as well. Stop the app while copying SQLite files, including its journal:

```bash
sudo docker stop webu-app
sudo docker run --rm --user root -v webu-data:/data -v "$PWD":/backup --entrypoint tar webu-enterprise:latest -czf /backup/webu-backup.tar.gz -C /data .
sudo docker start webu-app
sudo chmod 600 webu-backup.tar.gz
```

To restore, stop the app, preserve a backup of the current volume, and extract the selected archive into `webu-data` using a temporary container. Restore only trusted backups. Never commit backup files. Do not delete `webu-data`: it contains leads, users, calls, projects and settings. Production data on the existing hosted Site is not automatically migrated to EC2.

## Operations

The Docker build uses the small, separate dependency lockfile in `deploy/`; it does not install the original Cloudflare/Next.js development toolchain. If a build exits with code 137, check available memory (`free -h`) and kernel logs (`sudo journalctl -k -n 100`) for an out-of-memory kill. Increase instance memory if necessary, then rerun the installer. The legacy Docker builder deprecation message is a warning, not the cause of an exit-137 failure.

```bash
sudo docker ps
sudo docker logs --tail 100 webu-app
sudo docker logs --tail 100 webu-proxy
```

Database location inside the app container: `/data/webu.sqlite`. The app is only reachable through the private Docker network; the reverse proxy sets the client IP used for login throttling. HTTPS mode uses Secure cookies; temporary HTTP/IP mode uses HttpOnly, SameSite cookies without Secure. This deployment is for a single server; it does not provide replication or automated offsite backups. Keep Ubuntu and container images updated. The standalone frontend uses normal page navigation; its protected API and server routes enforce authentication.
