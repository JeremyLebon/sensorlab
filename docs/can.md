# CAN-frames van sensorlab

De simulator zet per sensor een samenvatting op de bus, zoals een echte sensor-ECU: geen puntenwolk, maar een
paar getallen per frame. Dezelfde frames staan live in het tabblad **CAN** van de simulator (ook zonder hardware),
en als DBC via de knop **DBC downloaden**.

## Afspraken (J1939-stijl)

- **29-bit ID** = prioriteit 6 · PGN · source address. Bv. `18FF1040` = prioriteit 6, PGN `0xFF10` (proprietary B), SA `0x40`.
- **Source addresses:** lidar `0x40`, radar `0x41`. Voorzien: ultrasoon `0x42`, GNSS `0x43`, IMU `0x44`, camera `0x45`.
- **Byte-volgorde:** Intel (little-endian), laagste byte eerst.
- **Waarde:** `fysisch = raw × schaal + offset`. Geldig 0…`0xFA` (1 byte) of 0…`0xFAFF` (2 bytes).
- **Niet beschikbaar:** `0xFF` / `0xFFFF` (bv. geen obstakel in die sector, of geen ACC-doel). Ongebruikte bytes `0xFF`.
- **Assen:** zoals ROS: x vooruit, y links. Hoek 0° = vooruit, positief = links.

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

## Frames

### LIDAR_SECT_1 — ID `18FF1040` · 10 Hz

Kleinste afstand per sector, sectoren 0–3 (vooruit → linksachter) (Lidar, SA 0x40, PGN 0xFF10)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Sector 0 — vooruit (`sector_0`) | 0,01 | 0 | m |
| 2–3 | Sector 1 — linksvoor (`sector_1`) | 0,01 | 0 | m |
| 4–5 | Sector 2 — links (`sector_2`) | 0,01 | 0 | m |
| 6–7 | Sector 3 — linksachter (`sector_3`) | 0,01 | 0 | m |

### LIDAR_SECT_2 — ID `18FF1140` · 10 Hz

Kleinste afstand per sector, sectoren 4–7 (achter → rechtsvoor) (Lidar, SA 0x40, PGN 0xFF11)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Sector 4 — achter (`sector_4`) | 0,01 | 0 | m |
| 2–3 | Sector 5 — rechtsachter (`sector_5`) | 0,01 | 0 | m |
| 4–5 | Sector 6 — rechts (`sector_6`) | 0,01 | 0 | m |
| 6–7 | Sector 7 — rechtsvoor (`sector_7`) | 0,01 | 0 | m |

### LIDAR_STATUS — ID `18FF1240` · 10 Hz

Dichtste punt over alle sectoren en status van de scan (Lidar, SA 0x40, PGN 0xFF12)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Dichtste afstand (`dichtst`) | 0,01 | 0 | m |
| 2–3 | Richting dichtste punt (0° = vooruit, + = links) (`richting`) | 0,1 | -180 | ° |
| 4–5 | Aantal punten in de laatste scan (`punten`) | 10 | 0 |  |
| 6 | Gehaalde scanfrequentie (`freq`) | 0,5 | 0 | Hz |

### RADAR_ACC — ID `18FF2041` · 20 Hz

Dichtste doel in de eigen rijstrook (ACC-doel) (Radar, SA 0x41, PGN 0xFF20)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand tot het doel (`afstand`) | 0,01 | 0 | m |
| 2–3 | Relatieve snelheid (− = naderend) (`vr`) | 0,01 | -320 | m/s |
| 4–5 | Zijdelingse positie (+ = links) (`lateraal`) | 0,01 | -320 | m |
| 6 | Doel aanwezig (0/1) (`geldig`) | 1 | 0 |  |
| 7 | Aantal detecties (`aantal`) | 1 | 0 |  |

### RADAR_OBJ_1 — ID `18FF2141` · 20 Hz

Detectie 1 (gesorteerd op afstand, dichtste eerst) (Radar, SA 0x41, PGN 0xFF21)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | 0,01 | 0 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | 0,01 | -180 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | 0,01 | -320 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | 0,5 | 0 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | 1 | 0 |  |

### RADAR_OBJ_2 — ID `18FF2241` · 20 Hz

Detectie 2 (gesorteerd op afstand, dichtste eerst) (Radar, SA 0x41, PGN 0xFF22)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | 0,01 | 0 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | 0,01 | -180 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | 0,01 | -320 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | 0,5 | 0 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | 1 | 0 |  |

### RADAR_OBJ_3 — ID `18FF2341` · 20 Hz

Detectie 3 (gesorteerd op afstand, dichtste eerst) (Radar, SA 0x41, PGN 0xFF23)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | 0,01 | 0 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | 0,01 | -180 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | 0,01 | -320 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | 0,5 | 0 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | 1 | 0 |  |

### RADAR_OBJ_4 — ID `18FF2441` · 20 Hz

Detectie 4 (gesorteerd op afstand, dichtste eerst) (Radar, SA 0x41, PGN 0xFF24)

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand (`afstand`) | 0,01 | 0 | m |
| 2–3 | Hoek (0° = vooruit, + = links) (`hoek`) | 0,01 | -180 | ° |
| 4–5 | Radiale snelheid (− = naderend) (`vr`) | 0,01 | -320 | m/s |
| 6 | Signaal-ruisverhouding (`snr`) | 0,5 | 0 | dB |
| 7 | Stilstaand object (0/1) (`stil`) | 1 | 0 |  |

### SIM_BESTURING — ID `18FF00xx`

Van het display naar de simulator (elke SA). Enkel een gewijzigde waarde wordt toegepast.

| Byte | Signaal | Schaal | Offset | Eenheid |
|---|---|---|---|---|
| 0 (bit 0–1) | Rijden (bit 0–1: 00 stop, 01 rijden, 11 niet wijzigen) (`rijden`) | – | – |  |
| 0 (bit 2–3) | Nat wegdek (bit 2–3) (`nat`) | – | – |  |
| 0 (bit 4–5) | Stofwolk (bit 4–5) (`stof`) | – | – |  |
| 1 | Regen (0–100 %, 0xFF = niet wijzigen) (`regen`) | 1 | 0 | % |
| 2 | Mist (0–100 %, 0xFF = niet wijzigen) (`mist`) | 1 | 0 | % |
| 3 | Rijsnelheid (km/h, 0xFF = niet wijzigen) (`snelheid`) | 1 | 0 | km/h |


