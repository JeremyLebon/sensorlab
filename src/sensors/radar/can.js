/* sensors/radar/can.js — wat de radar op de CAN-bus zet (gewone CAN, 11-bit ID's 0x120–0x124; zie core/can.js en docs/can.md)
   Zoals een ACC-radar: een doel in de eigen rijstrook plus een objectlijst (de 4 dichtste detecties).
   Gefilterde detecties (stilstandfilter) worden niet verstuurd. Spookdoelen wel: de radar weet niet dat
   ze vals zijn. Dat is net het leerpunt. */
import {R} from './state.js';
import {fmod} from '../../core/util.js';

export const LANE=1.75;   // halve rijstrookbreedte voor het ACC-doel (m)
const D2=180/Math.PI;

const objFrame=i=>({id:0x121+i,name:'RADAR_OBJ_'+(i+1),desc:'Detectie '+(i+1)+' (gesorteerd op afstand, dichtste eerst)',sig:[
  {n:'afstand',label:'Afstand',b:0,len:2,s:0.01,u:'m'},
  {n:'hoek',label:'Hoek (0° = vooruit, + = links)',b:2,len:2,s:0.01,signed:true,u:'°'},
  {n:'vr',label:'Radiale snelheid (− = naderend)',b:4,len:2,s:0.01,signed:true,u:'m/s'},
  {n:'snr',label:'Signaal-ruisverhouding',b:6,len:1,s:0.5,u:'dB'},
  {n:'stil',label:'Stilstaand object (0/1)',b:7,len:1,s:1,u:''}]});

export function makeCan(getRes){
  return {
    hz:20, label:'Radar',
    frames:[
      {id:0x120,name:'RADAR_ACC',desc:'Dichtste doel in de eigen rijstrook (ACC-doel)',sig:[
        {n:'afstand',label:'Afstand tot het doel',b:0,len:2,s:0.01,u:'m'},
        {n:'vr',label:'Relatieve snelheid (− = naderend)',b:2,len:2,s:0.01,signed:true,u:'m/s'},
        {n:'lateraal',label:'Zijdelingse positie (+ = links)',b:4,len:2,s:0.01,signed:true,u:'m'},
        {n:'geldig',label:'Doel aanwezig (0/1)',b:6,len:1,s:1,u:''},
        {n:'aantal',label:'Aantal detecties',b:7,len:1,s:1,u:''}]},
      ...[0,1,2,3].map(objFrame)
    ],
    values(){
      const res=getRes(),dets=(res?res.dets:[]).filter(d=>!d.filtered).sort((a,b)=>a.t-b.t);
      const lane=dets.find(d=>d.vx>0&&Math.abs(d.vy)<LANE);
      const out={RADAR_ACC:lane?{afstand:lane.t,vr:lane.vr,lateraal:lane.vy,geldig:1,aantal:dets.length}
                              :{afstand:null,vr:null,lateraal:null,geldig:0,aantal:dets.length}};
      for(let i=0;i<4;i++){const d=dets[i];
        out['RADAR_OBJ_'+(i+1)]=d?{afstand:d.t,hoek:fmod(d.azv*D2+180,360)-180,vr:d.vr,snr:Math.max(0,d.snr),stil:d.stat?1:0}
                                 :{afstand:null,hoek:null,vr:null,snr:null,stil:null};}
      return out;
    },
    rate:()=>R.freq
  };
}
