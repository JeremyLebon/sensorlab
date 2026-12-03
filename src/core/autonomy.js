/* core/autonomy.js — autonome modus: rijden en remmen op basis van de sensoren (didactisch vereenvoudigd)

   Elke sensor met een functie obstacles(inPath) levert de obstakels die hij ziet in het rijpad (voertuigframe,
   x vooruit vanaf de voorbumper, y links): [{x, y, vr?, name, src}]. Enkel sensoren die in de configuratie aanstaan
   (S.ause) tellen mee: met "Tesla" (enkel camera) of "Waymo" (lidar, radar, ultrasoon, camera, RTK) ziet de wagen
   dus niet hetzelfde.
   Lengte: cruise naar S.speed, volgen met 1,8 s tussenafstand (ACC), noodrem bij een botstijd (TTC) < 1,6 s of als
   de remafstand bij 7 m/s² het obstakel bereikt. Relatieve snelheid: van de radar als die het obstakel ziet,
   anders uit de verandering van de afstand.
   Breedte: rijstrook houden met pure pursuit naar het midden van de gekozen rijstrook (EGO.target). De positie komt
   van GNSS (fix of dead reckoning) als die meetelt, anders uit de rijstrooklijnen van de camera. */
import {S,EGO} from './state.js';
import {SENSORS} from './sensors.js';
import {WB} from './drive.js';

export const A={age:0,state:'uit',obst:null,ttc:null,vr:null,lat:'—',dPrev:null,vrEst:0,cmd:{acc:0,steer:0},why:''};
export const CONFIGS={
  waymo:{label:'Waymo-stijl (lidar + radar + ultrasoon + camera + RTK)',use:{lidar:true,radar:true,ultra:true,gnss:true,cam:true},
    presets:{lidar:'os64',radar:'mrr',ultra:'pdc',gnss:'rtk',cam:'front'}},
  tesla:{label:'Tesla-stijl (enkel camera)',use:{lidar:false,radar:false,ultra:false,gnss:false,cam:true},presets:{cam:'front'}},
  custom:{label:'— eigen keuze —'}
};
const HALF=1.15;   // halve breedte van het rijpad (wagen 1,84 m + marge)
export function inPathFn(){const k=Math.tan(EGO.steer||0)/WB;return (x,y)=>x>0.05&&x<150&&Math.abs(y-k*x*x/2)<HALF;}

export function autonomy(dt){
  const inPath=inPathFn(),list=[];
  for(const s of SENSORS)if(s.obstacles&&S.ause[s.id])for(const o of s.obstacles(inPath)||[])list.push({...o,src:s.label});
  list.sort((a,b)=>a.x-b.x);const ob=list[0]||null,v=Math.max(0,EGO.v);
  // relatieve snelheid: radar als die hetzelfde obstakel ziet, anders afgeleid uit de afstand (pas na 0,3 s volgen)
  let vr=null;if(ob){const rd=list.find(o=>o.vr!==undefined&&Math.abs(o.x-ob.x)<3&&Math.abs(o.y-ob.y)<1.5);if(rd)vr=rd.vr;}
  if(ob&&A.dPrev!==null&&Math.abs(ob.x-A.dPrev)<3&&dt>0){const raw=(ob.x-A.dPrev)/dt;A.vrEst+=(Math.max(-40,Math.min(40,raw))-A.vrEst)*Math.min(1,dt/0.3);A.age+=dt;}
  else{A.vrEst=0;A.age=0;}
  A.dPrev=ob?ob.x:null;const tracked=vr!==null||A.age>0.3;if(vr===null)vr=ob?A.vrEst:null;
  let acc=Math.max(-2.5,Math.min(1.5,0.6*(S.speed-v)));A.state='vrij';A.why='vrije weg';A.ttc=null;
  if(ob){const d=ob.x,clos=Math.max(0.01,-vr),ttc=vr<-0.3?d/clos:null,gap=3+1.8*v,stopD=v*v/(2*7)+2.5;A.ttc=ttc;
    if(S.aeb&&((tracked&&ttc!==null&&ttc<1.6)||(tracked&&d<stopD&&vr<-0.3)||d<1.2)){acc=-9;A.state='NOODREM';A.why=ob.name+' op '+d.toFixed(1)+' m';}
    else if(d<gap+25){const a2=0.25*(d-gap)+0.9*vr;if(a2<acc){acc=Math.max(-5,a2);A.state=acc<-0.5?'remmen':'volgen';A.why=ob.name+' op '+d.toFixed(1)+' m';}}}
  A.obst=ob;A.vr=vr;
  // rijstrook houden
  let steer=0,ey=null,eh=EGO.yaw;A.lat='geen (rechtdoor)';
  // eerst de rijstrooklijnen van de camera (zoals in een echte wagen), anders de GNSS-positie t.o.v. de rijstrook
  const c=SENSORS.find(q=>q.id==='cam'),r=c&&S.ause.cam?c.stats():null;
  if(r&&r.lines){const L=r.lines.links,R=r.lines.rechts;let ctr=null;
    // twee lijnen op een normale rijstrookbreedte: het midden; anders de dichtste lijn ± een halve rijstrook
    if(L&&L.ok&&R&&R.ok&&L.off-R.off<4.5)ctr=(L.off+R.off)/2;else if(L&&L.ok&&(!R||!R.ok||L.off<-R.off))ctr=L.off-1.75;else if(R&&R.ok)ctr=R.off+1.75;
    // camera kent enkel de huidige rijstrook: bij een gevraagde rijstrookwissel (◀/▶) neemt GNSS over
    if(ctr!==null&&Math.abs(EGO.target-S.vy)<1.2){ey=-ctr;if(r.heading!==undefined)eh=-r.heading*Math.PI/180;A.lat='camera (rijstrooklijnen)';}}
  const g=SENSORS.find(q=>q.id==='gnss'),gs=g&&S.ause.gnss?g.stats():null;
  if(ey===null&&gs&&gs.est&&gs.est.err!=null){ey=gs.est.y-EGO.target;eh=gs.est.h;A.lat='GNSS ('+gs.est.src+')';}
  if(ey!==null&&v>0.5){const Ld=Math.max(7,1.1*v),alpha=Math.atan2(-ey,Ld)-eh;steer=Math.atan(2*WB*Math.sin(alpha)/Ld);}
  A.cmd={acc,steer};return A.cmd;
}
export function resetAutonomy(){A.state='uit';A.obst=null;A.dPrev=null;A.vrEst=0;A.age=0;A.cmd={acc:0,steer:0};}
