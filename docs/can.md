# CAN-frames van sensorlab

De simulator zet per sensor een samenvatting op de bus, zoals een echte sensor-ECU: geen puntenwolk, maar een
paar getallen per frame. Dezelfde frames staan live in het tabblad **CAN** van de simulator (ook zonder hardware),
en als DBC via de knop **DBC downloaden**.

## Afspraken

- **Gewone CAN** (CAN 2.0A): 11-bit ID's, altijd 8 databytes. Geen J1939.
- **ID-blokken:** `0x100` display → simulator, `0x110` lidar, `0x120` radar, `0x130` ultrasoon, `0x140` GNSS, `0x150` IMU, `0x160` camera.
- **Byte-volgorde:** Intel, laagste byte eerst: `raw = byte0 + 256 · byte1`.
- **Waarde:** `fysisch = raw × schaal`. `uint` = zonder teken, `int` = met teken (two's complement: `0xFFFF` = −1). Enkel de GNSS-positie gebruikt 4 bytes (int32 × 1e-7°).
- **Geen meting:** `0xFFFF` bij uint16 (bv. geen obstakel in die sector), `0x8000` bij int16, `0x80000000` bij int32, `0xFF` bij uint8. Ongebruikte bytes `0x00`.
- **Assen:** zoals ROS: x vooruit, y links. Hoek 0° = vooruit, positief = links.
- **In het labo:** elke post zet enkel de frames van zijn eigen sensor op de bus (rol van de post). De Pi zendt elk
  frame op een vaste frequentie (hieronder per sensor), ook als de wifi van de laptop even hapert. Is de laptop
  langer dan 1 s weg, dan stoppen de frames: het display moet dat als time-out (sensor uitgevallen) behandelen.
- **Bitrate:** standaard 250 kbit/s (in te stellen per post).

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

**Rijden met de knoppen van het display:** `SIM_RIJDEN` (`0x101`), elke 50 ms.
- **Modus:** byte 0 kiest wie rijdt: 0 = de laptop (het display bestuurt niet), 1 = manueel, 2 = cruise, 3 = autonoom.
  Zolang het display bestuurt, gaat het voor op het toetsenbord van de laptop.
- **Manueel:** gas en rem in %. Stuur −100…+100 % (+ = links): een knop zendt bv. +100 zolang hij ingedrukt is, en 0 bij
  loslaten. Het stuur draait met een begrensde snelheid en veert bij 0 terug naar rechtdoor. De maximale stuuruitslag
  daalt met de snelheid. Achteruit (bit 0 van byte 4): eerst stilstaan, daarna rijdt gas achteruit (max. 4 m/s).
- **Cruise en autonoom:** gewenste snelheid in byte 5 en rijstrookwissel met bit 1 en 2 (werkt bij de overgang 0 → 1).
  Het rempedaal en de noodstop (bit 3) gaan altijd voor.
- **Waakhond, zoals bij drive-by-wire:** byte 7 is een alive-teller die bij elk frame 1 hoger moet zijn. Komt er
  300 ms geen frame, of verandert de teller 3 frames lang niet, dan meldt de simulator DISPLAY TIME-OUT en remt de wagen
  tot stilstand. Zodra er weer geldige frames komen, bestuurt het display opnieuw.

**Toestand van de wagen naar het display:** `SIM_VOERTUIG` (`0x170`), 20 Hz, op elke post, los van de rol van de post.
Snelheid, stuur, modus, wie bestuurt, toestand van het autonome systeem, botsing, noodrem, time-out, afstand tot het
dichtste obstakel en een alive-teller: genoeg voor een rijscherm op de CR1140.

Een kant-en-klaar voorbeeld in ST voor de CR1140 (knoppen → `SIM_RIJDEN`, `SIM_VOERTUIG` → variabelen) staat in `cr1140/`.

## Ultrasoon, GNSS, IMU en camera

- `US_VOOR` / `US_ACHTER` / `US_ZIJ`: per sensor de gemeten afstand van de eerste echo, van links naar rechts. `0xFFFF` = geen echo (of dode zone).
- `GNSS_POS` in graden (WGS84), `GNSS_STATUS` met de soort fix, `POS_LOKAAL` = de geschatte positie t.o.v. het startpunt, ook in een tunnel (dead reckoning).
- `IMU_ACC` in m/s² (in rust a_z ≈ 9,81), `IMU_GYRO` met de gierhoeksnelheid en de koers uit de gyro (loopt weg door de bias).
- `CAM_LKA`: afstand tot de rijstrooklijnen (positief = links) en kwaliteit 0–3; `CAM_OBJ`: dichtste herkende object met de **geschatte** afstand (een monocamera schat uit de grootte in het beeld).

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

### 0x130 US_VOOR · 15 Hz

Gemeten afstand per sensor in de voorbumper, van links naar rechts (Ultrasoon)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Voor links buiten (`VLb`) | uint16 | 0,01 | m |
| 2–3 | Voor links binnen (`VLi`) | uint16 | 0,01 | m |
| 4–5 | Voor rechts binnen (`VRi`) | uint16 | 0,01 | m |
| 6–7 | Voor rechts buiten (`VRb`) | uint16 | 0,01 | m |

### 0x131 US_ACHTER · 15 Hz

Gemeten afstand per sensor in de achterbumper, van links naar rechts (Ultrasoon)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Achter links buiten (`ALb`) | uint16 | 0,01 | m |
| 2–3 | Achter links binnen (`ALi`) | uint16 | 0,01 | m |
| 4–5 | Achter rechts binnen (`ARi`) | uint16 | 0,01 | m |
| 6–7 | Achter rechts buiten (`ARb`) | uint16 | 0,01 | m |

### 0x132 US_ZIJ · 15 Hz

Zijsensoren (parkeerassistent) en de luchttemperatuur die de ECU gebruikt (Ultrasoon)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Zijkant links (`ZL`) | uint16 | 0,01 | m |
| 2–3 | Zijkant rechts (`ZR`) | uint16 | 0,01 | m |
| 4 | Luchttemperatuur (`temp`) | int8 | 1 | °C |
| 5 | Temperatuurcompensatie aan (0/1) (`comp`) | uint8 | 1 |  |

### 0x140 GNSS_POS · 10 Hz

Positie in graden (WGS84), int32 × 1e-7° (GNSS)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–3 | Breedtegraad (`lat`) | int32 | 1e-7 | ° |
| 4–7 | Lengtegraad (`lon`) | int32 | 1e-7 | ° |

### 0x141 GNSS_STATUS · 10 Hz

Soort fix (0 geen, 1 GNSS, 2 SBAS, 3 RTK float, 4 RTK fix), satellieten, HDOP, snelheid en koers (GNSS)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0 | Soort fix (`fix`) | uint8 | 1 |  |
| 1 | Aantal satellieten (`sats`) | uint8 | 1 |  |
| 2 | HDOP (`hdop`) | uint8 | 0,1 |  |
| 3–4 | Snelheid over de grond (`snelheid`) | uint16 | 0,01 | m/s |
| 5–6 | Koers (0° = oost, + = naar noord) (`koers`) | int16 | 0,01 | ° |

### 0x142 POS_LOKAAL · 10 Hz

Geschatte positie t.o.v. het startpunt (met dead reckoning) en de bron (GNSS)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Oost (x) (`x`) | int16 | 0,1 | m |
| 2–3 | Noord (y) (`y`) | int16 | 0,1 | m |
| 4 | Bron (0 GNSS, 1 dead reckoning, 2 geen) (`bron`) | uint8 | 1 |  |
| 5–6 | Tijd zonder fix (`zonderFix`) | uint16 | 0,1 | s |

### 0x150 IMU_ACC · 50 Hz

Versnelling (specifieke kracht) in x (vooruit), y (links) en z (omhoog) (IMU)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | a_x (`ax`) | int16 | 0,001 | m/s² |
| 2–3 | a_y (`ay`) | int16 | 0,001 | m/s² |
| 4–5 | a_z (`az`) | int16 | 0,001 | m/s² |

### 0x151 IMU_GYRO · 50 Hz

Gierhoeksnelheid, koers uit de gyro en helling uit de versnellingsmeter (IMU)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Gierhoeksnelheid ω_z (+ = naar links) (`wz`) | int16 | 0,01 | °/s |
| 2–3 | Koers uit de gyro (`koers`) | int16 | 0,01 | ° |
| 4–5 | Helling voor/achter (pitch) (`pitch`) | int16 | 0,01 | ° |
| 6–7 | Helling links/rechts (roll) (`roll`) | int16 | 0,01 | ° |

### 0x160 CAM_LKA · 15 Hz

Rijstrook: afstand tot de lijn links en rechts, kwaliteit (0 niet gevonden … 3 zeer goed), hoek t.o.v. de rijstrook (Camera)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Afstand tot de lijn links (`links`) | int16 | 0,01 | m |
| 2–3 | Afstand tot de lijn rechts (`rechts`) | int16 | 0,01 | m |
| 4 | Kwaliteit links (`qL`) | uint8 | 1 |  |
| 5 | Kwaliteit rechts (`qR`) | uint8 | 1 |  |
| 6–7 | Hoek t.o.v. de rijstrook (`hoek`) | int16 | 0,01 | ° |

### 0x161 CAM_OBJ · 15 Hz

Dichtste herkende object vóór de wagen (klasse 1 voertuig, 2 persoon, 3 dier, 4 motor, 5 bord) (Camera)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0 | Klasse (`klasse`) | uint8 | 1 |  |
| 1–2 | Geschatte afstand (`afstand`) | uint16 | 0,01 | m |
| 3–4 | Zijdelingse positie (+ = links) (`lateraal`) | int16 | 0,01 | m |
| 5 | Zekerheid (`zekerheid`) | uint8 | 1 | % |
| 6 | Aantal herkende objecten (`aantal`) | uint8 | 1 |  |

### 0x162 CAM_STATUS · 15 Hz

Licht (0 dag, 1 nacht, 2 tegenlicht), zicht en waarschuwing rijstrook verlaten (1 links, 2 rechts) (Camera)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0 | Licht (`licht`) | uint8 | 1 |  |
| 1–2 | Zicht (`zicht`) | uint16 | 1 | m |
| 3 | Rijstrook verlaten (`ldw`) | uint8 | 1 |  |

### 0x170 SIM_VOERTUIG · 20 Hz

Van de simulator naar het display: toestand van de eigen wagen, op elke post, 20 Hz. (Eigen wagen)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0–1 | Snelheid (− = achteruit) (`snelheid`) | int16 | 0,1 | km/h |
| 2 | Stuur (+ = links) (`stuur`) | int8 | 1 | % |
| 3, bit 0–6 | Modus (bit 0–6: 1 manueel, 2 cruise, 3 autonoom, zelfde codes als SIM_RIJDEN) (`modus`) | bits | – |  |
| 3, bit 7 | Display bestuurt (bit 7) (`display`) | bit | – |  |
| 4 | Autonoom: 0 uit, 1 vrij, 2 volgen, 3 op zicht, 4 bocht, 5 noodrem, 6 overnemen, 7 veilig stoppen (`toestand`) | uint8 | 1 |  |
| 5, bit 0 | Rijdt (bit 0) (`rijdt`) | bit | – |  |
| 5, bit 1 | Botsing (bit 1) (`botsing`) | bit | – |  |
| 5, bit 2 | Noodrem actief (bit 2) (`noodrem`) | bit | – |  |
| 5, bit 3 | Display time-out (bit 3) (`timeout`) | bit | – |  |
| 6 | Afstand tot het dichtste obstakel in het rijpad (0xFF = geen) (`obstakel`) | uint8 | 1 | m |
| 7 | Alive-teller (0–254) (`alive`) | uint8 | 1 |  |

### 0x100 SIM_BESTURING

Van het display naar de simulator. Enkel een gewijzigde waarde wordt toegepast, zodat je in de simulator ook zelf nog kunt bijsturen. (Display → simulator)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0, bit 0 | Rijden (bit 0: 0 stop, 1 rijden) (`rijden`) | bit | – |  |
| 0, bit 1 | Nat wegdek (bit 1) (`nat`) | bit | – |  |
| 0, bit 2 | Stofwolk (bit 2) (`stof`) | bit | – |  |
| 1 | Regen (0–100 %) (`regen`) | uint8 | 1 | % |
| 2 | Mist (0–200 %, 100 = dichte mist ±38 m zicht, 200 = zeer dichte mist ±19 m) (`mist`) | uint8 | 1 | % |
| 3 | Rijsnelheid (5–144 km/h) (`snelheid`) | uint8 | 1 | km/h |

### 0x101 SIM_RIJDEN · 20 Hz

Van het display naar de simulator: rijden met de knoppen. Elke 50 ms zenden. Zonder frame binnen 300 ms, of met een alive-teller die niet verandert, remt de wagen tot stilstand. (Display → simulator)

| Byte | Signaal | Type | Schaal | Eenheid |
|---|---|---|---|---|
| 0 | Modus (0 display bestuurt niet, 1 manueel, 2 cruise, 3 autonoom) (`modus`) | uint8 | 1 |  |
| 1 | Gaspedaal (0–100 %) (`gas`) | uint8 | 1 | % |
| 2 | Rempedaal (0–100 %) (`rem`) | uint8 | 1 | % |
| 3 | Stuur (−100…+100 %, + = links; 0 = het stuur veert terug) (`stuur`) | int8 | 1 | % |
| 4, bit 0 | Achteruit (bit 0) (`achteruit`) | bit | – |  |
| 4, bit 1 | Rijstrook naar links (bit 1, bij 0 → 1) (`strook_links`) | bit | – |  |
| 4, bit 2 | Rijstrook naar rechts (bit 2, bij 0 → 1) (`strook_rechts`) | bit | – |  |
| 4, bit 3 | Noodstop (bit 3) (`noodstop`) | bit | – |  |
| 4, bit 4 | Noodremassistent aan (bit 4) (`aeb`) | bit | – |  |
| 5 | Gewenste snelheid cruise/autonoom (0 = ongewijzigd) (`snelheid`) | uint8 | 1 | km/h |
| 7 | Alive-teller (+1 per frame) (`alive`) | uint8 | 1 |  |
