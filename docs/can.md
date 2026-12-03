# CAN-frames van sensorlab

De simulator zet per sensor een samenvatting op de bus, zoals een echte sensor-ECU: geen puntenwolk, maar een
paar getallen per frame. Dezelfde frames staan live in het tabblad **CAN** van de simulator (ook zonder hardware),
en als DBC via de knop **DBC downloaden**.

## Afspraken

- **Gewone CAN** (CAN 2.0A): 11-bit ID's, altijd 8 databytes. Geen J1939.
- **ID-blokken:** `0x100` display → simulator, `0x110` lidar, `0x120` radar. Voorzien: `0x130` ultrasoon, `0x140` GNSS, `0x150` IMU, `0x160` camera.
- **Byte-volgorde:** Intel, laagste byte eerst: `raw = byte0 + 256 · byte1`.
- **Waarde:** `fysisch = raw × schaal`. `uint` = zonder teken, `int` = met teken (two's complement: `0xFFFF` = −1).
- **Geen meting:** `0xFFFF` bij uint16 (bv. geen obstakel in die sector), `0x8000` bij int16, `0xFF` bij uint8. Ongebruikte bytes `0x00`.
- **Assen:** zoals ROS: x vooruit, y links. Hoek 0° = vooruit, positief = links.

Voorbeeld: `0x110` met data `A5 03 …` → sector 0 = `0x03A5` = 933 × 0,01 m = **9,33 m**.
Voorbeeld signed: lateraal `57 FF` → `0xFF57` = 65367 − 65536 = −169 × 0,01 m = **−1,69 m** (rechts).

## Lidar: 8 sectoren

Per sector van 45° de kleinste **horizontale** afstand van de sensor tot een punt tussen **0,2 m en 2,5 m** hoogte.
Grondpunten en bruggen tellen dus niet mee; echo's op regen, stof of een storende lidar wel (dat is net een leerpunt).

```
            sector 0 (vooruit, −22,5°…+22,5°)
      1 (linksvoor)       7 (rechtsvoor)
   2 (links)        [wagen]        6 (rechts)
      3 (linksachter)     5 (rechtsachter)
            sector 4 (achter)
```

Een solid-state lidar (120°) vult enkel sectoren 0, 1 en 7; de rest blijft `0xFFFF`.

## Radar: ACC-doel en objectlijst

- `RADAR_ACC`: de dichtste detectie vóór de wagen met |zijdelingse positie| < 1,75 m (eigen rijstrook).
- `RADAR_OBJ_1…4`: de 4 dichtste detecties, gesorteerd op afstand.
- Detecties die het stilstandfilter verwijdert, worden niet verstuurd. **Spookdoelen wel**: de radar weet niet dat ze vals zijn.

## Display → simulator

`SIM_BESTURING` (`0x100`): de CR1140 kan de simulator bedienen. Enkel een gewijzigde waarde wordt toegepast; zo kan
je in de simulator ook zelf nog bijsturen zolang het display hetzelfde frame blijft sturen.

## Frames

### 0x110 LIDAR_SECT_1 · 10 Hz

Kleinste afstand per sector, sectoren 0–3 (vooruit → linksachter) (Lidar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Sector 0 — vooruit (`sector_0`) | uint16 | 0,01 | m |
| 2–3 | Sector 1 — linksvoor (`sector_1`) | uint16 | 0,01 | m |
| 4–5 | Sector 2 — links (`sector_2`) | uint16 | 0,01 | m |
| 6–7 | Sector 3 — linksachter (`sector_3`) | uint16 | 0,01 | m |

### 0x111 LIDAR_SECT_2 · 10 Hz

Kleinste afstand per sector, sectoren 4–7 (achter → rechtsvoor) (Lidar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Sector 4 — achter (`sector_4`) | uint16 | 0,01 | m |
| 2–3 | Sector 5 — rechtsachter (`sector_5`) | uint16 | 0,01 | m |
| 4–5 | Sector 6 — rechts (`sector_6`) | uint16 | 0,01 | m |
| 6–7 | Sector 7 — rechtsvoor (`sector_7`) | uint16 | 0,01 | m |

### 0x112 LIDAR_STATUS · 10 Hz

Dichtste punt over alle sectoren en status van de scan (Lidar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Dichtste afstand (`dichtst`) | uint16 | 0,01 | m |
| 2–3 | Richting dichtste punt (0° = vooruit, + = links) (`richting`) | int16 | 0,1 | ° |
| 4–5 | Aantal punten in de laatste scan (`punten`) | uint16 | 10 |  |
| 6 | Gehaalde scanfrequentie (`freq`) | uint8 | 0,5 | Hz |

### 0x120 RADAR_ACC · 20 Hz

Dichtste doel in de eigen rijstrook (ACC-doel) (Radar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand tot het doel (`afstand`) | uint16 | 0,01 | m |
| 2–3 | Relatieve snelheid (− = naderend) (`vr`) | int16 | 0,01 | m/s |
| 4–5 | Zijdelingse positie (+ = links) (`lateraal`) | int16 | 0,01 | m |
| 6 | Doel aanwezig (0/1) (`geldig`) | uint8 | 1 |  |
| 7 | Aantal detecties (`aantal`) | uint8 | 1 |  |

### 0x121 RADAR_OBJ_1 · 20 Hz

Detectie 1 (gesorteerd op afstand, dichtste eerst) (Radar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | uint16 | 0,01 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | int16 | 0,01 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | int16 | 0,01 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | uint8 | 0,5 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | uint8 | 1 |  |

### 0x122 RADAR_OBJ_2 · 20 Hz

Detectie 2 (gesorteerd op afstand, dichtste eerst) (Radar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | uint16 | 0,01 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | int16 | 0,01 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | int16 | 0,01 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | uint8 | 0,5 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | uint8 | 1 |  |

### 0x123 RADAR_OBJ_3 · 20 Hz

Detectie 3 (gesorteerd op afstand, dichtste eerst) (Radar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | uint16 | 0,01 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | int16 | 0,01 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | int16 | 0,01 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | uint8 | 0,5 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | uint8 | 1 |  |

### 0x124 RADAR_OBJ_4 · 20 Hz

Detectie 4 (gesorteerd op afstand, dichtste eerst) (Radar)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | uint16 | 0,01 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | int16 | 0,01 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | int16 | 0,01 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | uint8 | 0,5 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | uint8 | 1 |  |

### 0x100 SIM_BESTURING

Van het display naar de simulator. Enkel een gewijzigde waarde wordt toegepast, zodat je in de simulator ook zelf nog kunt bijsturen. (Display → simulator)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0, bit 0 | Rijden (bit 0: 0 stop, 1 rijden) (`rijden`) | bit | – |  |
| 0, bit 1 | Nat wegdek (bit 1) (`nat`) | bit | – |  |
| 0, bit 2 | Stofwolk (bit 2) (`stof`) | bit | – |  |
| 1 | Regen (0–100 %) (`regen`) | uint8 | 1 | % |
| 2 | Mist (0–100 %) (`mist`) | uint8 | 1 | % |
| 3 | Rijsnelheid (5–144 km/h) (`snelheid`) | uint8 | 1 | km/h |


