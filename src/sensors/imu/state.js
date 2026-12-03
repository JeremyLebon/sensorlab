/* sensors/imu/state.js — toestand van de IMU (UI-sleutels "imu.<key>") */
export const I={preset:'mems',mount:'center',mountH:0.4,freq:100,
  pitchErr:0,rollErr:0,accNoise:0.02,vib:true,gyroNoise:0.05,gyroBias:0.1,zupt:false,lp:false,lpHz:2,win:10};
export const IBASE=JSON.parse(JSON.stringify(I));
