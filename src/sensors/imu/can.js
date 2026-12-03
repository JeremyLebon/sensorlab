/* sensors/imu/can.js — wat de IMU op de CAN-bus zet (gewone CAN, 11-bit ID's 0x150–0x151) */
import {st} from './model.js';
export function makeCan(){
  return {
    hz:50,label:'IMU',
    frames:[
      {id:0x150,name:'IMU_ACC',desc:'Versnelling (specifieke kracht) in x (vooruit), y (links) en z (omhoog)',sig:[
        {n:'ax',label:'a_x',b:0,len:2,s:0.001,signed:true,u:'m/s²'},
        {n:'ay',label:'a_y',b:2,len:2,s:0.001,signed:true,u:'m/s²'},
        {n:'az',label:'a_z',b:4,len:2,s:0.001,signed:true,u:'m/s²'}]},
      {id:0x151,name:'IMU_GYRO',desc:'Gierhoeksnelheid, koers uit de gyro en helling uit de versnellingsmeter',sig:[
        {n:'wz',label:'Gierhoeksnelheid ω_z (+ = naar links)',b:0,len:2,s:0.01,signed:true,u:'°/s'},
        {n:'koers',label:'Koers uit de gyro',b:2,len:2,s:0.01,signed:true,u:'°'},
        {n:'pitch',label:'Helling voor/achter (pitch)',b:4,len:2,s:0.01,signed:true,u:'°'},
        {n:'roll',label:'Helling links/rechts (roll)',b:6,len:2,s:0.01,signed:true,u:'°'}]}
    ],
    values(){const o=st.out;if(!o)return {};
      let h=o.hImu;h=((h+180)%360+360)%360-180;
      return {IMU_ACC:{ax:o.ax,ay:o.ay,az:o.az},IMU_GYRO:{wz:o.w,koers:h,pitch:o.pitch,roll:o.roll}};}
  };
}
