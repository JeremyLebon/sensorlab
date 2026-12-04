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
import {W,trackFrame} from './world.js';

export const A={arb:[],win:-1,per:{},lvl:2,ey:null,eh:0,age:0,state:'uit',obst:null,ttc:null,vr:null,lat:'—',dPrev:null,vrEst:0,cmd:{acc:0,steer:0},why:''};
export const CONFIGS={
  // level 4: geen bestuurder; buiten het ODD (te weinig zicht) stopt de wagen zelf veilig. Level 2: de bestuurder moet overnemen.
  waymo:{label:'Waymo-stijl (lidar + radar + ultrasoon + camera + RTK)',level:4,use:{lidar:true,radar:true,ultra:true,gnss:true,cam:true},
    presets:{lidar:'os64',radar:'mrr',ultra:'pdc',gnss:'rtk',cam:'ring'}},
  tesla:{label:'Tesla-stijl (8 camera\'s, geen lidar of radar)',level:2,use:{lidar:false,radar:false,ultra:false,gnss:false,cam:true},presets:{cam:'ring'}},
  custom:{label:'— eigen keuze —'}
};
const HALF=1.15;   // halve breedte van het rijpad (wagen 1,84 m + marge)
export function inPathFn(){const k=Math.tan(EGO.steer||0)/WB;
  // circuit: het rijpad volgt de baan (op dezelfde afstand van de middellijn als de wagen), anders een boog volgens het stuur
  if(W.track){const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),f0=trackFrame(S.vx,S.vy);
    return (x,y)=>{if(!(x>0.05&&x<150&&Math.abs(y)<60))return false;const f=trackFrame(S.vx+x*c-y*s,S.vy+x*s+y*c);return Math.abs(f.d-f0.d)<HALF&&Math.abs(f.s-f0.s-x)<30;};}
  return (x,y)=>x>0.05&&x<150&&Math.abs(y-k*x*x/2)<HALF;}

export function autonomy(dt){
  const inPath=inPathFn(),list=[];
  A.per={};   // per sensor: aantal obstakels in het rijpad en het dichtste (voor het overzicht "Werking")
  for(const s of SENSORS)if(s.obstacles&&S.ause[s.id]){const mine=s.obstacles(inPath)||[];let near=null;
    for(const o of mine){list.push({...o,src:s.label});if(!near||o.x<near.x)near=o;}A.per[s.id]={n:mine.length,near};}
  list.sort((a,b)=>a.x-b.x);const ob=list[0]||null,v=Math.max(0,EGO.v);
  // relatieve snelheid: radar als die hetzelfde obstakel ziet, anders afgeleid uit de afstand (pas na 0,3 s volgen)
  let vr=null;if(ob){const rd=list.find(o=>o.vr!==undefined&&Math.abs(o.x-ob.x)<3&&Math.abs(o.y-ob.y)<1.5);if(rd)vr=rd.vr;}
  if(ob&&A.dPrev!==null&&Math.abs(ob.x-A.dPrev)<3&&dt>0){const raw=(ob.x-A.dPrev)/dt;A.vrEst+=(Math.max(-40,Math.min(40,raw))-A.vrEst)*Math.min(1,dt/0.3);A.age+=dt;}
  else{A.vrEst=0;A.age=0;}
  A.dPrev=ob?ob.x:null;const tracked=vr!==null||A.age>0.3;if(vr===null)vr=ob?A.vrEst:null;
  // rijden op zicht: niet sneller dan de wagen kan stoppen (0,5 s reactie + 7 m/s²) binnen de afstand waarop de beste
  // meetellende sensor een voetganger nog ziet (mist, regen, nacht). Bv. 21 m → 50 km/h, 40 m → 64 km/h.
  A.sight=null;A.sightSrc='';for(const s of SENSORS)if(s.sight&&S.ause[s.id]){const r=s.sight();if(A.sight===null||r>A.sight){A.sight=r;A.sightSrc=s.label;}}
  A.vmax=A.sight===null?S.speed:7*(-0.5+Math.sqrt(0.25+2*A.sight/7));const vsee=Math.min(S.speed,A.vmax);
  // bocht in zicht (camera op het circuit): niet sneller dan een dwarsversnelling van 4 m/s²
  const cr=S.ause.cam?SENSORS.find(q=>q.id==='cam'):null,cs=cr?cr.stats():null;let vcur=Infinity;
  if(cs&&cs.curve)vcur=cs.curve.v;
  const vset=Math.min(vsee,vcur),kmh=x=>Math.round(x*3.6)+' km/h',clip=a=>Math.max(-2.5,Math.min(1.5,a));
  // arbitrage: elke functie vraagt een versnelling, de laagste wint (min-select, de noodrem gaat altijd voor)
  const arb=[{f:'Snelheid houden',a:clip(0.6*(S.speed-v)),why:'ingesteld '+kmh(S.speed)}];
  if(vsee<S.speed-0.01)arb.push({f:'Rijden op zicht',a:clip(0.6*(vsee-v)),why:'zicht '+A.sight.toFixed(0)+' m ('+A.sightSrc+') → max '+kmh(vsee)});
  if(isFinite(vcur))arb.push({f:'Bocht',a:Math.max(-3,Math.min(1.5,0.6*(vcur-v))),why:'R '+cs.curve.R.toFixed(0)+' m → max '+kmh(vcur)});
  let acc=Math.max(vcur<vsee?-3:-2.5,Math.min(1.5,0.6*(vset-v)));A.state=vcur<vsee&&vcur<S.speed?'bocht':vsee<S.speed-0.3?'op zicht':'vrij';A.why=A.state==='bocht'?'bocht R '+cs.curve.R.toFixed(0)+' m → max '+Math.round(vcur*3.6)+' km/h':A.state==='op zicht'?'zicht '+A.sight.toFixed(0)+' m ('+A.sightSrc+') → max '+Math.round(vsee*3.6)+' km/h':'vrije weg';A.ttc=null;
  if(ob){const d=ob.x,clos=Math.max(0.01,-vr),ttc=vr<-0.3?d/clos:null,gap=3+1.8*v,stopD=v*v/(2*7)+2.5;A.ttc=ttc;
    if(S.aeb&&((tracked&&ttc!==null&&ttc<1.6)||(tracked&&d<stopD&&vr<-0.3)||d<1.2)){acc=-9;A.state='NOODREM';A.why=ob.name+' op '+d.toFixed(1)+' m';
      arb.push({f:'Noodrem (AEB)',a:-9,why:ob.name+' ('+ob.src+') op '+d.toFixed(1)+' m'+(ttc?', botstijd '+ttc.toFixed(1)+' s':'')});}
    else if(d<gap+25){const a2=0.25*(d-gap)+0.9*vr;arb.push({f:'Volgen (ACC)',a:Math.max(-5,Math.min(1.5,a2)),why:ob.name+' ('+ob.src+') op '+d.toFixed(1)+' m, gewenst '+gap.toFixed(0)+' m'});if(a2<acc){acc=Math.max(-5,a2);A.state=acc<-0.5?'remmen':'volgen';A.why=ob.name+' op '+d.toFixed(1)+' m';}}}
  A.obst=ob;A.vr=vr;
  // ODD (operational design domain): zicht = beste bereik van lidar of camera (radar alleen telt niet: een stilstaande
  // voetganger is voor radar niet te onderscheiden van een putdeksel of een bord). Level 4 onder 40 m: veilig stoppen op
  // de rechterstrook (minimal risk manoeuvre), terug rijden boven 55 m. Level 2 onder 25 m: de bestuurder neemt over.
  const lvl=(CONFIGS[S.acfg]||{}).level||2;
  if(EGO.mode==='auto'&&lvl===4){if(A.sight===null||A.sight<40)A.mrc=true;else if(A.sight>55)A.mrc=false;}else A.mrc=false;
  if(A.mrc){const lanes=W.lanes||[0];EGO.target=Math.min(...lanes);const there=W.track||Math.abs(S.vy-EGO.target)<0.4;
    const a3=Math.max(-2,Math.min(0.5,0.6*((there?0:Math.min(v,15))-v)));
    arb.push({f:'ODD: veilig stoppen',a:a3,why:'zicht '+(A.sight||0).toFixed(0)+' m < 40 m (level 4, geen bestuurder)'});
    if(A.state!=='NOODREM'){acc=Math.min(acc,a3);A.state='VEILIG STOPPEN';A.why='zicht '+(A.sight||0).toFixed(0)+' m < 40 m: buiten het ODD → '+(there?'stoppen':'naar de rechterstrook');}}
  // rijstrook houden
  let steer=0,ey=null,eh=EGO.yaw;A.lat='geen (rechtdoor)';
  // eerst de rijstrooklijnen van de camera (zoals in een echte wagen), anders de GNSS-positie t.o.v. de rijstrook
  const c=SENSORS.find(q=>q.id==='cam'),r=c&&S.ause.cam?c.stats():null;
  if(r&&r.lines){const L=r.lines.links,R=r.lines.rechts;let ctr=null;
    // twee lijnen op een normale rijstrookbreedte: het midden; anders de dichtste lijn ± een halve rijstrook
    if(L&&L.ok&&R&&R.ok&&L.off-R.off<(W.laneWidth||3.5)+1)ctr=(L.off+R.off)/2;else if(L&&L.ok&&(!R||!R.ok||L.off<-R.off))ctr=L.off-1.75;else if(R&&R.ok)ctr=R.off+1.75;
    // camera kent enkel de huidige rijstrook: bij een gevraagde rijstrookwissel (◀/▶) neemt GNSS over
    if(ctr!==null&&(W.track||Math.abs(EGO.target-S.vy)<1.2)){ey=-ctr;if(r.heading!==undefined)eh=-r.heading*Math.PI/180;A.lat='camera (rijstrooklijnen)';}}
  const g=SENSORS.find(q=>q.id==='gnss'),gs=g&&S.ause.gnss?g.stats():null;
  let kff=r&&r.curv!==undefined&&ey!==null?r.curv:0;   // kromming van de bocht (circuit): voorwaartse sturing
  if(ey===null&&gs&&gs.est&&gs.est.err!=null){const tf=trackFrame(gs.est.x,gs.est.y);
    if(tf){ey=tf.d-EGO.target;eh=Math.atan2(Math.sin(gs.est.h-tf.h),Math.cos(gs.est.h-tf.h));kff=tf.k;}else{ey=gs.est.y-EGO.target;eh=gs.est.h;}A.lat='GNSS ('+gs.est.src+')';}
  // de wereld heeft rijstrooklijnen, maar de camera vindt ze niet (regen, mist, nacht) en er is geen GNSS: overnemen!
  const noLines=ey===null&&r&&r.lines&&(r.lines.links||r.lines.rechts),blind=lvl===2&&A.sight!==null&&A.sight<25;
  A.takeover=EGO.mode==='auto'&&!A.mrc&&(noLines||blind);
  if(A.takeover)arb.push({f:'Overnemen',a:v>0.1?-2:0,why:noLines?'camera vindt de rijstrooklijnen niet':'zicht '+A.sight.toFixed(0)+' m < 25 m (level 2)'});
  A.arb=arb;A.lvl=lvl;
  if(A.takeover){if(A.state!=='NOODREM'){acc=Math.min(acc,v>0.1?-2:0);A.state='OVERNEMEN';
      A.why=noLines?'camera ziet de rijstrooklijnen niet: bestuurder moet overnemen':'zicht '+A.sight.toFixed(0)+' m < 25 m: bestuurder moet overnemen';}
    if(ey===null){A.cmd={acc,steer:0};A.lat='geen: camera vindt de lijnen niet';A.ey=null;markWin(acc);return A.cmd;}}
  A.ey=ey;A.eh=eh;
  if(ey!==null&&v>0.5){const Ld=Math.max(7,1.1*v),alpha=Math.atan2(-ey,Ld)-eh;steer=Math.atan(2*WB*Math.sin(alpha)/Ld)+Math.atan(WB*kff);}
  A.cmd={acc,steer};markWin(acc);return A.cmd;
}
// welke functie bepaalt de versnelling? (de noodrem gaat voor, anders de laagste vraag)
function markWin(acc){let w=-1;A.arb.forEach((e,i)=>{if(w<0&&Math.abs(e.a-acc)<1e-6)w=i;});
  if(w<0){let m=1e9;A.arb.forEach((e,i)=>{if(e.a<m){m=e.a;w=i;}});}A.win=w;}
export function resetAutonomy(){A.arb=[];A.win=-1;A.per={};A.state='uit';A.obst=null;A.dPrev=null;A.vrEst=0;A.age=0;A.cmd={acc:0,steer:0};}
