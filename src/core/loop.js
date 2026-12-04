/* core/loop.js — hoofdlus en opstart */
import {$} from './util.js';
import {S,EGO,F} from './state.js';
import {W,TDX,buildWorld,walkPos,groundH} from './world.js';
import {renderer,scene,camera,controls,veh,buildWorldMeshes,themeColors} from './scene.js';
import {updateRain,updateDust,updateFog} from './weather.js';
import {view,setView,followCams,camSync,camSyncX} from './camera.js';
import {resize,setLayout,buildLayoutButtons,VIS} from './layout.js';
import {buildPanels} from './panels.js';
import {buildControls,syncControls,setMode} from './ui.js';
import {applyState,buildExps,EXPS} from './experiments.js';
import {SENSORS,SMAP} from './sensors.js';
import {canTick,initCan,canDebug} from './can.js';
import {initInsight,insightTick} from './insight.js';
import {applyLight,tickLight} from './light.js';
import {stepDrive,egoSpeed,INP} from './drive.js';
import {autonomy,A} from './autonomy.js';
import {stepTraffic,egoCollide,CRASH} from './traffic.js';

let last=performance.now(),dashT=0;
// dashboard rechtsboven in de 3D-wereld: snelheid, pedalen, stuur, beslissing van de autonome modus
function dash(){const now=performance.now();if(now-dashT<120)return;dashT=now;const el=$('dash');
  if(EGO.mode==='cruise'){el.hidden=true;return;}el.hidden=false;
  const v=egoSpeed(),pc=f=>Math.round(100*Math.min(1,Math.max(0,f||0)))+' %';
  let h='<div class="spd">'+Math.round(v*3.6)+' km/h'+(v<-0.05?' (achteruit)':'')+'</div>gas '+pc(EGO.gas)+' · rem '+pc(EGO.brake)+'<br>stuur '+(EGO.steer*180/Math.PI).toFixed(0)+'° · '+(EGO.acc||0).toFixed(1)+' m/s²';
  if(CRASH.t>0)h+='<br><span class="ns">BOTSING</span> met '+CRASH.name;
  if(A.state!=='uit'){const red=A.state==='NOODREM'||A.state==='OVERNEMEN'||A.state==='VEILIG STOPPEN';h+='<br>'+(red?'<span class="ns">'+A.state+'</span>':'<b>'+A.state+'</b>')+(A.obst||A.state==='op zicht'||A.state==='bocht'||red?'<br>'+A.why+(A.ttc?' · TTC '+A.ttc.toFixed(1)+' s':''):'');
    if(EGO.mode==='auto')h+='<br>rijstrook: '+A.lat;}
  el.innerHTML=h;}
function frame(now){
  const dt=Math.min(0.1,(now-last)/1000);last=now;
  camSync();
  // eigen wagen (core/drive.js): cruise, manueel of autonoom. Noodrem: autonoom altijd, manueel als AEB aanstaat.
  let cmd=EGO.mode==='auto'?A.cmd:null;
  if(EGO.mode==='manual'&&S.aeb&&A.state==='NOODREM'&&EGO.v>0.5){INP.stop=true;A.override=true;}else if(A.override){INP.stop=false;A.override=false;}
  const prev={vx:S.vx,vy:S.vy,yaw:EGO.yaw};stepDrive(dt,cmd);if(EGO.mode!=='cruise')egoCollide(prev,dt);
  // rijdend verkeer
  if(F.driving){
    if(W.dynamic&&EGO.mode!=='cruise')stepTraffic(dt);   // verkeer houdt rekening met de eigen wagen
    if(W.dynamic)for(const o of W.objs)if(o.walk){if(EGO.mode==='cruise'){o.wt+=dt;walkPos(o);}TDX.set(o.uid+'#w',o.wt);if(o.group)o.group.position.z=-o.dy;}
    if(W.dynamic)for(const o of W.objs)if(o.v0){o.dx+=o.v*dt;const x=(o.hx??0)+o.dx;if(x-S.vx>380)o.dx-=600;else if(x-S.vx<-220)o.dx+=600;TDX.set(o.uid,o.dx);if(o.dy)TDX.set(o.uid+'#y',o.dy);if(o.group){o.group.position.x=o.dx;o.group.position.z=-(o.dy||0);}}
    const end=(EGO.mode!=='cruise'&&W.endDrive)||W.end;if(!F.worldDirty&&S.vx>end){S.vx=W.start;TDX.clear();F.worldDirty=true;const sh=end-W.start;camera.position.x-=sh;controls.target.x-=sh;camSyncX();}}
  if(F.worldDirty){buildWorld();buildWorldMeshes();F.worldDirty=false;F.dirty=true;if(W.track&&EGO.mode==='cruise')setMode('manual');}
  if(F.pendingCam){setView(F.pendingCam);for(const s of SENSORS)if(s.resetView)s.resetView();F.pendingCam=null;camSync();}
  // helling: hoogte en kanteling (pitch) uit de grond onder de voor- en achteras; EGO.z = grond onder de voorbumper
  {const c=Math.cos(EGO.yaw),hf=groundH(S.vx-0.91*c),hr=groundH(S.vx-3.75*c);EGO.pitch=Math.atan((hf-hr)/2.84)*1;EGO.z=hr+3.75*Math.tan(EGO.pitch);}
  veh.position.set(S.vx,EGO.z,-S.vy);veh.rotation.set(0,EGO.yaw,EGO.pitch,'YZX');
  // voorwielen draaien mee met het stuur (enkel zichtbaar in manueel/autonoom)
  if(veh.userData.frontWheels)for(const w of veh.userData.frontWheels)w.rotation.y=EGO.steer;
  for(const s of SENSORS)s.update3d();
  const force=F.dirty;F.dirty=false;
  for(const s of SENSORS)s.step(dt,now,force);
  if(EGO.mode==='auto'||(EGO.mode==='manual'&&S.aeb))autonomy(dt);else A.state='uit';
  dash();insightTick(now);tickLight();
  canTick(now);
  followCams();if(view!=='sensor')controls.update();
  for(const s of SENSORS)s.animate(dt);
  updateRain(dt);updateDust(dt);
  if(VIS.has('world'))renderer.render(scene,camera);
  for(const s of SENSORS)s.render(VIS);
  requestAnimationFrame(frame);
}

export function start(){
  new ResizeObserver(resize).observe($('viewsBox'));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{themeColors();updateFog();});
  buildPanels();buildLayoutButtons();buildControls();buildExps();syncControls();
  buildWorld();buildWorldMeshes();F.worldDirty=false;resize();setView('free');for(const s of SENSORS)if(s.init)s.init();
  initCan();initInsight();applyLight();
  setLayout(innerWidth<860?['world']:['world','lidar']);   // meer vensters via de knoppen bovenaan
  requestAnimationFrame(frame);
  // testhaak (tests/smoke.mjs)
  window.__sim={EGO,S,F,SENSORS,sensors:SMAP,applyState,EXPS,stat:SENSORS[0].stats,setLayout,W:()=>W,bench:SENSORS[0].bench,can:canDebug,INP,A,setMode};
}
