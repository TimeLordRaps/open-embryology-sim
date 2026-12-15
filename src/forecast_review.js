"use strict";
const projectReview=typeof module==="undefined"?scenarios:require("./velocity").scenarios;

// A projection is issued at report release only if the scan is then the newest
// available by acquisition week. Each candidate grid is fixed before scoring.
function forecastReview(timeline,metric,seed,now){
 const available=timeline.filter(row=>row.status==="Available"&&row.observed!==null&&
   Number.isInteger(row.release)&&row.release<=now);
 const issued=[];
 for(const anchor of available){
   if(available.some(r=>r.week>anchor.week&&r.release<=anchor.release))continue;
   const previous=available.filter(r=>r.week<anchor.week&&r.release<anchor.release).at(-1);
   const gap=previous?anchor.week-previous.week:0;
   const primary=gap?[6,5,4].find(step=>gap%step===0)??4:4;
   const grids=[4,5,6].map(step=>({
     step,points:projectReview(metric,[{week:anchor.week,observed:anchor.observed}],step,seed)
       .filter(p=>p.week*168>anchor.release)
   }));
   issued.push({week:anchor.week,released:anchor.release,primary,grids});
 }
 const checks=timeline.map(target=>{
   const base={week:target.week};
   // Use only what was available before the visit started, even for late reports.
   const prior=issued.filter(a=>a.week<target.week&&a.released<target.week*168).at(-1);
   if(!prior)return {...base,status:"No prior projection"};
   const ordered=[prior.primary,...[4,5,6].filter(step=>step!==prior.primary)];
   const grid=ordered.map(step=>prior.grids.find(g=>g.step===step))
     .find(g=>g.points.some(p=>p.week===target.week));
   if(!grid)return {...base,from:prior.week,status:"No matching week"};
   const point=grid.points.find(p=>p.week===target.week);
   const projection={...base,from:prior.week,issued:prior.released,step:grid.step,
     grid:grid.step===prior.primary?"Main":"Alternate",mean:point.center,low:point.low,high:point.high};
   if(!available.includes(target))return {...projection,status:target.status==="Available"?"Pending":target.status};
   const error=target.observed-point.center;
   return {...projection,status:"Scored",observed:target.observed,error,
     absoluteError:Math.abs(error),inside:target.observed>=point.low&&target.observed<=point.high};
 });
 return {metric,unit:"millimetres",issued,checks};
}
// Reconstruct a comparator at the same issue time without changing saved records.
function trendReview(review,timeline){
 return review.checks.filter(r=>Number.isInteger(r.issued)).map(r=>{
   const base={week:r.week,leadHours:r.week*168-r.issued};
   if(base.leadHours<=0)throw RangeError("Forecast issued too late");
   const known=timeline.filter(t=>t.status==="Available"&&Number.isFinite(t.observed)&&
     Number.isInteger(t.release)&&t.release<=r.issued&&t.week<=r.from);
   const anchor=known.find(t=>t.week===r.from&&t.release===r.issued);
   const earlier=known.filter(t=>t.week<r.from).sort((a,b)=>b.week-a.week)[0];
   if(!anchor||!earlier)return {...base,status:"Needs two released scans"};
   const slope=(anchor.observed-earlier.observed)/(anchor.week-earlier.week);
   const trend=anchor.observed+slope*(r.week-anchor.week);
   const projection={...base,from:earlier.week,to:anchor.week,trend,status:r.status};
   if(r.status!=="Scored")return projection;
   const trendError=Math.abs(trend-r.observed);
   return {...projection,trendError,modelError:r.absoluteError,gain:trendError-r.absoluteError};
 });
}
if(typeof module!=="undefined")module.exports={forecastReview,trendReview};
