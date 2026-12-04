/* core/insight.js — inzicht in de 3D-wereld (rechtsboven):
   - bovenaanzicht van de wagen in het klein: waar elke sensor zit, wat hij ziet (gezichtsveld) en hoe hij het stelt
     (groen goed, oranje verminderd, rood blind); grijs = telt niet mee in de autonome configuratie. Hover = uitleg.
   - Legende (hover of klik): de kleuren van alle sensoren in de 3D-wereld (sensor.legend()).
   - Werking (klik): de keten van het autonome systeem, live: sensoren → wereldmodel → planning → regeling, met de
     functie die nu de snelheid bepaalt ("waarom remt of stopt hij?").
   Sensoren leveren optioneel legend() (HTML), health() → {lvl, txt} en top() → [{x, y, yaw°, fov°, r}];
   zonder top() gebruikt het overzicht de montageplaats (state.mount) en state.hfov. */
import {S,EGO} from './state.js';
import {SENSORS} from './sensors.js';
import {A} from './autonomy.js';
import {mountPose,CARL} from './vehicle.js';
import {egoSpeed} from './drive.js';
import {$} from './util.js';

const COL={lidar:'#1fb5a3',radar:'#ffb000',ultra:'#3cc77a',gnss:'#5fb8ff',imu:'#b48cff',cam:'#ff5a8a'};
const R0={lidar:2.4,radar:5.5,cam:5,ultra:1.6};   // getekende straal (m) van het gezichtsveld, niet het echte bereik
const LVL=['var(--ok)','var(--warn)','var(--bad)'],LVT=['goed','verminderd','blind'];
const SC=11,CX=50,FY=50;   // px per m, midden, voorkant van de wagen in het bovenaanzicht
const P=(x,y)=>[(CX-y*SC).toFixed(1),(FY-x*SC).toFixed(1)];
let topSig='',legSig='',T=0;

export function initInsight(){
  const st=$('stage'),box=document.createElement('div');box.className='insight';box.id='insight';
  box.innerHTML='<svg class="topv" id="topv" viewBox="0 0 100 130" role="img" aria-label="Bovenaanzicht van de wagen met de sensoren"></svg>'+
    '<div class="ichips"><span class="chip" id="legBtn" tabindex="0">Legende</span><button class="chip" id="workBtn" title="Hoe beslist het autonome systeem? Waarom remt of stopt de wagen?">Werking</button></div>'+
    '<div class="legpop" id="legPop"></div>';
  st.appendChild(box);
  const w=document.createElement('div');w.className='work';w.id='work';w.hidden=true;
  w.innerHTML='<div class="wh"><b>Werking van het autonome systeem</b><button class="chip" id="workX" aria-label="Sluiten">✕</button></div>'+
    '<div class="why" id="wWhy"></div><div class="wgrid">'+
    ['1 · Sensoren <i>meten</i>','2 · Wereldmodel <i>samenvoegen</i>','3 · Planning <i>beslissen</i>','4 · Regeling <i>uitvoeren</i>']
      .map((t,i)=>(i?'<div class="arr">→</div>':'')+'<div class="wb"><div class="wt">'+t+'</div><div class="wc" id="wB'+i+'"></div></div>').join('')+'</div>';
  st.appendChild(w);
  $('workBtn').onclick=()=>{w.hidden=!w.hidden;$('workBtn').classList.toggle('on',!w.hidden);T=0;};
  $('workX').onclick=()=>{w.hidden=true;$('workBtn').classList.remove('on');};
  $('legBtn').onclick=()=>box.classList.toggle('pin');   // aanraakscherm: klikken houdt de legende open
}

const used=s=>EGO.mode==='cruise'||!!S.ause[s.id];
function shapes(s){if(s.top)return s.top();const st=s.state;if(!st||!st.mount)return [];
  const m=mountPose(st);return [{x:m.x,y:m.y,yaw:m.yaw*180/Math.PI,fov:st.hfov||0,r:R0[s.id]||0}];}
function wedge(sp,col,on){const [x,y]=P(sp.x,sp.y);if(!sp.fov||!sp.r)return '';const op=on?0.22:0.06;
  if(sp.fov>=359)return '<circle cx="'+x+'" cy="'+y+'" r="'+(sp.r*SC).toFixed(1)+'" fill="'+col+'" fill-opacity="'+op+'" stroke="'+col+'" stroke-opacity="'+(on?0.7:0.25)+'" stroke-width="0.6"/>';
  const a0=(sp.yaw-sp.fov/2)*Math.PI/180,a1=(sp.yaw+sp.fov/2)*Math.PI/180,
    [x0,y0]=P(sp.x+sp.r*Math.cos(a0),sp.y+sp.r*Math.sin(a0)),[x1,y1]=P(sp.x+sp.r*Math.cos(a1),sp.y+sp.r*Math.sin(a1));
  return '<path d="M'+x+' '+y+' L'+x0+' '+y0+' A'+(sp.r*SC).toFixed(1)+' '+(sp.r*SC).toFixed(1)+' 0 '+(sp.fov>180?1:0)+' 0 '+x1+' '+y1+' Z" fill="'+col+'" fill-opacity="'+op+'" stroke="'+col+'" stroke-opacity="'+(on?0.7:0.25)+'" stroke-width="0.6"/>';}

function drawTop(){
  // wagen: carrosserie, voorruit, achterruit
  const [bx,by]=P(0,0.92),w=1.84*SC,h=CARL*SC;
  let g='<rect x="'+bx+'" y="'+by+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="5" class="car"/>'+
    '<rect x="'+P(-1.3,0.72)[0]+'" y="'+P(-1.3,0.72)[1]+'" width="'+(1.44*SC).toFixed(1)+'" height="'+(0.5*SC).toFixed(1)+'" rx="2" class="glass"/>'+
    '<rect x="'+P(-3.75,0.68)[0]+'" y="'+P(-3.75,0.68)[1]+'" width="'+(1.36*SC).toFixed(1)+'" height="'+(0.35*SC).toFixed(1)+'" rx="2" class="glass"/>';
  let marks='';
  for(const s of SENSORS){const on=used(s),col=on?COL[s.id]||'#999':'#8a949e',hl=s.health?s.health():{lvl:0,txt:''};
    const tip=s.label+(EGO.mode==='cruise'?'':on?' · telt mee':' · telt niet mee')+' · '+LVT[hl.lvl]+(hl.txt?': '+hl.txt:'');
    const sh=shapes(s);let part='';for(const sp of sh)part+=wedge(sp,col,on);
    for(const sp of sh){const [x,y]=P(sp.x,sp.y);
      part+='<circle cx="'+x+'" cy="'+y+'" r="2.3" fill="'+col+'" stroke="'+(on?LVL[hl.lvl]:'#8a949e')+'" stroke-width="1.4"/>';}
    marks+='<g><title>'+tip+'</title>'+part+'</g>';}
  const html=g+marks+'<text x="50" y="127" class="cap">'+(EGO.mode==='cruise'?'alle sensoren meten':'grijs = telt niet mee')+'</text>';
  if(html!==topSig){$('topv').innerHTML=html;topSig=html;}
}

function drawLegend(){
  const h=SENSORS.filter(s=>s.legend).map(s=>'<div class="lg"><b style="color:'+COL[s.id]+'">'+s.label+'</b> '+s.legend()+'</div>').join('')+
    '<div class="lg"><b>Bovenaanzicht</b> rand van de stip: <span><i style="background:var(--ok)"></i>goed</span><span><i style="background:var(--warn)"></i>verminderd</span><span><i style="background:var(--bad)"></i>blind</span><span><i style="background:#8a949e"></i>telt niet mee</span></div>';
  if(h!==legSig){$('legPop').innerHTML=h;legSig=h;}
}

const f1=x=>(x==null||!isFinite(x))?'—':x.toFixed(1).replace('.',','),f0=x=>(x==null||!isFinite(x))?'—':x.toFixed(0);
function drawWork(){
  const v=egoSpeed(),kmh=Math.round(v*3.6),arb=A.arb||[],win=arb[A.win];
  // waarom?
  let why;
  if(EGO.mode==='cruise')why='<b>Cruise:</b> vaste snelheid, de sensoren sturen niets. Kies <b>Autonoom</b> om het systeem te zien beslissen.';
  else if(EGO.mode==='manual')why='<b>Manueel:</b> jij rijdt. Het systeem bewaakt enkel de noodrem ('+(S.aeb?'aan':'uit')+')'+(A.state==='NOODREM'?' en <b class="bad">remt nu: '+A.why+'</b>':'.');
  else why=win?'<b>'+(win.a<-0.3?'Remt':win.a>0.3?'Versnelt':'Houdt snelheid')+' door: '+win.f+'</b> — '+win.why:'—';
  $('wWhy').innerHTML=why;
  // 1 sensoren
  let h='<table>';
  for(const s of SENSORS){const on=used(s),hl=s.health?s.health():{lvl:0,txt:''},pr=(A.per||{})[s.id];
    h+='<tr class="'+(on?'':'off')+'"><td><i style="background:'+(COL[s.id]||'#999')+'"></i>'+s.label+'</td><td style="color:'+LVL[hl.lvl]+'">'+hl.txt+'</td><td>'+
      (!on?'telt niet mee':s.obstacles?(pr&&pr.n?pr.n+' in rijpad, dichtste '+f1(pr.near.x)+' m':'niets in rijpad'):'—')+'</td></tr>';}
  $('wB0').innerHTML=h+'</table>';
  // 2 wereldmodel
  const o=A.obst;
  h='<p><b>Dichtste obstakel</b><br>'+(o?o.name+' ('+o.src+')<br>'+f1(o.x)+' m · relatief '+f1(A.vr)+' m/s'+(A.ttc?' · botstijd '+f1(A.ttc)+' s':''):'geen in het rijpad')+'</p>'+
    '<p><b>Zicht</b> (lidar of camera; radar telt niet mee)<br>'+(A.sight==null?'— (geen lidar of camera)':f0(A.sight)+' m, '+A.sightSrc)+'</p>'+
    '<p><b>Rijstrook</b><br>'+A.lat+(A.ey!=null?' · '+f1(A.ey)+' m naast het midden':'')+'</p>'+
    '<p><b>ODD</b> · level '+A.lvl+(A.lvl===4?' (geen bestuurder)<br>stoppen onder 40 m zicht':' (met bestuurder)<br>overnemen onder 25 m zicht of zonder lijnen')+'<br>'+
    (A.mrc?'<b class="bad">buiten het ODD</b>':A.takeover?'<b class="bad">bestuurder moet overnemen</b>':'binnen het ODD')+'</p>';
  $('wB1').innerHTML=EGO.mode==='cruise'?'<p class="mut">niet actief in cruise</p>':h;
  // 3 planning: arbitrage
  h='<p><b>Snelheid</b>: elke functie vraagt een versnelling, de laagste wint (de noodrem gaat altijd voor).</p><table>';
  arb.forEach((e,i)=>{h+='<tr class="'+(i===A.win?'win':'')+'"><td>'+(i===A.win?'▶ ':'')+e.f+'</td><td class="num">'+f1(e.a)+' m/s²</td><td>'+e.why+'</td></tr>';});
  h+='</table><p><b>Sturen</b>: pure pursuit naar het midden van de rijstrook · '+A.lat+'</p>';
  $('wB2').innerHTML=EGO.mode==='auto'?h:'<p class="mut">enkel in Autonoom'+(EGO.mode==='manual'?' (manueel: enkel noodrem)':'')+'</p>';
  // 4 regeling
  const pc=x=>Math.round(100*Math.min(1,Math.max(0,x||0)))+' %';
  $('wB3').innerHTML='<p><b>Gevraagd</b><br>'+f1(EGO.mode==='auto'?A.cmd.acc:EGO.acc)+' m/s² · stuur '+f0((EGO.steer||0)*180/Math.PI)+'°</p><p><b>Pedalen</b><br>gas '+pc(EGO.gas)+' · rem '+pc(EGO.brake)+'</p><p><b>Wagen</b><br>'+kmh+' km/h · '+f1(EGO.acc)+' m/s²</p>';
}

export function insightTick(now){if(now-T<250)return;T=now;
  drawTop();drawLegend();const w=$('work');if(w&&!w.hidden)drawWork();}
