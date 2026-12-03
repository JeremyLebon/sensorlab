# Labopost: Raspberry Pi 5 + CAN-HAT

Per post: Raspberry Pi 5, CAN-HAT, touchscreen, ifm CR1140. De Pi toont de simulator op volledig scherm en zet de
sensorframes op de CAN-bus. Studenten hoeven niets te installeren.

```
[ Chromium-kiosk: sensorlab.html?can ] --WebSocket :8765--> [ bridge.py ] --SocketCAN can0--> [ CR1140 ]
                 ^-------------------- http :8080 (zelfde bridge.py) -------------------------'
```

De brug is "dom": de simulator bouwt de frames zelf (ID + 8 bytes, zie `docs/can.md`). Een nieuwe sensor in de
simulator vraagt geen wijziging op de Pi.

## Installatie

1. Raspberry Pi OS (Bookworm, met desktop), gebruiker bv. `labo`.
2. Repo op de Pi zetten (of enkel de map `pi/` plus `dist/sensorlab.html`):
   ```bash
   git clone https://github.com/JeremyLebon/sensorlab && cd sensorlab
   ```
   Een privérepo vraagt een token of een deploy key. Alternatief: kopieer de map met een USB-stick.
3. Setup, met de overlay van **jouw** HAT (tabel hieronder):
   ```bash
   sudo pi/setup.sh --bitrate 250000 --host post3 \
        --overlay "dtoverlay=mcp2515-can0,oscillator=12000000,interrupt=25"
   sudo reboot
   ```
4. Controle:
   ```bash
   ip -details link show can0          # state UP, bitrate 250000
   candump can0                        # 18FF1040, 18FF1140, 18FF1240 (lidar), 18FF2041… (radar)
   journalctl -u sensorlab-bridge -f
   ```

## CAN-HAT: regel voor config.txt

Controleer altijd de handleiding van je HAT; kristalfrequentie en interrupt-pin verschillen per bordje.

| HAT | Chip | Regel in `/boot/firmware/config.txt` |
|---|---|---|
| Waveshare RS485 CAN HAT | MCP2515, 12 MHz | `dtparam=spi=on` + `dtoverlay=mcp2515-can0,oscillator=12000000,interrupt=25` |
| Seeed 2-Channel CAN FD HAT v2 | MCP2518FD | `dtoverlay=seeed-can-fd-hat-v2` |
| Waveshare 2-CH CAN FD HAT | MCP2518FD | `dtparam=spi=on` + `dtoverlay=mcp251xfd,spi0-0,interrupt=25` |

Kies bij voorkeur een **geïsoleerde** HAT: de Pi hangt aan een 24 V-labo-opstelling. Zonder isolatie: CAN_GND van de
HAT verbinden met de GND van de CR1140. De 120 Ω-afsluiting op de HAT enkel aanzetten als de Pi aan een uiteinde van
de bus zit.

## Voeding (Mean Well RD-65A, 5 V + 12 V)

- Pi 5 via USB-C op de 5 V-uitgang. Gebruik een kabel met dikke aders (20–22 AWG) en zet de 5 V met de trimmer op
  5,15–5,2 V. Controle onder belasting: `vcgencmd get_throttled` → `0x0`.
- Zonder USB-PD denkt de Pi 5 dat de voeding maar 3 A levert. Melding weg en volle USB-stroom:
  `usb_max_current_enable=1` in `config.txt`.
- 12 V-uitgang: touchscreen en CR1140. Beide uitgangen delen GND: goed voor de CAN-referentie.

## Bediening vanaf de CR1140

Het display kan het frame `SIM_BESTURING` (ID `18FF00xx`, xx = eigen source address) sturen: rijden, nat wegdek,
stof (2-bit-toestanden: `00` uit, `01` aan, `11` niet wijzigen), regen en mist (0–100 %) en de rijsnelheid (km/h,
`0xFF` = niet wijzigen). Zie `docs/can.md`.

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
