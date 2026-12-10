(* PLC_PRG — voorbeeld: FB_SimRijden oproepen in een taak van 10…20 ms *)
PROGRAM PLC_PRG
VAR
	fbRijden	: FB_SimRijden;
END_VAR

fbRijden(	eChannel			:= ifmDevice.CAN_CHANNEL.CHAN_0,
			eBaudrate			:= ifmDevice.CAN_BAUDRATE.KBAUD_250,
			xF1					:= GVL_Toetsen.xF1,
			xF2					:= GVL_Toetsen.xF2,
			xF3					:= GVL_Toetsen.xF3,
			xF4					:= GVL_Toetsen.xF4,
			xF5					:= GVL_Toetsen.xF5,
			xF6					:= GVL_Toetsen.xF6,
			xUp					:= GVL_Toetsen.xUp,
			xDown				:= GVL_Toetsen.xDown,
			xLeft				:= GVL_Toetsen.xLeft,
			xRight				:= GVL_Toetsen.xRight,
			xReturn				:= GVL_Toetsen.xReturn,
			rGasStijgen			:= 40.0,
			rRemStijgen			:= 150.0,
			usiModusVraag		=> ,
			rGas				=> ,
			rRem				=> ,
			iStuur				=> ,
			xAchteruit			=> ,
			xNoodstop			=> ,
			xAEB				=> ,
			usiDoelKmh			=> ,
			xVerbonden			=> ,
			rSnelheid			=> ,
			iStuurWagen			=> ,
			usiModus			=> ,
			xDisplayBestuurt	=> ,
			usiToestand			=> ,
			sToestand			=> ,
			xRijdt				=> ,
			xBotsing			=> ,
			xNoodrem			=> ,
			xTimeOut			=> ,
			rObstakel			=> ,
			xCanFout			=> );

(* In de visualisatie: fbRijden.rSnelheid, fbRijden.sToestand, fbRijden.xNoodrem, … rechtstreeks tonen *)
