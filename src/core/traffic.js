/* core/traffic.js — ander verkeer houdt rekening met de eigen wagen, en de eigen wagen botst (enkel manueel en autonoom;
   in cruise blijft alles zoals vroeger, zodat de sensorexperimenten dezelfde antwoorden geven).
   - Verkeer langs x (o.v0 ≠ 0): rijdt de eigen wagen op dezelfde rijstrook vóór hem, dan past het zijn snelheid aan
     (volgen op 1,5 s, desnoods stoppen). Een tegenligger op onze rijstrook remt tot stilstand.
   - Heen en weer lopend verkeer (o.walk: voetgangers, kruisend verkeer) wacht als de volgende stap de eigen wagen raakt.
   stepTraffic beweegt in manueel/autonoom zelf; loop.js beweegt enkel in cruise.
   - Botsing: de eigen wagen kan niet door een object rijden; hij staat stil en het dashboard meldt BOTSING. */
import {S,EGO} from './state.js';
import {W,walkPos,groundH} from './world.js';
import {CARL} from './vehicle.js';

const EW=0.92;   // halve breedte eigen wagen
export const CRASH={name:'',t:0};

// eigen wagen als georiënteerde rechthoek: middelpunt, halve lengte/breedte, richting
export function egoBox(m=0){const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),h=CARL/2;
  return {cx:S.vx-h*c,cy:S.vy-h*s,hl:h+m,hw:EW+m,c,s};}

// onderdelen van een object als rechthoeken of cirkels in de wereld (met o.dx, o.dy)
function partShape(o,p){const dx=o.dx||0,dy=o.dy||0;
  if(p.s==='box')return {cx:p.cx+dx,cy:p.cy+dy,hl:p.lx/2,hw:p.ly/2,c:Math.cos(p.yaw||0),s:Math.sin(p.yaw||0)};
  if(p.s==='cyl')return {r:p.r,cx:p.cx+dx,cy:p.cy+dy};
  const ex=p.x2-p.x1,ey=p.y2-p.y1,L=Math.hypot(ex,ey)||1e-6;
  return {cx:(p.x1+p.x2)/2+dx,cy:(p.y1+p.y2)/2+dy,hl:L/2,hw:(p.t||0.2)/2,c:ex/L,s:ey/L};}
function obbHit(a,b){for(const [ax,ay] of [[a.c,a.s],[-a.s,a.c],[b.c,b.s],[-b.s,b.c]]){
    const ra=a.hl*Math.abs(a.c*ax+a.s*ay)+a.hw*Math.abs(-a.s*ax+a.c*ay),rb=b.hl*Math.abs(b.c*ax+b.s*ay)+b.hw*Math.abs(-b.s*ax+b.c*ay);
    if(Math.abs((b.cx-a.cx)*ax+(b.cy-a.cy)*ay)>ra+rb)return false;}return true;}
function circHit(a,q){const px=q.cx-a.cx,py=q.cy-a.cy,u=px*a.c+py*a.s,v=-px*a.s+py*a.c;
  const du=Math.max(0,Math.abs(u)-a.hl),dv=Math.max(0,Math.abs(v)-a.hw);return du*du+dv*dv<q.r*q.r;}
// raakt object o de rechthoek e? Enkel onderdelen op de hoogte van een wagen (niet de stoeprand of een band, niet een brug)
export function hits(o,e){if(o.ground)return false;
  for(const p of o.parts){const g=groundH(p.s==='wall'?(p.x1+p.x2)/2+(o.dx||0):p.cx+(o.dx||0))-groundH(S.vx);
    if(p.z1+g<0.3||p.z0+g>1.3)continue;   // lager dan 0,3 m: erover rijden (stoeprand, band, wielstop)
    const q=partShape(o,p);if(q.r!==undefined?circHit(e,q):obbHit(e,q))return o.name;}
  return false;}
export function egoHits(e=egoBox()){for(const o of W.objs){const n=hits(o,e);if(n)return n;}return false;}

// grenzen van een object in x en y (zonder verplaatsing), één keer berekend
function bounds(o){if(o.bb)return o.bb;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const p of o.parts){let pts;
    if(p.s==='box'){const c=Math.cos(p.yaw||0),s=Math.sin(p.yaw||0);pts=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>[p.cx+a*p.lx/2*c-b*p.ly/2*s,p.cy+a*p.lx/2*s+b*p.ly/2*c]);}
    else if(p.s==='cyl')pts=[[p.cx-p.r,p.cy-p.r],[p.cx+p.r,p.cy+p.r]];else pts=[[p.x1,p.y1],[p.x2,p.y2]];
    for(const [x,y] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}
  return o.bb={x0,x1,y0,y1};}

export function stepTraffic(dt){
  const e=egoBox(),eyy=[e.cy-1.2,e.cy+1.2],ex0=S.vx-CARL*Math.abs(e.c)-0.2,ex1=S.vx+0.2,ve=EGO.v*e.c;
  for(const o of W.objs){
    if(o.v0){const b=bounds(o),dy=o.dy||0;
      const lane=b.y1+dy>eyy[0]&&b.y0+dy<eyy[1];let vt=o.v0;
      if(o.dyT===undefined)o.dyT=dy;const changing=Math.abs(o.dyT-dy)>0.01;
      if(lane&&o.v0>0){const gap=ex0-(b.x1+o.dx);if(gap>-1.5){
        // kan hij niet meer comfortabel remmen (> 3,5 m/s²)? Dan uitwijken naar een vrije rijstrook (eerst links)
        const clos=o.v-Math.max(0,ve),need=clos>0?clos*clos/(2*Math.max(0.5,gap-3)):0,cur=(b.y0+b.y1)/2+dy;
        if(!changing&&need>3.5&&W.lanes){const free=W.lanes.filter(L=>Math.abs(L-e.cy)>=3&&Math.abs(L-cur)<4.2).sort((p,q)=>q-p);if(free.length)o.dyT=dy+free[0]-cur;}
        const want=Math.max(0,ve)+0.5*(gap-(3+1.5*Math.max(0,ve)));if(!(Math.abs(o.dyT-dy)>0.01)||gap<2)vt=Math.max(0,Math.min(o.v0,want));}}
      else if(lane&&o.v0<0){const gap=(b.x0+o.dx)-ex1;if(gap>-1.5)vt=-Math.max(0,Math.min(-o.v0,0.6*(gap-5)));}
      const dv=vt-o.v;o.v+=Math.max(-9*dt,Math.min(3*dt,dv));
      if(Math.abs(o.v)<1e-3&&Math.abs(vt)<1e-3)o.v=0;
      // zijwaarts naar de nieuwe rijstrook (2 m/s)
      const ddy=o.dyT-dy;if(Math.abs(ddy)>0.01&&dt>0){const st=Math.sign(ddy)*Math.min(Math.abs(ddy),2*dt);o.dy=dy+st;o.vyNow=st/dt;}else o.vyNow=0;}
    if(o.walk){const m=egoBox(0.6),before=hits(o,m),wt0=o.wt;o.wt+=dt;walkPos(o);
      if(!before&&hits(o,m)){o.wt=wt0;walkPos(o);o.vyNow=0;}}}   // wachten tot de wagen weg is
}

// botsing: na de stap van de eigen wagen; raakt hij iets dat hij vóór de stap niet raakte, dan terug en stilstaan
export function egoCollide(prev,dt){CRASH.t=Math.max(0,CRASH.t-dt);
  const n=egoHits();if(!n)return;
  const now={vx:S.vx,vy:S.vy,yaw:EGO.yaw};S.vx=prev.vx;S.vy=prev.vy;EGO.yaw=prev.yaw;
  if(egoHits()){S.vx=now.vx;S.vy=now.vy;EGO.yaw=now.yaw;return;}   // stond al tegen het object: vrij laten wegrijden
  CRASH.name=n;CRASH.t=3;EGO.v=0;EGO.acc=0;}
