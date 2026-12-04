/* sensors/cam/metrics.js — meetblok (tabblad Meting), HUD-regel, kop en legende van het venster */
import {$,nl} from '../../core/util.js';
import {K} from './state.js';
import {lensF} from './model.js';
export function initMeas(){$('meas-cam').insertAdjacentHTML('beforeend',`
  <section><h2>Rijstrook</h2><div id="camLane"></div></section>
  <section><h2>Herkende objecten</h2><div id="camObj"></div><p class="hint">Geschatte afstand = uit de hoogte in het beeld en een aangenomen hoogte per klasse (persoon 1,75 m, voertuig 1,5 m). Werkelijk = afstand vooruit tot het object.</p></section>
  <section><h2>Formules</h2><p class="hint">afstand ≈ <span class="f">f · H / h</span> (f = brandpuntsafstand in pixels, H = werkelijke hoogte, h = hoogte in het beeld) · een kind van 1,1 m aangezien voor 1,75 m → <span class="f">1,59 ×</span> te ver · mist: zicht ≈ <span class="f">3 / extinctie</span></p></section>`);}
const lvl=['niet gevonden','zwak','goed','zeer goed'];
export function metrics(r){if(!r)return;
  const rows=[];for(const side of ['links','rechts']){const l=r.lines[side];
    rows.push(['Lijn '+side,l===undefined?'—':!l?'geen markering':l.ok?nl(Math.abs(l.off),2)+' m · '+lvl[l.level]+(l.dashed?' (onderbroken)':''):'<b class="r">niet gevonden</b>',l&&l.ok&&l.level<2?'w':'']);}
  if(r.heading!==undefined)rows.push(['Hoek t.o.v. de rijstrook',nl(r.heading,1)+'°']);
  rows.push(['Zicht (mist)',nl(r.V,0)+' m',r.V<80?'w':'']);rows.push(['Licht',r.lightLabel]);if(r.cams)rows.push(['Camera\'s',r.cams.map(c=>c.label.split(' (')[0]+': '+c.n+(c.light==='tegenlicht'?' (verblind)':'')).join('<br>')]);rows.push(['Contrast lens + regen',Math.round(lensF()*100)+' %',lensF()<0.6?'w':'']);
  rows.push(['Belichting'+(r.inside?' (in tunnel / onder dak)':''),r.exp<0.7?'te donker ('+Math.round(r.exp*100)+' %)':r.exp>1.4?'overbelicht ('+Math.round(r.exp*100)+' %)':'goed',r.exp<0.7||r.exp>1.4?'w':'']);
  if(r.ldw)rows.push(['Waarschuwing','rijstrook verlaten ('+(r.ldw===1?'links':'rechts')+')','r']);
  $('camLane').innerHTML='<table>'+rows.map(x=>'<tr><td class="lbl">'+x[0]+'</td><td><b class="'+(x[2]||'')+'">'+x[1]+'</b></td></tr>').join('')+'</table>';
  $('camObj').innerHTML=r.objs.length?'<table><tr><td class="lbl"><b>Object</b></td><td><b>geschat · werkelijk</b></td></tr>'+r.objs.map(o=>'<tr><td class="lbl">'+o.o.name+'<br><span class="canlay2">'+o.cls+' · '+Math.round(o.conf*100)+' %</span></td><td>'+(o.cls==='verkeersbord'?'—':nl(o.est,1)+' m')+' · '+nl(o.d,1)+' m</td></tr>').join('')+'</table>':'<p class="hint">Niets herkend.</p>';
  const L=r.lines.links,Rr=r.lines.rechts,ln=(L&&L.ok?1:0)+(Rr&&Rr.ok?1:0);
  $('hud-cam').innerHTML='camera · '+K.hfov+'° · lijnen '+ln+'/2 · '+r.objs.length+' objecten'+(r.ldw?' · <span class="r">rijstrook verlaten</span>':'');
  $('camHead').innerHTML='<b>CAMERA</b>  '+(r.cams?(r.cams.find(c=>c.id===K.sel)||{label:''}).label.toLowerCase()+' · ':'')+r.view.lightLabel.toLowerCase()+' · '+K.hfov+'° · '+K.freq+' Hz';
  $('camLeg').innerHTML='<span><i style="background:#3cc77a"></i>lijn goed</span><span><i style="background:#ffa630"></i>lijn zwak</span><span><i style="background:#5fb8ff"></i>voertuig</span><span><i style="background:#ff5a8a"></i>persoon</span><span><i style="background:#ffd21f"></i>bord</span>';
}
