/* sensors/imu/index.js — IMU achter de sensor-interface (zie sensors/lidar/index.js en CLAUDE.md) */
import {I,IBASE} from './state.js';
import params from './controls.js';
import EXPS from './experiments.js';
import {PRESETS,SENSORKEYS} from './presets.js';
import {fixMountH,mountPose} from '../../core/vehicle.js';
import {stepImu,resetImu,st} from './model.js';
import {imuStage,imuR,imuCam,drawImu} from './view.js';
import {metrics,initMeas} from './metrics.js';
import {makeCan} from './can.js';

let lastMetrics=0;
export default {
  id:'imu',label:'IMU',
  state:I,params,presets:PRESETS,experiments:EXPS,
  views:[{id:'imu',label:'IMU',stage:imuStage,renderer:imuR,camera:imuCam}],
  onChange(k){
    if(k==='preset'&&I.preset!=='custom')Object.assign(I,PRESETS[I.preset]);
    else if(SENSORKEYS.includes(k))I.preset='custom';
    if(k==='mount')fixMountH(I);
  },
  disabled(k){return k==='lpHz'&&!I.lp;},
  reset(o){const ns=JSON.parse(JSON.stringify(IBASE));ns.win=I.win;const pr=o.preset||'mems';Object.assign(ns,PRESETS[pr]);ns.preset=pr;Object.assign(ns,o);Object.assign(I,ns);resetImu();},
  eye(){const P=mountPose(I);return {x:P.x,y:P.y,yaw:P.yaw,h:1.2};},
  init(){initMeas();resetImu();},
  resetView(){},
  update3d(){},
  step(dt,now,force){const o=stepImu(dt);if(force||now-lastMetrics>200){metrics(o);lastMetrics=now;}},
  animate(){},
  render(vis){if(vis.has('imu'))drawImu();},
  // overzicht (core/insight.js): legende van de kleuren in de 3D-wereld en toestand: lvl 0 goed, 1 verminderd, 2 blind
  health(){return {lvl:0,txt:'versnelling en draaisnelheid'};},
  can:makeCan(),
  stats:()=>({out:st.out,hist:st.hist}),
  bench(){return 0;}
};
