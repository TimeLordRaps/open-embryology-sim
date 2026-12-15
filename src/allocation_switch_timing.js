"use strict";
const {runMixed}=require("./allocation_mixed_growth");
const {decisions}=require("./allocation_reliability_shift");
const {source}=require("../fixtures/allocation_repeat_switch.json");

function timing(actions,key,target){
 if(actions.length!==120||!["recent","all","confirmed","confirmHigh","confirmLow"].includes(key)||!["guarded","adaptive"].includes(target))
   throw RangeError("Invalid timing study");
 const post=actions.slice(60).map(a=>{
   if(!["guarded","adaptive"].includes(a[key]))throw RangeError("Invalid selection");
   return a[key]===target;
 });
 // Day 61 uses only pre-change pairs, including the reading on day 60.
 const initial=post[0],first=post.indexOf(true);
 const away=post.filter(x=>!x).length;
 const exits=post.filter((x,i)=>i>0&&!x&&post[i-1]).length;
 return {initial,delay:initial||first<0?null:first,away,exits};
}
function run(count=12){
 const rows=[];
 let low;
 runMixed(count,false,({cohort,pattern,factor,j,readings})=>{
   // The same three-measurement pairs feed every metric and growth pattern.
   if(pattern!=="even"||j!==0)return;
   if(factor===1){low=readings;return;}
   for(const direction of ["rise","fall"]){
     const [before,after]=direction==="rise"?[low,readings]:[readings,low];
     const target=direction==="rise"?"adaptive":"guarded";
     for(const every of [5,10])for(const outage of [false,true]){
       const change=decisions(before.slice(0,60).concat(after.slice(60)),every,outage);
       const stable=decisions(before,every,outage);
       for(const key of ["all","recent","confirmed","confirmHigh","confirmLow"]){
         const control=timing(stable,key,target==="adaptive"?"guarded":"adaptive");
         rows.push({cohort,direction,every,outage,key,...timing(change,key,target),control});
       }
     }
   }
 },source);
 return rows;
}
module.exports={timing,run};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_switch_timing.json"),JSON.stringify(run()));
