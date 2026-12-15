"use strict";

function evaluateRange(intervals,values){
 if(intervals.length!==3||!values.length)throw RangeError("Incomplete range comparison");
 const bounds=Array.from(intervals,({low,high})=>{
   if(!Number.isFinite(low)||!Number.isFinite(high)||low>high)throw RangeError("Invalid range");
   return {low,high};
 });
 function score({low,high}){
   let hits=0,miss=0;
   for(const value of values){
     if(!Number.isFinite(value))throw RangeError("Invalid outcome");
     const distance=Math.max(0,low-value,value-high);
     if(!distance)hits++;
     miss+=distance;
   }
   const width=high-low;
   return {low,high,hits,coverage:hits/values.length,width,score:width+10*miss/values.length};
 }
 return {bounds,original:score(bounds[0]),combined:score({
   low:Math.min(...bounds.map(b=>b.low)),high:Math.max(...bounds.map(b=>b.high))
 })};
}

function summarizeRanges(records){
 return [0,-3,3].map((offset,k)=>{
   const cases=records.map(r=>{
     const scan=r.scans[k];
     if(scan.offset!==offset||!scan.rows.length)throw RangeError("Missing scan comparison");
     const mean=key=>Object.fromEntries(["coverage","width","score"].map(field=>
       [field,scan.rows.reduce((s,row)=>s+row[key][field],0)/scan.rows.length]));
     return {original:mean("original"),combined:mean("combined")};
   });
   function summary(key){
     const mean=field=>cases.reduce((s,c)=>s+c[key][field],0)/cases.length;
     return {coverage:mean("coverage"),width:mean("width"),score:mean("score"),
       minimum:Math.min(...cases.map(c=>c[key].coverage))};
   }
   return {offset,original:summary("original"),combined:summary("combined"),
     improved:cases.filter(c=>c.combined.score<c.original.score).length};
 });
}
// A draw index identifies one trajectory across every visit and measurement.
function trajectory(rows,fit,check,alternatives=null){
 const unknown=reason=>({status:"UNKNOWN",reason});
 if(!rows.length||fit.length!==check.length||rows.length!==3*fit.length||
    [...fit,...check].some(v=>v.length!==3))return unknown("Incomplete visits");
 const training=fit.flat(),testing=check.flat();
 const n=training[0].length,m=testing[0].length;
 const rank=Math.ceil(.8*(n+1));
 if(rank>n||!m)return unknown("Insufficient paths");
 if(training.some(a=>a.length!==n)||testing.some(a=>a.length!==m))return unknown("Unpaired paths");
 function factors(columns,count,method){
   const result=new Float64Array(count);
   for(const [j,row] of rows.entries()){
     const {low,high}=row[method];
     const half=(high-low)/2;
     if(!(half>0&&Number.isFinite(half)))return null;
     for(let i=0;i<count;i++){
       const x=columns[j][i];
       if(!Number.isFinite(x))return null;
       result[i]=Math.max(result[i],1+(low-x)/half,1+(x-high)/half);
     }
   }
   return result;
 }
 const train=factors(training,n,"combined");
 const original=factors(testing,m,"original"),combined=factors(testing,m,"combined");
 if(!train||!original||!combined)return unknown("Invalid bounds or paths");
 const multiplier=Math.max(1,train.sort()[rank-1]);
 const hits=(values,limit)=>values.reduce((s,x)=>s+Number(x<=limit),0);
 const width=rows.reduce((s,r)=>s+r.combined.width,0)/rows.length;
 const result={status:"EVALUATED",n,m,rank,multiplier,width:width*multiplier,
   original:hits(original,1),combined:hits(combined,1),expanded:hits(combined,multiplier)};
 if(alternatives!==null){
   if(alternatives.length!==2)return unknown("Missing shift scenarios");
   const scales=[multiplier];
   for(const paths of alternatives){
     if(paths.length!==fit.length||paths.some(v=>v.length!==3)||
        paths.flat().length!==rows.length||paths.flat().some(x=>x.length!==n))return unknown("Incomplete shift scenarios");
     const values=factors(paths.flat(),n,"combined");
     if(!values)return unknown("Invalid shift scenarios");
     scales.push(Math.max(1,values.sort()[rank-1]));
   }
   const scale=Math.max(...scales);
   // Optimize on calibration draws only. Each scenario must retain
   // at least rank whole paths. Prefer the symmetric fit on equal width.
   function tails(columns,count){
     const lower=new Float64Array(count),upper=new Float64Array(count);
     for(const [j,row] of rows.entries()){
       const {low,high}=row.combined;
       const half=(high-low)/2;
       for(let d=0;d<count;d++){
         lower[d]=Math.max(lower[d],1+(low-columns[j][d])/half);
         upper[d]=Math.max(upper[d],1+(columns[j][d]-high)/half);
       }
     }
     return {lower,upper};
   }
   const scenarios=[training,...alternatives.map(a=>a.flat())].map(a=>tails(a,n));
   const candidates=[{left:1,right:1,ordered:scenarios.map(s=>
     s.lower.map((x,d)=>Math.max(x,s.upper[d])).sort())}];
   for(const skew of [-.05,.05,-.1,.1,-.15,.15,-.2,.2,-.25,.25,-.3,.3]){
     const left=1+skew,right=1-skew;
     const ordered=scenarios.map(s=>s.lower.map((x,d)=>Math.max(x/left,s.upper[d]/right)).sort());
     candidates.push({left,right,ordered});
   }
   function narrowest(required){
     let best=null;
     if(required>n)return null;
     for(const {left,right,ordered} of candidates){
       const size=Math.max(...ordered.map(r=>r[required-1]));
       const lower=Math.max(1,size*left),upper=Math.max(1,size*right);
       if(best&&lower+upper>=best.lower+best.upper)continue;
       const calibration=scenarios.map(s=>s.lower.reduce((sum,x,d)=>sum+Number(x<=lower&&s.upper[d]<=upper),0));
       if(calibration.every(c=>c>=required))best={lower,upper,calibration,required};
     }
     return best;
   }
   const held=tails(testing,m);
   function evaluate(selection){
     if(!selection)return {status:"UNKNOWN",reason:"Insufficient calibration paths"};
     const {lower,upper}=selection;
     const covered=held.lower.reduce((sum,x,d)=>sum+Number(x<=lower&&held.upper[d]<=upper),0);
     return {...selection,status:"EVALUATED",width:width*(lower+upper)/2,hits:covered};
   }
   result.asymmetric=evaluate(narrowest(rank));
   result.buffered=evaluate(narrowest(Math.ceil(.85*(n+1))));
   result.robust={scales,multiplier:scale,width:width*scale,hits:hits(combined,scale)};
 }
 return result;
}
module.exports={evaluateRange,summarizeRanges,trajectory};
