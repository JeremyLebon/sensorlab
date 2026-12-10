/* core/state.js — gedeelde toestand

   S = wereld, weer, voertuig. De toestand van elke sensor staat in sensors/<id>/state.js. */
export const S={world:'street',light:'dag',sunAz:40,moon:'0.5',rain:0,fog:0,dust:false,dustD:0.6,wet:false,interf:false,speed:8,objects:'full',
  ped:{x:12,y:1.2},dog:{x:7,y:-1.8},vx:0,vy:0,
  acfg:'waymo',ause:{lidar:true,radar:true,ultra:true,gnss:true,cam:true},aeb:true,groundSeg:true,
  perf:'normaal'};   // prestaties: normaal | zuinig (core/layout.js applyPerf, core/loop.js); blijft bewaard per browser
try{if(localStorage.getItem('sensorlab.perf')==='zuinig')S.perf='zuinig';}catch{/* geen opslag (bv. file:// in sommige browsers) */}
// rijmodus (cruise/manual/auto), snelheid v, stuurhoek steer, gierhoeksnelheid w; rijstrookwissel: target, vyRate
export const EGO={yaw:0,vyRate:0,target:0,mode:'cruise',v:0,steer:0,w:0,acc:0,gas:0,brake:0,z:0,pitch:0};
export const BASE=JSON.parse(JSON.stringify(S));
// gedeelde vlaggen (meerdere modules schrijven ze): herberekenen, wereld herbouwen, camera na experiment, rijden
export const F={dirty:true,worldDirty:true,pendingCam:null,driving:false};
export const WORLDSTART={street:{ped:{x:12,y:1.2},dog:{x:7,y:-1.8},speed:8},farm:{ped:{x:18,y:-2},dog:{x:9,y:1.6},speed:6},highway:{ped:{x:334,y:-8.2},dog:{x:0,y:0},speed:30},parking:{ped:{x:1.4,y:0.3},dog:{x:-6.0,y:-1.2},speed:1},city:{ped:{x:36,y:-5.2},dog:{x:58,y:6.6},speed:11},tunnel:{ped:{x:-60,y:-6},dog:{x:-60,y:-8},speed:22},hill:{ped:{x:-40,y:-4},dog:{x:-45,y:-4},speed:22},track:{ped:{x:-80,y:-30},dog:{x:-85,y:-30},speed:25}};
