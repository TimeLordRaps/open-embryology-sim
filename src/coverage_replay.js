"use strict";
const {calendarHistories,logisticCoverage}=require("./calendar_histories");
const {measurements}=require("./growth");
const {scanCalendar}=require("./scan_calendar");
const {firstPlan}=require("./continuity");

const plans=[0,1].map(()=>Array(4).fill(firstPlan));
const calendar=scanCalendar(plans,0,50,6,0,false,null,20);
const seeds=[42,43,44,45,46];
for(const metric of measurements){
 const samples=seeds.map(seed=>logisticCoverage(calendarHistories(calendar,metric,seed,2,"logistic",5),4));
 for(const spread of [0,2,5,10]){
   const rows=samples.map(s=>s.rows.find(r=>r.spread===spread&&r.horizon==="all"));
   const inside=rows.reduce((sum,r)=>sum+r.inside,0),total=rows.reduce((sum,r)=>sum+r.count,0);
   console.log(JSON.stringify({metric,spread,inside,total,percent:100*inside/total,
     samples:rows.map((r,i)=>({seed:seeds[i],inside:r.inside,count:r.count}))}));
 }
}
