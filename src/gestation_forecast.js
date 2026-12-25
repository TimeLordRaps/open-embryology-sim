"use strict";
// Forecast uses only the reference population and a single earlier external
// median. No target cohort values are available to this function.
function flowForecast(reference,anchor,target){
 if(!Number.isInteger(anchor?.week)||!Number.isInteger(target)||target<=anchor.week||
    !Number.isFinite(anchor.value)||anchor.value<=0)return null;
 const start=reference.get(anchor.week),weekly=reference.get(target);
 if(![start,weekly].every(v=>Number.isFinite(v)&&v>0))return null;
 const adjusted=anchor.value+(weekly-start);
 if(!Number.isFinite(adjusted)||adjusted<=0)return null;
 return Object.freeze({from:anchor.week,to:target,weekly,unchanged:anchor.value,adjusted});
}

function flowReplay(reference,cohort){
 const weeks=[20,24,28,32],keys=["weekly","unchanged","adjusted"];
 const trials=[];
 for(const from of weeks)for(const to of weeks){
   if(to<=from)continue;
   const prediction=flowForecast(reference,{week:from,value:cohort.get(from)},to);
   const observed=cohort.get(to);
   const errors=prediction&&Number.isFinite(observed)&&observed>0?
     keys.map(key=>Math.abs(prediction[key]-observed)):null;
   trials.push({from,to,prediction,observed,errors});
 }
 const horizons=[4,8,12].map(weeksAhead=>{
   const rows=trials.filter(t=>t.to-t.from===weeksAhead);
   const scored=rows.filter(t=>t.errors);
   const mean=scored.length===rows.length?keys.map((_,j)=>
     scored.reduce((s,t)=>s+t.errors[j],0)/scored.length):null;
   return {weeksAhead,count:scored.length,expected:rows.length,mean};
 });
 return {trials,horizons};
}
if(typeof module!=="undefined")module.exports={flowForecast,flowReplay};
if(typeof document!=="undefined"){
 const el=id=>document.getElementById(id);
 const external=derived("gestation_flow_comparison.js",typeof flowComparisonData==="undefined"?undefined:flowComparisonData);
 const valid=external&&compareFlow(gestationFlowData[1],external);
 if(!external){
   derivedNotice(el("replay"),["gestation_flow_comparison.js"],"Forecast comparison with Italy and Norway");
 }else if(!valid){
   el("replay").textContent="Forecast comparison UNKNOWN · incomplete source rows.";
 }else{
   const reference=new Map(valid.matches.map(m=>[m.week,m.japan]));
   const rebuild=()=>{
     const country=el("studyChoice").value;
     const cohort=new Map(valid.matches.map(m=>[m.week,m[country]]));
     const {trials,horizons}=flowReplay(reference,cohort);
     const start=Number(el("startWeek").value);
     el("forecastRows").replaceChildren();el("horizonRows").replaceChildren();
     const format=n=>n.toFixed(1);
     const difference=cohort.get(start)-reference.get(start);
     el("anchor").textContent="At week "+start+", the selected cohort median was "+format(cohort.get(start))+
       " and the Japanese median was "+format(reference.get(start))+". The adjusted curve carries their difference ("+
       (difference>=0?"+":"")+format(difference)+") forward.";
     for(const trial of trials.filter(t=>t.from===start)){
       const tr=el("forecastRows").insertRow();
       tr.insertCell().textContent=trial.to;
       if(!trial.errors){
         const cell=tr.insertCell();cell.colSpan=4;cell.textContent="UNKNOWN";continue;
       }
       const p=trial.prediction;
       for(const v of [p.weekly,p.unchanged,p.adjusted,trial.observed])tr.insertCell().textContent=format(v);
     }
     for(const h of horizons){
       const tr=el("horizonRows").insertRow();
       tr.insertCell().textContent=h.weeksAhead+" weeks";
       tr.insertCell().textContent=h.count+" / "+h.expected;
       if(!h.mean){
         const cell=tr.insertCell();cell.colSpan=3;cell.textContent="UNKNOWN";continue;
       }
       for(const value of h.mean){
         const cell=tr.insertCell();cell.textContent=value.toFixed(2);
         if(Math.abs(value-Math.min(...h.mean))<1e-10)cell.className="lowest";
       }
     }
   };
   el("studyChoice").onchange=el("startWeek").onchange=rebuild;rebuild();
 }
}
