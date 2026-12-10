# Labopost: Raspberry Pi 5 + CAN-HAT

Per post: een Raspberry Pi 5 met CAN-HAT (Seeed CAN FD HAT v2) en een ifm CR1140. De Pi is een **wifi-access point**.
De student verbindt zijn eigen laptop met de wifi van de post en surft naar **http://10.42.0.1** (of http://sensorlab.lan).
De simulator draait in de browser van de laptop; de Pi serveert de pagina en zet de sensorframes op de CAN-bus.
Op de laptop hoeft niets geïnstalleerd te worden.

```
laptop (browser: simulator) ──wifi──▶ Pi 5: container "sensorlab" (bridge.py) ──can0──▶ CR1140
                                      http://10.42.0.1      /  → simulator
                                                            /ws → frames (WebSocket)
                                                            /diag → diagnose voor de docent
```

Zes posten, elk met een eigen rol: lidar, radar, ultrasoon, GNSS + odometrie, IMU, camera. Een post zet enkel de
frames van zijn eigen sensor op de bus (ID-blok, zie `docs/can.md`).

## Wat er op de Pi draait

| Laag | Wat |
|---|---|
| Raspberry Pi OS Lite 64-bit (Bookworm) | CAN-HAT-overlay, `can0`, access point (NetworkManager), Docker |
| `sensorlab-apply` (bij elke start) | `sensorlab.conf` toepassen: hostnaam `post<N>`, access point, `can0`, welke image |
| `sensorlab-update` (bij elke start) | update van een USB-stick of online (Docker Hub), daarna de container starten |
| container `sensorlab` | `bridge.py` (pagina, WebSocket, CAN, diagnose) + `sensorlab.html` |
| `/boot/firmware/sensorlab.conf` | instellingen van de post: in elke pc aan te passen (zie `sensorlab.conf.example`) |

## De brug

- **Eén bestuurder per post.** De eerste laptop die frames stuurt, bestuurt de post. Een tweede laptop kijkt mee
  (zijn frames gaan niet op de bus) tot hij in het tabblad CAN op **Besturing overnemen** klikt. Staat de pagina van
  de bestuurder op de achtergrond (ander tabblad, geminimaliseerd, laptop dicht), dan pauzeert de browser de simulatie;
  na 1 s zonder frames neemt een andere open pagina automatisch over.
- **Vast ritme.** De brug zendt elk frame zelf op zijn frequentie (lidar 10 Hz, radar 20 Hz, …) met de laatste
  waarde van de laptop. Haperende wifi of een trage laptop verandert het ritme op de bus niet.
- **Time-out.** Komt er 1 s niets van de laptop (tabblad dicht, slaapstand, buiten bereik), dan stopt de brug met die
  frames. Het display ziet dan een echte time-out, zoals bij een uitgevallen sensor.
- **Rol.** Enkel de frames van de sensor van de post (`ROL=` in `sensorlab.conf`, of op `/diag`). `ROL=alle` laat
  alles door.
- **Bitrate.** De brug zet `can0` zelf op de ingestelde bitrate (standaard 250 kbit/s), ook na een wijziging op `/diag`.

## Diagnose voor de docent: http://10.42.0.1/diag

Overzicht met ✓ / ! / ✗:
- de CAN-controller (ERROR-ACTIVE, ERROR-PASSIVE, BUS-OFF), de bitrate, zendfouten (geen ACK);
- of het display op de bus zit (`SIM_BESTURING` 0x100) en welke andere frames er binnenkomen;
- welke laptops verbonden zijn en wie bestuurt;
- de frames naar de bus: periode, hoeveel keer de brug een hapering opving, actief of time-out;
- de busbelasting;
- de Pi: temperatuur, onderspanning, geheugen, schijf; de wifi: SSID, kanaal, aantal verbonden toestellen.

Daaronder staan de instellingen (rol, bitrate, met de docentencode `PIN=` uit `sensorlab.conf`) en een tabel met
veelvoorkomende fouten.

## Een post opzetten

1. **SD-kaart:** Raspberry Pi OS Lite 64-bit met Raspberry Pi Imager (gebruiker bv. `labo`, ssh aan).
2. **Op de Pi, met een ethernetkabel naar internet:**
   ```bash
   git clone https://github.com/JeremyLebon/sensorlab && cd sensorlab
   sudo pi/setup.sh
   sudo reboot
   ```
   Een privérepo vraagt een token bij `git clone`. Het setup-script installeert Docker, de overlay, de services en
   haalt de container op. Zonder Docker Hub: `sudo pi/setup.sh --local` bouwt de image op de Pi (vraagt Node: eerst
   `npm ci && npm run build`).
3. **Testen:** verbind een laptop met `sensorlab-lidar` (wachtwoord `lidar-sensorlab`), surf naar
   http://10.42.0.1/diag. Vraagt Windows een pincode: kies "Verbinding maken met een beveiligingssleutel".
4. **Klonen naar 6 kaarten:** maak een image van de kaart (bv. met Raspberry Pi Imager of `dd`) en schrijf ze naar
   de andere kaarten. Pas daarna per kaart `sensorlab.conf` op de bootpartitie aan:

   | Post | ROL | SSID | WACHTWOORD | KANAAL |
   |---|---|---|---|---|
   | 1 | lidar | sensorlab-lidar | lidar-sensorlab | 36 |
   | 2 | radar | sensorlab-radar | radar-sensorlab | 40 |
   | 3 | ultra | sensorlab-ultrasoon | ultrasoon-sensorlab | 44 |
   | 4 | gnss | sensorlab-gnss | gnss-sensorlab | 48 |
   | 5 | imu | sensorlab-imu | imu-sensorlab | 1 |
   | 6 | cam | sensorlab-camera | camera-sensorlab | 11 |

   Laat je `SSID=` leeg, dan kiest `sensorlab-apply` zelf `sensorlab-<sensor>` op basis van `ROL=`.

   5 GHz zonder radardetectie: enkel 36, 40, 44, 48. Daarom twee posten op 2,4 GHz (1 en 11). Controle op een Pi:
   `iw list` (een kanaal met "no IR" of "radar detection" gaat niet als access point).

## Updates

Een nieuwe versie maken (op je eigen pc of via Claude):
```bash
git push origin can-koppeling:release # GitHub Actions bouwt de image → Docker Hub :latest
                                      # (main:release zodra can-koppeling in main zit)
git tag v1.0 && git push --tags       # vaste versie :v1.0
```
Eenmalig in GitHub (Settings → Secrets and variables → Actions): secrets `DOCKERHUB_USERNAME` (`nobel86`) en
`DOCKERHUB_TOKEN` (Docker Hub → Account settings → Personal access tokens, Read & Write).
De image heet `nobel86/sensorlab-pi`, naast `beta-rpi5` en `turtlebot-rpi5`; dezelfde naam staat in `IMAGE=` van
`sensorlab.conf`. Een post met een oudere conf (`IMAGE=jeremylebon/sensorlab-pi`): pas die regel aan.

Op de post:
- **Met internet** (ethernetkabel): herstarten, of `sudo sensorlab-update`.
- **Zonder internet** (normaal in het labo): een USB-stick met `sensorlab-update.tar` in de root, en de Pi herstarten.
  Tijdens het laden knippert de groene LED als een hartslag. Het bestand maak je op een pc met Docker:
  ```bash
  docker pull --platform linux/arm64 nobel86/sensorlab-pi:latest
  docker save -o sensorlab-update.tar nobel86/sensorlab-pi:latest
  ```
- **Terug naar een vorige versie:** `sudo sensorlab-update --tag v1.0` (eenmalig) of `TAG=v1.0` in `sensorlab.conf`.
- **Welke versie draait er:** `sensorlab-update --status`, of bovenaan `/diag`.

Let op: `ipv4.method shared` deelt een internetverbinding van de ethernetpoort met de laptops op de wifi. Hangt de Pi
aan het schoolnetwerk, dan hebben de laptops via de Pi dus ook internet.

## CAN-HAT: regel voor config.txt

| HAT | Chip | Regel in `/boot/firmware/config.txt` |
|---|---|---|
| **Seeed 2-Channel CAN FD HAT v2** (standaard) | MCP2518FD | `dtoverlay=seeed-can-fd-hat-v2` |
| Waveshare RS485 CAN HAT | MCP2515, 12 MHz | `dtparam=spi=on` + `dtoverlay=mcp2515-can0,oscillator=12000000,interrupt=25` |
| Waveshare 2-CH CAN FD HAT | MCP2518FD | `dtparam=spi=on` + `dtoverlay=mcp251xfd,spi0-0,interrupt=25` |

Een andere HAT: `sudo pi/setup.sh --overlay "…"`. De Seeed-HAT heeft twee kanalen: controleer met `ip link` welke
connector `can0` is. De HAT is niet galvanisch gescheiden: verbind CAN_GND met de GND van de CR1140. De 120 Ω op de HAT
enkel aanzetten als de Pi aan een uiteinde van de bus zit (tussen CAN-H en CAN-L hoort ±60 Ω).

## Voeding (Mean Well RD-65A)

Pi 5 via USB-C op de 5 V-uitgang, met een kabel met dikke aders (20–22 AWG); zet de 5 V op 5,15–5,2 V. `setup.sh`
zet `usb_max_current_enable=1` (geen USB-PD). Onderspanning toont `/diag` meteen. De 12 V-uitgang voedt de CR1140.

## Bediening vanaf de CR1140

Het display kan `SIM_BESTURING` (ID `0x100`) sturen: byte 0 bit 0 rijden, bit 1 nat wegdek, bit 2 stof; byte 1 regen
(0–100 %), byte 2 mist (0–200 %), byte 3 rijsnelheid (km/h). Met `SIM_RIJDEN` (`0x101`, elke 50 ms, met alive-teller en
waakhond) rijdt het display de wagen met knoppen: modus, gas, rem, stuur, achteruit, rijstrook, noodstop. Elke post
zendt `SIM_VOERTUIG` (`0x170`) met snelheid, stuur en toestand terug. Zie `docs/can.md`.

## Testen zonder Pi

```bash
pip install python-can aiohttp msgpack
npm run test:can      # simulator → brug → virtuele bus → "display" en terug, bestuurder/kijker, rol, time-out, /diag
python3 pi/bridge.py --interface virtual --root dist --http 8081 --conf pi/sensorlab.conf.example --state /tmp/s.json
                      # dan http://localhost:8081/ en http://localhost:8081/diag
```
