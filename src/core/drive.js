/* core/drive.js — beweging van de eigen wagen in drie rijmodi

   'cruise'  : zoals vroeger: vaste snelheid S.speed (knop Rijden), rijstrookwissel met ◀/▶. Experimenten gebruiken dit.
   'manual'  : gas, rem, sturen (pijltjes of WASD, of de knoppen op het scherm). Achteruit: rem ingedrukt houden bij stilstand.
   'auto'    : autonoom: core/autonomy.js berekent gas/rem en stuur uit de sensoren.
   Manueel en autonoom gebruiken een fietsmodel rond de achteras (wielbasis 2,85 m) en begrensde versnelling.
   Referentiepunt van de wagen = midden van de voorbumper (S.vx, S.vy), koers EGO.yaw. EGO.v = snelheid (m/s, − = achteruit). */
import {S,EGO,F} from './state.js';

export const WB=2.85,XR=-3.75;                 // wielbasis, achteras t.o.v. de voorbumper
export const INP={up:false,down:false,left:false,right:false,stop:false};
/* Besturing vanaf het display (CAN-frame SIM_RIJDEN 0x101, core/can.js). Zolang active: voorrang op het toetsenbord.
   steer −1…+1 (+ = links): knoppen → 0 bij loslaten, het stuur veert terug met de begrensde stuursnelheid.
   timeout (waakhond: >300 ms geen frame of een stilstaande alive-teller): veilige toestand = afremmen tot stilstand. */
export const DISP={active:false,mode:0,gas:0,brake:0,steer:0,rev:false,stop:false,cnt:-1,stuck:0,last:0,timeout:false,bits:0,kmh:0,seen:false};
const D2R=Math.PI/180;
export const egoSpeed=()=>EGO.v;
// snelheid van het referentiepunt (voorbumper) in de wereld
export function egoVelW(){
  if(EGO.mode==='cruise')return F.driving?[S.speed,EGO.vyRate]:[0,0];
  const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),w=EGO.w||0;
  return [EGO.v*c-w*(-XR)*s,EGO.v*s+w*(-XR)*c];
}
function bicycle(dt,acc,steerTarget){
  // stuur: begrensde stuursnelheid, kleinere maximale uitslag bij hogere snelheid
  const maxS=30*D2R/(1+Math.abs(EGO.v)/12);steerTarget=Math.max(-maxS,Math.min(maxS,steerTarget));
  const ds=steerTarget-EGO.steer,rate=50*D2R*dt;EGO.steer+=Math.max(-rate,Math.min(rate,ds));
  // remmen of uitbollen keert de rijrichting nooit om (achteruit enkel via de achteruitlogica)
  if(EGO.mode!=='cruise'&&EGO.pitch&&!(Math.abs(EGO.v)<0.05&&EGO.brake>0))acc-=9.81*Math.sin(EGO.pitch);   // helling
  const nv=EGO.v+acc*dt;EGO.v=(EGO.v>0&&nv<0)||(EGO.v<0&&nv>0)?0:nv;if(EGO.v>45)EGO.v=45;if(EGO.v<-5)EGO.v=-5;
  EGO.acc=acc;
  const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw);
  let rx=S.vx+XR*c,ry=S.vy+XR*s;                 // achteras
  EGO.w=EGO.v/WB*Math.tan(EGO.steer);
  rx+=EGO.v*c*dt;ry+=EGO.v*s*dt;EGO.yaw+=EGO.w*dt;
  S.vx=rx-XR*Math.cos(EGO.yaw);S.vy=ry-XR*Math.sin(EGO.yaw);
}
// lengteversnelling uit pedalen: gas 0..1, rem 0..1
export function pedalAcc(gas,brake){
  const v=EGO.v,drag=0.35+0.0005*v*v;
  if(brake>0){if(v>0.05)return -9*brake;if(v<-0.05)return 9*brake;return 0;}
  if(gas>0)return 3.2*gas*(1-Math.max(0,v)/48)-drag*Math.sign(v);
  return Math.abs(v)<0.05?-v/Math.max(1e-3,0.1):-drag*Math.sign(v);
}
let revHold=0;
export function stepDrive(dt,autoCmd){
  if(EGO.mode==='cruise'){
    // oude gedrag: vaste snelheid + kritisch gedempte rijstrookwissel
    EGO.v=F.driving?S.speed:0;EGO.steer=0;EGO.acc=0;
    if(Math.abs(EGO.target-S.vy)>0.005||Math.abs(EGO.vyRate)>0.005){
      if(F.driving){const k=1.1,c=2.1;EGO.vyRate+=(k*(EGO.target-S.vy)-c*EGO.vyRate)*dt;EGO.vyRate=Math.max(-1.6,Math.min(1.6,EGO.vyRate));S.vy+=EGO.vyRate*dt;
        EGO.yaw=Math.atan2(EGO.vyRate,Math.max(S.speed,2));}
      else{S.vy=EGO.target;EGO.vyRate=0;EGO.yaw=0;F.dirty=true;}}
    else if(EGO.yaw!==0){EGO.yaw=0;S.vy=EGO.target;EGO.vyRate=0;}
    EGO.w=0;
    if(F.driving)S.vx+=S.speed*dt;
    return;
  }
  EGO.vyRate=0;
  if(EGO.mode==='manual'&&DISP.active){
    let gas=DISP.gas,brake=Math.max(DISP.brake,DISP.stop||INP.stop?1:0);
    if(DISP.timeout){gas=0;brake=Math.max(brake,0.6);}
    let accR=null;
    if(DISP.rev&&!DISP.timeout){   // achteruit: eerst stilstaan, daarna rijdt gas achteruit (max 4 m/s)
      if(EGO.v>0.05)brake=Math.max(brake,1);else{accR=brake>0?(EGO.v<-0.05?9*brake:0):-2*gas-(EGO.v<-0.05?-0.35:0);gas=0;}}
    EGO.gas=gas;EGO.brake=brake;
    bicycle(dt,accR!==null?accR:pedalAcc(gas,brake),DISP.steer*30*D2R);
    if(DISP.rev&&EGO.v<-4)EGO.v=-4;
    if(!DISP.rev&&EGO.v<0&&gas>0)EGO.v=0;
    return;
  }
  if(EGO.mode==='manual'){
    let gas=INP.up?1:0,brake=INP.down||INP.stop?1:0;
    // achteruit: rem ingedrukt houden bij stilstand → na 0,4 s achteruit rijden (zolang ingedrukt)
    if(INP.down&&Math.abs(EGO.v)<0.1){revHold+=dt;}else if(!INP.down)revHold=0;
    if(revHold>0.4||EGO.v<-0.05){if(INP.down){gas=0;brake=0;EGO.v=Math.max(-4,EGO.v-2*dt);}else if(INP.up&&EGO.v<0){brake=1;gas=0;}}
    EGO.gas=gas;EGO.brake=brake;
    const st=(INP.left?1:0)-(INP.right?1:0);
    bicycle(dt,revHold>0.4&&INP.down?0:pedalAcc(gas,brake),st*30*D2R);
  }else{
    const cmd=autoCmd||{acc:0,steer:0};let acc=cmd.acc;
    if(DISP.active){if(DISP.timeout)acc=Math.min(acc,-3);if(DISP.brake>0)acc=Math.min(acc,-9*DISP.brake);if(DISP.stop)acc=-9;}   // rempedaal en noodstop gaan voor
    EGO.gas=Math.max(0,acc)/3;EGO.brake=Math.max(0,-acc)/9;
    bicycle(dt,Math.max(-9.5,Math.min(3,acc)),cmd.steer);
    if(EGO.v<0)EGO.v=0;
  }
}
export function resetDisp(){Object.assign(DISP,{active:false,mode:0,gas:0,brake:0,steer:0,rev:false,stop:false,cnt:-1,stuck:0,last:0,timeout:false,bits:0,kmh:0,seen:false});}
export function resetDrive(){EGO.v=0;EGO.steer=0;EGO.w=0;EGO.acc=0;EGO.gas=0;EGO.brake=0;revHold=0;}
