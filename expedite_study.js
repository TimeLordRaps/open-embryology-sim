"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const rows=[];
for(const batch of [...block(9),...block(10)]){
 const base={...inputs,...batch,sequenceBudget:10,interruptionWeeks:2,monitorDelayWeeks:3};
 const cohort=jointCohort(base);
 function run(noise,expediteSlots,expediteRule,reportDelayWeeks=3){
   return sequencePlan({...cohort,inputs:{...base,expediteSlots,expediteRule,reportDelayWeeks},stress:{...cohort.stress,noise}}).calibration.temporary;
 }
 if(!rows.length){
   for(const x of [null,-1,189,0.5,"1"])assert.throws(()=>run(3,x,"queue"),RangeError);
   assert.throws(()=>run(3,4,"bad"),RangeError);
 }
 const choices={};
 for(const noise of [3,10]){
   const baseline=run(noise,0,"queue");
   const full=run(noise,0,"queue",0);
   for(const rule of ["none","queue","gain","all"]){
     const r=rule==="none"?baseline:rule==="all"?run(noise,188,"queue"):run(noise,4,rule);
     const {slots,chosen,eligible}=r.expedited;
     if(noise===3)choices[rule]=chosen;
     else assert.deepEqual(chosen,choices[rule]);
     assert.deepEqual(r.timing,baseline.timing);
     if(rule==="all"){
       assert.equal(chosen.length,eligible);
       assert.deepEqual(r.paths,full.paths);
     }
     const perWeek=new Map(),ids=new Map();
     for(const o of chosen){
       const key=[o.path,o.t,o.d].join("/");
       assert(!ids.has(key));
       ids.set(key,o);
       perWeek.set(o.week,1+(perWeek.get(o.week)||0));
       assert(perWeek.get(o.week)<=slots);
     }
     if(rule==="gain"){
       const updated=new Set(),cache=new Map();
       const candidates=baseline.paths.flatMap(p=>p.arrivals.map(a=>({p,a,id:[p.path,a.t,a.d].join("/")})))
         .filter(({p,a})=>a.available>p.forecasts[a.t].issued);
       function span(p,t,add){
         const codes=p.forecasts[t].used.slice();
         for(const a of p.arrivals){
           const id=[p.path,a.t,a.d].join("/");
           if(a.t<=t&&(updated.has(id)||id===add))codes[a.t]|=1<<a.d;
         }
         const key=codes.join(",");
         if(!cache.has(key)){
           const scans=[base.anchor,...codes.map((mask,j)=>({week:p.forecasts[j].issued,sizes:[1,2,4].map(bit=>mask&bit?100:null)})),
             {week:p.forecasts[t].target,sizes:[null,null,null]}];
           const result=require("./joint_update").jointUpdate({...base,scans,now:scans.at(-1).week,partial:true});
           cache.set(key,result.trace.at(-1).forecast.reduce((n,m)=>n+(m.high-m.low)/3,0));
         }
         return cache.get(key);
       }
       for(const o of chosen){
         const ranked=candidates.filter(({p,a,id})=>p.forecasts[a.t].calendarWeek===o.week&&!updated.has(id))
           .map(({p,a,id})=>({id,gain:span(p,a.t)-span(p,a.t,id)}));
         const max=Math.max(...ranked.map(r=>r.gain));
         const selected=ranked.find(r=>max-r.gain<=1e-10);
         assert.equal(selected.id,[o.path,o.t,o.d].join("/"));
         assert(Math.abs(selected.gain-o.gain)<1e-9);
         updated.add(selected.id);
       }
     }
     let error=0,width=0,count=0;
     const demand=new Map();
     for(const [i,p] of r.paths.entries()){
       const original=baseline.paths[i];
       for(const [j,a] of p.arrivals.entries()){
         const old=original.arrivals[j],issue=p.forecasts[a.t];
         const key=[p.path,a.t,a.d].join("/");
         if(old.available>issue.issued){
           if(!demand.has(issue.calendarWeek))demand.set(issue.calendarWeek,[]);
           demand.get(issue.calendarWeek).push(key);
         }
         assert.equal(a.reported,old.reported);
         if(ids.has(key)){
           const o=ids.get(key);
           assert(o.week===issue.calendarWeek&&o.available===old.available&&old.available>issue.issued);
           assert.equal(a.available,issue.issued);
           ids.delete(key);
         }else assert.equal(a.available,old.available);
       }
       for(const [t,f] of p.forecasts.entries()){
         const before=original.forecasts[t];
         for(let d=0;d<3;d++){
           assert(f.widths[d]<=before.widths[d]+1e-9);
           width+=f.widths[d];
           count++;
         }
       }
     }
     assert.equal(ids.size,0);
     for(const [week,queue] of demand){
       const actual=chosen.filter(o=>o.week===week);
       assert.equal(actual.length,Math.min(slots,queue.length));
       if(rule==="queue")assert.deepEqual(actual.map(o=>[o.path,o.t,o.d].join("/")),queue.slice(0,slots));
     }
     error=r.phases.reduce((n,p)=>n+p.fixed.error*p.count*3,0)/count;
     rows.push({batch,noise,rule,added:chosen.length,error,width:width/count});
   }
 }
}
const summary=[];
for(const noise of [3,10])for(const rule of ["none","queue","gain","all"]){
 const group=rows.filter(r=>r.noise===noise&&r.rule===rule);
 const mean=k=>group.reduce((s,r)=>s+r[k],0)/group.length;
 summary.push({noise,rule,added:mean("added"),error:mean("error"),width:mean("width")});
}
console.log(JSON.stringify({rows,summary}));
