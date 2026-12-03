/* core/can.js — CAN-koppeling (tabblad CAN)

   Elke sensor met een `can`-blok (sensors/<id>/can.js) levert:
     sa      source address (J1939)
     hz      zendfrequentie (of rate() voor een variabele frequentie)
     frames  [{pgn, name, desc, sig:[{n, label, b (startbyte), len (1|2 bytes), s (schaal), o (offset), u (eenheid)}]}]
     values  () → {FRAME_NAME: {signaal: fysische waarde | null}}
   Core codeert dat in J1939-stijl: 29-bit ID = prioriteit 6 · PGN · SA, Intel (little-endian),
   raw = (waarde − offset) / schaal, geldig 0…0xFA (1 byte) of 0…0xFAFF (2 bytes),
   null = niet beschikbaar (0xFF / 0xFFFF), ongebruikte bytes 0xFF.

   Altijd: frames berekenen en tonen in het tabblad CAN (ook thuis, zonder hardware).
   Enkel met ?can in de URL (of de knop Verbinden): frames via een WebSocket naar de brug op de Raspberry Pi
   (pi/bridge.py), die ze op can0 zet. Zonder ?can maakt de pagina geen enkele verbinding (Toledo, GitHub Pages).

   Omgekeerd: het display (CR1140) kan het frame SIM_BESTURING (PGN 0xFF00) sturen om te rijden,
   regen, mist, stof of nat wegdek te schakelen. */
import {$,nl,toast} from './util.js';
import {S,F} from './state.js';
import {SENSORS} from './sensors.js';
import {setDriving,syncControls} from './ui.js';
import {updateFog} from './weather.js';
import {themeColors} from './scene.js';

const PRIO=6;
export const canId=(pgn,sa)=>((PRIO<<26)|(pgn<<8)|sa)>>>0;
const hex=(v,n)=>v.toString(16).toUpperCase().padStart(n,'0');
const MAXV=[0,0xFA,0xFAFF],NA=[0,0xFF,0xFFFF];

/* ---------- coderen en decoderen ---------- */
export function encode(fr,vals){
  const d=new Array(8).fill(0xFF),raw={};
  for(const g of fr.sig){
    const v=vals?vals[g.n]:null;let r;
    if(v===null||v===undefined||!Number.isFinite(v))r=NA[g.len];
    else r=Math.max(0,Math.min(MAXV[g.len],Math.round((v-(g.o||0))/g.s)));
    raw[g.n]=r;
    for(let i=0;i<g.len;i++)d[g.b+i]=(r>>(8*i))&0xFF;
  }
  return {data:d,raw};
}
export function decode(g,data){
  let r=0;for(let i=0;i<g.len;i++)r|=data[g.b+i]<<(8*i);
  return r>MAXV[g.len]?null:r*g.s+(g.o||0);
}

/* ---------- frame van het display naar de simulator ---------- */
// 2-bit-toestanden zoals in J1939: 00 uit, 01 aan, 11 = niet wijzigen
export const RX={pgn:0xFF00,name:'SIM_BESTURING',desc:'Van het display naar de simulator (elke SA). Enkel een gewijzigde waarde wordt toegepast.',sig:[
  {n:'rijden',label:'Rijden (bit 0–1: 00 stop, 01 rijden, 11 niet wijzigen)',b:0,bits:[0,2]},
  {n:'nat',label:'Nat wegdek (bit 2–3)',b:0,bits:[2,2]},
  {n:'stof',label:'Stofwolk (bit 4–5)',b:0,bits:[4,2]},
  {n:'regen',label:'Regen (0–100 %, 0xFF = niet wijzigen)',b:1,len:1,s:1,o:0,u:'%'},
  {n:'mist',label:'Mist (0–100 %, 0xFF = niet wijzigen)',b:2,len:1,s:1,o:0,u:'%'},
  {n:'snelheid',label:'Rijsnelheid (km/h, 0xFF = niet wijzigen)',b:3,len:1,s:1,o:0,u:'km/h'}]};
let lastRx=null;
function applyControl(data){
  const prev=lastRx;lastRx=data.slice();
  const changed=b=>!prev||prev[b]!==data[b];
  const bit2=(b,sh)=>(data[b]>>sh)&3;
  let dirty=false;
  if(changed(0)){
    const r=bit2(0,0),w=bit2(0,2),st=bit2(0,4);
    if(r<2&&(!prev||((prev[0]>>0)&3)!==r))setDriving(r===1);
    if(w<2&&(!prev||((prev[0]>>2)&3)!==w)){S.wet=w===1;themeColors();dirty=true;}
    if(st<2&&(!prev||((prev[0]>>4)&3)!==st)){S.dust=st===1;dirty=true;}
  }
  if(changed(1)&&data[1]<=100){S.rain=data[1]/100;dirty=true;}
  if(changed(2)&&data[2]<=100){S.fog=data[2]/100;updateFog();dirty=true;}
  if(changed(3)&&data[3]<=250){S.speed=Math.max(1,Math.min(40,Math.round(data[3]/3.6)));dirty=true;}
  if(dirty){F.dirty=true;syncControls();}
}

/* ---------- WebSocket naar de brug ---------- */
const C={url:null,ws:null,state:'uit',info:'',tx:0,rx:0,retry:0};
function wantedUrl(){
  const q=new URLSearchParams(location.search);if(!q.has('can'))return null;
  const v=q.get('can');if(v&&/^wss?:\/\//.test(v))return v;
  return 'ws://'+(location.hostname||'localhost')+':8765';
}
function connect(url){
  C.url=url;C.state='verbinden…';
  let ws;try{ws=new WebSocket(url);}catch{C.state='fout';return;}
  C.ws=ws;
  ws.onopen=()=>{C.state='verbonden';toast('CAN-brug verbonden');};
  ws.onclose=()=>{if(C.ws!==ws)return;C.ws=null;C.state='niet verbonden';clearTimeout(C.retry);C.retry=setTimeout(()=>{if(C.url)connect(C.url);},2000);};
  ws.onerror=()=>{};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
    if(m.type==='status'){C.info=m.text||'';return;}
    if(!Array.isArray(m.data))return;
    C.rx++;const id=m.id>>>0;rxSeen.set(id,{id,ext:!!m.ext,data:m.data.slice(0,8),t:performance.now()});
    if(m.ext&&((id>>8)&0xFFFF)===RX.pgn)applyControl(m.data);};
}
function disconnect(){C.url=null;clearTimeout(C.retry);if(C.ws){const w=C.ws;C.ws=null;w.close();}C.state='uit';}
function send(id,data){if(C.ws&&C.ws.readyState===1){C.ws.send(JSON.stringify({id,ext:true,data}));C.tx++;}}

/* ---------- periodiek zenden ---------- */
const last=new Map(),latest=new Map(),rxSeen=new Map();
const canSensors=()=>SENSORS.filter(s=>s.can);
export function canTick(now){
  for(const s of canSensors()){
    const hz=(s.can.rate&&s.can.rate())||s.can.hz,t=last.get(s.id)||0;
    if(now-t<1000/hz)continue;
    last.set(s.id,now);
    const vals=s.can.values();
    for(const fr of s.can.frames){
      const id=canId(fr.pgn,s.can.sa),{data,raw}=encode(fr,vals[fr.name]);
      latest.set(id,{fr,s,data,raw,vals:vals[fr.name]||{},hz});
      send(id,data);
    }
  }
  if(now-lastUi>250){lastUi=now;renderPane();}
}

/* ---------- tabblad CAN ---------- */
let lastUi=0;const txEls=new Map();
const fmtV=(g,v)=>v===null||v===undefined||!Number.isFinite(v)?'n.b.':nl(v,g.s>=1?0:g.s>=0.1?1:2)+(g.u?' '+g.u:'');
function layoutRows(fr){return fr.sig.map(g=>'<tr><td class="lbl">'+g.label+'</td><td>'+
  (g.bits?'byte '+g.b+' bit '+g.bits[0]+'–'+(g.bits[0]+g.bits[1]-1):'byte '+g.b+(g.len>1?'–'+(g.b+g.len-1):'')+' · '+String(g.s).replace('.',',')+(g.u?' '+g.u:'')+'/bit'+(g.o?' · offset '+String(g.o).replace('.',','):''))+'</td></tr>').join('');}
export function buildCanPane(){
  const p=$('pane-can');if(!p)return;txEls.clear();
  p.innerHTML=`
  <section><h2>CAN-bus</h2>
    <p class="hint">Zo zet een sensor-ECU zijn metingen op de bus: geen puntenwolk, maar een paar getallen per frame. Elk frame heeft een 29-bit ID (J1939): <span class="f">prioriteit 6 · PGN · source address</span>. Waarden staan little-endian (laagste byte eerst): <span class="f">fysisch = raw × schaal + offset</span>. 0xFF of 0xFFFF betekent <i>niet beschikbaar</i>.</p>
    <div class="canbar"><span id="canState" class="pill"></span><button class="act" id="canBtn"></button><button class="act sec" id="dbcBtn" title="Frame-beschrijving voor PCAN-View, CANalyzer, Busmaster …">DBC downloaden</button></div>
    <p class="hint" id="canInfo"></p>
  </section>
  <section><h2>Verzonden frames</h2><p class="hint">Klik op een frame voor de indeling: welke bytes, schaal en offset.</p><div id="canTx"><p class="hint">Nog geen frames.</p></div></section>
  <section><h2>Ontvangen frames</h2><div id="canRx"></div>
    <details class="canlay"><summary>${RX.name} · ID 18FF00xx — ${RX.desc}</summary><table>${layoutRows(RX)}</table></details>
  </section>`;
  $('canBtn').addEventListener('click',()=>{if(C.url)disconnect();else connect(wantedUrl()||'ws://'+(location.hostname||'localhost')+':8765');renderPane();});
  $('dbcBtn').addEventListener('click',downloadDbc);
  renderPane();
}
function renderPane(){
  const st=$('canState');if(!st)return;
  st.textContent='brug: '+C.state;st.className='pill '+(C.state==='verbonden'?'ok':C.url?'lo':'no');
  $('canBtn').textContent=C.url?'Verbreken':'Verbinden';
  $('canInfo').textContent=C.url?(C.url+(C.info?' · '+C.info:'')+' · '+C.tx+' verzonden, '+C.rx+' ontvangen'):'Niet verbonden: de frames worden enkel hier getoond. In het labo opent de Raspberry Pi de simulator met ?can in de adresbalk.';
  // frames: eenmaal opbouwen, daarna enkel de waarden bijwerken (anders gaat een klik op een frame verloren)
  const tx=$('canTx');
  for(const [id,f] of latest){
    let el=txEls.get(id);
    if(!el){
      if(!txEls.size)tx.innerHTML='';
      const d=document.createElement('details');d.className='canfr';
      d.innerHTML='<summary><b>'+hex(id,8)+'</b> '+f.fr.name+' <span class="canhz"></span><br><span class="candata"></span></summary>'+
        '<p class="hint">'+f.fr.desc+' · '+f.s.can.label+', SA 0x'+hex(f.s.can.sa,2)+', PGN 0x'+hex(f.fr.pgn,4)+'</p><table>'+
        f.fr.sig.map(g=>'<tr><td class="lbl">'+g.label+'<br><span class="canlay2">byte '+g.b+(g.len>1?'–'+(g.b+g.len-1):'')+' · ×'+String(g.s).replace('.',',')+(g.o?' + ('+String(g.o).replace('.',',')+')':'')+'</span></td><td><span class="raw"></span><br><b class="phys"></b></td></tr>').join('')+'</table>';
      tx.appendChild(d);
      el={hz:d.querySelector('.canhz'),data:d.querySelector('.candata'),raw:[...d.querySelectorAll('.raw')],phys:[...d.querySelectorAll('.phys')]};
      txEls.set(id,el);
    }
    el.hz.textContent=nl(f.hz,0)+' Hz';
    el.data.textContent=f.data.map(b=>hex(b,2)).join(' ');
    f.fr.sig.forEach((g,i)=>{el.raw[i].textContent=hex(f.raw[g.n],g.len*2);el.phys[i].textContent=fmtV(g,decode(g,f.data));});
  }
  let r='';for(const [id,m] of rxSeen)r+='<div class="canfr"><b>'+hex(id,8)+'</b> <span class="candata">'+m.data.map(b=>hex(b,2)).join(' ')+'</span></div>';
  $('canRx').innerHTML=r||'<p class="hint">Nog niets ontvangen.</p>';
}

/* ---------- DBC-bestand ---------- */
export function dbcText(){
  const L=['VERSION "sensorlab"','','NS_ :','','BS_:','','BU_: SENSORLAB DISPLAY',''];
  const sg=(g,node)=>{const sb=g.bits?g.b*8+g.bits[0]:g.b*8,len=g.bits?g.bits[1]:g.len*8,s=g.s??1,o=g.o??0;
    const max=g.bits?3:+(MAXV[g.len]*s+o).toFixed(4);
    return ' SG_ '+g.n+' : '+sb+'|'+len+'@1+ ('+s+','+o+') ['+(g.bits?0:o)+'|'+max+'] "'+(g.u||'')+'" '+node;};
  for(const s of canSensors())for(const fr of s.can.frames){
    L.push('BO_ '+((canId(fr.pgn,s.can.sa)|0x80000000)>>>0)+' '+fr.name+': 8 SENSORLAB');
    for(const g of fr.sig)L.push(sg(g,'DISPLAY'));L.push('');}
  L.push('BO_ '+((canId(RX.pgn,0x20)|0x80000000)>>>0)+' '+RX.name+': 8 DISPLAY');
  for(const g of RX.sig)L.push(sg(g,'SENSORLAB'));L.push('');
  for(const s of canSensors())for(const fr of s.can.frames)L.push('CM_ BO_ '+((canId(fr.pgn,s.can.sa)|0x80000000)>>>0)+' "'+fr.desc+'";');
  return L.join('\n')+'\n';
}
function downloadDbc(){
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([dbcText()],{type:'text/plain'}));a.download='sensorlab.dbc';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  catch{toast('Downloaden is hier niet toegelaten');}
}

export function initCan(){buildCanPane();const u=wantedUrl();if(u)connect(u);}
export const canLayout=()=>[...canSensors().flatMap(s=>s.can.frames.map(fr=>({sensor:s.can.label,sa:s.can.sa,hz:s.can.hz,id:canId(fr.pgn,s.can.sa),...fr}))),{sensor:'Display → simulator',sa:null,hz:null,id:canId(RX.pgn,0),...RX}];
export const canDebug=()=>({C:{...C,ws:!!C.ws},layout:canLayout(),latest:[...latest].map(([id,f])=>({id,name:f.fr.name,data:f.data,vals:f.vals})),dbc:dbcText()});
