/* sensors/gnss/controls.js — UI-schema GNSS + odometrie (tabblad Sensor); core/ui.js zet er "gnss." voor */
import {mountOpts} from '../../core/vehicle.js';
import {GNSS_MOUNTS} from './presets.js';
export default [
  {g:'GNSS',items:[
   {k:'preset',t:'sel',label:'Voorbeeld',opts:[['rtk','RTK (±2 cm)'],['sbas','GNSS + SBAS/EGNOS (±0,6 m)'],['single','Zonder correcties (±1,5 m)'],['custom','— eigen instelling —']]},
   {k:'mode',t:'sel',label:'Correcties',opts:[['rtk','RTK (basisstation)'],['sbas','SBAS (EGNOS)'],['single','Geen']]},
   {k:'freq',label:'Meetfrequentie',min:1,max:20,step:1,u:' Hz',d:0},
   {k:'mask',label:'Elevatiemasker',min:0,max:30,step:1,u:'°',d:0},
   {k:'conv',label:'Convergentietijd RTK',min:0,max:30,step:1,u:' s',d:0},
   {k:'multipath',t:'chk',label:'Multipath (weerkaatsing op gebouwen)'}]},
  {g:'Montage antenne',items:[
   {k:'mount',t:'sel',label:'Plaats',opts:mountOpts(GNSS_MOUNTS)},
   {k:'mountH',label:'Hoogte',min:1.0,max:3.5,step:0.05,u:' m',d:2}]},
  {g:'Dead reckoning (zonder fix)',note:'Zonder fix rekent de ECU verder met de wielsnelheid (odometrie) en de gyro.',items:[
   {k:'fusion',t:'chk',label:'Verder rekenen met odometrie en gyro'},
   {k:'odoErr',label:'Schaalfout odometrie (banden)',min:-5,max:5,step:0.5,u:' %',d:1},
   {k:'gyroBias',label:'Bias gyro (gierhoeksnelheid)',min:0,max:1,step:0.05,u:' °/s',d:2},
   {k:'trail',t:'chk',label:'Spoor tonen in het venster GNSS'}]}
];
