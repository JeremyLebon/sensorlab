/* sensors/ultra/model.js — ultrasone parkeersensoren (didactisch vereenvoudigd)

   Per sensor een geluidskegel (horizontaal ±hfov/2, verticaal ±vfov/2) vanaf de bumper. De sensor meet enkel de
   looptijd van de EERSTE echo: een afstand, geen richting.
   - Vlak oppervlak: echo enkel als de loodlijn van de sensor op het vlak binnen de kegel valt (spiegelende
     terugkaatsing). Een schuine muur kaatst het geluid weg.
   - Hoeken en randen: zwakke echo (verstrooiing).
   - Rond object (paal, persoon): echo vanaf het dichtste punt; dunne palen zwak.
   - Materiaal: glas kaatst geluid volledig terug, een haag of kleding dempt.
   - Verticaal: de kegel wordt breder met de afstand. Een laag obstakel valt binnen de kegel op afstand, en
     verdwijnt eronder als je dichterbij komt.
   - Dode zone < 0,2 m (de sensor trilt nog na van de zendpuls).
   - Geluidssnelheid c = 331,3·√(1 + T/273,15). Zonder temperatuurcompensatie rekent de ECU met 20 °C.
   - Regen: soms een valse echo dichtbij. Vuil/ijs dempt. Boven ±10 km/h verstoren wind en rijgeluid de meting.
   Bereik: echo ~ sterkte / afstand², dus bereik = rmax·√(sterkte). */
import {S,EGO,F} from '../../core/state.js';
import {W,groundH} from '../../core/world.js';
import {gauss} from '../../core/util.js';
import {U} from './state.js';
import {SPOTS,SETS} from './presets.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';

const D2R=Math.PI/180;
export const DEAD=0.2;
export const sound=T=>331.3*Math.sqrt(1+T/273.15);
export const activeSpots=()=>SETS[U.set].flatMap(k=>SPOTS[k]);
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
export function matF(o){const n=o.name;
  if(o.glass)return 1;if(/Draad/i.test(n))return 0;if(/Haag/i.test(n))return 0.35;if(/Maïs|gewas/i.test(n))return 0.3;
  if(/Persoon|Voetganger|Kind/i.test(n))return 0.6;if(/Hond/i.test(n))return 0.5;return 1;}
// bereik voor een vlak met sterkte 1 bij deze omstandigheden
export const envF=()=>(1-0.85*U.dirt)*(1-0.25*S.rain);

function measureOne(sp,rng){
  const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),ox=S.vx+sp.x*c-sp.y*s,oy=S.vy+sp.x*s+sp.y*c,head=EGO.yaw+sp.yaw*D2R;
  const a=U.hfov/2*D2R,tb=Math.tan(U.vfov/2*D2R),h=U.mountH,env=envF(),rm=U.rmax;
  let best=null,blind=false;
  const consider=(px,py,z0,z1,str,o,kind)=>{
    const dx=px-ox,dy=py-oy,d=Math.hypot(dx,dy);if(d>rm+0.5)return;
    const ang=wrap(Math.atan2(dy,dx)-head);if(Math.abs(ang)>a)return;
    const g=groundH(px);z0-=g;z1-=g;   // hoogte t.o.v. de grond (helling)
    if(z1<Math.max(0,h-d*tb)||z0>h+d*tb)return;                       // buiten de verticale kegel
    const eff=str*matF(o)*(1-0.6*(ang/a)**2)*env;if(eff<=0||d>rm*Math.sqrt(eff))return;
    if(d<DEAD){blind=true;return;}
    if(!best||d<best.d)best={d,o,kind,ang,px,py};
  };
  for(const p of W.prims){
    if(p.k===0){
      if(Math.min(Math.hypot(p.x1-ox,p.y1-oy),Math.hypot(p.x2-ox,p.y2-oy))>rm+30)continue;
      const ex=p.x2-p.x1,ey=p.y2-p.y1,l2=ex*ex+ey*ey;if(l2<1e-9)continue;
      const t=((ox-p.x1)*ex+(oy-p.y1)*ey)/l2;
      if(t>=0&&t<=1)consider(p.x1+t*ex,p.y1+t*ey,p.z0,p.z1,1,p.o,'vlak');   // loodrecht: spiegelende echo
      consider(p.x1,p.y1,p.z0,p.z1,0.25,p.o,'hoek');consider(p.x2,p.y2,p.z0,p.z1,0.25,p.o,'hoek');
    }else{
      const dx=p.cx-ox,dy=p.cy-oy,dc=Math.hypot(dx,dy);if(dc<1e-6||dc>rm+p.r+0.5)continue;
      consider(p.cx-p.r*dx/dc,p.cy-p.r*dy/dc,p.z0,p.z1,Math.min(1,Math.sqrt(p.r/0.15)),p.o,'rond');
    }
  }
  const out={sp,ox,oy,head,blind,trueD:best?best.d:null,obj:best?best.o.name:null,kind:best?best.kind:null,d:null,ex:null,ey:null};
  if(best){out.d=best.d*sound(U.tempComp?S_T():20)/sound(S_T())+(U.noise>0?gauss(rng)*U.noise:0);}
  if(S.rain>0&&rng()<S.rain*0.12){const fd=0.3+rng()*0.9;if(out.d===null||fd<out.d){out.d=fd;out.kind='regen';out.obj='valse echo (regen)';}}
  const v=Math.abs(egoSpeed());
  if(v>3&&rng()<Math.min(0.9,(v-3)/5)){out.d=null;out.kind='verstoord';}
  if(out.d!==null){const vx=Math.cos(sp.yaw*D2R),vy=Math.sin(sp.yaw*D2R);out.ex=sp.x+out.d*vx;out.ey=sp.y+out.d*vy;}  // op de as getekend
  return out;
}
const S_T=()=>U.temp;

// positie uit twee naburige sensoren (snijpunt van twee cirkels), in het voertuigframe
function trilaterate(r1,r2){
  if(r1.d===null||r2.d===null||r1.kind==='regen'||r2.kind==='regen')return null;
  const x1=r1.sp.x,y1=r1.sp.y,x2=r2.sp.x,y2=r2.sp.y,b=Math.hypot(x2-x1,y2-y1);if(b<1e-6)return null;
  const A=(r1.d*r1.d-r2.d*r2.d+b*b)/(2*b),h2=r1.d*r1.d-A*A;if(h2<0)return null;
  const ux=(x2-x1)/b,uy=(y2-y1)/b,mx=x1+A*ux,my=y1+A*uy,hh=Math.sqrt(h2);
  const hx=(Math.cos(r1.sp.yaw*D2R)+Math.cos(r2.sp.yaw*D2R))/2,hy=(Math.sin(r1.sp.yaw*D2R)+Math.sin(r2.sp.yaw*D2R))/2;
  const c1=[mx-hh*uy,my+hh*ux],c2=[mx+hh*uy,my-hh*ux];
  const p=((c1[0]-mx)*hx+(c1[1]-my)*hy)>0?c1:c2;
  return {x:p[0],y:p[1],a:r1.sp.id,b:r2.sp.id};
}

export function measureAll(rng){
  const res=activeSpots().map(sp=>measureOne(sp,rng)),tri=[];
  if(U.trilat)for(const k of SETS[U.set]){const ids=SPOTS[k].map(q=>q.id);
    for(let i=0;i+1<ids.length;i++){const a=res.find(r=>r.sp.id===ids[i]),b=res.find(r=>r.sp.id===ids[i+1]);
      if(a&&b){const t=trilaterate(a,b);if(t)tri.push(t);}}}
  return {res,tri};
}
