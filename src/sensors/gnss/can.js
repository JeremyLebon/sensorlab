/* sensors/gnss/can.js — wat de GNSS-ontvanger op de CAN-bus zet (gewone CAN, 11-bit ID's 0x140–0x142) */
import {S,F,EGO} from '../../core/state.js';
import {G} from './state.js';
import {st,toLatLon} from './model.js';
import {egoSpeed,egoVelW} from '../../core/drive.js';
export function makeCan(){
  return {
    hz:10,label:'GNSS',rate:()=>G.freq,
    frames:[
      {id:0x140,name:'GNSS_POS',desc:'Positie in graden (WGS84), int32 × 1e-7°',sig:[
        {n:'lat',label:'Breedtegraad',b:0,len:4,s:1e-7,signed:true,u:'°'},
        {n:'lon',label:'Lengtegraad',b:4,len:4,s:1e-7,signed:true,u:'°'}]},
      {id:0x141,name:'GNSS_STATUS',desc:'Soort fix (0 geen, 1 GNSS, 2 SBAS, 3 RTK float, 4 RTK fix), satellieten, HDOP, snelheid en koers',sig:[
        {n:'fix',label:'Soort fix',b:0,len:1,s:1,u:''},
        {n:'sats',label:'Aantal satellieten',b:1,len:1,s:1,u:''},
        {n:'hdop',label:'HDOP',b:2,len:1,s:0.1,u:''},
        {n:'snelheid',label:'Snelheid over de grond',b:3,len:2,s:0.01,u:'m/s'},
        {n:'koers',label:'Koers (0° = oost, + = naar noord)',b:5,len:2,s:0.01,signed:true,u:'°'}]},
      {id:0x142,name:'POS_LOKAAL',desc:'Geschatte positie t.o.v. het startpunt (met dead reckoning) en de bron',sig:[
        {n:'x',label:'Oost (x)',b:0,len:2,s:0.1,signed:true,u:'m'},
        {n:'y',label:'Noord (y)',b:2,len:2,s:0.1,signed:true,u:'m'},
        {n:'bron',label:'Bron (0 GNSS, 1 dead reckoning, 2 geen)',b:4,len:1,s:1,u:''},
        {n:'zonderFix',label:'Tijd zonder fix',b:5,len:2,s:0.1,u:'s'}]}
    ],
    values(){
      const m=st.last,e=st.est,fixed=m&&m.fix,ll=fixed?toLatLon(m.x,m.y):null,v=Math.abs(egoSpeed());
      return {
        GNSS_POS:{lat:ll?ll.lat:null,lon:ll?ll.lon:null},
        GNSS_STATUS:{fix:m?m.fix:0,sats:m?m.vis:0,hdop:m&&m.hdop?m.hdop:null,snelheid:fixed?v:null,koers:fixed&&v>0.5?EGO.yaw*180/Math.PI:null},
        POS_LOKAAL:{x:e&&e.err!=null?e.x:null,y:e&&e.err!=null?e.y:null,bron:fixed?0:(G.fusion?1:2),zonderFix:st.sinceFix}
      };
    }
  };
}
