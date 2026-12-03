/* sensors/gnss/model.js — GNSS-ontvanger + odometrie (didactisch vereenvoudigd)

   Zicht op de satellieten: per satelliet een straal vanaf de antenne (azimut, elevatie). Geblokkeerd als de straal
   een verticaal vlak van een object raakt binnen de hoogte van dat object, of als er een dak/brug/tunnel boven de
   antenne zit (bovenkant van een box boven de antenne).
   Fix: < 4 satellieten → geen fix. RTK: fix (±2 cm) bij ≥ 6 satellieten, na een convergentietijd en zonder
   multipath; anders float (±0,35 m). SBAS ±0,6 m, zonder correcties ±1,5 m (traag verlopende fout, Gauss-Markov).
   De fout schaalt met de HDOP (minder satellieten → slechtere geometrie).
   Multipath: als er satellieten geblokkeerd zijn door gebouwen of muren, komt een deel van het signaal via een
   weerkaatsing binnen → extra fout en geen RTK-fix.
   Dead reckoning (fusie): tussen twee fixen rekent de ECU verder met de wielsnelheid (odometrie, met een
   schaalfout door bandenslijtage of -druk) en de gierhoeksnelheid van de gyro (met een bias). */
import {S,EGO,F} from '../../core/state.js';
import {W,groundH} from '../../core/world.js';
import {gauss,mulberry32} from '../../core/util.js';
import {mountPose} from '../../core/vehicle.js';
import {G} from './state.js';
import {MODES,SATS,REF} from './presets.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';

const D2R=Math.PI/180;
export const FIX=['geen fix','GNSS','SBAS','RTK float','RTK fix'];
export const st={convT:0,ex:null,ey:null,mx:0,my:0,est:null,lastYaw:0,sinceFix:0,distDR:0,last:null,hist:[],rng:Math.random};

export function antenna(){const P=mountPose(G),c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw);return {x:S.vx+P.x*c-P.y*s,y:S.vy+P.x*s+P.y*c,h:(EGO.z||0)+G.mountH};}
export const toLatLon=(x,y)=>({lat:REF.lat+y/111320,lon:REF.lon+x/(111320*Math.cos(REF.lat*D2R))});

function segDist(ox,oy,p){const ex=p.x2-p.x1,ey=p.y2-p.y1,l2=ex*ex+ey*ey;let t=l2>0?((ox-p.x1)*ex+(oy-p.y1)*ey)/l2:0;t=Math.max(0,Math.min(1,t));return Math.hypot(p.x1+t*ex-ox,p.y1+t*ey-oy);}
// welke satellieten zijn zichtbaar vanaf de antenne?
export function skyView(a){
  const near=W.prims.filter(p=>p.z1>a.h&&(p.k===0?segDist(a.x,a.y,p):Math.hypot(p.cx-a.x,p.cy-a.y)-p.r)<80);
  const roofs=[];for(const o of W.objs)for(const q of o.parts){const gz=groundH(q.cx+o.dx);if(q.s==='box'&&q.z0+gz>a.h)roofs.push({o,q:{...q,z0:q.z0+gz},cx:q.cx+o.dx});}
  return SATS.map(sat=>{
    if(sat.el<G.mask)return {sat,state:'mask'};
    const dx=Math.cos(sat.az*D2R),dy=Math.sin(sat.az*D2R),te=Math.tan(sat.el*D2R);let by=null;
    for(const p of near){let t;
      if(p.k===0){const ex=p.x2-p.x1,ey=p.y2-p.y1,den=dx*ey-dy*ex;if(Math.abs(den)<1e-12)continue;const wx=p.x1-a.x,wy=p.y1-a.y;t=(wx*ey-wy*ex)/den;const u=(wx*dy-wy*dx)/den;if(u<0||u>1)continue;}
      else{const fx=a.x-p.cx,fy=a.y-p.cy,b=fx*dx+fy*dy,c=fx*fx+fy*fy-p.r*p.r,disc=b*b-c;if(disc<0)continue;t=-b-Math.sqrt(disc);}
      if(t<0.05)continue;const z=a.h+t*te;if(z>=p.z0&&z<=p.z1){by=p.o.name;break;}}
    if(!by)for(const r of roofs){const t=(r.q.z0-a.h)/te,px=a.x+t*dx-r.cx,py=a.y+t*dy-r.q.cy,c=Math.cos(r.q.yaw||0),s=Math.sin(r.q.yaw||0);
      if(Math.abs(px*c+py*s)<=r.q.lx/2&&Math.abs(-px*s+py*c)<=r.q.ly/2){by=r.o.name;break;}}
    return {sat,state:by?'blocked':'ok',by};
  });
}
const gm=(e,sig,tau,dt)=>{if(!tau)return sig*gauss(st.rng);const f=Math.exp(-dt/tau);return e*f+sig*Math.sqrt(1-f*f)*gauss(st.rng);};

// één meting van de ontvanger (aan G.freq Hz)
export function measure(dt){
  const a=antenna(),sky=skyView(a),vis=sky.filter(s=>s.state==='ok').length,blocked=sky.filter(s=>s.state==='blocked').length;
  st.convT=vis>=6?st.convT+dt:0;
  const mp=G.multipath&&blocked>=2&&vis>=4;
  let fix=0,sig=0;
  if(vis>=4){if(G.mode==='rtk'){fix=vis>=6&&st.convT>=G.conv&&!mp?4:3;sig=fix===4?0.02:0.35;}else if(G.mode==='sbas'){fix=2;sig=MODES.sbas.sigma;}else{fix=1;sig=MODES.single.sigma;}}
  const hdop=vis>=4?Math.min(10,Math.max(0.7,4.5/Math.sqrt(vis-2))):null;
  const tau=fix===4?0:fix===3?10:MODES[G.mode].tau;
  if(st.ex===null){st.ex=sig*gauss(st.rng);st.ey=sig*gauss(st.rng);}   // na een reset meteen een realistische fout
  st.ex=gm(st.ex,sig*(hdop||1),tau,dt);st.ey=gm(st.ey,sig*(hdop||1),tau,dt);
  const mpS=mp?Math.min(2.5,0.25*blocked):0;st.mx=gm(st.mx,mpS,8,dt);st.my=gm(st.my,mpS,8,dt);
  const m={a,sky,vis,blocked,mp,fix,hdop,x:null,y:null,sigma:sig*(hdop||1)};
  if(fix){m.x=a.x+st.ex+(mp?st.mx:0);m.y=a.y+st.ey+(mp?st.my:0);}
  st.last=m;return m;
}

// elke frame: dead reckoning met odometrie + gyro; bij een fix (fusie aan) de schatting terugzetten
export function propagate(dt,m){
  const a=antenna(),v=egoSpeed();
  if(st.est&&st.lastX!==undefined&&a.x<st.lastX-10)resetTrack((Math.random()*1e9)|0);   // wereld opnieuw begonnen
  st.lastX=a.x;
  const yawRate=dt>0?(EGO.yaw-st.lastYaw)/dt:0;st.lastYaw=EGO.yaw;
  if(!st.est)st.est={x:a.x,y:a.y,h:EGO.yaw,src:'start'};
  const e=st.est;
  if(m&&m.fix){e.x=m.x;e.y=m.y;if(v>1)e.h=EGO.yaw+0.3*D2R*gauss(st.rng);e.src=FIX[m.fix];st.sinceFix=0;st.distDR=0;}
  else if(G.fusion){const ds=v*dt*(1+G.odoErr/100);e.h+=(yawRate+G.gyroBias*D2R)*dt;e.x+=ds*Math.cos(e.h);e.y+=ds*Math.sin(e.h);
    // tussen twee metingen met fix rekent de ECU ook verder, maar dat telt niet als "zonder fix"
    if(!(st.last&&st.last.fix)){e.src='dead reckoning';st.sinceFix+=dt;st.distDR+=v*dt;}}
  else if(m&&!m.fix){e.src='geen positie';st.sinceFix+=dt;st.distDR+=v*dt;}
  e.err=(G.fusion||(st.last&&st.last.fix))?Math.hypot(e.x-a.x,e.y-a.y):null;
  return e;
}
export function record(m){const a=m.a,e=st.est;st.hist.push({tx:a.x,ty:a.y,gx:m.x,gy:m.y,fix:m.fix,ex:e?e.x:null,ey:e?e.y:null,valid:!!(G.fusion||m.fix)});if(st.hist.length>800)st.hist.shift();}
export function resetTrack(seed=7){st.rng=mulberry32(seed);st.hist.length=0;st.est=null;st.convT=G.conv;st.ex=st.ey=null;st.mx=st.my=0;st.sinceFix=0;st.distDR=0;st.lastYaw=EGO.yaw;}
