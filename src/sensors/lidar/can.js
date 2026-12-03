/* sensors/lidar/can.js — wat de lidar op de CAN-bus zet (gewone CAN, 11-bit ID's 0x110–0x112; zie core/can.js en docs/can.md)
   Zoals een echte sensor-ECU: niet de hele puntenwolk, maar een samenvatting.
   8 sectoren van 45° rond het voertuig: per sector de kleinste horizontale afstand tot een punt
   tussen 0,2 m en 2,5 m hoogte (grond en bruggen tellen niet mee; regen, stof en storing wel). */
import {EGO,F} from '../../core/state.js';
import {fmod} from '../../core/util.js';
import {L} from './state.js';
import {PB,STAT,effHz} from './scan.js';
import {ptsGeo} from './pointcloud.js';
import {lidarOrigin} from './model.js';

export const SECTORS=['vooruit','linksvoor','links','linksachter','achter','rechtsachter','rechts','rechtsvoor'];
export const ZMIN=0.2,ZMAX=2.5;

const d16=(n,label)=>({n,label,b:0,len:2,s:0.01,u:'m'});
const sect=(i0)=>SECTORS.slice(i0,i0+4).map((s,k)=>({...d16('sector_'+(i0+k),'Sector '+(i0+k)+' — '+s),b:k*2}));

// samenvatting van de laatste scan (in het voertuigframe)
export function sectors(){
  const d=new Array(8).fill(null);let near=null,nearAz=null;
  if(!PB)return {d,near,nearAz};
  // afstanden vanaf de sensor, richting in het voertuigframe (sector 0 = vooruit, ongeacht de montageplaats)
  const pa=ptsGeo.attributes.position.array,c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),{ox,oy}=lidarOrigin();
  for(let k=0;k<PB.N;k++){
    if(PB.OID[k]===-2||PB.BL[k])continue;
    const z=PB.Z[k];if(z<ZMIN||z>ZMAX)continue;
    const wx=pa[k*3]-ox,wy=-pa[k*3+2]-oy;            // three (x, z=-y) → wereld
    const vx=wx*c+wy*s,vy=-wx*s+wy*c,r=Math.hypot(vx,vy);  // naar het voertuigframe
    const az=Math.atan2(vy,vx)*180/Math.PI;           // 0° = vooruit, positief = links (zoals ROS)
    const i=Math.floor(fmod(az+22.5,360)/45)%8;
    if(d[i]===null||r<d[i])d[i]=r;
    if(near===null||r<near){near=r;nearAz=az;}
  }
  return {d,near,nearAz};
}

export default {
  hz:10, label:'Lidar',
  frames:[
    {id:0x110,name:'LIDAR_SECT_1',desc:'Kleinste afstand per sector, sectoren 0–3 (vooruit → linksachter)',sig:sect(0)},
    {id:0x111,name:'LIDAR_SECT_2',desc:'Kleinste afstand per sector, sectoren 4–7 (achter → rechtsvoor)',sig:sect(4)},
    {id:0x112,name:'LIDAR_STATUS',desc:'Dichtste punt over alle sectoren en status van de scan',sig:[
      {n:'dichtst',label:'Dichtste afstand',b:0,len:2,s:0.01,u:'m'},
      {n:'richting',label:'Richting dichtste punt (0° = vooruit, + = links)',b:2,len:2,s:0.1,signed:true,u:'°'},
      {n:'punten',label:'Aantal punten in de laatste scan',b:4,len:2,s:10,u:''},
      {n:'freq',label:'Gehaalde scanfrequentie',b:6,len:1,s:0.5,u:'Hz'}]}
  ],
  values(){
    const {d,near,nearAz}=sectors(),v1={},v2={};
    for(let i=0;i<4;i++){v1['sector_'+i]=d[i];v2['sector_'+(i+4)]=d[i+4];}
    return {LIDAR_SECT_1:v1,LIDAR_SECT_2:v2,
      LIDAR_STATUS:{dichtst:near,richting:nearAz,punten:STAT.n??null,freq:F.driving&&effHz>0?effHz:L.freq}};
  }
};
