#!/usr/bin/env bash
set -euo pipefail
image=pihole/pihole:2026.11.0
name=busy-pihole-fixture-$$
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker pull --platform linux/arm64 "$image" >/dev/null
docker image inspect "$image" --format '{{range .RepoDigests}}{{println .}}{{end}}'
docker run -d --name "$name" --platform linux/arm64 --memory 400m --cpus 1 --pids-limit 120   -p 127.0.0.1::80 -e TZ=UTC   -e FTLCONF_webserver_api_password=Disposable-fixture-only-729 -e FTLCONF_webserver_api_app_sudo=false   -e FTLCONF_dns_listeningMode=ALL -e FTLCONF_misc_etc_dnsmasq_d=false "$image" >/dev/null
export FTL_FIXTURE_NAME="$name" FTL_FIXTURE_PORT
FTL_FIXTURE_PORT=$(docker port "$name" 80/tcp | awk -F: '/^127\.0\.0\.1:/ {print $NF}')
[[ "$FTL_FIXTURE_PORT" =~ ^[0-9]+$ ]]
ready=0
for i in {1..35}; do
 status=$(curl --silent --max-time 2 --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:$FTL_FIXTURE_PORT/api/dns/blocking" || true)
 if [[ "$status" == 401 ]]; then ready=1;break;fi
 sleep 2
done
if [[ $ready != 1 ]]; then echo "Fixture not ready (status $status)"; exit 1;fi
docker exec "$name" pihole-FTL --version
node --experimental-strip-types test/real-ftl.mts
