#!/usr/bin/env bash
# pi/setup.sh — Raspberry Pi 5 klaarzetten als labopost van sensorlab
#   - pakketten (python3-can, python3-websockets, can-utils)
#   - CAN-HAT: dtoverlay in /boot/firmware/config.txt (optioneel, zie --overlay)
#   - can0 automatisch op bij het opstarten (systemd-networkd)
#   - simulator in /opt/sensorlab/www, brug als systemd-service
#   - kiosk: Chromium op volledig scherm bij het aanmelden (labwc, Raspberry Pi OS Bookworm)
#
# Gebruik (in de map pi/ van de repo, na een build: dist/sensorlab.html moet bestaan):
#   sudo ./setup.sh --bitrate 250000
#   (standaard de Seeed CAN FD HAT v2 met MCP2518FD, zoals op de Beta-robot; een andere HAT: --overlay "…")
# Opties:
#   --bitrate N     CAN-bitrate (standaard 250000)
#   --overlay TXT   regel voor config.txt van jouw CAN-HAT (zie README.md); standaard Seeed CAN FD HAT v2
#   --no-overlay    config.txt niet wijzigen
#   --no-kiosk      geen Chromium-kiosk instellen
#   --host NAAM     hostnaam van deze post (bv. post3)
set -euo pipefail

BITRATE=250000; OVERLAY="dtoverlay=seeed-can-fd-hat-v2"; KIOSK=1; HOSTN=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --bitrate) BITRATE="$2"; shift 2;;
    --overlay) OVERLAY="$2"; shift 2;;
    --no-overlay) OVERLAY=""; shift;;
    --no-kiosk) KIOSK=0; shift;;
    --host) HOSTN="$2"; shift 2;;
    *) echo "onbekende optie: $1"; exit 1;;
  esac
done
[[ $EUID -eq 0 ]] || { echo "Start met sudo."; exit 1; }
USR="${SUDO_USER:-pi}"; HOME_USR=$(getent passwd "$USR" | cut -d: -f6)
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(dirname "$HERE")"
CFG=/boot/firmware/config.txt; [[ -f $CFG ]] || CFG=/boot/config.txt

echo "== pakketten"
apt-get update -qq
apt-get install -y -qq python3-can python3-websockets can-utils >/dev/null

if [[ -n "$OVERLAY" ]]; then
  echo "== CAN-HAT: $OVERLAY"
  grep -qxF "$OVERLAY" "$CFG" || { printf '\n# sensorlab CAN-HAT\n%s\n' "$OVERLAY" >> "$CFG"; echo "   toegevoegd aan $CFG (herstart nodig)"; }
fi

echo "== can0 op $BITRATE bit/s bij het opstarten"
cat > /etc/systemd/network/80-can0.network <<EOF
[Match]
Name=can0

[CAN]
BitRate=$BITRATE
RestartSec=100ms
EOF
systemctl enable -q systemd-networkd
# zendbuffer iets groter: minder snel "No buffer space" als er even geen andere node op de bus staat
cat > /etc/udev/rules.d/80-can0.rules <<'EOF'
SUBSYSTEM=="net", ACTION=="add", KERNEL=="can0", ATTR{tx_queue_len}="100"
EOF

echo "== simulator en brug naar /opt/sensorlab"
install -d /opt/sensorlab/www
install -m 755 "$HERE/bridge.py" /opt/sensorlab/bridge.py
install -m 755 "$HERE/update.sh" /opt/sensorlab/update.sh
if [[ -f "$REPO/dist/sensorlab.html" ]]; then install -m 644 "$REPO/dist/sensorlab.html" /opt/sensorlab/www/sensorlab.html
else echo "   LET OP: $REPO/dist/sensorlab.html ontbreekt — kopieer de simulator later naar /opt/sensorlab/www/"; fi
sed "s/@USER@/$USR/" "$HERE/sensorlab-bridge.service" > /etc/systemd/system/sensorlab-bridge.service
systemctl daemon-reload
systemctl enable -q --now sensorlab-bridge.service || true

if [[ $KIOSK -eq 1 ]]; then
  echo "== kiosk voor gebruiker $USR"
  install -d -o "$USR" -g "$USR" "$HOME_USR/.config/labwc"
  AS="$HOME_USR/.config/labwc/autostart"
  touch "$AS"; chown "$USR:$USR" "$AS"
  grep -q sensorlab-kiosk "$AS" || echo "/opt/sensorlab/kiosk.sh &   # sensorlab-kiosk" >> "$AS"
  install -m 755 "$HERE/kiosk.sh" /opt/sensorlab/kiosk.sh
  # automatisch aanmelden in de grafische omgeving (raspi-config: B4 = desktop autologin)
  command -v raspi-config >/dev/null && raspi-config nonint do_boot_behaviour B4 || true
fi

if [[ -n "$HOSTN" ]]; then
  echo "== hostnaam $HOSTN"
  command -v raspi-config >/dev/null && raspi-config nonint do_hostname "$HOSTN" || hostnamectl set-hostname "$HOSTN"
fi

echo
echo "Klaar. Herstart nu: sudo reboot"
echo "Daarna:  ip -details link show can0     (state UP, bitrate $BITRATE)"
echo "         candump can0                   (frames van de simulator)"
echo "         journalctl -u sensorlab-bridge -f"
