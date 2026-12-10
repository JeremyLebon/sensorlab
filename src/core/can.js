/* core/can.js — CAN-koppeling (tabblad CAN)

   Gewone CAN (CAN 2.0A): 11-bit ID's, 8 databytes, Intel-volgorde (laagste byte eerst). Geen J1939.
   Elke sensor met een `can`-blok (sensors/<id>/can.js) levert:
     hz      zendfrequentie (of rate() voor een variabele frequentie)
     frames  [{id, name, desc, sig:[{n, label, b (startbyte), len (1|2|4 bytes), s (schaal), signed?, u (eenheid)}]}]
     values  () → {FRAME_NAME: {signaal: fysische waarde | null}}
   Core codeert: raw = waarde / schaal, afgerond, als unsigned of signed (two's complement) integer.
   null = geen meting: unsigned 0xFF / 0xFFFF, signed 0x80 / 0x8000. Ongebruikte bytes 0x00.

   ID-blokken: 0x100 display → simulator, 0x110 lidar, 0x120 radar; voorzien: 0x130 ultrasoon,
   0x140 GNSS, 0x150 IMU, 0x160 camera.

   Altijd: frames berekenen en tonen in het tabblad CAN (ook thuis, zonder hardware).
   Enkel met ?can in de URL (of de knop Verbinden): frames via een WebSocket naar de brug op de Raspberry Pi
   (pi/bridge.py), die ze op can0 zet. Zonder ?can maakt de pagina geen enkele verbinding (Toledo, GitHub Pages).

   In het labo (pagina van de Pi geladen): de brug stuurt de configuratie van de post (postnummer, rol = sensor).
   De pagina kiest dan die sensor en zendt enkel zijn frames. Eén laptop bestuurt de post, andere laptops kijken mee
   tot ze de besturing overnemen. Diagnose voor de docent: /diag op de Pi.

   Omgekeerd: het display (CR1140) kan het frame SIM_BESTURING (ID 0x100) sturen om te rijden,
   regen, mist, stof of nat wegdek te schakelen. */
import {$,nl,toast} from './util.js';
import {S,F,EGO} from './state.js';
import {DISP,egoSpeed} from './drive.js';
import {A} from './autonomy.js';
import {CRASH} from './traffic.js';
import {SENSORS} from './sensors.js';
import {setDriving,syncControls,showSensorTab,setMode,changeLane} from './ui.js';
import {setLayout} from './layout.js';
import {updateFog} from './weather.js';
import {themeColors} from './scene.js';

const hex=(v,n)=>(v>>>0).toString(16).toUpperCase().padStart(n,'0');
const UMAX=[0,0xFE,0xFFFE,0,0xFFFFFFFE],UNA=[0,0xFF,0xFFFF,0,0xFFFFFFFF],SMAX=[0,0x7F,0x7FFF,0,0x7FFFFFFF],SNA=[0,0x80,0x8000,0,0x80000000];
const hex3=v=>'0x'+hex(v,3);

/* ---------- coderen en decoderen ---------- */
export function encode(fr,vals){
  const d=new Array(8).fill(0),raw={};
  for(const g of fr.sig){
    const v=vals?vals[g.n]:null;let r;
    if(v===null||v===undefined||!Number.isFinite(v))r=g.signed?SNA[g.len]:UNA[g.len];
    else{r=Math.round(v/g.s);
      if(g.signed){r=Math.max(-SMAX[g.len],Math.min(SMAX[g.len],r));if(r<0)r+=2**(8*g.len);}
      else r=Math.max(0,Math.min(UMAX[g.len],r));}
    if(g.bits){r=Number.isFinite(v)?Math.round(v)&((1<<g.bits[1])-1):0;raw[g.n]=r;d[g.b]|=r<<g.bits[0];continue;}   // bitveld in één byte
    raw[g.n]=r;
    for(let i=0;i<g.len;i++)d[g.b+i]=Math.floor(r/2**(8*i))%256;
  }
  return {data:d,raw};
}
export function decode(g,data){
  if(g.bits)return (data[g.b]>>g.bits[0])&((1<<g.bits[1])-1);
  let r=0;for(let i=0;i<g.len;i++)r+=data[g.b+i]*2**(8*i);
  if(g.signed){if(r===SNA[g.len])return null;if(r>=SNA[g.len])r-=2**(8*g.len);}
  else if(r===UNA[g.len])return null;
  return r*g.s;
}

/* ---------- frame van het display naar de simulator ---------- */
export const RX={id:0x100,name:'SIM_BESTURING',desc:'Van het display naar de simulator. Enkel een gewijzigde waarde wordt toegepast, zodat je in de simulator ook zelf nog kunt bijsturen.',sig:[
  {n:'rijden',label:'Rijden (bit 0: 0 stop, 1 rijden)',b:0,bits:[0,1]},
  {n:'nat',label:'Nat wegdek (bit 1)',b:0,bits:[1,1]},
  {n:'stof',label:'Stofwolk (bit 2)',b:0,bits:[2,1]},
  {n:'regen',label:'Regen (0–100 %)',b:1,len:1,s:1,u:'%'},
  {n:'mist',label:'Mist (0–200 %, 100 = dichte mist ±38 m zicht, 200 = zeer dichte mist ±19 m)',b:2,len:1,s:1,u:'%'},
  {n:'snelheid',label:'Rijsnelheid (5–144 km/h)',b:3,len:1,s:1,u:'km/h'}]};
/* Rijden vanaf het display (knoppen op de CR1140). Zenden elke 50 ms; waakhond: na 300 ms zonder frame of met een
   alive-teller die niet verandert (3 frames) remt de wagen tot stilstand: de veilige toestand van drive-by-wire. */
export const DRV={id:0x101,name:'SIM_RIJDEN',desc:'Van het display naar de simulator: rijden met de knoppen. Elke 50 ms zenden. Zonder frame binnen 300 ms, of met een alive-teller die niet verandert, remt de wagen tot stilstand.',sig:[
  {n:'modus',label:'Modus (0 display bestuurt niet, 1 manueel, 2 cruise, 3 autonoom)',b:0,len:1,s:1},
  {n:'gas',label:'Gaspedaal (0–100 %)',b:1,len:1,s:1,u:'%'},
  {n:'rem',label:'Rempedaal (0–100 %)',b:2,len:1,s:1,u:'%'},
  {n:'stuur',label:'Stuur (−100…+100 %, + = links; 0 = het stuur veert terug)',b:3,len:1,s:1,signed:true,u:'%'},
  {n:'achteruit',label:'Achteruit (bit 0)',b:4,bits:[0,1]},
  {n:'strook_links',label:'Rijstrook naar links (bit 1, bij 0 → 1)',b:4,bits:[1,1]},
  {n:'strook_rechts',label:'Rijstrook naar rechts (bit 2, bij 0 → 1)',b:4,bits:[2,1]},
  {n:'noodstop',label:'Noodstop (bit 3)',b:4,bits:[3,1]},
  {n:'aeb',label:'Noodremassistent aan (bit 4)',b:4,bits:[4,1]},
  {n:'snelheid',label:'Gewenste snelheid cruise/autonoom (0 = ongewijzigd)',b:5,len:1,s:1,u:'km/h'},
  {n:'alive',label:'Alive-teller (+1 per frame)',b:7,len:1,s:1}]};
const MODES=[null,'manual','cruise','auto'];
function applyDrive(data){
  const d=data.concat([0,0,0,0,0,0,0,0]).slice(0,8),now=performance.now(),mode=d[0];
  if(mode===0||mode>3){if(DISP.active){DISP.active=false;DISP.timeout=false;toast('Display bestuurt niet meer: de laptop rijdt');}DISP.mode=0;return;}
  if(d[7]===DISP.cnt)DISP.stuck++;else DISP.stuck=0;DISP.cnt=d[7];
  if(DISP.stuck>=3)return;                                     // alive-teller staat stil: frame niet vertrouwen
  DISP.last=now;if(DISP.timeout){DISP.timeout=false;toast('Display terug: besturing hersteld');}
  if(!DISP.active)toast('Het display bestuurt de wagen');
  DISP.active=true;DISP.mode=mode;
  const want=MODES[mode];if(EGO.mode!==want)setMode(want);
  DISP.gas=Math.min(100,d[1])/100;DISP.brake=Math.min(100,d[2])/100;
  const st=d[3]>127?d[3]-256:d[3];DISP.steer=Math.max(-1,Math.min(1,st/100));
  const b=d[4],rise=i=>((b>>i)&1)&&!((DISP.bits>>i)&1);
  DISP.rev=!!(b&1);DISP.stop=!!(b&8);
  if(rise(1))changeLane(1);if(rise(2))changeLane(-1);
  if(!DISP.seen||((b^DISP.bits)&16)){S.aeb=!!(b&16);syncControls();}   // eerste frame, daarna enkel bij een wijziging
  DISP.bits=b;DISP.seen=true;
  if(d[5]>0&&d[5]!==DISP.kmh){S.speed=Math.max(1,Math.min(40,Math.round(d[5]/3.6)));DISP.kmh=d[5];syncControls();}
  if(want==='cruise'){const go=!DISP.stop&&DISP.brake<0.5&&(DISP.gas>0||F.driving);if(go!==F.driving)setDriving(go);}
}
function watchdog(now){
  if(!DISP.active||DISP.timeout)return;
  if(now-DISP.last>300||DISP.stuck>=3){DISP.timeout=true;toast('DISPLAY TIME-OUT: de wagen remt tot stilstand');if(EGO.mode==='cruise')setDriving(false);}
}

/* Toestand van de eigen wagen naar het display (op elke post, los van de rol). */
export const VEH={id:0x170,name:'SIM_VOERTUIG',desc:'Van de simulator naar het display: toestand van de eigen wagen, op elke post, 20 Hz.',hz:20,sig:[
  {n:'snelheid',label:'Snelheid (− = achteruit)',b:0,len:2,s:0.1,signed:true,u:'km/h'},
  {n:'stuur',label:'Stuur (+ = links)',b:2,len:1,s:1,signed:true,u:'%'},
  {n:'modus',label:'Modus (bit 0–6: 1 manueel, 2 cruise, 3 autonoom, zelfde codes als SIM_RIJDEN)',b:3,bits:[0,7]},
  {n:'display',label:'Display bestuurt (bit 7)',b:3,bits:[7,1]},
  {n:'toestand',label:'Autonoom: 0 uit, 1 vrij, 2 volgen, 3 op zicht, 4 bocht, 5 noodrem, 6 overnemen, 7 veilig stoppen',b:4,len:1,s:1},
  {n:'rijdt',label:'Rijdt (bit 0)',b:5,bits:[0,1]},
  {n:'botsing',label:'Botsing (bit 1)',b:5,bits:[1,1]},
  {n:'noodrem',label:'Noodrem actief (bit 2)',b:5,bits:[2,1]},
  {n:'timeout',label:'Display time-out (bit 3)',b:5,bits:[3,1]},
  {n:'obstakel',label:'Afstand tot het dichtste obstakel in het rijpad (0xFF = geen)',b:6,len:1,s:1,u:'m'},
  {n:'alive',label:'Alive-teller (0–254)',b:7,len:1,s:1}]};
const STATES=['uit','vrij','volgen','op zicht','bocht','NOODREM','OVERNEMEN','VEILIG STOPPEN'];
let vehAlive=0;
function vehValues(){const v=egoSpeed(),o=A.obst;
  return {snelheid:v*3.6,stuur:EGO.mode==='cruise'?0:(EGO.steer||0)/(30*Math.PI/180)*100,modus:{manual:1,cruise:2,auto:3}[EGO.mode]||0,display:DISP.active?1:0,
    toestand:EGO.mode==='cruise'?0:Math.max(0,STATES.indexOf(A.state)),rijdt:Math.abs(v)>0.05?1:0,botsing:CRASH.t>0?1:0,noodrem:A.state==='NOODREM'?1:0,
    timeout:DISP.timeout?1:0,obstakel:o&&EGO.mode!=='cruise'&&o.x<254?Math.max(0,o.x):null,alive:vehAlive};}

let lastRx=null;
function applyControl(data){
  const d=data.concat([0,0,0,0,0,0,0,0]).slice(0,8),prev=lastRx;lastRx=d;
  const bit=(x,i)=>(x>>i)&1,chg=b=>!prev||prev[b]!==d[b];
  let dirty=false;
  if(!prev||bit(prev[0],0)!==bit(d[0],0))setDriving(bit(d[0],0)===1);
  if(!prev||bit(prev[0],1)!==bit(d[0],1)){S.wet=bit(d[0],1)===1;themeColors();dirty=true;}
  if(!prev||bit(prev[0],2)!==bit(d[0],2)){S.dust=bit(d[0],2)===1;dirty=true;}
  if(chg(1)){S.rain=Math.min(100,d[1])/100;dirty=true;}
  if(chg(2)){S.fog=Math.min(200,d[2])/100;updateFog();dirty=true;}
  if(chg(3)&&d[3]>0){S.speed=Math.max(1,Math.min(40,Math.round(d[3]/3.6)));dirty=true;}
  if(dirty){F.dirty=true;syncControls();}
}

/* ---------- WebSocket naar de brug ---------- */
const C={url:null,ws:null,state:'uit',info:'',tx:0,rx:0,retry:0,post:null,rol:null,rolLabel:'',ctl:null,clients:0,roleSet:false};
// pagina van de Pi (http): de brug luistert op dezelfde host op /ws; geopend als bestand: ws://localhost:8765
const onPi=()=>/^https?:$/.test(location.protocol);
const defUrl=()=>onPi()?(location.protocol==='https:'?'wss':'ws')+'://'+location.host+'/ws':'ws://'+(location.hostname||'localhost')+':8765';
function wantedUrl(){
  const q=new URLSearchParams(location.search);if(!q.has('can'))return null;
  const v=q.get('can');if(v&&/^wss?:\/\//.test(v))return v;
  return defUrl();
}
function connect(url){
  C.url=url;C.state='verbinden…';
  let ws;try{ws=new WebSocket(url);}catch{C.state='fout';return;}
  C.ws=ws;
  ws.onopen=()=>{C.state='verbonden';toast('CAN-brug verbonden');
    ws.send(JSON.stringify({type:'hello',ua:navigator.userAgent,frames:[...canSensors().flatMap(s=>s.can.frames.map(fr=>[fr.id,fr.name,s.can.hz])),[VEH.id,VEH.name,VEH.hz]]}));};
  ws.onclose=()=>{if(C.ws!==ws)return;C.ws=null;C.state='niet verbonden';clearTimeout(C.retry);C.retry=setTimeout(()=>{if(C.url)connect(C.url);},2000);};
  ws.onerror=()=>{};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
    if(m.type==='status'){C.info=m.text||'';return;}
    if(m.type==='config'){applyPost(m);return;}
    if(m.type==='role'){C.ctl=m.ctl;C.clients=m.clients;renderPane();return;}
    if(!Array.isArray(m.data))return;
    C.rx++;const id=m.id>>>0;rxSeen.set(id,{id,ext:!!m.ext,data:m.data.slice(0,8),t:performance.now()});
    if(!m.ext&&id===RX.id)applyControl(m.data);
    if(!m.ext&&id===DRV.id)applyDrive(m.data);};
}
// rol van de post: die sensor kiezen en zijn venster tonen (één keer, daarna mag de student zelf rondkijken)
function applyPost(m){const ch=m.rol!==C.rol;C.post=m.post;C.rol=m.rol;C.rolLabel=m.rolLabel||m.rol;
  const b=document.getElementById('postBadge')||Object.assign(document.createElement('span'),{id:'postBadge',className:'postbadge'});
  b.textContent='Post '+(m.post||'?')+' · '+C.rolLabel;document.querySelector('header .brand')?.appendChild(b);
  if(ch&&m.rol&&m.rol!=='alle'&&SENSORS.some(s=>s.id===m.rol)){showSensorTab(m.rol);if(!C.roleSet||ch)setLayout(['world',m.rol]);C.roleSet=true;toast('Post '+(m.post||'?')+': '+C.rolLabel);}
  renderPane();}
function disconnect(){C.url=null;clearTimeout(C.retry);if(C.ws){const w=C.ws;C.ws=null;w.close();}C.state='uit';}
function send(id,data){if(C.ws&&C.ws.readyState===1){C.ws.send(JSON.stringify({id,ext:false,data}));C.tx++;}}

/* ---------- periodiek zenden ---------- */
const last=new Map(),latest=new Map(),rxSeen=new Map();
const canSensors=()=>SENSORS.filter(s=>s.can);
export function canTick(now){
  for(const s of canSensors()){
    const mine=!C.rol||C.rol==='alle'||s.id===C.rol;   // labo: enkel de frames van de sensor van deze post op de bus
    const hz=(s.can.rate&&s.can.rate())||s.can.hz,t=last.get(s.id)||0;
    if(now-t<1000/hz)continue;
    last.set(s.id,now);
    const vals=s.can.values();
    for(const fr of s.can.frames){
      const id=fr.id,{data,raw}=encode(fr,vals[fr.name]);
      latest.set(id,{fr,s,data,raw,vals:vals[fr.name]||{},hz});
      if(mine&&!(onPi()&&C.state==='verbonden'&&C.post===null))send(id,data);   // labo: eerst de rol van de post kennen
    }
  }
  // toestand van de wagen: op elke post, 20 Hz
  watchdog(now);
  if(now-(last.get('veh')||0)>=1000/VEH.hz){last.set('veh',now);vehAlive=(vehAlive+1)%255;
    const vals=vehValues(),{data,raw}=encode(VEH,vals);latest.set(VEH.id,{fr:VEH,s:{can:{label:'Eigen wagen'}},data,raw,vals,hz:VEH.hz});
    if(!(onPi()&&C.state==='verbonden'&&C.post===null))send(VEH.id,data);}
  if(now-lastUi>250){lastUi=now;renderPane();}
}

/* ---------- tabblad CAN ---------- */
let lastUi=0;const txEls=new Map();
const fmtV=(g,v)=>v===null||v===undefined||!Number.isFinite(v)?'n.b.':nl(v,g.s>=1?0:g.s>=0.1?1:2)+(g.u?' '+g.u:'');
function layoutRows(fr){return fr.sig.map(g=>'<tr><td class="lbl">'+g.label+'</td><td>'+
  (g.bits?'byte '+g.b+' bit '+g.bits[0]:'byte '+g.b+(g.len>1?'–'+(g.b+g.len-1):'')+' · '+String(g.s).replace('.',',')+(g.u?' '+g.u:'')+'/bit')+'</td></tr>').join('');}
export function buildCanPane(){
  const p=$('pane-can');if(!p)return;txEls.clear();
  p.innerHTML=`
  <section><h2>CAN-bus</h2>
    <p class="hint">Zo zet een sensor-ECU zijn metingen op de bus: geen puntenwolk, maar een paar getallen per frame. Gewone CAN met een 11-bit ID per frame. Een waarde van 2 bytes staat met de laagste byte eerst (Intel): <span class="f">raw = byte0 + 256·byte1</span>, <span class="f">fysisch = raw × schaal</span>. Signed waarden zijn two's complement (0xFFFF = −1). 0xFFFF (of 0x8000 bij signed) betekent <i>geen meting</i>.</p>
    <div class="canbar"><span id="canState" class="pill"></span><button class="act" id="canBtn"></button><button class="act sec" id="dbcBtn" title="Frame-beschrijving voor PCAN-View, CANalyzer, Busmaster …">DBC downloaden</button></div>
    <p class="hint" id="canInfo"></p>
    <div class="canbar" id="canPost" hidden><span id="canRole" class="pill"></span><button class="act" id="canTake">Besturing overnemen</button><a class="act sec" id="canDiag" href="/diag" target="_blank" rel="noopener">Diagnose (docent)</a></div>
  </section>
  <section><h2>Verzonden frames</h2><p class="hint">Klik op een frame voor de indeling: welke bytes, schaal en of de waarde signed is.</p><div id="canTx"><p class="hint">Nog geen frames.</p></div></section>
  <section><h2>Ontvangen frames</h2><div id="canRx"></div>
    <details class="canlay"><summary>${RX.name} · ID 0x100 — ${RX.desc}</summary><table>${layoutRows(RX)}</table></details>
    <details class="canlay"><summary>${DRV.name} · ID 0x101 — ${DRV.desc}</summary><table>${layoutRows(DRV)}</table></details>
  </section>`;
  $('canBtn').addEventListener('click',()=>{if(C.url)disconnect();else connect(wantedUrl()||defUrl());renderPane();});
  $('canTake').addEventListener('click',()=>{if(C.ws&&C.ws.readyState===1)C.ws.send(JSON.stringify({type:'take'}));});
  $('dbcBtn').addEventListener('click',downloadDbc);
  renderPane();
}
function renderPane(){
  const st=$('canState');if(!st)return;
  st.textContent='brug: '+C.state;st.className='pill '+(C.state==='verbonden'?'ok':C.url?'lo':'no');
  $('canBtn').textContent=C.url?'Verbreken':'Verbinden';
  const pp=$('canPost');pp.hidden=!(C.state==='verbonden'&&C.post!==null);
  if(!pp.hidden){const r=$('canRole');r.textContent='Post '+(C.post||'?')+' · '+C.rolLabel+' · '+(C.ctl?'jij bestuurt deze post':C.ctl===false?'kijker: een andere laptop bestuurt':'wacht op de eerste frames')+(C.clients>1?' · '+C.clients+' laptops':'');
    r.className='pill '+(C.ctl?'ok':'lo');$('canTake').hidden=C.ctl!==false;$('canDiag').hidden=!onPi();}
  $('canInfo').textContent=C.url?(C.url+(C.info?' · '+C.info:'')+' · '+C.tx+' verzonden, '+C.rx+' ontvangen'):'Niet verbonden: de frames worden enkel hier getoond. In het labo opent de Raspberry Pi de simulator met ?can in de adresbalk.';
  // frames: eenmaal opbouwen, daarna enkel de waarden bijwerken (anders gaat een klik op een frame verloren)
  const tx=$('canTx');
  for(const [id,f] of latest){
    let el=txEls.get(id);
    if(!el){
      if(!txEls.size)tx.innerHTML='';
      const d=document.createElement('details');d.className='canfr';
      d.innerHTML='<summary><b>'+hex3(id)+'</b> '+f.fr.name+' <span class="canhz"></span><br><span class="candata"></span></summary>'+
        '<p class="hint">'+f.fr.desc+' · '+f.s.can.label+'</p><table>'+
        f.fr.sig.map(g=>'<tr><td class="lbl">'+g.label+'<br><span class="canlay2">'+(g.bits?'byte '+g.b+' bit '+g.bits[0]+(g.bits[1]>1?'–'+(g.bits[0]+g.bits[1]-1):''):'byte '+g.b+(g.len>1?'–'+(g.b+g.len-1):'')+' · ×'+String(g.s).replace('.',',')+(g.signed?' · signed':''))+'</span></td><td><span class="raw"></span><br><b class="phys"></b></td></tr>').join('')+'</table>';
      tx.appendChild(d);
      el={hz:d.querySelector('.canhz'),data:d.querySelector('.candata'),raw:[...d.querySelectorAll('.raw')],phys:[...d.querySelectorAll('.phys')]};
      txEls.set(id,el);
    }
    el.hz.textContent=nl(f.hz,0)+' Hz';
    el.data.textContent=f.data.map(b=>hex(b,2)).join(' ');
    f.fr.sig.forEach((g,i)=>{el.raw[i].textContent=g.bits?String(f.raw[g.n]):hex(f.raw[g.n],g.len*2);el.phys[i].textContent=g.bits?String(decode(g,f.data)):fmtV(g,decode(g,f.data));});
  }
  let r='';for(const [id,m] of rxSeen)r+='<div class="canfr"><b>'+(m.ext?hex(id,8):hex3(id))+'</b> <span class="candata">'+m.data.map(b=>hex(b,2)).join(' ')+'</span></div>';
  $('canRx').innerHTML=r||'<p class="hint">Nog niets ontvangen.</p>';
}

/* ---------- DBC-bestand ---------- */
export function dbcText(){
  const L=['VERSION "sensorlab"','','NS_ :','','BS_:','','BU_: SENSORLAB DISPLAY',''];
  const sg=(g,node)=>{
    if(g.bits)return ' SG_ '+g.n+' : '+(g.b*8+g.bits[0])+'|'+g.bits[1]+'@1+ (1,0) [0|'+((1<<g.bits[1])-1)+'] "" '+node;
    const n=8*g.len,s=g.s,mx=g.signed?SMAX[g.len]:UMAX[g.len],mn=g.signed?-SMAX[g.len]:0;
    return ' SG_ '+g.n+' : '+g.b*8+'|'+n+'@1'+(g.signed?'-':'+')+' ('+s+',0) ['+(+(mn*s).toFixed(4))+'|'+(+(mx*s).toFixed(4))+'] "'+(g.u||'')+'" '+node;};
  const all=[...canSensors().flatMap(s=>s.can.frames.map(fr=>[fr,'SENSORLAB','DISPLAY'])),[VEH,'SENSORLAB','DISPLAY'],[RX,'DISPLAY','SENSORLAB'],[DRV,'DISPLAY','SENSORLAB']];
  for(const [fr,tx,rx] of all){L.push('BO_ '+fr.id+' '+fr.name+': 8 '+tx);for(const g of fr.sig)L.push(sg(g,rx));L.push('');}
  for(const [fr] of all)L.push('CM_ BO_ '+fr.id+' "'+fr.desc+'";');
  return L.join('\n')+'\n';
}
function downloadDbc(){
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([dbcText()],{type:'text/plain'}));a.download='sensorlab.dbc';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  catch{toast('Downloaden is hier niet toegelaten');}
}

export function initCan(){buildCanPane();const u=wantedUrl();if(u)connect(u);}
export const canLayout=()=>[...canSensors().flatMap(s=>s.can.frames.map(fr=>({sensor:s.can.label,hz:s.can.hz,...fr}))),{sensor:'Eigen wagen',...VEH},{sensor:'Display → simulator',hz:null,...RX},{sensor:'Display → simulator',hz:20,...DRV}];
export const canDebug=()=>({C:{...C,ws:!!C.ws,url:C.url},layout:canLayout(),latest:[...latest].map(([id,f])=>({id,name:f.fr.name,data:f.data,vals:f.vals})),dbc:dbcText()});
