"use strict";
const {replayStandby}=require("./observation_resilience");
const {interleaveSites}=require("./observation_outage");
const {clusterRequests}=require("./observation_demand");
const {study}=require("./observation_replay");
function timedPlan(rows,c,g,first,repaired,lag){
 if(![first,repaired].every(x=>Number.isInteger(x)&&x>=0&&x<16)||(repaired&first)!==repaired||
    !Number.isSafeInteger(lag)||lag<0)throw RangeError("Invalid backup timing");
 const sites=(bits,k)=>[19,20].filter((s,j)=>bits&(1<<(k+j)));
 return replayStandby(rows,c,g.expanded,g.delay,g.sharing,{
   processor:sites(~first,0),link:sites(~first,2),breaks:[],
   secondary:{at:71+g.delay+lag,processor:sites(repaired,0),link:sites(repaired,2)}
 });
}
function buildBudget(cases,groups){
 const base=interleaveSites(study());
 const rows=cases.map(c=>clusterRequests(base,c.site,c.start));
 return groups.map(g=>{
   const {expanded,delay,sharing}=g;
   const scores={},demand={},cache=new Map();
   const counts=[19,20,21,22].map(site=>base.filter(r=>r.site===site).length);
   if(counts.some(n=>!n)||base.length!==211||cases.length!==48)throw RangeError("Unexpected schedule dimensions");
   for(const lag of [0,6,18]){
     const layer=scores[lag]={},clusters=demand[lag]={};
     for(let first=0;first<16;first++)for(let repaired=first;;repaired=(repaired-1)&first){
       const key=!lag||!repaired?String(first^repaired):[lag,first,repaired].join("/");
       if(!cache.has(key)){
         let hits=0,wait=0,maxSum=0;
         const totals=[0,0,0,0],byCluster=[0,0,0,0];
         for(const [i,c] of cases.entries()){
           const p=timedPlan(rows[i],c,g,first,repaired,lag);
           let worst=0;
           for(let j=0;j<211;j++){
             const delay=p.arrivals[j]-j-1;
             if(!Number.isInteger(delay)||delay<0)throw Error("Missing report");
             totals[rows[i][j].site-19]+=delay;
             worst=Math.max(worst,delay);
           }
           hits+=Number(worst<=24);
           byCluster[c.site-19]+=Number(worst<=24);
           maxSum+=worst;
           wait+=p.reportSteps;
           if(!lag||!repaired){
             const s=g.states[first^repaired];
             if(worst!==s.maxima[i]||p.reportSteps!==s.totals[i])throw Error("Original timing mismatch");
           }
         }
         cache.set(key,{byCluster,summary:[hits,wait,maxSum,...totals.map((v,i)=>v/counts[i])]});
       }
       layer[first*16+repaired]=cache.get(key).summary;
       clusters[first*16+repaired]=cache.get(key).byCluster;
       if(!repaired)break;
     }
   }
   return {expanded,delay,sharing,scores,demand};
 });
}
function rankBudget(layer,weights,copy,budget){
 if(!Number.isInteger(budget)||budget<0||budget>4||!Number.isFinite(copy)||copy<0||copy>1||
    weights.length!==16||!Array.from(weights).every(x=>Number.isFinite(x)&&x>=0)||
    Math.abs(weights.reduce((s,x)=>s+x,0)-1)>1e-10)throw RangeError("Invalid budget or distribution");
 const designs=[];
 for(let mask=0;mask<16;mask++){
   const count=mask.toString(2).split("1").length-1;
   if(count>budget)continue;
   let success=0,mean=0,maximum=0;
   const sites=[0,0,0,0];
   for(let a=0;a<16;a++)for(let b=0;b<16;b++){
     const mass=weights[a]*((a===b?copy:0)+(1-copy)*weights[b]);
     const record=layer[a*16+(a&mask&~b)];
     if(record.length!==7||!record.every(Number.isFinite))throw RangeError("Incomplete delay record");
     const [hits,wait,maxSum]=record;
     maximum+=mass*maxSum/48;
     for(let j=0;j<4;j++)sites[j]+=mass*record[j+3]/48;
     success+=mass*hits/48;
     mean+=mass*wait/(48*211);
   }
   designs.push({mask,count,success,mean,maximum,sites,worstSite:Math.max(...sites)});
 }
 return designs.sort((a,b)=>Math.round(b.success*1e12)-Math.round(a.success*1e12)||
   Math.round(a.mean*1e10)-Math.round(b.mean*1e10)||a.count-b.count||a.mask-b.mask);
}
function costFrontier(ranked,costs,limit){
 if(!Array.isArray(costs)||costs.length!==4||!Array.from(costs).every(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000)||
    !Number.isSafeInteger(limit)||limit<0)throw RangeError("Invalid relative cost");
 const plans=ranked.map(p=>({...p,cost:costs.reduce((n,x,i)=>n+((p.mask>>i)&1)*x,0)})).filter(p=>p.cost<=limit);
 const metrics=p=>[p.cost,-p.success,p.mean,p.maximum,p.worstSite].map(n=>Math.round(n*1e9));
 for(const p of plans){
   const a=metrics(p);
   p.frontier=!plans.some(q=>{
     const b=metrics(q);
     return b.every((v,i)=>v<=a[i])&&b.some((v,i)=>v<a[i]);
   });
 }
 return plans;
}
module.exports={buildBudget,rankBudget,timedPlan,costFrontier};
if(require.main===module){
 const data=buildBudget(require("../fixtures/observation_backup.json"),require("../fixtures/observation_probability.json"));
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"observation_budget.json"),JSON.stringify(data)+"\n");
}
