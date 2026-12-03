/* sensors/gnss/state.js — toestand van GNSS + odometrie (UI-sleutels "gnss.<key>") */
export const G={preset:'rtk',mode:'rtk',mount:'roofM',mountH:1.5,freq:10,mask:10,multipath:true,
  fusion:true,odoErr:1,gyroBias:0.1,conv:5,trail:true};
export const GBASE=JSON.parse(JSON.stringify(G));
