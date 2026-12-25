"use strict";
// Admission by b requires processing by b-1 or an intake place at b.
function intakeBound(rows,sites,start,duration,capacity,policy,link,deadline,limit){
 if(!Number.isSafeInteger(deadline)||deadline<0||!Number.isSafeInteger(limit)||limit<0)throw RangeError("Invalid horizon");
 const {intake=null,isolated=[],from=1,length=0,period=0,storage=null,upload=4}=link;
 if(intake===null)return null;
 let best=null;
 for(let b=deadline+1;b<=Math.min(limit,rows.length+deadline);b++){
   const slots=[0,0,0,0],uploads=[0,0,0,0],forced=[0,0,0,0];
   let demand=0;
   for(let a=b;a>=1;a--){
     if(a<b){
       for(let j=0;j<capacity;j++){
         const idx=((a-1)*capacity+j)%4;
         if(a<start||a>=start+duration||!sites.includes(idx+19))slots[idx]++;
       }
       for(let j=0;j<4;j++)if(!isolated.includes(j+19)||a<from||a>=from+length||
         (period>0&&(a-from+1)%period===0))uploads[j]+=upload;
     }
     if(a>b-deadline)continue;
     const origin=rows[a-1].site-19;
     demand++;
     if(policy==="local"||uploads[origin]===0)forced[origin]++;
     let service=0,excess=0;
     for(let j=0;j<4;j++){
       const possible=Math.min(slots[j],(storage??rows.length)+uploads[j]);
       service+=possible;
       excess+=Math.max(0,forced[j]-possible);
     }
     const required=Math.max(demand-service,excess);
     if(required>intake&&required-intake>(best?.shortfall??0))
       best={start:a,through:b-deadline,by:b,demand,service,forcedRemainder:excess,required,shortfall:required-intake};
   }
 }
 return best;
}
module.exports={intakeBound};
if(require.main===module){
 const {study}=require("./observation_replay");
 const {interleaveSites}=require("./observation_outage");
 const {routeReports}=require("./observation_routing");
 const {clusterRequests}=require("./observation_demand");
 const base=interleaveSites(study()),records=[];
 for(const site of [19,20,21,22])for(const start of [49,73,97]){
   const rows=clusterRequests(base,site,start);
   for(const policy of ["local","neighbors","pooled"])for(const intake of [8,16])
   for(const period of [0,5])for(const deadline of [12,24,48]){
     const link={isolated:[19,20],from:71,length:120,period,upload:1,storage:2,intake,reserve:intake/4,lend:true};
     const witness=intakeBound(rows,[19,20],71,40,2,policy,link,deadline,rows.length+deadline);
     function evaluate(guard){
       const plan=routeReports(rows,[19,20],71,40,2,policy,3,{...link,guard});
       const waits=plan.admitted.map((t,i)=>t-i-1);
       return {late:waits.filter(t=>t>deadline).length,worst:Math.max(...waits),waiting:plan.reportSteps};
     }
     records.push({site,start,policy,intake,period,deadline,witness,base:evaluate(null),guarded:evaluate(deadline)});
   }
 }
 console.log(JSON.stringify({records}));
}
