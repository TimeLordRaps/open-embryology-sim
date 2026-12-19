// INTERGROWTH-21st fetal size reference rows, computed at load time from the
// published equations (Papageorghiou AT et al., Lancet 2014;384:869-79, Table 2,
// doi:10.1016/S0140-6736(14)61490-2), implemented in src/intergrowth_size.js.
//
// No centile table is bundled. Until v0.2.1 this file held 243 values copied from
// the University of Oxford PDF tables, whose reuse terms are UNKNOWN
// (docs/grounding_sources.md section 2); the equations reproduce every one of them
// within 0.073 mm. The official tables can still be compared with the equations
// locally: python -B fetch_sources.py, then python -B tests/intergrowth_tables_test.py.
//
// Rows are [exact week, 10th, 50th, 90th centile] in millimetres for weeks 14 to 40
// (the equations' stated range; nothing outside it is produced). Values are not
// rounded. A population reference for synthetic scenarios, not a clinical tool.
//
// In a browser page, load src/intergrowth_size.js before this file.
const growthReference=(function(){
 const size=typeof module!=="undefined"&&typeof require==="function"?require("./intergrowth_size"):
   (typeof sizeCentile==="function"&&typeof sizeRange!=="undefined"?{sizeCentile,sizeRange}:null);
 if(!size)throw Error("Load src/intergrowth_size.js before src/reference_data.js");
 const source="https://doi.org/10.1016/S0140-6736(14)61490-2";
 const citation="INTERGROWTH-21st fitted equations, Papageorghiou et al., Lancet 2014, Table 2";
 const reference={};
 for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
   const rows=[];
   for(let week=size.sizeRange[0];week<=size.sizeRange[1];week++)
     rows.push(Object.freeze([week,...[10,50,90].map(c=>size.sizeCentile(metric,week,c))]));
   reference[metric]=Object.freeze({source,citation,computed:true,rows:Object.freeze(rows)});
 }
 return Object.freeze(reference);
})();
if(typeof module!=="undefined")module.exports={growthReference};
