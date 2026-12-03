/* sensors/gnss/presets.js — voorbeelden en vaste gegevens (satellieten, referentiepunt) */
export const PRESETS={
  rtk:{mode:'rtk',freq:10,mask:10},       // RTK met correcties van een basisstation (landbouw, autonome voertuigen)
  sbas:{mode:'sbas',freq:5,mask:10},      // GNSS met SBAS/EGNOS-correcties (navigatie in een wagen)
  single:{mode:'single',freq:1,mask:5}    // goedkope ontvanger zonder correcties (gsm-klasse)
};
export const SENSORKEYS=['mode','freq','mask'];
export const GNSS_MOUNTS=['roofM','roofF','roofR','screen'];
export const MODES={single:{label:'GNSS zonder correcties',sigma:1.5,tau:40},sbas:{label:'GNSS + SBAS (EGNOS)',sigma:0.6,tau:30},rtk:{label:'RTK',sigma:0.02,tau:0}};
// referentiepunt (x = oost, y = noord, zoals ROS ENU): parking van de campus in Kortrijk, afgerond
export const REF={lat:50.8250,lon:3.2500};
// satellieten op een vast moment: azimut (graden, 0 = oost, tegen de klok in, zoals de x-as) en elevatie
export const SATS=[
  {id:'G05',az:20,el:62},{id:'G12',az:75,el:35},{id:'G15',az:130,el:71},{id:'G18',az:160,el:22},{id:'G20',az:205,el:48},
  {id:'G24',az:250,el:15},{id:'G25',az:290,el:40},{id:'G29',az:330,el:27},{id:'E03',az:5,el:18},{id:'E08',az:100,el:55},
  {id:'E13',az:185,el:30},{id:'E21',az:235,el:76},{id:'E26',az:280,el:12},{id:'E31',az:350,el:50}];
