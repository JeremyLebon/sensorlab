/* sensors/ultra/presets.js — voorbeelden en de plaats van de sensoren in de bumpers (voertuigframe, yaw in graden) */
export const PRESETS={
  pdc:{set:'both',rmax:2.5,hfov:70,vfov:40,freq:15,mountH:0.5},     // parkeerhulp: 4 voor + 4 achter
  apa:{set:'all',rmax:4.5,hfov:60,vfov:30,freq:10,mountH:0.5},      // parkeerassistent: + 2 zijsensoren om een vak te meten
  hcsr:{set:'front',rmax:4,hfov:30,vfov:30,freq:10,mountH:0.3}      // goedkope robotsensor (HC-SR04-klasse)
};
export const SENSORKEYS=['set','rmax','hfov','vfov','freq','mountH'];
// van links naar rechts gezien vanuit de bestuurder
export const SPOTS={
  front:[{id:'VLb',label:'Voor links buiten',x:-0.12,y:0.78,yaw:40},{id:'VLi',label:'Voor links binnen',x:0.04,y:0.28,yaw:5},
         {id:'VRi',label:'Voor rechts binnen',x:0.04,y:-0.28,yaw:-5},{id:'VRb',label:'Voor rechts buiten',x:-0.12,y:-0.78,yaw:-40}],
  rear: [{id:'ALb',label:'Achter links buiten',x:-4.55,y:0.78,yaw:140},{id:'ALi',label:'Achter links binnen',x:-4.70,y:0.28,yaw:175},
         {id:'ARi',label:'Achter rechts binnen',x:-4.70,y:-0.28,yaw:-175},{id:'ARb',label:'Achter rechts buiten',x:-4.55,y:-0.78,yaw:-140}],
  side: [{id:'ZL',label:'Zijkant links',x:-0.45,y:0.93,yaw:90},{id:'ZR',label:'Zijkant rechts',x:-0.45,y:-0.93,yaw:-90}]
};
export const SETS={front:['front'],rear:['rear'],both:['front','rear'],all:['front','rear','side']};
