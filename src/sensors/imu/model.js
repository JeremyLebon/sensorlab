/* sensors/imu/model.js — IMU: versnellingsmeter (3 assen) en gyro (gierhoeksnelheid), didactisch vereenvoudigd

   Werkelijke beweging: uit de toestand van de eigen wagen (rijstrookwissel: dwarssnelheid EGO.vyRate en koers EGO.yaw).
   Versnelling op de plaats van de IMU (hefboomarm r t.o.v. de voorkant): a = a_voor + α × r − ω² · r.
   De versnellingsmeter meet de specifieke kracht: in rust +9,81 m/s² omhoog (z). Een scheve montage (pitch/roll)
   laat een deel van g in x of y terechtkomen: g · sin(hoek).
   Gyro: ω + bias + ruis. Koers uit de gyro = integraal → de bias geeft een koersfout die blijft groeien.
   Biascompensatie bij stilstand (ZUPT): staat de wagen stil, dan schat de ECU de bias als het gemiddelde van de gyro.
   Trillingen: extra ruis evenredig met de snelheid. Laagdoorlaatfilter: eerste orde, kantelfrequentie lpHz. */
import {S,EGO,F} from '../../core/state.js';
import {gauss,mulberry32} from '../../core/util.js';
import {mountPose} from '../../core/vehicle.js';
import {I} from './state.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';

const D2R=Math.PI/180,G0=9.81;
export const st={t:0,lastVy:null,lastYaw:null,lastW:0,ax:0,ay:0,w:0,al:0,hImu:0,hTrue:0,bEst:0,still:0,f:{ax:0,ay:0,az:G0,w:0},out:null,hist:[],rng:mulberry32(11),acc:0};
const ema=(old,v,dt)=>{if(!I.lp)return v;const a=1-Math.exp(-2*Math.PI*I.lpHz*dt);return old+a*(v-old);};
export function resetImu(){st.t=0;st.lastVy=null;st.lastVx=0;st.lastYaw=null;st.lastW=0;st.ax=st.ay=st.w=st.al=0;st.hImu=EGO.yaw;st.hTrue=EGO.yaw;st.bEst=0;st.still=0;st.f={ax:0,ay:0,az:G0,w:0};st.hist.length=0;st.rng=mulberry32(11);st.out=null;}

// elke frame: werkelijke beweging bijwerken, en aan I.freq Hz een meting
export function stepImu(dt){
  if(dt<=0)return st.out;
  const yaw=EGO.yaw,v=egoSpeed(),[vxW,vyW]=egoVelW();
  if(st.lastVy===null){st.lastVx=vxW;st.lastVy=vyW;st.lastYaw=yaw;}
  // afgeleiden van de snelheid van de voorbumper (wereld), licht gefilterd tegen het verschil in framelengte.
  // Een sprong (knop Rijden in cruise-modus, experiment instellen) telt niet als versnelling.
  const k=1-Math.exp(-dt/0.05);
  let axW=(vxW-st.lastVx)/dt,ayW=(vyW-st.lastVy)/dt;if(Math.hypot(vxW-st.lastVx,vyW-st.lastVy)>4){axW=0;ayW=0;}
  const w=(yaw-st.lastYaw)/dt,al=(w-st.lastW)/dt;
  st.ax+=k*(axW-st.ax);st.ay+=k*(ayW-st.ay);st.w+=k*(w-st.w);st.al+=k*(al-st.al);st.lastVx=vxW;st.lastVy=vyW;st.lastYaw=yaw;st.lastW=w;
  // versnelling op de plaats van de IMU (hefboomarm t.o.v. de voorbumper)
  const P=mountPose(I),c=Math.cos(yaw),s=Math.sin(yaw),rx=P.x*c-P.y*s,ry=P.x*s+P.y*c;
  const awx=st.ax+(-st.al*ry)-st.w*st.w*rx,awy=st.ay+(st.al*rx)-st.w*st.w*ry;
  const tax=awx*c+awy*s,tay=-awx*s+awy*c;
  st.hTrue=yaw;st.t+=dt;
  st.acc+=dt;if(st.acc<1/I.freq&&st.out)return st.out;const dts=st.acc;st.acc=0;
  const r=st.rng,va=Math.abs(v),vibS=I.vib?0.25*va/30:0,an=()=>(I.accNoise+vibS)*gauss(r);
  const pt=I.pitchErr*D2R+(EGO.pitch||0);   // scheve montage + helling van de weg
  const fx=tax+G0*Math.sin(pt)+an(),fy=tay-G0*Math.sin(I.rollErr*D2R)+an(),fz=G0*Math.cos(pt)*Math.cos(I.rollErr*D2R)+an();
  const wm=st.w+I.gyroBias*D2R+(I.gyroNoise+(I.vib?0.05*va/30:0))*D2R*gauss(r);
  // stilstand: bias schatten (ZUPT); anders koers integreren met de gecorrigeerde gyro
  if(Math.abs(v)<1e-3&&Math.abs(EGO.vyRate)<1e-3&&Math.abs(st.w)<1e-4){st.still+=dts;if(I.zupt)st.bEst+=(wm-st.bEst)*Math.min(1,dts/2);}else st.still=0;
  const wc=wm-(I.zupt?st.bEst:0);st.hImu+=wc*dts;
  st.f.ax=ema(st.f.ax,fx,dts);st.f.ay=ema(st.f.ay,fy,dts);st.f.az=ema(st.f.az,fz,dts);st.f.w=ema(st.f.w,wc,dts);
  const pitch=Math.atan2(st.f.ax,st.f.az),roll=Math.atan2(-st.f.ay,st.f.az);
  let he=(st.hImu-st.hTrue)/D2R;he=((he+180)%360+360)%360-180;
  st.out={t:st.t,ax:st.f.ax,ay:st.f.ay,az:st.f.az,w:st.f.w/D2R,tax,tay,tw:st.w/D2R,pitch:pitch/D2R,roll:roll/D2R,hImu:st.hImu/D2R,hErr:he,bEst:st.bEst/D2R,still:st.still};
  st.hist.push(st.out);while(st.hist.length&&st.hist[0].t<st.t-I.win)st.hist.shift();
  return st.out;
}
