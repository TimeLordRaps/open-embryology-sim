"use strict";
const {runMixed}=require("./allocation_mixed_growth");
const {adaptive}=require("./allocation_adaptive_width");
const {priorVariance}=require("./allocation_interval_calibration");
const {scoreReading}=require("./allocation_recovery_scores");
const {source}=require("../fixtures/allocation_repeat_switch.json");

function decisions(readings,every,outage,book=null){
 if(![5,10].includes(every)||typeof outage!=="boolean")throw RangeError("Invalid repeat schedule");
 const history=[];
 let confirmed="guarded",confirmHigh="guarded",confirmLow="guarded",previous=null;
 const select=h=>h.length>=2&&priorVariance(h)>2?"adaptive":"guarded";
 return readings.map((pair,i)=>{
   const day=i+1,booked=book?book(day,history):day%every===0;
   const available=booked&&!(outage&&day>=61&&day<=80);
   const row={all:select(history),recent:select(history.slice(-4)),confirmed,confirmHigh,confirmLow,booked,available};
   if(available){
     history.push(pair);
     const proposal=select(history.slice(-4));
     // Compare only distinct completed updates. A missed booking leaves previous intact.
     if(proposal===previous)confirmed=proposal;
     if(proposal==="guarded"||proposal===previous)confirmHigh=proposal;
     if(proposal==="adaptive"||proposal===previous)confirmLow=proposal;
     previous=proposal;
   }
   return row;
 });
}
function run(count=12,windows=false){
 const rows=[],first=new Map();
 const ages=["origin","released","week"];
 if(windows==="controls")ages.push("spread","weekScaled","spreadScaled");
 runMixed(count,false,({cohort,pattern,factor,j,reports,readings,truth})=>{
   if(factor===1){first.set(j,{reports,readings,cohort,pattern});return;}
   const low=first.get(j);
   if(low.cohort!==cohort||low.pattern!==pattern)throw Error("Unpaired sequence");
   for(const direction of ["rise","fall"]){
     const join=(a,b)=>direction==="rise"?a.slice(0,60).concat(b.slice(60)):b.slice(0,60).concat(a.slice(60));
     // Run the whole timeline once so earlier pending reports survive the change.
     const predictions=adaptive(join(low.reports,reports),windows);
     for(const every of [5,10])for(const outage of [false,true]){
       const actions=decisions(join(low.readings,readings),every,outage);
       for(let start=0;start<120;start+=20){
         const row={cohort,pattern,direction,every,outage,j,start,booked:0,available:0};
         for(const k of ["base","all","recent","confirmed","confirmHigh","confirmLow"])row[k]={selected:0,covered:0,width:0,interval:0};
         if(windows)row.used=0;
         if(windows)for(const age of ages){
           row[age]={used:0};
           for(const k of ["all","recent","confirmed","confirmHigh","confirmLow"])row[age][k]={covered:0,width:0,interval:0};
         }
         for(let i=start;i<start+20;i++){
           const a=actions[i];
           if(windows)row.used+=predictions[i].n;
           if(windows)for(const age of ages){
             const p=predictions[i][age];
             row[age].used+=p.n;
             for(const k of ["all","recent","confirmed","confirmHigh","confirmLow"]){
               const score=scoreReading(p[a[k]],truth[i][j]);
               for(const f of ["covered","width","interval"])row[age][k][f]+=score[f];
             }
           }
           row.booked+=+a.booked;
           row.available+=+a.available;
           for(const k of ["base","all","recent","confirmed","confirmHigh","confirmLow"]){
             const method=a[k]??"base";
             const s=scoreReading(predictions[i][method],truth[i][j]);
             row[k].selected+=+(method==="adaptive");
             for(const f of ["covered","width","interval"])row[k][f]+=s[f];
           }
         }
         rows.push(row);
       }
     }
   }
 },source);
 return rows;
}
module.exports={decisions,run};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_reliability_shift.json"),JSON.stringify(run()));
