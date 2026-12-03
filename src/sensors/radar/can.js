/* sensors/radar/can.js — wat de radar op de CAN-bus zet (J1939-stijl, zie core/can.js en docs/can.md)
   Zoals een ACC-radar: een doel in de eigen rijstrook plus een objectlijst (de 4 dichtste detecties).
   Gefilterde detecties (stilstandfilter) worden niet verstuurd. Spookdoelen wel: de radar weet niet dat
   ze vals zijn. Dat is net het leerpunt. */
import {R} from './state.js';
import {fmod} from '../../core/util.js';

export const LANE=1.75;   // halve rijstrookbreedte voor het ACC-doel (m)
const D2=180/Math.PI;

const objFrame=i=>({pgn:0xFF21+i,name:'RADAR_OBJ_'+(i+1),desc:'Detectie '+(i+1)+' (gesorteerd op afstand, dichtste eerst)',sig:[
  {n:'afstand',label:'Afstand',b:0,len:2,s:0.01,o:0,u:'m'},
  {n:'hoek',label:'Hoek (0° = vooruit, + = links)',b:2,len:2,s:0.01,o:-180,u:'°'},
  {n:'vr',label:'Radiale snelheid (− = naderend)',b:4,len:2,s:0.01,o:-320,u:'m/s'},
  {n:'snr',label:'Signaal-ruisverhouding',b:6,len:1,s:0.5,o:0,u:'dB'},
  {n:'stil',label:'Stilstaand object (0/1)',b:7,len:1,s:1,o:0,u:''}]});

export function makeCan(getRes){
  return {
    sa:0x41, hz:20, label:'Radar',
    frames:[
      {pgn:0xFF20,name:'RADAR_ACC',desc:'Dichtste doel in de eigen rijstrook (ACC-doel)',sig:[
        {n:'afstand',label:'Afstand tot het doel',b:0,len:2,s:0.01,o:0,u:'m'},
        {n:'vr',label:'Relatieve snelheid (− = naderend)',b:2,len:2,s:0.01,o:-320,u:'m/s'},
        {n:'lateraal',label:'Zijdelingse positie (+ = links)',b:4,len:2,s:0.01,o:-320,u:'m'},
        {n:'geldig',label:'Doel aanwezig (0/1)',b:6,len:1,s:1,o:0,u:''},
        {n:'aantal',label:'Aantal detecties',b:7,len:1,s:1,o:0,u:''}]},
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
