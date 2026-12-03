/* sensors/ultra/controls.js — UI-schema van de ultrasone sensoren (tabblad Sensor); core/ui.js zet er "ultra." voor */
export default [
  {g:'Ultrasoon',items:[
   {k:'preset',t:'sel',label:'Voorbeeld',opts:[['pdc','Parkeerhulp, 4 voor + 4 achter'],['apa','Parkeerassistent, + 2 zijsensoren'],['hcsr','Goedkope robotsensor (1 rij voor)'],['custom','— eigen instelling —']]},
   {k:'set',t:'sel',label:'Sensoren',opts:[['front','Enkel voor'],['rear','Enkel achter'],['both','Voor en achter'],['all','Voor, achter en zijkant']]},
   {k:'rmax',label:'Bereik (vlakke muur)',min:1,max:6,step:0.1,u:' m',d:1},
   {k:'hfov',label:'Horizontale openingshoek',min:20,max:120,step:5,u:'°',d:0},
   {k:'vfov',label:'Verticale openingshoek',min:10,max:80,step:5,u:'°',d:0},
   {k:'freq',label:'Meetfrequentie per sensor',min:2,max:30,step:1,u:' Hz',d:0}]},
  {g:'Montage',note:'De sensoren zitten op vaste plaatsen in de bumpers (en de zijkant). Je kiest de hoogte.',items:[
   {k:'mountH',label:'Hoogte in de bumper',min:0.2,max:0.9,step:0.05,u:' m',d:2},
   {k:'dirt',label:'Vuil, sneeuw of ijs op de sensor',min:0,max:1,step:0.05,fmt:v=>v==0?'proper':Math.round(v*85)+' % demping'}]},
  {g:'Geluid',items:[
   {k:'temp',label:'Luchttemperatuur',min:-20,max:40,step:1,u:' °C',d:0},
   {k:'tempComp',t:'chk',label:'Temperatuurcompensatie (ECU kent de temperatuur)'},
   {k:'noise',label:'Meetruis (1σ)',min:0,max:0.05,step:0.005,u:' m',d:3}]},
  {g:'Weergave ultrasoon',items:[
   {k:'trilat',t:'chk',label:'Positie berekenen uit twee sensoren (trilateratie)'},
   {k:'show3d',t:'chk',label:'Kegels en metingen in de 3D-wereld'}]}
];
