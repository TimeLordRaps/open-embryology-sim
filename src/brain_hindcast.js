"use strict";
// Return cubic centimetres at a nominal template week. Never read the target.
function volumeHindcast(read,cutoff,horizon,omit35=false){
 if(!Number.isInteger(cutoff)||cutoff<27||![1,2,4].includes(horizon)||cutoff+horizon>38)
   throw RangeError("Unsupported atlas interval");
 const points=[];
 for(let w=cutoff-4;w<=cutoff;w++){
   if(omit35&&w===35)continue;
   const v=read(w);
   if(!Number.isFinite(v)||v<=0)return null;
   points.push([w-cutoff,v]);
 }
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function median(a){
   a.sort((x,y)=>x-y);
   return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
 }
 const mx=mean(points.map(p=>p[0])),my=mean(points.map(p=>p[1]));
 const slope=points.reduce((s,[x,y])=>s+(x-mx)*(y-my),0)/
             points.reduce((s,[x])=>s+(x-mx)**2,0);
 const slopes=[];
 for(const [x,y] of points)for(const [t,v] of points)if(t>x)slopes.push((v-y)/(t-x));
 const robust=median(slopes);
 const predictions=[points.at(-1)[1],my+(horizon-mx)*slope,
   median(points.map(([x,y])=>y+(horizon-x)*robust))];
 return predictions.every(v=>Number.isFinite(v)&&v>0)?predictions:null;
}
function volumeIntervalScore([low,high],actual,base){
 const miss=Math.max(0,low-actual,actual-high);
 return {hit:miss===0,width:100*(high-low)/base,score:100*(high-low+10*miss)/base};
}
// Replay each earlier forecast with only outcomes available at its own cutoff.
function volumeEnsemble(read,cutoff,horizon){
 const current=volumeHindcast(read,cutoff,horizon);
 if(!current)return null;
 const history=[];
 function blend(values,week){
   const past=history.filter(item=>item.target<=week);
   const losses=values.map((_,i)=>past.reduce((s,p)=>s+p.errors[i],0));
   const prior=losses.reduce((a,b)=>a+b,0)/3/(past.length||1);
   const scores=losses.map(loss=>prior===0?1:1/(loss+prior));
   const sum=scores.reduce((a,b)=>a+b,0);
   const weights=scores.map(score=>score/sum);
   const estimate=values.reduce((s,v,i)=>s+v*weights[i],0);
   const rank=Math.ceil(4*(past.length+1)/5);
   const radius=past.map(p=>p.error).sort((a,b)=>a-b)[rank-1];
   const range=radius===undefined?null:[Math.max(0,estimate-radius),estimate+radius];
   const fraction=past.map(p=>p.error/p.estimate).sort((a,b)=>a-b)[rank-1];
   const scaled=fraction===undefined?null:[Math.max(0,estimate*(1-fraction)),estimate*(1+fraction)];
   const resolved=past.filter(p=>p.scores);
   const totals=[0,1].map(i=>resolved.reduce((s,p)=>s+p.scores[i],0));
   const choice=range&&totals.every(Number.isFinite)?{
     count:resolved.length,totals,method:totals[1]<totals[0]?"scaled":"range"
   }:null;
   return {estimate,weights,range,scaled,choice,previous:past.length};
 }
 for(let w=27;w+horizon<=cutoff;w++){
   const values=volumeHindcast(read,w,horizon);
   if(!values)return null;
   const {estimate,range,scaled}=blend(values,w);
   const actual=read(w+horizon);
   if(!Number.isFinite(actual)||actual<=0||!Number.isFinite(estimate))return null;
   const scores=range?[range,scaled].map(bounds=>volumeIntervalScore(bounds,actual,values[0]).score):null;
   history.push({target:w+horizon,estimate,scores,error:Math.abs(actual-estimate),errors:values.map(v=>Math.abs(v-actual))});
 }
 const result=blend(current,cutoff);
 return Number.isFinite(result.estimate)&&result.estimate>0&&
   (!result.range||(result.range.every(Number.isFinite)&&result.scaled.every(Number.isFinite)))?result:null;
}
if(typeof module!=="undefined")module.exports={volumeHindcast,volumeEnsemble};
