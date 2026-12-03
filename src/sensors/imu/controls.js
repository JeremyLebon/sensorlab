/* sensors/imu/controls.js — UI-schema IMU (tabblad Sensor); core/ui.js zet er "imu." voor */
import {mountOpts} from '../../core/vehicle.js';
import {IMU_MOUNTS} from './presets.js';
export default [
  {g:'IMU',items:[
   {k:'preset',t:'sel',label:'Voorbeeld',opts:[['mems','MEMS (auto, ESP/airbag)'],['cheap','Goedkoop (hobby)'],['tactical','Industrieel (FOG)'],['custom','— eigen instelling —']]},
   {k:'freq',label:'Meetfrequentie',min:10,max:200,step:10,u:' Hz',d:0},
   {k:'accNoise',label:'Ruis versnellingsmeter (1σ)',min:0,max:0.2,step:0.005,u:' m/s²',d:3},
   {k:'gyroNoise',label:'Ruis gyro (1σ)',min:0,max:0.5,step:0.005,u:' °/s',d:3},
   {k:'gyroBias',label:'Bias gyro',min:0,max:1,step:0.01,u:' °/s',d:2},
   {k:'vib',t:'chk',label:'Trillingen van de wagen tijdens het rijden'}]},
  {g:'Montage',items:[
   {k:'mount',t:'sel',label:'Plaats',opts:mountOpts(IMU_MOUNTS)},
   {k:'pitchErr',label:'Scheef gemonteerd: pitch (neus omhoog)',min:-5,max:5,step:0.25,u:'°',d:2},
   {k:'rollErr',label:'Scheef gemonteerd: roll',min:-5,max:5,step:0.25,u:'°',d:2}]},
  {g:'Verwerking',items:[
   {k:'zupt',t:'chk',label:'Bias van de gyro schatten bij stilstand'},
   {k:'lp',t:'chk',label:'Laagdoorlaatfilter'},
   {k:'lpHz',label:'Kantelfrequentie filter',min:0.2,max:10,step:0.1,u:' Hz',d:1}]}
];
