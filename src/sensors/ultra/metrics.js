/* sensors/ultra/metrics.js — meetblok (tabblad Meting), HUD-regel en kop/legende van het venster */
import {$,nl} from '../../core/util.js';
import {S,F} from '../../core/state.js';
import {U} from './state.js';
import {sound,envF,DEAD} from './model.js';
import {legendHtml} from './view.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';

export function initMeas(){$('meas-ultra').insertAdjacentHTML('beforeend',`
  <section><h2>Wat meet elke sensor?</h2><div id="ultTab"></div><p class="hint">Gemeten = wat de ECU berekent uit de looptijd van de eerste echo. Werkelijk = afstand tot het punt dat de echo gaf. Soort echo: <i>vlak</i> (loodrecht op een muur), <i>hoek</i> (rand of hoek, zwak), <i>rond</i> (paal, persoon).</p></section>
  <section><h2>Meetwaarden ultrasoon</h2><div id="ultMet"></div></section>
  <section><h2>Formules</h2>
    <p class="hint">afstand = <span class="f">c · t / 2</span> · <span class="f">c = 331,3 · √(1 + T/273,15)</span> m/s · fout zonder compensatie = <span class="f">d · (c<sub>20 °C</sub>/c<sub>T</sub> − 1)</span> · verplaatsing tussen twee metingen = <span class="f">v / f</span> · kegelbreedte op afstand d = <span class="f">2 · d · tan(α/2)</span></p>
  </section>`);}

export function metrics(m){
  const res=m?m.res:[];let t='<table><tr><td class="lbl"><b>Sensor</b></td><td><b>gemeten · werkelijk</b></td></tr>';
  for(const r of res){const g=r.d===null?(r.blind?'<b class="r">dode zone</b>':r.kind==='verstoord'?'<b class="w">verstoord</b>':'—'):'<b>'+nl(r.d,2)+' m</b>';
    t+='<tr><td class="lbl">'+r.sp.label+(r.obj?'<br><span class="canlay2">'+r.obj+(r.kind?' · '+r.kind:'')+'</span>':'')+'</td><td>'+g+(r.trueD!==null&&r.kind!=='regen'?' · '+nl(r.trueD,2)+' m':'')+'</td></tr>';}
  $('ultTab').innerHTML=t+'</table>';
  const c=sound(U.temp),c20=sound(20),err=U.tempComp?0:(c20/c-1),v=Math.abs(egoSpeed()),rows=[];
  rows.push(['Geluidssnelheid bij '+U.temp+' °C',nl(c,1)+' m/s']);
  rows.push(['Fout door temperatuur op 1 m',U.tempComp?'gecompenseerd':(err>=0?'+':'')+nl(err*100,1)+' cm',!U.tempComp&&Math.abs(err)>0.02?'w':'']);
  rows.push(['Looptijd heen en terug voor 1 m',nl(2/c*1000,2)+' ms']);
  rows.push(['Effectief bereik (vlakke muur)',nl(U.rmax*Math.sqrt(envF()),2)+' m',envF()<0.6?'w':'']);
  rows.push(['Effectief bereik (kind, ±0,6)',nl(U.rmax*Math.sqrt(envF()*0.6),2)+' m']);
  rows.push(['Dode zone',nl(DEAD,2)+' m']);
  rows.push(['Kegelbreedte op 1 m',nl(2*Math.tan(U.hfov/2*Math.PI/180),2)+' m']);
  rows.push(['Verplaatsing tussen twee metingen',v?nl(v/U.freq*100,0)+' cm':'stilstand',v/U.freq>0.15?'w':'']);
  if(v)rows.push(['Snelheid',Math.round(v*3.6)+' km/h'+(v>3?' — te snel voor ultrasoon':''),v>3?'r':'']);
  $('ultMet').innerHTML='<table>'+rows.map(r=>'<tr><td class="lbl">'+r[0]+'</td><td><b class="'+(r[2]||'')+'">'+r[1]+'</b></td></tr>').join('')+'</table>';
  const near=res.filter(r=>r.d!==null).sort((a,b)=>a.d-b.d)[0];
  $('hud-ultra').innerHTML='ultrasoon · '+res.length+' sensoren · '+nl(U.rmax,1)+' m · '+(near?'dichtst: <span class="'+(near.d<0.3?'r':near.d<0.6?'w':'g')+'">'+nl(near.d,2)+' m</span> ('+near.sp.label.toLowerCase()+')':'niets binnen bereik');
  $('ultHead').innerHTML='<b>ULTRASOON</b>  '+res.length+' sensoren · '+U.freq+' Hz\nringen om de 0,5 m · boog = gemeten afstand';
  $('ultLeg').innerHTML=legendHtml();
}
