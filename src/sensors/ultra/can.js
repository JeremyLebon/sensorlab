/* sensors/ultra/can.js — wat de parkeersensoren op de CAN-bus zetten (gewone CAN, 11-bit ID's 0x130–0x132)
   Per sensor de gemeten afstand (uint16 × 0,01 m, 0xFFFF = geen echo), van links naar rechts. */
import {U} from './state.js';
import {SPOTS} from './presets.js';
const d16=(sp,b)=>({n:sp.id,label:sp.label,b,len:2,s:0.01,u:'m'});
export function makeCan(getRes){
  return {
    hz:15,label:'Ultrasoon',rate:()=>U.freq,
    frames:[
      {id:0x130,name:'US_VOOR',desc:'Gemeten afstand per sensor in de voorbumper, van links naar rechts',sig:SPOTS.front.map((sp,i)=>d16(sp,i*2))},
      {id:0x131,name:'US_ACHTER',desc:'Gemeten afstand per sensor in de achterbumper, van links naar rechts',sig:SPOTS.rear.map((sp,i)=>d16(sp,i*2))},
      {id:0x132,name:'US_ZIJ',desc:'Zijsensoren (parkeerassistent) en de luchttemperatuur die de ECU gebruikt',sig:[
        d16(SPOTS.side[0],0),d16(SPOTS.side[1],2),
        {n:'temp',label:'Luchttemperatuur',b:4,len:1,s:1,signed:true,u:'°C'},
        {n:'comp',label:'Temperatuurcompensatie aan (0/1)',b:5,len:1,s:1,u:''}]}
    ],
    values(){
      const m=getRes(),by={};for(const r of (m?m.res:[]))by[r.sp.id]=r.d;
      const f=ids=>Object.fromEntries(ids.map(sp=>[sp.id,by[sp.id]??null]));
      return {US_VOOR:f(SPOTS.front),US_ACHTER:f(SPOTS.rear),US_ZIJ:{...f(SPOTS.side),temp:U.temp,comp:U.tempComp?1:0}};
    }
  };
}
