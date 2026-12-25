"use strict";
const assert=require("node:assert/strict");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const {compareCalendarSchedules,calendarHistories}=require("../src/calendar_histories");
const plans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const c=scanCalendar(plans,-2,50,6,0,false,null,20);
const results=Array.from({length:50},(_,i)=>compareCalendarSchedules(c,i,2,2));
for(const [i,m] of results[0].matched.entries()){
 for(const [j,s] of results[0].schedules.entries()){
   let earlier=0,later=0,worse=0;
   for(const r of results){
     const summary=r.matched[i].summaries[j];
     assert.equal(summary.eligible,40);
     assert.equal(r.matched[i].ids.length,40);
     assert.equal(summary.earlier,r.matched[i].summaries[0].earlier);
     const rows=r.schedules[j].metrics[i].rows;
     for(const [k,row] of rows.entries()){
       assert.equal(row.observed,r.schedules[0].metrics[i].rows[k].observed);
       assert.deepEqual(row.forecasts.at(-1).inputs,s.weeks.slice(0,3));
       assert(row.to<32*168&&row.release>=32*168);
     }
     earlier+=summary.earlier;later+=summary.later;
     worse+=Number(summary.later>summary.earlier);
   }
   console.log(m.metric,s.weeks.join("/"),(earlier/50).toFixed(3),(later/50).toFixed(3),worse);
 }
}
const lanes={Harbor:1,Ridge:1,Valley:1};
const delayed=compareCalendarSchedules(scanCalendar(plans,-2,50,6,12,false,lanes,20),42,2,2);
for(const [i,m] of delayed.matched.entries()){
 const sets=delayed.schedules.map(s=>new Set(s.metrics[i].rows.map(r=>r.id)));
 const common=[...sets[0]].filter(id=>sets.every(s=>s.has(id)));
 assert.deepEqual(m.ids,common);
 assert(common.length>0&&sets.every(s=>s.size>common.length));
 for(const [j,s] of delayed.schedules.entries()){
   const rows=s.metrics[i].rows.filter(r=>common.includes(r.id));
   assert.equal(m.summaries[j].later,rows.reduce((a,r)=>a+r.afterError,0)/rows.length);
 }
}
console.log("Delayed matched",delayed.matched[0].ids.length,delayed.matched[0].summaries.map(s=>s.eligible));
const absent=plans.map(group=>group.map(p=>({...p,budget:0})));
const empty=compareCalendarSchedules(scanCalendar(absent,0,50,6,0,false),42,2,2);
assert(empty.matched.every(m=>!m.ids.length&&m.summaries.every(s=>s.later===null)));
assert.throws(()=>scanCalendar(plans,0,0,0,0,false,null,1,[],[16,20,20,32]));
assert.throws(()=>calendarHistories({...c,weeks:[16,20,24,32]},"Head Circumference",42,2));
