#!/usr/bin/env bash
# pi/setup.sh — Raspberry Pi 5 klaarzetten als labopost van sensorlab (eenmalig, daarna de SD-kaart klonen).
#
# Op de Pi zelf (Raspberry Pi OS Lite 64-bit, Bookworm), met internet (ethernetkabel):
#   git clone https://github.com/JeremyLebon/sensorlab && cd sensorlab
#   sudo pi/setup.sh
#   sudo reboot
#
# Wat het doet:
#   - Docker (officieel installatiescript) en iw, can-utils
#   - CAN-HAT: dtoverlay in config.txt (standaard Seeed CAN FD HAT v2, MCP2518FD, zoals de Beta-robot)
#   - sensorlab.conf op de bootpartitie (als die er nog niet is), /opt/sensorlab met docker-compose.yml
#   - sensorlab-apply (sensorlab.conf → hostnaam, access point, can0) en sensorlab-update (USB/online, starten)
#     als systemd-services bij elke start
#   - eerste versie van de container ophalen
# Opties:
#   --overlay TXT   regel voor config.txt van een andere CAN-HAT (zie README.md)
#   --no-overlay    config.txt niet wijzigen
#   --local         de image hier bouwen uit deze repo (zonder Docker Hub; vraagt dist/sensorlab.html)
set -euo pipefail
OVERLAY="dtoverlay=seeed-can-fd-hat-v2"; LOCAL=0
while [[ $# -gt 0 ]]; do case "$1" in
  --overlay) OVERLAY="$2"; shift 2;; --no-overlay) OVERLAY=""; shift;; --local) LOCAL=1; shift;;
  *) echo "onbekende optie: $1"; exit 1;; esac; done
[[ $EUID -eq 0 ]] || { echo "Start met sudo."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(dirname "$HERE")"
BOOT=/boot/firmware; [[ -d $BOOT ]] || BOOT=/boot
CFG=$BOOT/config.txt

echo "== pakketten"
apt-get update -qq
apt-get install -y -qq iw can-utils curl >/dev/null
if ! command -v docker >/dev/null; then
  echo "== Docker installeren"
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable -q --now docker

if [[ -n "$OVERLAY" ]]; then
  echo "== CAN-HAT: $OVERLAY"
  grep -qxF "$OVERLAY" "$CFG" || { printf '\n# sensorlab CAN-HAT\n%s\n' "$OVERLAY" >> "$CFG"; echo "   toegevoegd aan $CFG"; }
fi
# Pi 5 op de 5V-uitgang van de RD-65A (geen USB-PD): volle USB-stroom toelaten
grep -q '^usb_max_current_enable=1' "$CFG" || printf 'usb_max_current_enable=1\n' >> "$CFG"
# zendbuffer van can0 iets groter: minder snel "No buffer space" zonder andere node op de bus
echo 'SUBSYSTEM=="net", ACTION=="add", KERNEL=="can0", ATTR{tx_queue_len}="100"' > /etc/udev/rules.d/80-can0.rules
systemctl enable -q systemd-networkd

echo "== sensorlab.conf"
[[ -f $BOOT/sensorlab.conf ]] || { install -m 644 "$HERE/sensorlab.conf.example" "$BOOT/sensorlab.conf"; echo "   $BOOT/sensorlab.conf aangemaakt (post 1): pas aan per post"; }

echo "== /opt/sensorlab en services"
install -d /opt/sensorlab
install -m 644 "$HERE/docker-compose.yml" /opt/sensorlab/docker-compose.yml
install -m 755 "$HERE/sensorlab-apply" /usr/local/bin/sensorlab-apply
install -m 755 "$HERE/sensorlab-update" /usr/local/bin/sensorlab-update
install -m 644 "$HERE/sensorlab-apply.service" "$HERE/sensorlab.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q sensorlab-apply.service sensorlab.service
SENSORLAB_CONF=$BOOT/sensorlab.conf /usr/local/bin/sensorlab-apply || true

echo "== container"
if [[ $LOCAL -eq 1 ]]; then
  [[ -f $REPO/dist/sensorlab.html ]] || { echo "   dist/sensorlab.html ontbreekt: eerst npm run build (of zonder --local)"; exit 1; }
  set -a; . /opt/sensorlab/.env; set +a
  docker build -f "$HERE/Dockerfile" -t "$SENSORLAB_IMAGE:$SENSORLAB_TAG" --build-arg VERSION="lokaal-$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo ?)" "$REPO"
  (cd /opt/sensorlab && docker compose up -d)
else
  /usr/local/bin/sensorlab-update
fi

echo
echo "Klaar. Herstart nu: sudo reboot"
echo "Daarna:  verbind met de wifi uit sensorlab.conf en surf naar http://10.42.0.1 (simulator) of /diag (diagnose)"
echo "         ip -details link show can0 · candump can0 · docker logs -f sensorlab · sensorlab-update --status"
