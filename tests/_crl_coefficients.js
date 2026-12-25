"use strict";
// The coefficients of src/crl_dating.js written out once for tests/crl_dating_test.js and
// tests/crl_table2_test.js (Papageorghiou et al., Ultrasound Obstet Gynecol 2014;44:641-8).
// Equation coefficients are cited as facts; the paper's tables are not in the repository.
const coefficients={
 meanCrl:[-50.6562,0.815118,0.00535302],sdCrl:[-2.21626,0.0984894],
 meanGa:[40.9041,3.21585,0.348956],sdGa:[2.39102,0.0193474]};
function build(k){
 return {
   meanCrl:ga=>k.meanCrl[0]+k.meanCrl[1]*ga+k.meanCrl[2]*ga**2,
   sdCrl:ga=>k.sdCrl[0]+k.sdCrl[1]*ga,
   meanGa:c=>k.meanGa[0]+k.meanGa[1]*c**0.5+k.meanGa[2]*c,
   sdGa:c=>k.sdGa[0]+k.sdGa[1]*c,
   slope:ga=>k.meanCrl[1]+2*k.meanCrl[2]*ga};
}
module.exports={coefficients,build};
