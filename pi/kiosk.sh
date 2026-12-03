#!/usr/bin/env bash
# pi/kiosk.sh — Chromium op volledig scherm met de simulator (wordt gestart vanuit ~/.config/labwc/autostart)
# Wacht tot de brug antwoordt, start daarna de browser. Sluit je de browser (Alt+F4), dan start hij opnieuw.
URL="http://localhost:8080/"
BROWSER=$(command -v chromium || command -v chromium-browser)
for _ in $(seq 60); do curl -s -o /dev/null "$URL" && break; sleep 1; done
while true; do
  "$BROWSER" --kiosk --noerrdialogs --disable-infobars --no-first-run --password-store=basic \
    --disable-session-crashed-bubble --overscroll-history-navigation=0 --enable-gpu-rasterization \
    "$URL"
  sleep 2
done
