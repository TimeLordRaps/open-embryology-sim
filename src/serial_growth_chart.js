"use strict";
// Millimetre equivalents of standardized scores -3 to +3 at the nine weeks the serial
// laboratory uses, computed at load time from the INTERGROWTH-21st fetal size equations
// (Papageorghiou et al., Lancet 2014;384:869-79, Table 2; src/intergrowth_size.js):
// size = mean + score * SD. No published centile or z-score table is reproduced.
// Releases up to 0.2.1 bundled 315 values copied from the University of Oxford z-score
// PDFs here (reuse terms UNKNOWN); those copies agreed with these equations within
// 0.07 mm (src/serial_growth_source.py re-checks that against the PDFs, network only).
// In a page, load src/intergrowth_size.js before this file.
const serialChart=(()=>{
 const moments=typeof module!=="undefined"?require("./intergrowth_size").sizeMoments:sizeMoments;
 const source="https://doi.org/10.1016/S0140-6736(14)61490-2";
 const metrics={"Head circumference":"Head Circumference","Abdominal circumference":"Abdominal Circumference",
   "Femur length":"Femur Length","Biparietal diameter":"Biparietal Diameter",
   "Occipitofrontal diameter":"Occipitofrontal Diameter"};
 const chart={};
 for(const [name,equation] of Object.entries(metrics)){
   const rows={};
   for(const week of [18,23,28,30,32,34,36,38,40]){
     const {mean,sd}=moments(equation,week);
     rows[week]=[-3,-2,-1,0,1,2,3].map(score=>mean+score*sd);
   }
   chart[name]={source,equation,rows};
 }
 return chart;
})();
if(typeof module!=="undefined")module.exports={serialChart};
