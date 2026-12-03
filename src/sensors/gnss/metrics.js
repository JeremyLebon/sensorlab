/* sensors/gnss/metrics.js — meetblok (tabblad Meting), HUD-regel, kop en legende van het venster */
import {$,nl} from '../../core/util.js';
import {G} from './state.js';
import {FIX,st,toLatLon} from './model.js';
import {FIXCOL,drawSky} from './view.js';
const col=c=>'#'+c.toString(16).padStart(6,'0');
export function initMeas(){$('meas-gnss').insertAdjacentHTML('beforeend',`
  <section><h2>Ontvanger</h2><div id="gnsTab"></div></section>
  <section><h2>Satellieten</h2><div id="gnsSat"></div><p class="hint">Skyplot linksboven in het venster GNSS: groen zichtbaar, rood geblokkeerd (beweeg erover voor het object), grijs onder het elevatiemasker.</p></section>
  <section><h2>Formules</h2><p class="hint">positie uit minstens 4 satellieten (x, y, z en de klokfout van de ontvanger) · fout ≈ <span class="f">σ · HDOP</span> · dead reckoning: <span class="f">fout ≈ schaalfout · afstand + afstand · bias · t / 2</span> · 1° noorderbreedte ≈ 111 km</p></section>`);}
export function metrics(m,e){
  if(!m)return;const ll=m.x!==null?toLatLon(m.x,m.y):null,rows=[];
  rows.push(['Soort fix','<span style="color:'+col(FIXCOL[m.fix])+'">'+FIX[m.fix]+'</span>']);
  rows.push(['Satellieten zichtbaar',m.vis+' van '+m.sky.filter(s=>s.state!=='mask').length+' boven het masker',m.vis<4?'r':m.vis<6?'w':'']);
  rows.push(['HDOP',m.hdop?nl(m.hdop,1):'—',m.hdop>2?'w':'']);
  rows.push(['Verwachte fout (1σ)',m.fix?nl(m.sigma*100,0)+' cm':'—']);
  rows.push(['Werkelijke fout GNSS',m.fix?nl(Math.hypot(m.x-m.a.x,m.y-m.a.y)*100,0)+' cm':'—']);
  if(m.mp)rows.push(['Multipath','ja: '+m.blocked+' satellieten geblokkeerd','w']);
  if(ll)rows.push(['Positie',nl(ll.lat,7)+'° N · '+nl(ll.lon,7)+'° O']);
  rows.push(['Bron van de positie',e?e.src:'—',e&&e.src==='dead reckoning'?'w':'']);
  if(e&&e.err!==null&&e.err!==undefined)rows.push(['Fout van de schatting',nl(e.err*100,0)+' cm',e.err>1?'r':e.err>0.3?'w':'']);
  if(st.sinceFix>0)rows.push(['Zonder fix sinds',nl(st.sinceFix,1)+' s · '+nl(st.distDR,0)+' m','w']);
  if(G.mode==='rtk'&&m.fix===3&&m.vis>=6&&!m.mp)rows.push(['RTK convergeert',nl(Math.max(0,G.conv-st.convT),1)+' s tot fix']);
  $('gnsTab').innerHTML='<table>'+rows.map(r=>'<tr><td class="lbl">'+r[0]+'</td><td><b class="'+(r[2]||'')+'">'+r[1]+'</b></td></tr>').join('')+'</table>';
  $('gnsSat').innerHTML='<table>'+m.sky.filter(s=>s.state==='blocked').map(s=>'<tr><td class="lbl">'+s.sat.id+' (elevatie '+s.sat.el+'°)</td><td>'+s.by+'</td></tr>').join('')+'</table>'||'';
  drawSky(m.sky);
  $('hud-gnss').innerHTML='gnss · '+FIX[m.fix]+' · '+m.vis+' sat.'+(e&&e.err!=null?' · fout '+nl(e.err*100,0)+' cm':'')+(e&&e.src==='dead reckoning'?' · <span class="w">dead reckoning</span>':'');
  $('gnsHead').innerHTML='<b>GNSS</b>  '+FIX[m.fix]+' · '+m.vis+' satellieten · '+G.freq+' Hz';
  $('gnsLeg').innerHTML=FIX.map((f,i)=>'<span><i style="background:'+col(FIXCOL[i])+';border-radius:50%"></i>'+f+'</span>').join('')+(G.fusion?'<span><i style="background:#ff9a1f"></i>schatting</span>':'')+'<span><i style="background:#e8f1f5"></i>werkelijk</span>';
}
