/* sensors/imu/metrics.js — meetblok (tabblad Meting), HUD-regel en kop van het venster */
import {$,nl} from '../../core/util.js';
import {S,F} from '../../core/state.js';
import {I} from './state.js';
import {st} from './model.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';
export function initMeas(){$('meas-imu').insertAdjacentHTML('beforeend',`
  <section><h2>Meting IMU</h2><div id="imuTab"></div><p class="hint">De versnellingsmeter meet ook de zwaartekracht: in rust +9,81 m/s² volgens z. Pieken in het venster IMU: klik op ◀ strook of strook ▶ tijdens het rijden.</p></section>
  <section><h2>Formules</h2><p class="hint">dwarsversnelling in een bocht = <span class="f">v² / R = v · ω</span> · scheve montage: <span class="f">a<sub>x</sub> = g · sin(θ)</span> (1° → 0,17 m/s²) · koersfout = <span class="f">bias · t</span> · 1 g = 9,81 m/s²</p></section>`);}
let peak={ay:0,w:0,t:0};
export function metrics(o){
  if(!o)return;if(st.t-peak.t>5||Math.abs(o.ay)>Math.abs(peak.ay))peak={ay:o.ay,w:o.w,t:st.t};
  const v=egoSpeed(),rows=[
   ['a_x · a_y · a_z',nl(o.ax,2)+' · '+nl(o.ay,2)+' · '+nl(o.az,2)+' m/s²'],
   ['Werkelijk a_x · a_y',nl(o.tax,2)+' · '+nl(o.tay,2)+' m/s²'],
   ['Grootste dwarsversnelling (laatste 5 s)',nl(peak.ay,2)+' m/s² ('+nl(Math.abs(peak.ay)/9.81,3)+' g)'],
   ['Gierhoeksnelheid gemeten · werkelijk',nl(o.w,2)+' · '+nl(o.tw,2)+' °/s'],
   ['Helling uit de versnellingsmeter (pitch · roll)',nl(o.pitch,2)+'° · '+nl(o.roll,2)+'°',Math.abs(o.pitch)>0.5||Math.abs(o.roll)>0.5?'w':''],
   ['Koersfout uit de gyro',nl(o.hErr,2)+'°',Math.abs(o.hErr)>2?'r':Math.abs(o.hErr)>0.5?'w':''],
   ['Geschatte bias (stilstand)',I.zupt?nl(o.bEst,3)+' °/s':'uit'],
   ['Snelheid',Math.round(v*3.6)+' km/h']];
  $('imuTab').innerHTML='<table>'+rows.map(r=>'<tr><td class="lbl">'+r[0]+'</td><td><b class="'+(r[2]||'')+'">'+r[1]+'</b></td></tr>').join('')+'</table>';
  $('hud-imu').innerHTML='imu · a_y '+nl(o.ay,2)+' m/s² · ω '+nl(o.w,2)+' °/s · koersfout <span class="'+(Math.abs(o.hErr)>2?'r':Math.abs(o.hErr)>0.5?'w':'g')+'">'+nl(o.hErr,1)+'°</span>';
  $('imuHead').innerHTML='<b>IMU</b>  '+I.freq+' Hz · grijs = werkelijk, kleur = gemeten'+(I.lp?' (gefilterd '+nl(I.lpHz,1)+' Hz)':'');
}
