# CR1140: de simulator besturen met de knoppen

`FB_SimRijden` zendt `SIM_RIJDEN` (0x101) en leest `SIM_VOERTUIG` (0x170). De bytelayout staat in `docs/can.md`.

## In CODESYS

1. **Project en bibliotheek:** project voor de CR1140 met het pakket "CODESYS for ifm ecomatDisplay". Voeg
   `ifmRawCAN` (namespace `ifmRCAN`) en `ifmDevice` toe in de bibliotheekbeheerder. `CAN_Enable` in het FB zet de
   interface op 250 kbit/s, net als de labopost.
2. **Code:** *Extra → Scripting → Execute Script File…* en kies `importeer_in_codesys.py`. Het script maakt
   `GVL_Toetsen`, `FB_SimRijden` en `PLC_PRG` aan onder de Application (of vervangt hun tekst als ze al bestaan).
   Met de hand kan ook: plak de `.st`-bestanden; bij `FB_SimRijden` gaat alles boven "Implementatie" in het
   declaratiedeel, de rest in het implementatiedeel. Pas je een `.st`-bestand aan, maak het script dan opnieuw met
   `python3 maak_importscript.py`.
3. **Taak:** `PLC_PRG` in een cyclische taak van 10–20 ms.
4. **Knoppen koppelen:** visualisatiebeheer → tabblad *Default Hotkeys*. Per knop twee regels, met actie
   *Execute ST-Code*:

   | Toets | Key down | Key up |
   |---|---|---|
   | F1 | `GVL_Toetsen.xF1 := TRUE;` | `GVL_Toetsen.xF1 := FALSE;` |
   | … F2 tot F6 | idem | idem |
   | UP / DOWN / LEFT / RIGHT | `GVL_Toetsen.xUp := TRUE;` … | `… := FALSE;` |
   | RETURN | `GVL_Toetsen.xReturn := TRUE;` | `GVL_Toetsen.xReturn := FALSE;` |

   De standaard toetsenbordbediening van de visualisatie moet aan staan. De knoppen van de CR1140 geven standaard de
   codes F1–F6 en de pijlen/RETURN; met `SetKeyMapping` (ifmDevice_ecomatDisplay) kun je dat wijzigen.

## Bediening

| Knop | Werking |
|---|---|
| F1 | display los: de laptop bestuurt weer |
| F2 / F3 / F4 | manueel / cruise / autonoom |
| F5 | achteruit aan/uit (manueel, eerst stilstaan) |
| F6 | noodstop aan/uit |
| RETURN | noodremassistent (AEB) aan/uit |
| ▲ ▼ (manueel) | gas / rem, lopen op zolang ingedrukt |
| ◀ ▶ (manueel) | sturen; loslaten = terugveren |
| ▲ ▼ (cruise, autonoom) | gewenste snelheid ±10 km/h |
| ◀ ▶ (cruise, autonoom) | rijstrook wisselen |

Valt het display weg of blijft de alive-teller staan, dan remt de wagen na 300 ms tot stilstand (DISPLAY TIME-OUT in
de simulator, `xTimeOut` op het display).

## Na te kijken op het toestel

- `CAN_CHANNEL.CHAN_0` is de enige CAN-interface van de CR1140. Werkt er niets, probeer dan `CHAN_1`.
- `CAN_Tx` krijgt `xEnable` één cyclus om de 50 ms (takt), dus 20 frames per seconde. Kijk met `/diag` van de labopost
  of SIM_RIJDEN aan 20 Hz binnenkomt.
- De parameternamen van `CAN_Enable` (`xEnable`, `eChannel`, `eBaudrate`, `xError`, `eDiagInfo`) controleer je met de
  invoerhulp (F2): die heb ik niet in de handleiding teruggevonden.
- `CAN_Rx` levert met `uiAvailable > 0` een nieuw frame. Komen er meer frames per cyclus binnen, dan volstaat dat bij
  20 Hz en een taak van 10–20 ms.
