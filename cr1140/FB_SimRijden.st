(* ============================================================================================================
   FB_SimRijden — de wagen van de sensorlab-simulator besturen met de knoppen van de ifm CR1140 (ecomatDisplay)
   ------------------------------------------------------------------------------------------------------------
   Zendt  SIM_RIJDEN   (0x101) elke 50 ms: modus, gas, rem, stuur, bits, gewenste snelheid, alive-teller.
   Leest  SIM_VOERTUIG (0x170) van de simulator: snelheid, stuur, modus, toestand autonoom, lampjes, obstakel.
   Gewone CAN (11-bit ID, 8 bytes, Intel), geen J1939. Bytelayout: docs/can.md in de repo sensorlab.

   Bibliotheken: ifmRawCAN (namespace ifmRCAN: CAN_Enable, CAN_Tx, CAN_Rx) en ifmDevice (CAN_CHANNEL, CAN_BAUDRATE).
   CAN_Enable zet de interface aan op 500 kbit/s. CAN_Tx zendt enkel op de takt van 50 ms (xEnable één cyclus TRUE),
   niet elke PLC-cyclus: anders wordt de busbelasting veel te hoog.

   Knoppen (zie README.md voor de koppeling via de hotkeys van de visualisatie):
     F1 display los (de laptop bestuurt)   F2 manueel   F3 cruise   F4 autonoom
     F5 achteruit aan/uit (manueel)        F6 noodstop aan/uit      RETURN noodremassistent (AEB) aan/uit
     Manueel:            ▲ gas (loopt op zolang ingedrukt)   ▼ rem   ◀ ▶ sturen (loslaten = terugveren)
     Cruise / autonoom:  ▲ ▼ gewenste snelheid ±10 km/h      ◀ ▶ rijstrook wisselen
   ============================================================================================================ *)
FUNCTION_BLOCK FB_SimRijden
VAR_INPUT
	eChannel		: ifmDevice.CAN_CHANNEL := ifmDevice.CAN_CHANNEL.CHAN_0;		(* CAN-interface van de CR1140 *)
	eBaudrate		: ifmDevice.CAN_BAUDRATE := ifmDevice.CAN_BAUDRATE.KBAUD_500;	(* zelfde bitrate als de labopost *)
	xF1				: BOOL;		(* knoppen: TRUE zolang ingedrukt *)
	xF2				: BOOL;
	xF3				: BOOL;
	xF4				: BOOL;
	xF5				: BOOL;
	xF6				: BOOL;
	xUp				: BOOL;
	xDown			: BOOL;
	xLeft			: BOOL;
	xRight			: BOOL;
	xReturn			: BOOL;
	rGasStijgen		: REAL := 40.0;		(* %/s: gas loopt op zolang ▲ ingedrukt is *)
	rRemStijgen		: REAL := 150.0;	(* %/s: rem loopt op zolang ▼ ingedrukt is *)
END_VAR
VAR_OUTPUT
	(* wat het display vraagt *)
	usiModusVraag	: USINT;			(* 0 display los, 1 manueel, 2 cruise, 3 autonoom *)
	rGas			: REAL;				(* % *)
	rRem			: REAL;				(* % *)
	iStuur			: INT;				(* %, + = links *)
	xAchteruit		: BOOL;
	xNoodstop		: BOOL;
	xAEB			: BOOL := TRUE;
	usiDoelKmh		: USINT := 50;		(* gewenste snelheid cruise / autonoom *)
	(* wat de simulator terugmeldt (SIM_VOERTUIG) *)
	xVerbonden		: BOOL;				(* SIM_VOERTUIG ontvangen in de laatste 300 ms *)
	rSnelheid		: REAL;				(* km/h, − = achteruit *)
	iStuurWagen		: INT;				(* %, + = links *)
	usiModus		: USINT;			(* 1 manueel, 2 cruise, 3 autonoom *)
	xDisplayBestuurt: BOOL;
	usiToestand		: USINT;			(* 0 uit … 7 veilig stoppen *)
	sToestand		: STRING(16);
	xRijdt			: BOOL;
	xBotsing		: BOOL;
	xNoodrem		: BOOL;
	xTimeOut		: BOOL;				(* de simulator ontving te lang niets van het display *)
	rObstakel		: REAL;				(* m, −1 = geen obstakel *)
	xCanFout		: BOOL;
END_VAR
VAR
	fbEnable		: ifmRCAN.CAN_Enable;
	fbTx			: ifmRCAN.CAN_Tx;
	fbRx			: ifmRCAN.CAN_Rx;
	tonTakt			: TON;
	tonRx			: TON;
	rtF1			: R_TRIG;
	rtF2			: R_TRIG;
	rtF3			: R_TRIG;
	rtF4			: R_TRIG;
	rtF5			: R_TRIG;
	rtF6			: R_TRIG;
	rtUp			: R_TRIG;
	rtDown			: R_TRIG;
	rtLeft			: R_TRIG;
	rtRight			: R_TRIG;
	rtReturn		: R_TRIG;
	xZend			: BOOL;
	xNieuw			: BOOL;
	aTx				: ARRAY [0..7] OF USINT;
	byTx			: BYTE;
	byRx			: BYTE;
	wRx				: WORD;
	usiAlive		: USINT;
	usiStrookL		: USINT;			(* aantal frames dat de bit "strook links" nog hoog blijft *)
	usiStrookR		: USINT;
END_VAR
VAR CONSTANT
	ID_RIJDEN		: UDINT := 16#101;
	ID_VOERTUIG		: UDINT := 16#170;
	T_TAKT			: TIME := T#50MS;
	TAKT_S			: REAL := 0.05;		(* s, = T_TAKT (DT is een sleutelwoord: DATE_AND_TIME) *)
	T_RX_TIMEOUT	: TIME := T#300MS;
	aTOESTAND		: ARRAY [0..7] OF STRING(16) := ['uit', 'vrij', 'volgen', 'op zicht', 'bocht', 'NOODREM', 'OVERNEMEN', 'VEILIG STOPPEN'];
END_VAR

(* ---------------------------------------------------------------------------------------------------------- *)
(* Implementatie                                                                                              *)
(* ---------------------------------------------------------------------------------------------------------- *)

(* 0. CAN-interface aanzetten (500 kbit/s) *)
fbEnable(	xEnable		:= TRUE,
			eChannel	:= eChannel,
			eBaudrate	:= eBaudrate,
			xError		=> ,
			eDiagInfo	=> );

(* 1. Flanken van de knoppen *)
rtF1(		CLK := xF1,		Q => );
rtF2(		CLK := xF2,		Q => );
rtF3(		CLK := xF3,		Q => );
rtF4(		CLK := xF4,		Q => );
rtF5(		CLK := xF5,		Q => );
rtF6(		CLK := xF6,		Q => );
rtUp(		CLK := xUp,		Q => );
rtDown(		CLK := xDown,	Q => );
rtLeft(		CLK := xLeft,	Q => );
rtRight(	CLK := xRight,	Q => );
rtReturn(	CLK := xReturn,	Q => );

(* 2. Modus kiezen (F1..F4); bij een andere modus starten gas en achteruit opnieuw *)
IF rtF1.Q THEN usiModusVraag := 0; END_IF
IF rtF2.Q THEN usiModusVraag := 1; END_IF
IF rtF3.Q THEN usiModusVraag := 2; END_IF
IF rtF4.Q THEN usiModusVraag := 3; END_IF
IF rtF1.Q OR rtF2.Q OR rtF3.Q OR rtF4.Q THEN
	rGas := 0;
	xAchteruit := FALSE;
END_IF

IF rtF5.Q AND usiModusVraag = 1 THEN xAchteruit := NOT xAchteruit; END_IF
IF rtF6.Q THEN xNoodstop := NOT xNoodstop; END_IF
IF rtReturn.Q THEN xAEB := NOT xAEB; END_IF

(* Cruise en autonoom: pijlen = gewenste snelheid en rijstrook. Een rijstrookwissel blijft 3 frames hoog,
   zodat ook een korte druk tussen twee frames niet verloren gaat (de simulator reageert op de flank 0 → 1). *)
IF usiModusVraag >= 2 THEN
	IF rtUp.Q THEN usiDoelKmh := MIN(130, usiDoelKmh + 10); END_IF
	IF rtDown.Q THEN usiDoelKmh := MAX(10, usiDoelKmh - 10); END_IF
	IF rtLeft.Q THEN usiStrookL := 3; END_IF
	IF rtRight.Q THEN usiStrookR := 3; END_IF
END_IF

(* 3. Takt van 50 ms: xZend is één PLC-cyclus TRUE om de 50 ms. Enkel dan pedalen bijwerken en één frame
      SIM_RIJDEN zenden (20 Hz). CAN_Tx krijgt xEnable := xZend, dus geen frame in de andere cycli. *)
tonTakt(	IN := NOT tonTakt.Q,	PT := T_TAKT,	Q => ,	ET => );
xZend := tonTakt.Q;

IF xZend THEN
	IF usiModusVraag = 1 THEN
		(* manueel: gas en rem lopen op zolang de knop ingedrukt is, loslaten = snel terug naar 0 *)
		IF xUp AND NOT xDown THEN
			rGas := MIN(100.0, rGas + rGasStijgen * TAKT_S);
		ELSE
			rGas := MAX(0.0, rGas - 200.0 * TAKT_S);
		END_IF
		IF xDown THEN
			rRem := MIN(100.0, rRem + rRemStijgen * TAKT_S);
		ELSE
			rRem := MAX(0.0, rRem - 400.0 * TAKT_S);
		END_IF
		IF xLeft AND NOT xRight THEN
			iStuur := 100;
		ELSIF xRight AND NOT xLeft THEN
			iStuur := -100;
		ELSE
			iStuur := 0;					(* het stuur veert terug in de simulator *)
		END_IF
	ELSE
		rGas := 0;
		rRem := 0;
		iStuur := 0;
	END_IF

	byTx := 0;
	byTx.0 := xAchteruit;
	byTx.1 := usiStrookL > 0;
	byTx.2 := usiStrookR > 0;
	byTx.3 := xNoodstop;
	byTx.4 := xAEB;

	aTx[0] := usiModusVraag;
	aTx[1] := REAL_TO_USINT(rGas);
	aTx[2] := REAL_TO_USINT(rRem);
	aTx[3] := SINT_TO_USINT(INT_TO_SINT(iStuur));		(* int8, two's complement: −100 → 156 *)
	aTx[4] := BYTE_TO_USINT(byTx);
	IF usiModusVraag >= 2 THEN
		aTx[5] := usiDoelKmh;
	ELSE
		aTx[5] := 0;								(* 0 = snelheid ongewijzigd *)
	END_IF
	aTx[6] := 0;
	aTx[7] := usiAlive;
	usiAlive := usiAlive + 1;						(* 255 → 0: de simulator kijkt enkel of de teller verandert *)

	IF usiStrookL > 0 THEN usiStrookL := usiStrookL - 1; END_IF
	IF usiStrookR > 0 THEN usiStrookR := usiStrookR - 1; END_IF
END_IF

fbTx(	xEnable		:= xZend,					(* takt: één frame per 50 ms *)
		eChannel	:= eChannel,
		udiID		:= ID_RIJDEN,
		xExtended	:= FALSE,
		usiDLC		:= 8,
		aData		:= aTx,
		xError		=> ,
		eDiagInfo	=> );

(* 4. SIM_VOERTUIG ontvangen en decoderen *)
fbRx(	xEnable		:= TRUE,
		eChannel	:= eChannel,
		xExtended	:= FALSE,
		udiID		:= ID_VOERTUIG,
		xError		=> ,
		eDiagInfo	=> ,
		aData		=> ,
		usiDLC		=> ,
		uiAvailable	=> );

xNieuw := fbRx.uiAvailable > 0 AND fbRx.usiDLC = 8;
IF xNieuw THEN
	wRx := SHL(USINT_TO_WORD(fbRx.aData[1]), 8) OR USINT_TO_WORD(fbRx.aData[0]);		(* int16 Intel *)
	rSnelheid := INT_TO_REAL(WORD_TO_INT(wRx)) * 0.1;
	iStuurWagen := SINT_TO_INT(USINT_TO_SINT(fbRx.aData[2]));

	byRx := USINT_TO_BYTE(fbRx.aData[3]);
	usiModus := BYTE_TO_USINT(byRx AND 16#7F);
	xDisplayBestuurt := byRx.7;

	usiToestand := fbRx.aData[4];
	sToestand := aTOESTAND[MIN(usiToestand, 7)];

	byRx := USINT_TO_BYTE(fbRx.aData[5]);
	xRijdt := byRx.0;
	xBotsing := byRx.1;
	xNoodrem := byRx.2;
	xTimeOut := byRx.3;

	IF fbRx.aData[6] = 16#FF THEN
		rObstakel := -1.0;
	ELSE
		rObstakel := USINT_TO_REAL(fbRx.aData[6]);
	END_IF
END_IF

tonRx(	IN := NOT xNieuw,	PT := T_RX_TIMEOUT,	Q => ,	ET => );
xVerbonden := NOT tonRx.Q;
xCanFout := fbEnable.xError OR fbTx.xError OR fbRx.xError;
