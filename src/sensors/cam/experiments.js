/* sensors/cam/experiments.js — experimenten camera (uitleg u, opdracht q, antwoord a)
   Antwoorden gemeten met tests/probe-cam.mjs (cijfers afgerond). Elke opdracht gebruikt enkel wat in u staat. */
const L=['world','cam'],B={lidar:{preset:'lds'}};
const EXPS=[
 {t:'Rijstrookmarkering: dag, nat en nacht',set:{world:'highway',layout:L,view:'chase',...B,cam:{preset:'front'}},
  u:'Een rijstrookassistent zoekt in het camerabeeld de witte lijnen op de weg. Dat lukt goed zolang de lijn veel helderder is dan het asfalt (contrast). Een nat wegdek spiegelt: het asfalt glanst en de lijn lijkt minder wit. In het venster Camera zijn gevonden lijnen groen (goed) of oranje (zwak). De kwaliteit gaat van 0 (niet gevonden) tot 3 (zeer goed).',
  q:'Lees in <b>Meting</b> → Camera de afstand tot de lijn links en rechts en hun kwaliteit. Zet in het tabblad <b>Omgeving</b> <b>Nat wegdek</b> aan. Kies daarna in het tabblad <b>Sensor</b> → Camera het licht <b>Nacht</b>. Wat gebeurt er telkens met de lijnen?',
  a:'Droog overdag: ±1,75 m links en rechts, kwaliteit 3 (zeer goed). Nat wegdek: de lijnen worden nog gevonden, maar "zwak" (kwaliteit 1). Nat en nacht: beide lijnen "niet gevonden": de rijstrookassistent schakelt uit. Droog bij nacht lukt het nog wel (kwaliteit 2), want de koplampen verlichten de lijnen tot ±60 m.'},
 {t:'Geen diepte: de camera schat de afstand',set:{world:'parking',ped:{x:6,y:0.3},layout:L,view:'chase',...B,cam:{preset:'front'}},
  u:'Eén camera ziet geen diepte. Ze schat de afstand uit de hoogte van het object in het beeld: hoe kleiner, hoe verder. Daarvoor neemt ze een hoogte aan per soort object: een persoon 1,75 m, een voertuig 1,5 m. <span class="f">afstand<sub>geschat</sub> = afstand · H<sub>aangenomen</sub> / H<sub>werkelijk</sub></span>.',
  q:'Voor de wagen staat een kind van 1,1 m. Welke afstand schat de camera, en wat is de werkelijke afstand (<b>Meting</b> → Camera)? Kijk ook naar de bestelwagen rechts (2,5 m hoog). Bereken de verhouding met de formule.',
  a:'Het kind: geschat ±12 m, werkelijk 7,4 m. 1,75 / 1,1 = 1,6: de camera denkt dat het kind veel verder staat, en zou te laat remmen. De bestelwagen: geschat ±6,3 m, werkelijk 11 m (1,5 / 2,5 = 0,6): die lijkt dichter. Daarom gebruikt men een stereocamera (twee camera\'s, zoals twee ogen) of combineert men de camera met radar of lidar voor de afstand.'},
 {t:'Tegenlicht en een vuile voorruit',set:{world:'highway',layout:L,view:'chase',...B,cam:{preset:'front',light:'tegenlicht'}},
  u:'Een laagstaande zon recht voor de wagen verblindt de camera: het beeld wordt bleek, het contrast verdwijnt. Een vuile voorruit of lens maakt het beeld wazig en verlaagt het contrast nog verder.',
  q:'Welke lijnen en objecten vindt de camera bij tegenlicht? Zet het licht op <b>Dag</b> en de <b>vuile lens</b> op ongeveer 60 %. Wat verandert er tegenover een propere lens?',
  a:'Bij tegenlicht vindt de camera geen enkele lijn meer (kwaliteit 0); de auto\'s dichtbij herkent ze nog, met een lagere zekerheid. Met 60 % vuil worden de lijnen nog net gevonden maar "zwak", en daalt de zekerheid van de objecten. Radar en lidar hebben geen last van de zon: nog een reden voor sensorfusie.'},
 {t:'Mist: camera tegenover radar',set:{world:'highway',fog:1,layout:['world','cam','radar'],view:'chase',...B,radar:{preset:'lrr'},cam:{preset:'front'}},
  u:'In mist ziet een camera ongeveer even ver als een mens: in dichte mist een zestigtal meter. Radar (golflengte 4 mm) kijkt door de mist heen. De vrachtwagen rijdt ±73 m voor de wagen.',
  q:'Welke voertuigen herkent de camera in de dichte mist (<b>Meting</b> → Camera)? Ziet de radar de vrachtwagen? Zet de mist in het tabblad <b>Omgeving</b> op "geen" en vergelijk.',
  a:'In dichte mist (zicht ±67 m) herkent de camera de zwarte auto (15 m) en de auto voor ons (41 m), maar niet de vrachtwagen op 73 m. De radar ziet de vrachtwagen wel. Zonder mist herkent de camera ook de vrachtwagen, maar schat ze hem op ±27 m: veel te dichtbij, want hij is 4 m hoog. De radar meet de afstand rechtstreeks.'},
 {t:'Nacht: wie zie je nog?',set:{world:'street',ped:{x:30,y:1.2},layout:L,view:'chase',...B,cam:{preset:'front',light:'nacht'}},
  u:'\'s Nachts ziet de camera enkel wat de koplampen verlichten of wat zelf licht geeft. Een donker object geeft weinig licht terug. Een retroreflecterend verkeersbord kaatst het licht van de koplampen juist sterk terug.',
  q:'Het is nacht. De voetganger staat op ±30 m. Welke objecten herkent de camera (<b>Meting</b> → Camera)? Verplaats de voetganger met <b>Persoon plaatsen</b> naar ±20 m. Wordt hij nu herkend? Hoe zeker is de camera van de zwarte auto?',
  a:'Op 30 m wordt de voetganger niet herkend; op 20 m wel, met een lage zekerheid (±50 %). De zwarte auto op 27 m wordt net herkend (±40 %), de witte auto en het verkeersbord duidelijk. Een voetganger in donkere kleren is \'s nachts het moeilijkste geval: daarom hebben nieuwe wagens een radar of een infraroodcamera naast de gewone camera.'}
];
export default EXPS;
