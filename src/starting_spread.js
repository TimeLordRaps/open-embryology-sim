"use strict";
const spreadModel=typeof module==="undefined"?{scenarios,interval}:require("./velocity");
function startingExperiment(metric,history,step,seed,correlation,startSpread){
 const paths=spreadModel.scenarios(metric,history,step,seed,correlation,startSpread);
 const fixed=startSpread===0?paths:spreadModel.scenarios(metric,history,step,seed,correlation);
 const anchor=history.findLast(s=>s.observed!==null);
 const rows=[];
 let variance=0,covariance=0;
 // Covariance of cumulative growth with the latest standardized rate deviation.
 for(let start=anchor?.week;start+step<=40;start+=step){
   const ref=spreadModel.interval(metric,start,start+step);
   if(!ref)break;
   const scale=step*ref.spread;
   covariance*=correlation;
   variance+=scale*scale+2*scale*covariance;
   covariance+=scale;
   const point=paths.find(p=>p.week===start+step);
   if(!point)continue;
   const base=fixed[rows.length];
   const width=v=>2*1.2815515655446004*Math.sqrt(Math.max(0,v));
   rows.push({week:point.week,mean:point.center,low:point.low,high:point.high,
     originalWidth:base.high-base.low,simulatedWidth:point.high-point.low,
     expectedOriginalWidth:width(variance),expectedWidth:width(variance+startSpread**2)});
 }
 return {version:"0.17.0",scope:"Fictional sensitivity only",units:"Sizes and starting standard deviation in millimetres, spacing in weeks, correlation unitless",
    metric,history,step,seed,correlation,startSpread,rows};
}
if(typeof module!=="undefined")module.exports={startingExperiment};
function drawStartingSpread(metric,history,step,seed,rho){
 const spread=Number(el("startSpread").value);
 el("spreadValue").value=spread.toFixed(1);
 const report=startingExperiment(metric,history,step,seed,rho,spread);
 const button=el("exportSpread");
 button.disabled=!report.rows.length;
 button.onclick=()=>{
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
   a.download="starting-uncertainty.json";
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 const fmt=n=>n.toFixed(2);
 el("spreadResult").innerHTML=!report.rows.length?"No future projection at this visit and spacing.":
 '<table><caption>Middle 80% widths in millimetres</caption><thead><tr><th>Week</th><th>Original</th><th>Adjusted</th><th>Formula</th></tr></thead><tbody>'+
 report.rows.map(r=>'<tr><td>'+r.week+'</td><td>'+fmt(r.originalWidth)+'</td><td>'+fmt(r.simulatedWidth)+'</td><td>'+fmt(r.expectedWidth)+'</td></tr>').join("")+
 '</tbody></table><p>Original and adjusted widths use 2,000 paths. The formula adds starting variance once to the growth variance. Sampling can make small changes appear reversed. The model mean stays fixed.</p><p>This assumption has no clinical calibration. The model allows extreme and even negative sizes. It does not simulate error in a later measurement.</p>';
}
