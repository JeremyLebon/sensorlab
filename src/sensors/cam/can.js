/* sensors/cam/can.js — wat de camera op de CAN-bus zet (gewone CAN, 11-bit ID's 0x160–0x162) */
import {K} from './state.js';
const CLS={voertuig:1,persoon:2,dier:3,motor:4,verkeersbord:5};
export function makeCan(getRes){
  return {
    hz:15,label:'Camera',rate:()=>K.freq,
    frames:[
      {id:0x160,name:'CAM_LKA',desc:'Rijstrook: afstand tot de lijn links en rechts, kwaliteit (0 niet gevonden … 3 zeer goed), hoek t.o.v. de rijstrook',sig:[
        {n:'links',label:'Afstand tot de lijn links',b:0,len:2,s:0.01,signed:true,u:'m'},
        {n:'rechts',label:'Afstand tot de lijn rechts',b:2,len:2,s:0.01,signed:true,u:'m'},
        {n:'qL',label:'Kwaliteit links',b:4,len:1,s:1,u:''},
        {n:'qR',label:'Kwaliteit rechts',b:5,len:1,s:1,u:''},
        {n:'hoek',label:'Hoek t.o.v. de rijstrook',b:6,len:2,s:0.01,signed:true,u:'°'}]},
      {id:0x161,name:'CAM_OBJ',desc:'Dichtste herkende object vóór de wagen (klasse 1 voertuig, 2 persoon, 3 dier, 4 motor, 5 bord)',sig:[
        {n:'klasse',label:'Klasse',b:0,len:1,s:1,u:''},
        {n:'afstand',label:'Geschatte afstand',b:1,len:2,s:0.01,u:'m'},
        {n:'lateraal',label:'Zijdelingse positie (+ = links)',b:3,len:2,s:0.01,signed:true,u:'m'},
        {n:'zekerheid',label:'Zekerheid',b:5,len:1,s:1,u:'%'},
        {n:'aantal',label:'Aantal herkende objecten',b:6,len:1,s:1,u:''}]},
      {id:0x162,name:'CAM_STATUS',desc:'Licht (0 dag, 1 nacht, 2 tegenlicht), zicht en waarschuwing rijstrook verlaten (1 links, 2 rechts)',sig:[
        {n:'licht',label:'Licht',b:0,len:1,s:1,u:''},
        {n:'zicht',label:'Zicht',b:1,len:2,s:1,u:'m'},
        {n:'ldw',label:'Rijstrook verlaten',b:3,len:1,s:1,u:''}]}
    ],
    values(){const r=getRes();if(!r)return {};
      const L=r.lines.links,R=r.lines.rechts,o=r.objs.find(x=>x.cls!=='verkeersbord');
      return {CAM_LKA:{links:L&&L.ok?L.off:null,rechts:R&&R.ok?R.off:null,qL:L?L.level:0,qR:R?R.level:0,hoek:r.heading??null},
        CAM_OBJ:o?{klasse:CLS[o.cls],afstand:o.est,lateraal:o.lat,zekerheid:Math.round(o.conf*100),aantal:r.objs.length}:{klasse:0,afstand:null,lateraal:null,zekerheid:0,aantal:0},
        CAM_STATUS:{licht:{dag:0,nacht:1,tegenlicht:2}[K.light],zicht:Math.round(r.V),ldw:r.ldw}};}
  };
}
