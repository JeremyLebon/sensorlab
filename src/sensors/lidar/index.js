/* sensors/lidar/index.js — de lidar achter de sensor-interface
   core/loop.js roept per frame update3d → step → animate → render op; core/ui.js gebruikt params/state/onChange/disabled;
   core/experiments.js gebruikt reset; core/camera.js gebruikt eye; core/layout.js gebruikt views.
   Deze module importeert GEEN core/ui, camera, layout, experiments of loop (zie core/sensors.js). */
import {toast,nl} from '../../core/util.js';
import {S,EGO,F} from '../../core/state.js';
import {fixMountH} from '../../core/vehicle.js';
import {W,groundH} from '../../core/world.js';
import {L,LBASE} from './state.js';
import params from './controls.js';
import EXPS from './experiments.js';
import {PRESETS,SENSORKEYS} from './presets.js';
import {lidarPose,effRange} from './model.js';
import {fullScan,sweepStep,moveDynamicPoints,computeStats,updateRate,STAT,PB,scanIdle,whenIdle,setWorkers,workerCount,debugColMs} from './scan.js';
import {updateBeams,ptsGeo} from './pointcloud.js';
import {updateSensorMesh} from './mount3d.js';
import {metrics,initMeas,legendHtml} from './metrics.js';
import can from './can.js';
import {$} from '../../core/util.js';
import {pcvStage,pcvR,pcvScene,pcvCam,pcvCtl,pcvWorld,pcvEgo,pcvSensor,YAX,pcvView,setPcvView} from './pcview.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';

let scanAcc=0,liveAcc=0,lastMetrics=0,needMetrics=false;
// minimale montagehoogte boven de carrosserie
function fixMount(){if(fixMountH(L))toast('Op deze plaats: montagehoogte '+nl(L.mountH,2)+' m');}

export default {
  id:'lidar',label:'Lidar',
  state:L,                     // eigen toestand; UI-sleutels "lidar.<key>"
  params,                      // UI-schema (tabblad Sensor)
  presets:PRESETS,
  experiments:EXPS,
  views:[{id:'lidar',label:'Puntenwolk',stage:pcvStage,renderer:pcvR,camera:pcvCam}],
  // UI: na wijziging van een eigen sleutel (zonder prefix)
  onChange(k){
    if(k==='preset'&&L.preset!=='custom')Object.assign(L,PRESETS[L.preset]);
    else if(SENSORKEYS.includes(k)){L.preset='custom';if(k==='type'&&L.type==='static'&&L.hfov>180)L.hfov=120;}
    if(['mount','mountH','preset'].includes(k))fixMount();
    if(k==='mount')L.mountYaw=0;
  },
  disabled(k){return (k==='vfov'&&L.layers===1)||(k==='deskew'&&L.type!=='rot');},
  // experiment: standaard VLP-16; weergavekeuzes (kleur, puntgrootte, live) blijven behouden tenzij opgegeven
  reset(o){
    const ns=JSON.parse(JSON.stringify(LBASE));Object.assign(ns,{color:L.color,psize:L.psize,live:L.live});
    const pr=o.preset||'vlp16';Object.assign(ns,PRESETS[pr]);ns.preset=pr;
    for(const k in o){if(k==='err')Object.assign(ns.err,o.err);else ns[k]=o[k];}
    for(const k in ns)L[k]=k==='err'?Object.assign({},ns.err):ns[k];
  },
  eye(){const P=lidarPose();return {x:P.x,y:P.y,yaw:P.yaw,h:L.mountH};},   // camerastandpunt "Vanuit sensor"
  init(){initMeas();setPcvView('3d');},
  resetView(){setPcvView(pcvView);},
  // 3D-model op de wagen en het voertuigframe van het puntenwolkvenster bijwerken
  update3d(){
    pcvEgo.position.set(0,0,0);pcvWorld.rotation.y=-EGO.yaw;pcvWorld.position.set(-S.vx,-(EGO.z||0),S.vy).applyAxisAngle(YAX,-EGO.yaw);
    {const P=lidarPose();pcvSensor.position.set(P.x,L.mountH,-P.y);}updateSensorMesh();
  },
  // meten: force = instelling of wereld gewijzigd → volledige scan
  step(dt,now,force){
    scanAcc+=dt;liveAcc+=dt;
    if(force){fullScan(egoSpeed());scanAcc=0;liveAcc=0;needMetrics=true;}
    else if(F.driving){moveDynamicPoints(dt);if(L.type==='rot')sweepStep(dt);else if(scanAcc>=1/L.freq){fullScan(0);scanAcc=0;}updateRate(dt);}
    else if(L.live&&liveAcc>0.3){fullScan(0);liveAcc=0;}
    // meettabellen: na een volledige scan zodra alle resultaten binnen zijn (workers), anders max. 4× per seconde
    if(needMetrics&&scanIdle()){computeStats();metrics();lastMetrics=now;needMetrics=false;}
    else if((F.driving||L.live)&&now-lastMetrics>250){computeStats();metrics();lastMetrics=now;}
  },
  animate(dt){
    if(pcvView==='drv'){pcvCam.position.set(-0.6,1.25,0);pcvCam.lookAt(30,0.6,0);}else pcvCtl.update();
    updateBeams(dt);
  },
  // vis = set zichtbare vensters; de legende in de 3D-wereld enkel als het puntenwolkvenster verborgen is
  render(vis){if(vis.has('lidar'))pcvR.render(pcvScene,pcvCam);$('legend').style.display=vis.has('lidar')?'none':'';},
  // overzicht (core/insight.js): legende van de kleuren in de 3D-wereld en toestand: lvl 0 goed, 1 verminderd, 2 blind
  legend(){return legendHtml()+'<span><i style="background:#d26a00"></i>stralen</span>';},
  health(){const r=Math.min(150,effRange(0.35));return {lvl:r>=60?0:r>=25?1:2,txt:'voetganger tot '+r.toFixed(0)+' m'+(S.fog>0||S.rain>0?' (mist/regen)':'')};},
  can,
  // autonome modus: dichtste punt in het rijpad (0,3–2,2 m boven de grond), voertuigframe t.o.v. de voorbumper
  sight(){return Math.min(150,effRange(0.35));},   // tot waar een voetganger (ρ 0,35) nog terugkaatst: rijden op zicht
  obstacles(inPath){if(!PB)return [];const pa=ptsGeo.attributes.position.array,c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw);let best=null;
    // grondschatting aan: hoogte boven de grond onder het punt (helling = geen obstakel); uit: t.o.v. het vlak van de wagen
    const gs=S.groundSeg&&W.profile;
    // regen- en mistdruppels (bron 3, 4) geven zwakke echo's: weggefilterd met een intensiteitsdrempel; stof (5) is te dicht
    for(let k=0;k<PB.N;k++){if(PB.OID[k]===-2||PB.BL[k]||PB.SRC[k]===3||PB.SRC[k]===4)continue;const z=gs?pa[k*3+1]-groundH(pa[k*3]):PB.Z[k];if(z<0.3||z>2.2)continue;
      const wx=pa[k*3]-S.vx,wy=-pa[k*3+2]-S.vy,x=wx*c+wy*s,y=-wx*s+wy*c;if(!inPath(x,y))continue;if(!best||x<best.x)best={x,y,k};}
    return best?[{x:best.x,y:best.y,name:'punt van de lidar'}]:[];},
  stats:()=>STAT,
  async bench(){await whenIdle();const t=performance.now();fullScan(0);await whenIdle();computeStats();return performance.now()-t;},
  setWorkers, workerCount, whenIdle,
  debugBuffer:()=>({OID:Array.from(PB.OID),SRC:Array.from(PB.SRC),BL:Array.from(PB.BL),Z:Array.from(PB.Z),nL:PB.L}),
  debugColMs:()=>debugColMs()
};
