/* sensors/cam/model.js — camera met rijstrook- en objectdetectie (didactisch vereenvoudigd)

   Het beeld zelf wordt echt gerenderd (view.js). De detectie is een model, geen beeldverwerking:
   - Zicht: mist beperkt het zicht (zelfde mist als in de 3D-wereld), 's nachts reikt de verlichting ±60 m,
     tegenlicht verblindt, een vuile lens en regen verlagen het contrast.
   - Rijstrookmarkering: de dichtste lijn links en rechts van de camera. Kwaliteit = contrast (nat wegdek: veel
     lager, zeker 's nachts) × zicht × lens; onderbroken lijnen iets minder dan doorlopende.
   - Objecten: herkend binnen een bereik per klasse (voertuig verder dan persoon), korter bij nacht, mist, regen.
     Een donker object 's nachts nog korter. Verborgen achter een ander object = niet gezien.
   - Afstand: een monocamera ziet geen diepte. Ze schat de afstand uit de hoogte in het beeld en een aangenomen
     hoogte per klasse (persoon 1,75 m, voertuig 1,5 m): afstand_geschat = afstand · H_aangenomen / H_werkelijk. */
import {S,EGO} from '../../core/state.js';
import {W,WORLDS,groundH,terrainClear,trackFrame} from '../../core/world.js';
import {curveSpeed} from '../../worlds/track.js';
import {gauss} from '../../core/util.js';
import {mountPose} from '../../core/vehicle.js';
import {K} from './state.js';
import {classify} from './presets.js';

const D2R=Math.PI/180;
/* Licht: S.light (dag, laag = laagstaande zon, nacht) en S.sunAz (richting van zon/maan) gelden voor de hele wereld.
   Elke camera krijgt zijn eigen licht: kijkt ze binnen haar beeldhoek + 10° naar een laagstaande zon → tegenlicht.
   's Nachts: vooruit helpen de koplampen; een camera opzij of achteraan heeft enkel straatlicht en maanlicht. */
export function camLight(yaw,hfov){if(S.light==='nacht')return 'nacht';if(EXP.inside)return 'dag';
  if(S.light==='laag'){const a=Math.abs(Math.atan2(Math.sin((S.sunAz||0)*D2R-yaw),Math.cos((S.sunAz||0)*D2R-yaw)))/D2R;if(a<hfov/2+10)return 'tegenlicht';}
  return 'dag';}
export function lightTab(key,fwd){if(key!=='nacht')return LIGHT[key];const m=parseFloat(S.moon)||0;
  return fwd?{label:'Nacht (koplampen)',q:LIGHT.nacht.q,obj:LIGHT.nacht.obj*(1+0.3*m),range:LIGHT.nacht.range*(1+0.3*m)}
    :{label:'Nacht (opzij: enkel maanlicht)',q:0.5,obj:0.15+0.25*m,range:25+35*m};}
const isFwd=yaw=>Math.abs(Math.atan2(Math.sin(yaw-EGO.yaw),Math.cos(yaw-EGO.yaw)))<60*D2R;
export const LIGHT={dag:{label:'Dag',q:1,obj:1,range:400},nacht:{label:'Nacht (koplampen)',q:0.7,obj:0.45,range:60},tegenlicht:{label:'Tegenlicht (laagstaande zon)',q:0.35,obj:0.5,range:400}};
export const visibility=()=>S.fog>0?Math.min(400,3/(S.fog*0.045)):400;      // afstand (m) waar alles in de mist verdwenen is (scene: FogExp2)
// in mist moet een object genoeg contrast hebben: een voetganger tot de helft van die afstand, een voertuig (lichten) tot 70 %
const FOGK={persoon:0.5,dier:0.5,motor:0.6,voertuig:0.7,verkeersbord:0.9};
export function camPose(){const P=mountPose(K),c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),pt=EGO.pitch||0;
  return {x:S.vx+P.x*c-P.y*s,y:S.vy+P.x*s+P.y*c,h:(EGO.z||0)+P.x*Math.tan(pt)+K.mountH,yaw:EGO.yaw+P.yaw,pitch:pt*Math.cos(P.yaw)};}

// lijnen van de rijstrookmarkering (y in de wereld) uit de wereld zelf
let linesFor=null,LINES=[];
function laneLines(){if(linesFor===W)return LINES;linesFor=W;const d=[],so=[],w=WORLDS[W.ground];if(w&&w.marks)w.marks(d,so,W);
  // onderbroken lijn = dezelfde y komt telkens terug (een zebrapad niet)
  const cnt=new Map();for(const q of d)if(q[2]>q[3]){const y=+q[1].toFixed(2);cnt.set(y,(cnt.get(y)||0)+1);}
  const m=new Map();for(const [y,c] of cnt)if(c>=3)m.set(y,true);for(const q of so)m.set(+q[0].toFixed(2),false);
  LINES=[...m].map(([y,dashed])=>({y,dashed})).sort((a,b)=>a.y-b.y);return LINES;}
export function lensF(){return (1-0.8*K.dirt)*(1-0.5*S.rain);}     // vuil en regendruppels op de voorruit (ruitenwissers helpen maar half)
// contrast van de markering: een natte weg spiegelt (ook bij regen zonder de knop Nat), mist maakt alles grijzer
export function lineContrast(){const wet=Math.max(S.wet?1:0,S.rain);return (1-(S.light==='nacht'?0.7:0.45)*wet)*(1-0.4*S.fog);}
// tot waar herkent de camera een voetganger (m)? gebruikt door de autonome modus (rijden op zicht)
// zicht van de camera die vooruit kijkt (bij 8 camera's: de hoofdcamera); een camera die niet vooruit kijkt ziet niets vóór de wagen
export function sightRange(){const rig=K.rig==='ring',yaw=EGO.yaw+(rig?0:mountPose(K).yaw),hf=rig?50:K.hfov;if(!isFwd(yaw))return 0;
  const L=lightTab(camLight(yaw,hf),true);return Math.min(60*L.obj*lensF()*expF(),visibility()*FOGK.persoon);}
/* Automatische belichting: licht van de omgeving (onder een dak of in een tunnel ±30 %) tegenover de belichting
   van de camera, die zich traag aanpast (±1,5 s). b = licht / belichting: < 1 te donker (zwart gat aan de
   tunnelingang), > 1 overbelicht (verblinding aan de uitgang). */
export const EXP={scene:1,exp:1,b:1,inside:false};
function roofAbove(x,y,h){for(const o of W.objs)for(const q of o.parts)if(q.s==='box'&&q.z0+groundH(q.cx)>h&&q.z0+groundH(q.cx)<h+12){const px=x-(q.cx+o.dx),py=y-q.cy,c=Math.cos(q.yaw||0),s=Math.sin(q.yaw||0);
  if(Math.abs(px*c+py*s)<=q.lx/2&&Math.abs(-px*s+py*c)<=q.ly/2)return true;}return false;}
export function updateExposure(dt){const cp=camPose();EXP.inside=roofAbove(cp.x,cp.y,cp.h);
  const out=S.light==='nacht'?0.25:1,inn=S.light==='nacht'?0.35:0.3;EXP.scene=EXP.inside?inn:out;
  const k=Math.min(1,dt/1.5);EXP.exp=Math.exp(Math.log(EXP.exp)+(Math.log(EXP.scene)-Math.log(EXP.exp))*k);EXP.b=EXP.scene/EXP.exp;}
export const expF=()=>{const b=EXP.b;return Math.max(0.1,b<1?b:1/b);};
export function resetExposure(){EXP.exp=EXP.scene=S.light==='nacht'?0.25:1;EXP.b=1;}   // al aangepast aan het licht buiten

function segHit(ox,oy,dx,dy,len,p){if(p.k===0){const ex=p.x2-p.x1,ey=p.y2-p.y1,den=dx*ey-dy*ex;if(Math.abs(den)<1e-12)return -1;const wx=p.x1-ox,wy=p.y1-oy,t=(wx*ey-wy*ex)/den,u=(wx*dy-wy*dx)/den;return u<0||u>1||t<0.3||t>len?-1:t;}
  const fx=ox-p.cx,fy=oy-p.cy,b=fx*dx+fy*dy,c=fx*fx+fy*fy-p.r*p.r,disc=b*b-c;if(disc<0)return -1;const t=-b-Math.sqrt(disc);return t<0.3||t>len?-1:t;}

export function detect(rng){
  const cp=camPose(),fwd=isFwd(cp.yaw),key=camLight(cp.yaw,K.hfov),L=lightTab(key,fwd),V=visibility(),lf=lensF()*expF(),out={cp,V,lines:{},objs:[],ldw:0,exp:EXP.b,inside:EXP.inside,light:key,lightLabel:L.label};
  // --- rijstrookmarkering (enkel vooruitkijkende camera's) ---
  // circuit: de kantlijnen liggen evenwijdig met de middellijn (trackFrame), niet met x
  const tf=trackFrame(cp.x,cp.y);
  if(K.lanes&&fwd){const ls=laneLines();let left=ls.find(l=>l.y>cp.y),right=[...ls].reverse().find(l=>l.y<cp.y);
    if(tf){const h=W.laneWidth/2;left={y:cp.y+h-tf.d,dashed:false};right={y:cp.y-h-tf.d,dashed:false};}
    // heuvel: de weg verdwijnt achter de top
    let tr=400;if(W.profile)for(let d=5;d<120;d+=2.5){const x=cp.x+d*Math.cos(cp.yaw);if(!terrainClear(cp.x,cp.h,x,groundH(x))){tr=d;break;}}
    const contrast=lineContrast(),reach=Math.min(V,L.range,tr);
    for(const [side,l] of [['links',left],['rechts',right]]){if(!l){out.lines[side]=null;continue;}
      let q=contrast*L.q*lf*(l.dashed?0.85:1)*Math.min(1,Math.min(reach,V*0.5)/40);
      const ok=q>=0.35,off=l.y-cp.y;
      out.lines[side]={q,ok,level:q>0.75?3:q>0.5?2:ok?1:0,off:ok?off+gauss(rng)*0.03/Math.max(q,0.2):null,trueOff:off,dashed:l.dashed,reach:ok?Math.min(60,reach)*q:0};}
    // waarschuwing (LDW): een gedetecteerde lijn ligt binnen 1 m van de camera = het wiel raakt de lijn
    for(const side of ['links','rechts']){const l=out.lines[side];if(l&&l.ok&&Math.abs(l.trueOff)<1.0)out.ldw=side==='links'?1:2;}
    const dh=tf?Math.atan2(Math.sin(EGO.yaw-tf.h),Math.cos(EGO.yaw-tf.h)):EGO.yaw;out.heading=-dh/D2R+gauss(rng)*0.1;
    if(tf){out.curv=tf.k;out.curve=curveSpeed(tf.n,Math.min(120,reach));}}
  // --- objecten ---
  if(K.objects){const ch=Math.cos(cp.yaw),sh=Math.sin(cp.yaw),half=K.hfov/2*D2R;
    for(const o of W.objs){const cl=classify(o.name);if(!cl)continue;
      // middelpunt en hoogte uit de onderdelen
      let sx=0,sy=0,n=0,H=0;for(const p of o.parts){const cx=p.s==='wall'?(p.x1+p.x2)/2:p.cx,cy=p.s==='wall'?(p.y1+p.y2)/2:p.cy;sx+=cx;sy+=cy;n++;H=Math.max(H,p.z1);}
      if(!n)continue;const ox=sx/n+o.dx,oy=sy/n+(o.dy||0),dx=ox-cp.x,dy=oy-cp.y,d=Math.hypot(dx,dy);
      const fwdD=dx*ch+dy*sh,lat=-dx*sh+dy*ch;if(fwdD<1)continue;if(Math.abs(Math.atan2(lat,fwdD))>half)continue;
      const base={voertuig:120,persoon:60,dier:40,motor:90,verkeersbord:80}[cl.c];
      let range=base*L.obj*lf*(K.rangeK||1);if(key==='nacht'&&o.rho<0.1&&cl.c!=='verkeersbord')range*=0.5;if(cl.c==='verkeersbord'&&key==='nacht'&&o.rho>1)range=base*(K.rangeK||1);
      range=Math.min(range,V*(FOGK[cl.c]||0.6));if(d>range)continue;
      // verborgen achter een ander (hoger dan 1 m) object?
      const ux=dx/d,uy=dy/d;let hid=false;
      for(const p of W.prims){if(p.o===o||p.z1<1.0||p.z0>cp.h+1)continue;const t=segHit(cp.x,cp.y,ux,uy,d-0.8,p);if(t>0){hid=!p.o.glass;if(hid)break;}}
      if(!hid&&W.profile&&!terrainClear(cp.x,cp.h,ox,groundH(ox)+H*0.6))hid=true;   // achter de heuveltop
      if(hid)continue;
      const conf=Math.max(0.3,Math.min(0.99,1-d/range*0.6));
      const est=cl.H?fwdD*cl.H/H:fwdD;
      out.objs.push({o,cls:cl.c,d:fwdD,lat,est:est*(1+gauss(rng)*0.03),conf,H});
    }
    out.objs.sort((a,b)=>a.d-b.d);}
  return out;
}

/* Meerdere camera's rondom (zoals Tesla: 3 vooruit, 2 opzij-vooruit in de B-stijl, 2 opzij-achteruit in de spatborden, 1 achter).
   Elke camera detecteert apart (eigen plaats, beeldhoek, bereik en licht); hetzelfde object in meer camera's telt één keer
   (de zekerste). Het venster toont één camera (K.sel). */
export const RING=[
  {id:'main',label:'Voor, hoofdcamera (50°)',mount:'screen',mountYaw:0,h:1.3,hfov:50,rk:1,lanes:true},
  {id:'narrow',label:'Voor, tele (35°, ver)',mount:'screen',mountYaw:0,h:1.3,hfov:35,rk:2,lanes:false},
  {id:'wide',label:'Voor, groothoek (120°)',mount:'screen',mountYaw:0,h:1.3,hfov:120,rk:0.4,lanes:false},
  {id:'bL',label:'B-stijl links (opzij vooruit)',mount:'mirrorL',mountYaw:-30,h:1.1,hfov:90,rk:0.7,lanes:false},
  {id:'bR',label:'B-stijl rechts (opzij vooruit)',mount:'mirrorR',mountYaw:30,h:1.1,hfov:90,rk:0.7,lanes:false},
  {id:'fL',label:'Spatbord links (achteruit)',mount:'mirrorL',mountYaw:70,h:0.9,hfov:75,rk:0.8,lanes:false},
  {id:'fR',label:'Spatbord rechts (achteruit)',mount:'mirrorR',mountYaw:-70,h:0.9,hfov:75,rk:0.8,lanes:false},
  {id:'rear',label:'Achter (130°)',mount:'rear',mountYaw:0,h:1.0,hfov:130,rk:0.4,lanes:false}];
const KEYS=['mount','mountYaw','mountH','hfov','rangeK','lanes'];
const camFields=c=>({mount:c.mount,mountYaw:c.mountYaw,mountH:c.h,hfov:c.hfov,rangeK:c.rk});
// zet de velden van de gekozen camera in K (voor de weergave en camPose)
export function applySel(){if(K.rig!=='ring')return;const c=RING.find(q=>q.id===K.sel)||RING[0];K.sel=c.id;Object.assign(K,camFields(c));}
export function detectAll(rng){
  if(K.rig!=='ring'){const r=detect(rng),mp=mountPose(K);for(const o of r.objs)o.mp=mp;r.view=r;r.cams=null;K.light=r.light;return r;}
  const save={};for(const k of KEYS)save[k]=K[k];const res=[];
  for(const c of RING){Object.assign(K,camFields(c),{lanes:save.lanes&&c.lanes});const r=detect(rng),mp=mountPose(K);for(const o of r.objs){o.mp=mp;o.cam=c.label;}res.push(r);}
  Object.assign(K,save);
  const main=res[0],best=new Map();for(const r of res)for(const o of r.objs){const b=best.get(o.o);if(!b||o.conf>b.conf)best.set(o.o,o);}
  const out={...main,objs:[...best.values()].sort((a,b)=>a.d-b.d),cams:RING.map((c,i)=>({id:c.id,label:c.label,n:res[i].objs.length,light:res[i].light})),
    view:res[Math.max(0,RING.findIndex(c=>c.id===K.sel))]};
  K.light=out.view.light;return out;}
