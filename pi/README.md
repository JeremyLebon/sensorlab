# Labopost: Raspberry Pi 5 + CAN-HAT

Per post: Raspberry Pi 5, CAN-HAT, touchscreen, ifm CR1140. De Pi toont de simulator op volledig scherm en zet de
sensorframes op de CAN-bus. Studenten hoeven niets te installeren.

```
[ Chromium-kiosk: sensorlab.html?can ] --WebSocket :8765--> [ bridge.py ] --SocketCAN can0--> [ CR1140 ]
                 ^-------------------- http :8080 (zelfde bridge.py) -------------------------'
```

De brug is "dom": de simulator bouwt de frames zelf (gewone CAN, 11-bit ID + 8 bytes, zie `docs/can.md`). Een nieuwe sensor in de
simulator vraagt geen wijziging op de Pi.

## Installatie

1. Raspberry Pi OS (Bookworm, met desktop), gebruiker bv. `labo`.
2. Repo op de Pi zetten (of enkel de map `pi/` plus `dist/sensorlab.html`):
   ```bash
   git clone https://github.com/JeremyLebon/sensorlab && cd sensorlab
   ```
   Een privérepo vraagt een token of een deploy key. Alternatief: kopieer de map met een USB-stick.
3. Setup (standaard voor de Seeed CAN FD HAT v2, dezelfde als op de Beta-robot):
   ```bash
   sudo pi/setup.sh --bitrate 250000 --host post3
   sudo reboot
   ```
   Een andere HAT: `--overlay "…"` met de regel uit de tabel hieronder.
4. Controle:
   ```bash
   ip -details link show can0          # state UP, bitrate 250000
   candump can0                        # 110… lidar, 120… radar, 130… ultrasoon, 140… GNSS, 150… IMU, 160… camera
   journalctl -u sensorlab-bridge -f
   ```

## CAN-HAT: regel voor config.txt

Controleer altijd de handleiding van je HAT; kristalfrequentie en interrupt-pin verschillen per bordje.

| HAT | Chip | Regel in `/boot/firmware/config.txt` |
|---|---|---|
| **Seeed 2-Channel CAN FD HAT v2** (standaard) | MCP2518FD | `dtoverlay=seeed-can-fd-hat-v2` |
| Waveshare RS485 CAN HAT | MCP2515, 12 MHz | `dtparam=spi=on` + `dtoverlay=mcp2515-can0,oscillator=12000000,interrupt=25` |
| Waveshare 2-CH CAN FD HAT | MCP2518FD | `dtparam=spi=on` + `dtoverlay=mcp251xfd,spi0-0,interrupt=25` |

De Seeed-HAT heeft twee kanalen: controleer na de eerste start met `ip link` welke connector `can0` is (de brug
gebruikt `can0`). De Seeed-HAT is niet galvanisch gescheiden: verbind CAN_GND van de HAT met de GND van de CR1140
(met de RD-65A delen 5 V en 12 V al dezelfde GND). De 120 Ω-afsluiting op de HAT enkel aanzetten als de Pi aan een uiteinde van
de bus zit.

## Voeding (Mean Well RD-65A, 5 V + 12 V)

- Pi 5 via USB-C op de 5 V-uitgang. Gebruik een kabel met dikke aders (20–22 AWG) en zet de 5 V met de trimmer op
  5,15–5,2 V. Controle onder belasting: `vcgencmd get_throttled` → `0x0`.
- Zonder USB-PD denkt de Pi 5 dat de voeding maar 3 A levert. Melding weg en volle USB-stroom:
  `usb_max_current_enable=1` in `config.txt`.
- 12 V-uitgang: touchscreen en CR1140. Beide uitgangen delen GND: goed voor de CAN-referentie.

## Bediening vanaf de CR1140

Het display kan het frame `SIM_BESTURING` (ID `0x100`) sturen: byte 0 bit 0 rijden, bit 1 nat wegdek, bit 2 stof;
byte 1 regen en byte 2 mist (0–100 %); byte 3 rijsnelheid (km/h). Enkel een gewijzigde waarde wordt toegepast.
Zie `docs/can.md`.

## Testen zonder Pi

```bash
pip install python-can websockets msgpack
npm run test:can      # simulator → brug → virtuele bus → "display" en terug
```

Op een laptop met PCAN-adapter kan de brug ook draaien (`--interface pcan --channel PCAN_USBBUS1 --root dist`),
open dan `http://localhost:8080/`.

## Een nieuwe versie van de simulator op de post

```bash
sudo /opt/sensorlab/update.sh /media/labo/USB/sensorlab.html
```
