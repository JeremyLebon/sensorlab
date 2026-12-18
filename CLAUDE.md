# CLAUDE.md — sensorlab

Sensorsimulator voor het vak Autonome mobiliteit en AI (VIVES, start voorjaar 2027): lidar, radar, ultrasoon, GNSS + odometrie, IMU en camera in één gedeelde 3D-wereld. Eigenaar: Nobel (GitHub JeremyLebon). Taal van UI, commentaar en commits: **Nederlands** (Vlaams), decimale komma in de UI.

## Harde randvoorwaarden

- **Eén zelfstandige HTML** als eindproduct (`dist/sensorlab.html`). Toledo (Blackboard Ultra) en `file://` laden niets extern: geen CDN, geen fonts, geen aparte worker- of JSON-bestanden. Alles wordt in de build inline gezet. De rooktest faalt bij elke externe request.
- **Puntenwolk synchroon met de 3D-wereld.** Elke vertraging valt studenten meteen op. Rekenbudget ±14 ms per frame (zie `sweepStep`).
- **Schuifbalken altijd zichtbaar** (overlayscrollbars van Windows/macOS en het Toledo-venster verbergen ze). CSS staat in `core/style.css`. Niet verwijderen.
- **3D-weergave met een mooie personenwagen**, geen 2D-schema's. Het puntenwolkvenster blijft een aparte renderer.
- **Cursusmateriaal**: elke opdracht in een experiment gebruikt enkel wat vooraf uitgelegd is.

## Architectuur (stap 2: ES-modules + sensor-interface)

Echte ES-modules met `import`/`export`. **Versie:** `build.mjs` zet `__BUILD__` (commit uit git, '+' bij niet-gecommitte wijzigingen in `src`); de kopbalk toont "versie <commit>" met een link naar GitHub. Daarom eerst de broncode committen, dan bouwen en `dist/` apart committen. Startpunt `src/main.js` → `core/loop.js` (`start()`). `build.mjs` bundelt met esbuild:
offline als IIFE met three inline, en een CDN-versie (ESM, three extern via een importmap).

**Regels voor gedeelde toestand**
- Een geëxporteerde `let` (bv. `W` in `core/world.js`, `ptsGeo` in `pointcloud.js`, `PB`/`STAT`/`effHz` in `scan.js`, `view` in `camera.js`, `pcvView` in `pcview.js`) wordt **enkel in zijn eigen module toegewezen**. Importeurs lezen hem live. Moet een andere module iets wijzigen, dan via een functie (bv. `resizePoints`, `camSync`).
- Vlaggen die meerdere modules schrijven staan in `F` (`core/state.js`): `F.dirty` (volledige scan nodig), `F.worldDirty` (wereld herbouwen), `F.pendingCam` (cameraweergave toepassen in het volgende frame), `F.driving`.
- Hooks zonder circulaire afhankelijkheid: `onPrims` (world → lidar-hoekvakken), `pointUsers`/`pointMats` (pointcloud → puntenwolkvenster).
- Circulaire imports bestaan (bv. `scan` ↔ `pointcloud`, `ui` ↔ `experiments`). Ze werken zolang **top-level code** enkel modules gebruikt die al geëvalueerd zijn. Gebruik over de grens heen enkel binnen functies. Na elke wijziging: `npm test`, want een TDZ-fout verschijnt pas in de browser.
- `npm run lint` (eslint, `no-undef`) vangt vergeten imports, ook in event-handlers die de rooktest niet raakt.

**Sensoren en toestand (stap 2b)**
- `S` (`core/state.js`) bevat enkel wereld, weer en voertuig. Elke sensor heeft een eigen toestand in `sensors/<id>/state.js` (lidar: `L`, met `LBASE` als standaard).
- Register: `core/sensors.js` (`SENSORS`, `SMAP`). **Een sensor-module importeert nooit** `core/ui`, `camera`, `layout`, `experiments`, `loop` of `sensors` (anders een cyclus bij het laden). Core spreekt de sensor enkel via de interface aan.
- UI: de sleutels in `params` staan zonder prefix. `core/ui.js` zet er `<id>.` voor (bv. `lidar.err.yaw`); `getK`/`setK` routeren dat naar `sensor.state`.
- Experimenten: `set:{world, ped, speed, rain, objects, …, drive, view, layout, lidar:{preset, color, err, …}}`. `applyState` zet `S` terug op `BASE` en roept daarna `sensor.reset(set[id]||{})` op.
- Let op bij het hernoemen: een lokale variabele met dezelfde naam als een import (bv. `L` = aantal lagen tegenover `L` = lidartoestand) geeft een TDZ-fout. Daarom staat `no-shadow` in eslint.

**Sensor-interface** (`sensors/lidar/index.js`). `core/loop.js` roept per frame `update3d()` → `step(dt, now, force)` → `animate(dt)` → `render(vis)` op:

```js
export default {
  id: 'lidar', label: 'Lidar',
  state,                     // eigen toestand (UI-sleutels "<id>.<key>")
  params, presets, experiments,
  views: [{id, label, stage, renderer, camera}],   // eigen vensters; core/layout.js toont ze en past de grootte aan
  onChange(key) {}, disabled(key) {},   // UI-logica (presets, minimale montagehoogte, uitgeschakelde velden)
  reset(set) {},             // experiment instellen
  eye() {},                  // {x, h}: camerastandpunt "Vanuit sensor"
  init() {}, resetView() {},
  update3d() {}, step(dt, now, force) {}, animate(dt) {}, render(vis) {},
  stats(), bench()
}
```

**Vensters, layout en panelen**
- Elke sensor maakt zijn eigen venster aan (een `section.stage.sview` met `data-pane="<view-id>"` in `#viewsBox`) en levert het in `views:[{id, label, stage, renderer, camera}]`.
- `core/layout.js`: `VIS` = set van zichtbare vensters. De knoppen bovenaan zijn schakelaars (minstens één venster blijft zichtbaar). `setLayout([...])` wordt ook door experimenten gebruikt (`set.layout`). `render(vis)` krijgt die set.
- `core/panels.js` maakt per sensor `#meas-<id>` (tabblad Meting) en `#hud-<id>` (HUD-regel); de sensor vult ze in `init()` en `metrics()`.
- Het tabblad Sensor heeft een keuzeknop per sensor (`F.sensor` = gekozen sensor; "Vanuit sensor" kijkt vanuit die sensor via `eye()` → `{x, y, yaw, h}`). De experimenten zijn per sensor gegroepeerd, de nummering loopt door: lidar 1–15, radar 16–22, ultrasoon 23–29, GNSS 30–34, IMU 35–38, camera 39–43, autonoom rijden 44–51 (`core/autoexps.js`, na de sensoren).

**Radar** (`src/sensors/radar/`, 77 GHz FMCW, didactisch)
- `model.js`: dieptebuffer in vakjes van 0,1°. Afscherming is evenredig met het deel van de verticale bundel dat een object bedekt (stoeprand nauwelijks, gevel volledig, auto op afstand gedeeltelijk). Glas, gewas en een haag hebben een doorlaatbaarheid `T`.
- Signaal `σ·T·exp(−2αR)·kap/R⁴` tegen de drempel `10 m²/Rmax⁴`. Regen: α = 0,0012·regen per meter. Vuile radarkap: tot −15 dB. Mist en stof: geen invloed.
- Compacte objecten: per object stukken van één hoekresolutie breed (dichtste punt, energie opgeteld). Uitgestrekte objecten (muren, vangrail): per vakje, met `rcs` per meter.
- **Resolutie:** de sterkste eerst. Een terugkaatsing smelt samen met een detectie als hoek, afstand én radiale snelheid binnen de resolutie liggen. Er is geen vast celraster meer: dat gaf dubbele detecties op celgrenzen.
- **Doppler:** `vr = (v_obj − v_eigen)·u`. Stilstaand als `|vr + v_eigen·u| < 0,5 m/s`, met een optioneel ACC-filter.
- **Multipath:** spiegelbeeld via de dichtste spiegelende wand aan elke zijde (lange segmenten evenwijdig met x van objecten met `mirror`). Het signaal is 0,25 × (R/R_spook)⁴.
- `rcs.js`: RCS per object **op naam**, zodat de wereldbestanden sensor-onafhankelijk blijven. Voor een nieuw object in een wereld: hier een regel toevoegen, anders geldt de standaard `ρ·2 m²`.
- De radar rekent op de main thread (goedkoop: <5 ms), aan `freq` Hz tijdens het rijden.
- **Experimentantwoorden:** gecontroleerd met `node tests/probe-radar.mjs '<set>' [vx] [seconden rijden]`. De kernuitspraken staan als test in `tests/smoke.mjs`. Wijzig je het radarmodel, controleer dan de antwoorden opnieuw.

**Montage (gedeeld)** — `core/vehicle.js`: `MOUNTS` met `{x, y, yaw, kind}` (bumper, hoeken, achteraan, spiegels, voorruit, dak, midden). Een sensor kiest een plaats uit zijn eigen lijst (`state.mount`, opties via `mountOpts([...])`), een hoogte (`state.mountH`, begrensd met `fixMountH`) en een extra draaiing (`state.mountYaw`). `mountPose(state)` → `{x, y, yaw(rad)}` in het voertuigframe. Bumperplaatsen liggen net buiten de botsvorm van de wagen (anders blokkeert `selfBlock` alle stralen). De lidar rekent de montage mee in `rays.js` (oorsprong, richting, eigen-wagen-blokkering, plot).

**Ultrasoon** (`src/sensors/ultra/`): vaste plaatsen in de bumpers (`SPOTS`, sets voor/achter/beide/+zijkant). Eerste echo per kegel: vlak enkel als de loodlijn binnen de kegel valt (schuine muur = weg), hoeken/randen zwak (0,25), ronde objecten vanaf het dichtste punt; verticale kegel (laag obstakel verdwijnt dichtbij), dode zone 0,2 m, geluidssnelheid met temperatuur (compensatie aan/uit), vuil, valse echo's bij regen, verstoord boven 3 m/s. Trilateratie uit naburige sensoren. Antwoorden: `node tests/probe-ultra.mjs '<set>'`.

**GNSS + odometrie** (`src/sensors/gnss/`): 14 vaste satellieten (`SATS`, az 0 = oost = x), zicht geblokkeerd door verticale vlakken én door de onderkant van boxen boven de antenne (bruggen, tunnel, daken). Fix: <4 sat. geen; RTK fix bij ≥6 sat., na `conv` s en zonder multipath, anders float; SBAS/zonder correcties met Gauss-Markov-fout. Dead reckoning tussen fixen (schaalfout odometrie, bias gyro). Snelweg: tunnel 640–760 m. Antwoorden: `node tests/probe-gnss.mjs '<set>' [s]`.

**IMU** (`src/sensors/imu/`): beweging uit `EGO.vyRate`/`EGO.yaw` (rijstrookwissel) met hefboomarm, zwaartekracht, scheve montage, ruis + trillingen, bias + koersintegratie, biasschatting bij stilstand, laagdoorlaatfilter. Venster = 2D-canvas met een renderer/camera-shim voor `layout.js`. Let op: in het voertuigmodel draait de wagen rond de voorkant (zo wordt hij getekend); de hefboomarm volgt dat model. Antwoorden: `node tests/probe-imu.mjs '<set>' [s] [strook]`.

**Camera** (`src/sensors/cam/`): het beeld is een echte render van de hoofdscene vanuit de camera; de eigen wagen en alles met `userData.overlay` (puntenwolk, stralen, radarpaaltjes) wordt tijdelijk verborgen. Detectie is een model: rijstrooklijnen uit de `marks()` van de wereld (onderbroken lijn = dezelfde y ≥ 3 keer), kwaliteit uit contrast (nat), licht (dag/nacht/tegenlicht), lens + regen en zicht (mist = dezelfde extinctie als de scene); objecten per klasse (`classify` op naam) met bereik, verborgen achter andere objecten, afstand geschat met een aangenomen hoogte (kind/vrachtwagen fout). Nacht/tegenlicht/vuil worden met een CSS-filter en een overlay op het beeld nagebootst. Antwoorden: `node tests/probe-cam.mjs '<set>'`.


**Rijmodi** (`core/drive.js`): `EGO.mode` = `cruise` (vroegere gedrag: vaste snelheid `S.speed`, rijstrookwissel; alle experimenten zonder `mode` gebruiken dit), `manual` (gas/rem/sturen/achteruit via `INP`: toetsen ↑↓←→/WASD/spatie of de knoppen `#pad`), `auto` (autonoom). Manueel en autonoom: fietsmodel rond de achteras (`WB` 2,85 m, `XR` −3,75 m), begrensde versnelling, zwaartekracht op een helling; remmen keert de rijrichting nooit om. Sensoren gebruiken `egoSpeed()` (m/s, − = achteruit) en `egoVelW()` (snelheid van de voorbumper in de wereld), nooit meer `S.speed` rechtstreeks.

**Autonoom** (`core/autonomy.js`): elke sensor mag `obstacles(inPath)` leveren (voertuigframe t.o.v. de voorbumper; radar met `vr`, camera met de GESCHATTE afstand). Enkel sensoren met `S.ause[id]` tellen mee; configuraties `CONFIGS` (waymo: alles, tesla: enkel camera) zetten ook sensorpresets. ACC (1,8 s), noodrem bij TTC < 1,6 s of remafstand (enkel als het obstakel ≥ 0,3 s gevolgd is of de radar `vr` geeft), rijstrook houden met pure pursuit: eerst camera-lijnen, GNSS bij een rijstrookwissel of zonder lijnen. In manueel remt de noodrem mee als `S.aeb`. `S.groundSeg`: lidar-obstakels t.o.v. de grond onder het punt i.p.v. het vlak van de wagen (helling). Dashboard `#dash`. Experimenten mogen `mode`, `acfg`, `groundSeg` zetten; `mode` + `drive` = rijdend instappen.
- **Rijden op zicht:** optioneel `sight()` per sensor (bereik voor een voetganger: lidar `effRange(0,35)`, camera `sightRange()`; radar bewust niet: een stilstaande voetganger is voor radar niet te onderscheiden van rommel). Het beste bereik begrenst de snelheid (0,5 s + 7 m/s²). Dashboard: "op zicht".
- **ODD:** `CONFIGS[..].level`. Level 4 (waymo, geen bestuurder): zicht < 40 m → VEILIG STOPPEN (naar de rechterstrook, dan stoppen; terug boven 55 m). Level 2 (tesla, eigen keuze): zicht < 25 m of geen lijnen (en geen GNSS) → OVERNEMEN, afremmen met 2 m/s² (met lijnen blijft hij sturen).
- **Camera in mist:** `visibility()` = afstand waar alles verdwenen is (zelfde FogExp2 als de scene); herkenning tot `FOGK` × die afstand (voetganger 0,5, voertuig 0,7, bord 0,9), lijnen tot 0,5×. De mistschuif gaat van 0 tot 2 (1 = dichte mist, zicht ±38 m; 2 = zeer dichte mist, ±19 m) en toont het zicht (5 % contrast, 38/mist m). CAN `SIM_BESTURING` mist 0–200 %. `resetExposure` start al aangepast aan het licht.
- **Overnemen (lijnen):** heeft de wereld rijstrooklijnen, maar vindt de camera ze niet en is er geen GNSS, dan OVERNEMEN. Camera: regen verlaagt het contrast van de lijnen (natte weg) en de lens, mist verlaagt het contrast; het camerabeeld krijgt blur/contrast mee. Lidar-obstakels negeren regen- en mistechos (bron 3, 4), stof niet.
- **Bochten (circuit):** de camera levert `curv` en `curve` (`curveSpeed`: dwarsversnelling ≤ 4 m/s², op tijd remmen); pure pursuit krijgt een voorwaartse sturing `atan(WB·k)`; het rijpad volgt de baan.

**Bewegende objecten**: `o.v` (langs x, verkeer; `o.v0` = oorspronkelijke snelheid) of `o.walk={d,v,pause,t0}` (heen en weer in y: overstekende voetganger, kruisend verkeer) → `o.dy`, `o.vyNow` (radar-Doppler rekent mee). Beide enkel als `F.driving`.

**Ander verkeer en botsingen** (`core/traffic.js`, enkel manueel/autonoom; cruise blijft zoals vroeger voor de experimenten): verkeer achter de eigen wagen volgt op 1,5 s of wijkt uit naar een vrije rijstrook (`o.dyT`, 2 m/s zijwaarts, zonder controle op ander verkeer), een tegenligger op onze strook stopt, lopers/kruisend verkeer wachten. De eigen wagen botst met alles tussen 0,3 en 1,3 m hoogte (lager: erover rijden): terug naar de vorige pose, stilstand, `CRASH` → BOTSING op het dashboard; wegrijden mag.

**Hoogteprofiel** (`W.profile=[[x,h],…]`, wereld Heuvel): `groundH(x)`, `groundSlope(x)`, `terrainClear(x0,z0,x1,z1)` in `core/world.js`. Onderdelen van objecten staan op de grond onder hun midden (z-offset in `buildPrims` en in de meshes; lange muren in stukken bouwen). De wagen krijgt `EGO.z` (grond onder de voorbumper) en `EGO.pitch`. Lidar: straal raakt het profiel (`groundT` in `model.js`, ook in de worker via `world.profile`), sensorhoogte en elevatie volgen de kanteling (job `pitch`, `ez`), `PB.Z` = hoogte t.o.v. het vlak van de wagen. Radar en camera: geen zicht over de heuveltop (`terrainClear`). Zonder profiel is alles identiek aan vroeger (rooktest straal per straal).

**Licht** (`core/light.js`): `S.light` dag | laag | nacht, `S.sunAz` (richting zon/maan, 0 = +x = recht voor), `S.moon` ('0', '0.5', '1'). `applyLight()` zet hemel, zonlicht, maanlicht, koplampen (SpotLights aan `veh`, enkel 's nachts) en een zon/maanschijf (sprite zonder mist, 600 m ver, `tickLight`). Camera: `camLight(yaw,hfov)` per camera (laag + zon binnen beeldhoek + 10° → tegenlicht), `lightTab(key,fwd)` (nacht: vooruit koplampen, opzij enkel maanlicht). Schittering, streep en lens-ghost op de geprojecteerde zon (`#camGlare`). Oude experimenten met `cam.light` worden in `cam.reset` naar `S.light` vertaald.

**Camera's rondom** (`K.rig='ring'`, preset `ring`, `RING` in `cam/model.js`): 8 camera's zoals Tesla; `detectAll` detecteert per camera (eigen montage, beeldhoek, bereikfactor `rangeK`, licht) en voegt samen (zekerste per object); objecten krijgen `mp` (montagepose) voor `obstacles()`. Het venster toont `K.sel` (`applySel`). Waymo- en Tesla-configuratie gebruiken `ring`. ±1 ms per detectie.

**Inzicht** (`core/insight.js`): bovenaanzicht rechtsboven (sensor `top()`, `health()` → {lvl, txt}), legende (sensor `legend()`, hover/klik), paneel Werking (sensoren → wereldmodel → planning → regeling) uit `A.per`, `A.arb` (versnellingsvraag per functie, min-select, `A.win`), `A.lat`, `A.ey`.

**Camera-belichting**: `EXP` in `cam/model.js`: licht onder een dak/tunnel ±30 %, belichting past zich aan in ±1,5 s → zwart gat aan de tunnelingang, verblinding aan de uitgang (lagere detectiekwaliteit en helderheid).

**Werelden:** straat, snelweg (portiek, brug, tunnel), erf en akker, stad (`city.js`: overstekende voetganger, kind tussen geparkeerde auto's, fietser, kruisend verkeer, GNSS-canyon), tunnel (`tunnel.js`: 400 m door een berg), heuvel (`hill.js`: 8 %, auto achter de top), racecircuit (`track.js`), parkeerterrein (`worlds/parking.js`: paaltje, schuine muur, glazen etalage, wielstop, lage muur, geparkeerde auto's; de wagen rijdt stapvoets tot net voor de etalage). Een experiment mag `vx` zetten; de lus herstart de wereld pas als die herbouwd is (`!F.worldDirty`).
- `W.endDrive`: langere lus in manueel/autonoom (straat tot 640 m met de slagboom open, erf tot 520 m); `W.end` blijft voor cruise. De stad is 600 m lang met een tweede kruispunt en zebrapad.
- **Racecircuit** (`worlds/track.js`, `W.track`): gesloten parcours van ±1,3 km uit rechte stukken en bogen (`SEGS`), middellijn in samples van 1 m; `frame(x,y)` → `{d,h,k,s,n}` via een rooster (ook voor `isMark` per lidarstraal). Wegdek en kantlijnen als linten (`W.ribbons`, `W.ribbonPts`, getekend in `scene.js`). `trackFrame()` in `core/world.js`; camera, autonomie (GNSS-fallback, rijpad) gebruiken het. Cruise kan niet op het circuit (`setMode` kiest manueel).

Een nieuwe wereld: `src/worlds/x.js` met `export default {label, build(h){… return W}, isMark(x,y), marks(dashes,solids,W)}`. Toevoegen aan `WORLDS` in `core/world.js`, aan de keuzelijst in `core/ui.js` (`CTRL.env`) en aan `WORLDSTART` in `core/state.js`.

Een nieuwe sensor: map `src/sensors/<id>/` met een `index.js` volgens de interface (zie lidar en radar), en toevoegen aan `SENSORS` in `core/sensors.js`.

Wereldcoördinaten: x vooruit, y links, z omhoog (zoals ROS). Three.js gebruikt y omhoog: altijd via `V(x,y,z)`. Het puntenwolkvenster werkt in het voertuigframe (base_link).

## CAN-koppeling (labo: Raspberry Pi 5 + CAN-HAT + CR1140)

- `core/can.js`: per sensor met een `can`-blok worden de frames periodiek gecodeerd en getoond in het tabblad **CAN**. **Gewone CAN, geen J1939** (keuze van Nobel): 11-bit ID's, 8 bytes, Intel, `raw = waarde/schaal` als uint of int (two's complement), `null` → 0xFFFF/0xFF (uint) of 0x8000/0x80 (int), ongebruikte bytes 0x00. Knop **DBC downloaden** (`dbcText()`).
- Enkel met `?can` in de URL (of de knop Verbinden) gaat er een WebSocket open naar `ws://<host>:8765` (`?can=ws://…` voor een ander adres). Zonder `?can` geen enkele verbinding: Toledo, GitHub Pages en de rooktest blijven offline.
- Sensor-interface, optioneel: `can:{hz, rate?(), label, frames:[{id,name,desc,sig:[{n,label,b,len(1|2),s,signed?,u}]}], values()}`. `values()` geeft fysische waarden per framenaam (`null` = geen meting). Coderen, tonen en de DBC gebeuren in core: de definitie is de enige bron. **ID-blokken:** 0x100–0x101 display → simulator, 0x170 eigen wagen, 0x110 lidar, 0x120 radar, 0x130 ultrasoon, 0x140 GNSS (positie als int32 × 1e-7°: de encoder kent 1, 2 en 4 bytes), 0x150 IMU, 0x160 camera.
- Lidar (`sensors/lidar/can.js`): 8 sectoren van 45°, kleinste horizontale afstand tot een punt tussen 0,2 en 2,5 m hoogte (uit `PB` + `ptsGeo`, naar het voertuigframe). Radar (`sensors/radar/can.js`): ACC-doel (eigen rijstrook) + 4 dichtste detecties; gefilterde detecties niet, spookdoelen wel.
- Terugweg: `SIM_BESTURING` (0x100) van het display: byte 0 bits rijden/nat/stof, regen/mist %, snelheid km/h. Enkel gewijzigde waarden worden toegepast, zodat de UI niet elke frame overschreven wordt.
- **Rijden vanaf het display:** `SIM_RIJDEN` (0x101, `DRV` in `core/can.js`, 20 Hz): modus (0 laptop, 1 manueel, 2 cruise, 3 autonoom), gas/rem %, stuur int8 % (knoppen: 0 = terugveren), bits achteruit/strook links/rechts (flank)/noodstop/AEB, gewenste km/h, alive-teller. `DISP` in `core/drive.js` (voorrang op `INP`); waakhond in `can.js` (`watchdog`: >300 ms of teller 3× gelijk → `DISP.timeout`, afremmen tot stilstand). `resetDisp()` in `applyState`.
- **Toestand naar het display:** `SIM_VOERTUIG` (0x170, `VEH`, 20 Hz, elke post; de brug laat 0x170–0x17F altijd door): snelheid int16 ×0,1 km/h, stuur %, modus + bit 7 display bestuurt, toestand autonoom (enum), bits rijdt/botsing/noodrem/time-out, afstand obstakel, alive. Bitvelden: `bits:[start,len]` in de signaaldefinitie (encode/decode/DBC).
- **CR1140-voorbeeld** (`cr1140/`): `FB_SimRijden` (ST, ifmRawCAN `CAN_Tx`/`CAN_Rx`) zendt SIM_RIJDEN en decodeert SIM_VOERTUIG; knoppen via de Default Hotkeys van de visualisatie (`GVL_Toetsen`). Wijzig je 0x101 of 0x170, pas dit FB mee aan.
- `docs/can.md` deel "## Frames" wordt gegenereerd uit de definities: `node tests/gen-can-doc.mjs` (na `npm run build`).
- **Mini-dashboard** (`#dash`, `dash()` in `core/loop.js`, altijd zichtbaar): snelheidsmeter, gas/rem, stuur, modus + wie bestuurt (laptop/display/time-out), lampjes AEB/NOODREM/BOTSING/OVERNEMEN/VEILIG STOPPEN/DISPLAY, beslissing. Eén keer opgebouwd, daarna enkel waarden.
- **Labopost** (`pi/`): de Pi 5 is een wifi-access point; de student opent `http://10.42.0.1` op zijn eigen laptop, de simulator draait daar. Container `sensorlab` (`pi/Dockerfile`, op Docker Hub via `.github/workflows/docker.yml`, push naar `release` of tag `v*`; secrets `DOCKERHUB_USERNAME`/`DOCKERHUB_TOKEN`) met `bridge.py` (aiohttp, één poort): `/` → `/sensorlab.html?can`, `/ws` (frames), `/diag` (`pi/diag.html`, diagnose voor de docent), `/api/status`, `/api/config` (GET; POST met `PIN`: rol, bitrate). Poort 8765 blijft voor oudere simulatorversies.
- **Brug:** één bestuurder per post (eerste laptop die zendt; `{"type":"take"}` = overnemen; anderen kijken mee; zendt de bestuurder >1 s niets, bv. tabblad op de achtergrond waar rAF stilstaat, dan neemt een zendende kijker automatisch over), vast zendritme per ID uit de `hello` van de simulator (frequenties), laatste data herhalen bij haperende wifi, stoppen na `TIMEOUT` 1 s (time-out voor het display), rolfilter op ID-blok (`ROLES`), `can0`-bitrate zelf zetten (`ip link`, cap NET_ADMIN).
- **Simulator in het labo** (`core/can.js`): pagina van de Pi (http) → `ws://<host>/ws`; bericht `config` → badge "Post N · rol", sensor en venster kiezen, enkel frames van de rol zenden; `role` → bestuurder/kijker, knop Besturing overnemen, link Diagnose.
- **Pi-systeem:** `pi/setup.sh` (Docker, overlay `seeed-can-fd-hat-v2`, services), `sensorlab-apply` (bij elke start: `/boot/firmware/sensorlab.conf` → hostnaam `post<N>`, access point via NetworkManager `ipv4.method shared`, `sensorlab.lan`, `can0`, `/opt/sensorlab/.env`), `sensorlab-update` (USB-stick met `sensorlab-update.tar` of online `docker compose pull`, daarna `up -d`; `--tag`, `--status`). Instellingen per post: `pi/sensorlab.conf.example`. Kanalen: 36/40/44/48 (5 GHz) en 1/11 (2,4 GHz).
- `npm run test:can`: volledige keten zonder hardware (brug met python-can `udp_multicast`, `tests/can_peer.py` speelt het display). Test ook bestuurder/kijker, overnemen, rolfilter, `/diag` en de time-out. Vereist `pip install python-can aiohttp msgpack`. Docker Hub is in de testomgeving niet bereikbaar: de image zelf is daar niet gebouwd.
- Het tabblad CAN bouwt de frame-elementen één keer op en werkt daarna enkel tekst bij (een herbouw elke 250 ms deed klikken verloren gaan).
- Online versie: `.github/workflows/pages.yml` publiceert vanuit de branch `release` (nog niet actief: Pages moet aangezet worden).

## Prestaties

**Geheugen en GPU:** pixeldichtheid begrensd op 1,5× (`applyPerf` in `core/layout.js`), verborgen vensters krijgen een tekenbuffer van 1×1 (anders houdt elke WebGL-context zijn laatste multisample-buffer vast). Instelling Weergave → Prestaties (`S.perf`, bewaard in localStorage, blijft over experimenten heen): zuinig = 1× pixeldichtheid en ±30 beelden/s (`frame()` slaat beelden over). Gemeten (headless, 1600×950 op 2×, min. lege browser): ±830 MB → ±555 MB (normaal) → ±465 MB (zuinig). Volgende stap indien nodig: WebGL-contexten pas aanmaken als een venster voor het eerst getoond wordt, en dure sensoren (radar, lidar, ultrasoon, camera) niet laten rekenen als ze nergens gebruikt worden.

**Web workers (af).**
- `sensors/lidar/rays.js` is de rekenkern: kolommen meten, als zuivere functie zonder three.js of DOM. Hij draait op de main thread én in `sensors/lidar/worker.js`.
- `build.mjs` bundelt de worker apart en biedt hem aan als tekst via de virtuele module `virtual:lidar-worker`. `scan.js` start hem als Blob-URL.
- Pool: `hardwareConcurrency − 1` workers, maximaal 6.
- **Fallback:** geen Worker beschikbaar, een fout bij het aanmaken of een `onerror` (bv. een CSP in Toledo die blob-workers verbiedt) → alles rekent op de main thread.
- Elke kolom heeft een eigen RNG-seed (`seed ^ i·φ`), dus het resultaat hangt niet af van de verdeling. De rooktest controleert straal per straal dat worker en main thread identiek zijn (`debugBuffer`).
- **Generaties:** `gen` stijgt bij een nieuwe buffer of een volledige scan. Resultaten van een oudere generatie worden genegeerd.
- Punten op rijdend verkeer worden bij aankomst verschoven met `v · vertraging`.
- De botsvormen gaan enkel mee naar een worker als ze veranderd zijn (`primVer`). In een dynamische wereld is dat elke scan.
- **Sweep tijdens het rijden:** met workers is het budget `0,9 · dt / rekentijd per kolom` per worker, met maximaal 2 opdrachten per worker in de wachtrij. Zonder workers blijft het ±14 ms per frame.
- **Metingen:** de tabellen komen pas na een volledige scan, als alle resultaten binnen zijn (`scanIdle`).
- Gemeten in de testomgeving (2 kernen, software-rendering, dus 1 worker): bij rijden met 128 lagen van 1 naar 6 van de 10 Hz. Met 16 lagen daalt de frametijd van 50 naar 33 ms. Op een gewone pc met 4–8 kernen is de winst groter.
- De doorlooptijd van één volledige scan in `npm test` is met een worker hoger, want het antwoord wacht op de volgende (trage) frame. De rekentijd per kolom is gelijk.

**Volgende stappen**
1. **GPU-lidar**: de scène vanuit de sensor renderen naar diepte-/ID-texturen (1–2 dagen, 10–100×). Nadeel: enkel het eerste raakpunt. Glas, meerdere echo's en stof vragen een extra pass of een statistische benadering. Herbruikbaar voor de camerasensor.
2. **WebAssembly: niet doen** (1,5–3× op één kern, extra toolchain).

Rekentijd op de main thread per volledige scan (headless Chrome, swiftshader): 16 lagen ±20 ms, 64 lagen ±30–40 ms, 128 lagen ±120–170 ms. `npm test` drukt dit af voor beide modi.

## Model (didactisch vereenvoudigd)

- Objecten zijn verticale prisma's (box, cyl, wall met z0..z1). Botsvormen staan los van de visuele modellen (`vis:false`). Raycast analytisch in 2D met hoogtecontrole. Hoekvakken van 0,5° en culling op bereik.
- Signaal `ρ·T·exp(-2αR)/R²` tegen drempel `0,1/Rmax²`. Grond Lambertiaans `ρ·sin(el)`, markering retroreflecterend, glas 85 % transmissie, dunne draad geschaald met de vlekbedekking, regen/mist/stof als deeltjesecho's met extinctie.
- Roterend + rijden: per frame enkel de doorlopen sector. Zonder deskew geplot vanuit de pose bij het begin van de omwenteling.

## Open punten

- **Afsluiten en herstarten vanuit `/diag`** (vraag van Nobel): knoppen *Afsluiten* en *Herstarten* in het blok Instellingen, met de docentencode (`PIN`). De container draait met beperkte rechten: via een kleine host-service of `systemctl poweroff` over D-Bus (logind), niet door de container `privileged` te maken.
- **Aan/uit-knop van de Pi 5 testen onder Ubuntu** (`post1`): korte druk = afsluiten via logind (`HandlePowerKey=poweroff`, standaard). Op Ubuntu werkt de knop niet zonder `irqbalance` (Launchpad-bug 2057822): eventueel in `setup.sh` controleren.

- Experimenten nalezen (Nobel).
- Experimenten nalezen (Nobel): radar 16–22, ultrasoon 23–29, GNSS 30–34, IMU 35–38, camera 39–43.
- Eventueel: montage met slepen in de 3D-wereld; GPU-lidar.
- GitHub Pages aanzetten (workflow staat klaar, privérepo vraagt GitHub Pro). Eventueel: `/points` publiceren via rosbridge.
- Labopost testen op een echte Pi 5 met HAT en CR1140: `setup.sh`, access point op elk kanaal (`iw list`), `can_link()` (JSON van `ip -details -statistics -json link show can0`), get_throttled via sysfs in de container, USB-update, bitrate wijzigen vanuit `/diag`.

