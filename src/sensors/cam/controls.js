/* sensors/cam/controls.js — UI-schema camera (tabblad Sensor); core/ui.js zet er "cam." voor */
import {mountOpts} from '../../core/vehicle.js';
import {CAM_MOUNTS} from './presets.js';
import {RING} from './model.js';
export default [
  {g:'Camera',items:[
   {k:'preset',t:'sel',label:'Voorbeeld',opts:[['ring','8 camera\'s rondom (Tesla-stijl)'],['front','Frontcamera (52°)'],['wide','Groothoek (100°)'],['rear','Achteruitrijcamera (120°)'],['side','Spiegelcamera rechts'],['custom','— eigen instelling —']]},
   {k:'sel',t:'sel',label:'Beeld van (8 camera\'s)',opts:RING.map(c=>[c.id,c.label])},
   {k:'hfov',label:'Horizontale beeldhoek',min:20,max:140,step:2,u:'°',d:0},
   {k:'freq',label:'Beelden per seconde (detectie)',min:5,max:30,step:1,u:' Hz',d:0}]},
  {g:'Montage',items:[
   {k:'mount',t:'sel',label:'Plaats',opts:mountOpts(CAM_MOUNTS)},
   {k:'mountH',label:'Hoogte',min:0.2,max:2.5,step:0.05,u:' m',d:2},
   {k:'mountYaw',label:'Draaiing t.o.v. de plaats',min:-90,max:90,step:5,u:'°',d:0}]},
  {g:'Lens (zon, maan, nacht: tabblad Omgeving → Licht)',items:[
   {k:'dirt',label:'Vuile lens / voorruit',min:0,max:1,step:0.05,fmt:v=>v==0?'proper':Math.round(v*80)+' % minder contrast'}]},
  {g:'Detectie',items:[
   {k:'lanes',t:'chk',label:'Rijstrookmarkering zoeken'},
   {k:'objects',t:'chk',label:'Objecten herkennen'},
   {k:'boxes',t:'chk',label:'Kaders en labels tonen'}]}
];
