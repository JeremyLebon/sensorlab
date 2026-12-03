/* sensors/imu/experiments.js — experimenten IMU (uitleg u, opdracht q, antwoord a)
   Antwoorden gemeten met tests/probe-imu.mjs (cijfers afgerond). Elke opdracht gebruikt enkel wat in u staat. */
const L=['world','imu'];
const EXPS=[
 {t:'Rijstrookwissel: dwarsversnelling en gierhoeksnelheid',set:{world:'highway',speed:30,drive:true,layout:L,view:'chase',lidar:{preset:'lds'},imu:{preset:'mems',vib:false}},
  u:'Een IMU (inertial measurement unit) bevat een versnellingsmeter (3 assen) en een gyro die de draaisnelheid meet. Bij een rijstrookwissel duwt de wagen zijwaarts: de versnellingsmeter meet een dwarsversnelling a<sub>y</sub>, de gyro een gierhoeksnelheid ω<sub>z</sub> (draaien rond de verticale as). Voor een wagen die een bocht volgt geldt <span class="f">a<sub>y</sub> = v · ω</span> (ω in rad/s; 1 rad/s = 57,3 °/s).',
  q:'De wagen rijdt 108 km/h (30 m/s). Klik op <b>◀ strook</b> en kijk naar het venster IMU. Lees in <b>Meting</b> → IMU de grootste dwarsversnelling en de gierhoeksnelheid op het piekmoment. Controleer <span class="f">a<sub>y</sub> = v · ω</span>.',
  a:'De dwarsversnelling piekt rond 3,3 m/s² (0,34 g), de gierhoeksnelheid rond 6 °/s. Controle: 6,2 °/s = 0,108 rad/s, en 30 · 0,108 = 3,2 m/s². Dat klopt. Een ESP-systeem vergelijkt net deze twee waarden met de stuurhoek om te zien of de wagen slipt.'},
 {t:'Scheef gemonteerd: een versnelling die er niet is',set:{world:'street',layout:L,view:'top',imu:{preset:'mems',pitchErr:2}},
  u:'De versnellingsmeter meet ook de zwaartekracht (9,81 m/s² omhoog). Staat de IMU een beetje scheef, dan komt een deel van die zwaartekracht in de x- of y-as terecht: <span class="f">a<sub>x</sub> = g · sin(θ)</span>. De ECU kan dat niet onderscheiden van een echte versnelling.',
  q:'De wagen staat stil, maar de IMU is 2° achterover gemonteerd. Wat meet de versnellingsmeter in x (<b>Meting</b> → IMU)? Welke helling berekent de IMU? Zet de pitch-fout terug op 0°.',
  a:'a<sub>x</sub> ≈ 0,34 m/s² terwijl de wagen stilstaat (9,81 · sin 2° = 0,34), en de IMU berekent een helling van 2°. De ECU zou denken dat de wagen versnelt, of op een helling staat. Daarom wordt een IMU na de montage gekalibreerd: op een vlakke vloer slaat de ECU de nulstand op.'},
 {t:'Bias van de gyro: de koers loopt weg',set:{world:'street',layout:L,view:'top',imu:{preset:'cheap'}},
  u:'Een goedkope gyro meet ook in rust een kleine draaisnelheid: de bias (hier 0,5 °/s). Wie de gyro integreert om de koers te kennen, telt die bias elke seconde op: <span class="f">koersfout = bias · t</span>. Staat de wagen stil, dan weet de ECU dat de echte draaisnelheid 0 is en kan ze de bias schatten (in het Engels zero-velocity update).',
  q:'De wagen staat stil. Zet het venster IMU op <b>60 s</b> en kijk naar de koersfout na ongeveer 20 s. Zet daarna in het tabblad <b>Sensor</b> → IMU <b>Bias van de gyro schatten bij stilstand</b> aan en kijk weer 20 s. Groeit de koersfout nog?',
  a:'Zonder schatting loopt de koersfout op tot ±10° na 20 s (0,5 °/s · 20 s), ook al staat de wagen stil. Met de schatting blijft de fout onder 1°: na een paar seconden kent de ECU de bias (±0,47 °/s) en trekt ze die af. Daarom laten veel systemen de wagen even stilstaan na het starten, en kalibreren ze de gyro bij elke stilstand opnieuw.'},
 {t:'Trillingen en een filter',set:{world:'highway',speed:30,drive:true,layout:L,view:'chase',lidar:{preset:'lds'},imu:{preset:'mems',vib:true}},
  u:'Tijdens het rijden trillen motor, banden en wegdek mee in de meting. Een laagdoorlaatfilter laat trage veranderingen door en dempt snelle trillingen. Een filter heeft wel een prijs: hoe lager de kantelfrequentie, hoe trager en hoe vlakker de gefilterde meting een snelle verandering volgt.',
  q:'Klik op <b>◀ strook</b> en lees de grootste dwarsversnelling. Zet daarna het <b>Laagdoorlaatfilter</b> aan met een kantelfrequentie van 1 Hz, klik op <b>strook ▶</b> en vergelijk de piek en de vorm in het venster IMU met de grijze (werkelijke) lijn.',
  a:'Zonder filter is de lijn rafelig door de trillingen, met een piek van ±3,5 m/s² (werkelijk ±3,2). Met een filter van 1 Hz is de lijn glad, maar de piek is maar ±2,2 m/s² en komt later dan de werkelijke. Een te sterk filter maakt een ESP of airbag te traag; daarom kiest men per toepassing een andere kantelfrequentie.'}
];
export default EXPS;
